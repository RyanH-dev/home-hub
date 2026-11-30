import { useState, useEffect, useCallback } from 'react';
import SwipeRow from './SwipeRow.jsx';

// Plain YYYY-MM-DD → friendly label like "Wed, Jun 24" (noon avoids TZ drift).
function fmtDue(due) {
  return new Date(due + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric',
  });
}

export default function Chores({ settings, onUpdateSettings, onSent }) {
  const [chores,      setChores]      = useState([]);
  const [newName,     setNewName]     = useState('');
  const [newAssignee, setNewAssignee] = useState('A');
  const [newDue,      setNewDue]      = useState('');
  const [showAdd,     setShowAdd]     = useState(false);

  const fetchChores = useCallback(async () => {
    try { setChores(await fetch('/api/chores').then((r) => r.json())); }
    catch {}
  }, []);

  useEffect(() => {
    fetchChores();
    const t = setInterval(fetchChores, 30_000);
    return () => clearInterval(t);
  }, [fetchChores]);

  async function toggleDone(id, done) {
    const r = await fetch(`/api/chores/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ done }),
    });
    if (r.ok) {
      const updated = await r.json();
      setChores((prev) => prev.map((c) => (c.id === id ? updated : c)));
    }
  }

  async function setDue(id, due) {
    const r = await fetch(`/api/chores/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ due }),
    });
    if (r.ok) {
      const updated = await r.json();
      setChores((prev) => prev.map((c) => (c.id === id ? updated : c)));
    }
  }

  async function toggleAssignee(id, current) {
    const next = current === 'A' ? 'B' : 'A';
    const r = await fetch(`/api/chores/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ assignee: next }),
    });
    if (r.ok) {
      const updated = await r.json();
      setChores((prev) => prev.map((c) => (c.id === id ? updated : c)));
    }
  }

  async function remove(id) {
    await fetch(`/api/chores/${id}`, { method: 'DELETE' });
    setChores((prev) => prev.filter((c) => c.id !== id));
  }

  async function addChore(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    const r = await fetch('/api/chores', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName.trim(), assignee: newAssignee, due: newDue || null }),
    });
    if (r.ok) {
      const chore = await r.json();
      setChores((prev) => [...prev, chore]);
      setNewName('');
      setNewDue('');
      setShowAdd(false);
    }
  }

  async function clearDone() {
    const done = chores.filter((c) => c.done);
    await Promise.all(done.map((c) => fetch(`/api/chores/${c.id}`, { method: 'DELETE' })));
    setChores((prev) => prev.filter((c) => !c.done));
  }

  const doneCount = chores.filter((c) => c.done).length;
  const pillLabel = (a) => (a === 'A' ? settings.partnerA : settings.partnerB);

  return (
    <div>
      {/* Editable partner names as heading */}
      <div className="partner-names">
        <input
          className="partner-name-input"
          value={settings.partnerA}
          onChange={(e) => onUpdateSettings({ partnerA: e.target.value })}
          onBlur={(e) => { if (!e.target.value.trim()) onUpdateSettings({ partnerA: 'Partner A' }); }}
          maxLength={20}
          title="Click to rename"
        />
        <span className="partner-sep">&amp;</span>
        <input
          className="partner-name-input"
          value={settings.partnerB}
          onChange={(e) => onUpdateSettings({ partnerB: e.target.value })}
          onBlur={(e) => { if (!e.target.value.trim()) onUpdateSettings({ partnerB: 'Partner B' }); }}
          maxLength={20}
          title="Click to rename"
        />
      </div>

      {chores.length === 0 && !showAdd && (
        <div className="empty-state">No chores yet — add one below.</div>
      )}

      {chores.map((c) => (
        <SwipeRow key={c.id} text={c.name} type="chore" onSent={onSent}>
          <div className="chore-item">
            <input
              type="checkbox"
              className="chore-cb"
              id={`ch-${c.id}`}
              checked={c.done}
              onChange={() => toggleDone(c.id, !c.done)}
            />
            <label htmlFor={`ch-${c.id}`} className={`chore-name${c.done ? ' done' : ''}`}>
              {c.name}
            </label>
            {/* Optional due date — readable label that opens the picker on tap;
                also shows on the calendar and Today tab when set. */}
            <label
              className={`chore-date${c.due ? ' set' : ''}`}
              title={c.due ? 'Due date — tap to change' : 'Set a due date'}
            >
              <span className="chore-date-text">{c.due ? fmtDue(c.due) : '+ Due'}</span>
              <input
                type="date"
                className="chore-date-input"
                value={c.due || ''}
                onChange={(e) => setDue(c.id, e.target.value || null)}
              />
            </label>
            {/* Tap pill to reassign between partners */}
            <button
              className={`assignee-pill pill-${c.assignee.toLowerCase()}`}
              onClick={() => toggleAssignee(c.id, c.assignee)}
              title="Tap to reassign"
            >
              {pillLabel(c.assignee)}
            </button>
            <button className="chore-del" onClick={() => remove(c.id)}>×</button>
          </div>
        </SwipeRow>
      ))}

      {showAdd && (
        <form className="chore-add-form" onSubmit={addChore}>
          <input
            className="input"
            placeholder="Chore name…"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            autoFocus
          />
          <select className="select" value={newAssignee} onChange={(e) => setNewAssignee(e.target.value)}>
            <option value="A">{settings.partnerA}</option>
            <option value="B">{settings.partnerB}</option>
          </select>
          <input
            type="date"
            className="input chore-add-date"
            value={newDue}
            onChange={(e) => setNewDue(e.target.value)}
            title="Optional due date"
          />
          <button type="submit" className="btn btn-primary" disabled={!newName.trim()}>Add</button>
          <button type="button" className="btn btn-ghost" onClick={() => { setShowAdd(false); setNewName(''); }}>
            Cancel
          </button>
        </form>
      )}

      <div className="chore-actions">
        <button className="btn btn-ghost btn-sm" onClick={() => setShowAdd((v) => !v)}>
          {showAdd ? 'Cancel' : '+ Add Chore'}
        </button>
        {doneCount > 0 && (
          <button className="btn btn-danger btn-sm" onClick={clearDone}>
            Clear done ({doneCount})
          </button>
        )}
      </div>
    </div>
  );
}
