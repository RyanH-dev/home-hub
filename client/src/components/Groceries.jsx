import { useState, useEffect, useCallback, useRef } from 'react';
import SwipeRow from './SwipeRow.jsx';

const CATEGORIES = [
  'Produce', 'Dairy', 'Meat & Fish', 'Pantry',
  'Frozen', 'Beverages', 'Personal Care', 'Other',
];

function GroceryItem({ item, onToggle, onRemove }) {
  return (
    <div className="grocery-item">
      <input
        type="checkbox"
        className="grocery-cb"
        id={`g-${item.id}`}
        checked={item.checked}
        onChange={() => onToggle(item.id, !item.checked)}
      />
      <label htmlFor={`g-${item.id}`} className={`grocery-name${item.checked ? ' checked' : ''}`}>
        {item.name}
      </label>
      <button className="grocery-del" onClick={() => onRemove(item.id)}>×</button>
    </div>
  );
}

export default function Groceries({ settings = {}, onSent, onToast }) {
  const [items,   setItems]   = useState([]);
  const [newName, setNewName] = useState('');
  const [newCat,  setNewCat]  = useState('Other');
  const inputRef = useRef(null);

  const fetchItems = useCallback(async () => {
    try { setItems(await fetch('/api/groceries').then((r) => r.json())); }
    catch {}
  }, []);

  useEffect(() => {
    fetchItems();
    const t = setInterval(fetchItems, 30_000);
    return () => clearInterval(t);
  }, [fetchItems]);

  async function addItem(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    const r = await fetch('/api/groceries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: newName.trim(), category: newCat }),
    });
    if (r.ok) {
      const item = await r.json();
      setItems((prev) => [...prev, item]);
      setNewName('');
      inputRef.current?.focus();
    }
  }

  async function toggle(id, checked) {
    const r = await fetch(`/api/groceries/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ checked }),
    });
    if (r.ok) {
      const updated = await r.json();
      setItems((prev) => prev.map((i) => (i.id === id ? updated : i)));
    }
  }

  async function remove(id) {
    await fetch(`/api/groceries/${id}`, { method: 'DELETE' });
    setItems((prev) => prev.filter((i) => i.id !== id));
  }

  // Drop the list straight into the shared Google Tasks account — what actually
  // lands on the phone(s). Both partners log into the same account, so this is
  // a single destination (server routes to GOOGLE_REFRESH_TOKEN).
  async function sendToTasks() {
    const names = items.filter(i => !i.checked).map(i => i.name);
    if (!names.length) return;
    try {
      const r = await fetch('/api/tasks/grocery', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: names }),
      });
      const d = await r.json().catch(() => ({}));
      if (d.ok) onToast?.('Sent to phone ✈');
      else if (d.error === 'TASKS_NOT_CONNECTED') onToast?.('Google Tasks isn’t connected yet');
      else if (d.error === 'TASKS_SCOPE_MISSING') onToast?.('Google Tasks not authorized');
      else onToast?.('Could not reach Google Tasks');
    } catch {
      onToast?.('Could not reach Google Tasks');
    }
  }

  const unchecked = items.filter((i) => !i.checked);
  const checked   = items.filter((i) => i.checked);

  const groups = CATEGORIES
    .map((cat) => ({ cat, rows: unchecked.filter((i) => i.category === cat) }))
    .filter((g) => g.rows.length > 0);

  const unknown = unchecked.filter((i) => !CATEGORIES.includes(i.category));
  if (unknown.length) groups.push({ cat: 'Other', rows: unknown });

  return (
    <div>
      <h2 className="section-heading">Groceries</h2>

      <form className="grocery-toolbar" onSubmit={addItem}>
        <input
          ref={inputRef}
          className="input"
          placeholder="Add item…"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
        />
        <select className="select" value={newCat} onChange={(e) => setNewCat(e.target.value)}>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <button type="submit" className="btn btn-primary" disabled={!newName.trim()}>Add</button>
      </form>

      {groups.length === 0 && checked.length === 0 && (
        <div className="empty-state">Your grocery list is empty.</div>
      )}

      {groups.map(({ cat, rows }) => (
        <div key={cat} className="grocery-group">
          <div className="grocery-cat-label">{cat}</div>
          {rows.map((item) => (
            <SwipeRow key={item.id} text={item.name} type="grocery" onSent={onSent}>
              <GroceryItem item={item} onToggle={toggle} onRemove={remove} />
            </SwipeRow>
          ))}
        </div>
      ))}

      {checked.length > 0 && (
        <div className="grocery-group">
          <div className="grocery-cat-label" style={{ color: 'var(--ink-faint)' }}>Got it</div>
          {checked.map((item) => (
            <SwipeRow key={item.id} text={item.name} type="grocery" onSent={onSent}>
              <GroceryItem item={item} onToggle={toggle} onRemove={remove} />
            </SwipeRow>
          ))}
        </div>
      )}

      <div className="grocery-actions">
        <button
          className="btn btn-primary"
          disabled={unchecked.length === 0}
          onClick={sendToTasks}
        >
          Send to Phone
        </button>
        {checked.length > 0 && (
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => Promise.all(checked.map((i) => remove(i.id)))}
          >
            Clear done ({checked.length})
          </button>
        )}
      </div>
    </div>
  );
}
