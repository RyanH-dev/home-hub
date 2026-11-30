import { useState, useEffect, useCallback } from 'react';
import SwipeRow from './SwipeRow.jsx';

const DOW_SH = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS  = ['January','February','March','April','May','June',
                 'July','August','September','October','November','December'];
const MON_SH  = ['Jan','Feb','Mar','Apr','May','Jun',
                 'Jul','Aug','Sep','Oct','Nov','Dec'];

function fmt12(s) {
  const d = new Date(s), h = d.getHours(), m = d.getMinutes();
  return `${h % 12 || 12}:${String(m).padStart(2,'0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

function dayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function localKey(start) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(start)) return start;
  return dayKey(new Date(start));
}

function todayKey() { return dayKey(new Date()); }

function weekStart(date) {
  const d = new Date(date);
  d.setDate(d.getDate() - d.getDay());
  return d;
}

function fmtNextDate(e) {
  const d = new Date(e.allDay ? e.start + 'T12:00:00' : e.start);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

// ─────────────────────────────────────────────────────────────────────────────

export default function Calendar({ onSent, settings = {} }) {
  const [events,       setEvents]       = useState([]);
  const [tasks,        setTasks]        = useState([]);
  const [chores,       setChores]       = useState([]);
  const [error,        setError]        = useState(null);
  const [unconfigured, setUnconfigured] = useState(false);
  const [view,         setView]         = useState('month');
  const [viewDate,     setViewDate]     = useState(new Date());
  const [selectedKey,  setSelectedKey]  = useState(todayKey());

  const fetchEvents = useCallback(async () => {
    try {
      const data = await fetch('/api/events').then(r => r.json());
      if (data.error?.includes('REFRESH_TOKEN')) setUnconfigured(true);
      else { setUnconfigured(false); setError(data.error ?? null); setEvents(data.events ?? []); }
    } catch { setError('Could not reach server'); }
  }, []);

  const fetchTasks = useCallback(async () => {
    try {
      const data = await fetch('/api/tasks').then(r => r.json());
      if (!data.error) setTasks((data.tasks ?? []).filter(t => t.due));
    } catch {}
  }, []);

  // Local chores carry an optional plain-day due date; only dated ones land on
  // the calendar (the rest live solely on the Chores tab).
  const fetchChores = useCallback(async () => {
    try {
      const data = await fetch('/api/chores').then(r => r.json());
      if (Array.isArray(data)) setChores(data.filter(c => c.due));
    } catch {}
  }, []);

  useEffect(() => {
    fetchEvents();
    fetchTasks();
    fetchChores();
    const t1 = setInterval(fetchEvents, 5 * 60 * 1000);
    const t2 = setInterval(fetchTasks,  5 * 60 * 1000);
    const t3 = setInterval(fetchChores, 60 * 1000);
    return () => { clearInterval(t1); clearInterval(t2); clearInterval(t3); };
  }, [fetchEvents, fetchTasks, fetchChores]);

  const TK = todayKey();

  // dayKey → events[]
  const byDay = new Map();
  for (const e of events) {
    const k = localKey(e.start);
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k).push(e);
  }

  // dayKey → tasks[]  (only tasks that have a due date)
  const tasksByDay = new Map();
  for (const t of tasks) {
    const k = t.due.slice(0, 10);
    if (!tasksByDay.has(k)) tasksByDay.set(k, []);
    tasksByDay.get(k).push(t);
  }

  // dayKey → chores[]  (only chores that have a due date)
  const choresByDay = new Map();
  for (const c of chores) {
    const k = c.due.slice(0, 10);
    if (!choresByDay.has(k)) choresByDay.set(k, []);
    choresByDay.get(k).push(c);
  }

  const assigneeName = a => (a === 'B' ? settings.partnerB : settings.partnerA) || (a === 'B' ? 'Partner B' : 'Partner A');

  async function toggleChore(chore) {
    const done = !chore.done;
    setChores(prev => prev.map(c => c.id === chore.id ? { ...c, done } : c));
    try {
      await fetch(`/api/chores/${chore.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ done }),
      });
    } catch {
      setChores(prev => prev.map(c => c.id === chore.id ? { ...c, done: chore.done } : c));
    }
  }

  async function toggleTask(task) {
    const status = task.completed ? 'needsAction' : 'completed';
    // Optimistic flip of the completed flag
    setTasks(prev => prev.map(t => t.id === task.id ? { ...t, completed: !t.completed } : t));
    try {
      await fetch(`/api/tasks/${task.taskId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listId: task.listId, status }),
      });
    } catch {
      setTasks(prev => prev.map(t => t.id === task.id ? { ...t, completed: task.completed } : t));
    }
  }

  async function createEvent(dateKey, title, time) {
    try {
      const r = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, date: dateKey, time: time || undefined }),
      });
      const d = await r.json().catch(() => ({}));
      if (d.ok) { fetchEvents(); return { ok: true }; }
      return { ok: false, error: d.error };
    } catch {
      return { ok: false, error: 'network' };
    }
  }

  function navigate(dir) {
    const d = new Date(viewDate);
    if (view === 'month')     d.setMonth(d.getMonth() + dir);
    else if (view === 'week') d.setDate(d.getDate() + dir * 7);
    else { d.setDate(d.getDate() + dir); setSelectedKey(dayKey(d)); }
    setViewDate(d);
  }

  function goToday() { setViewDate(new Date()); setSelectedKey(todayKey()); }

  function selectDay(key) {
    setSelectedKey(key);
    if (view === 'day') setViewDate(new Date(key + 'T12:00:00'));
  }

  function switchView(v) {
    setView(v);
    if (v === 'day') setViewDate(new Date(selectedKey + 'T12:00:00'));
  }

  const periodLabel = () => {
    const y = viewDate.getFullYear(), m = viewDate.getMonth();
    if (view === 'month') return `${MONTHS[m]} ${y}`;
    if (view === 'week') {
      const ws = weekStart(viewDate), we = new Date(ws);
      we.setDate(we.getDate() + 6);
      if (ws.getMonth() === we.getMonth())
        return `${MON_SH[ws.getMonth()]} ${ws.getDate()}–${we.getDate()}, ${ws.getFullYear()}`;
      return `${MON_SH[ws.getMonth()]} ${ws.getDate()} – ${MON_SH[we.getMonth()]} ${we.getDate()}`;
    }
    return viewDate.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  };

  const selectedEvents = events.filter(e => localKey(e.start) === selectedKey);
  const selectedTasks  = tasks.filter(t => t.due?.slice(0, 10) === selectedKey);
  const selectedChores = chores.filter(c => c.due?.slice(0, 10) === selectedKey);
  const selLabel = selectedKey === TK
    ? 'Today'
    : new Date(selectedKey + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  const nextEvent = (selectedEvents.length === 0 && selectedTasks.length === 0 && selectedChores.length === 0)
    ? events.find(e => localKey(e.start) > selectedKey)
    : null;

  return (
    <div className="cal-root">
      {unconfigured && (
        <div className="cal-notice">
          <strong>Google Calendar not connected.</strong><br />
          Run <code>node scripts/get-token.js</code>, paste the refresh token into <code>.env</code>, then restart.
        </div>
      )}
      {error && !unconfigured && <div className="cal-error">{error}</div>}

      <div className="cal-header">
        <div className="cal-nav-group">
          <button className="cal-nav-btn" onClick={() => navigate(-1)}>‹</button>
          <button className="cal-today-btn" onClick={goToday}>Today</button>
          <button className="cal-nav-btn" onClick={() => navigate(1)}>›</button>
        </div>
        <span className="cal-period-label">{periodLabel()}</span>
        <div className="cal-view-tabs">
          {['month', 'week', 'day'].map(v => (
            <button key={v} className={`cal-view-tab${view === v ? ' active' : ''}`} onClick={() => switchView(v)}>
              {v[0].toUpperCase() + v.slice(1)}
            </button>
          ))}
        </div>
      </div>

      {view === 'month' && (
        <MonthView
          byDay={byDay} tasksByDay={tasksByDay} choresByDay={choresByDay}
          viewDate={viewDate} selectedKey={selectedKey} TK={TK}
          onSelect={selectDay}
          selectedEvents={selectedEvents} selectedTasks={selectedTasks} selectedChores={selectedChores}
          selLabel={selLabel} nextEvent={nextEvent}
          onSent={onSent} onComplete={toggleTask} onToggleChore={toggleChore} assigneeName={assigneeName}
          onCreate={createEvent}
        />
      )}
      {view === 'week' && (
        <WeekView
          byDay={byDay} tasksByDay={tasksByDay} choresByDay={choresByDay}
          viewDate={viewDate} selectedKey={selectedKey} TK={TK}
          onSelect={selectDay} nextEvent={nextEvent}
          onSent={onSent} onComplete={toggleTask} onToggleChore={toggleChore} assigneeName={assigneeName}
          onCreate={createEvent}
        />
      )}
      {view === 'day' && (
        <DayView
          selectedEvents={selectedEvents} selectedTasks={selectedTasks} selectedChores={selectedChores}
          selLabel={selLabel} nextEvent={nextEvent} selectedKey={selectedKey}
          onSent={onSent} onComplete={toggleTask} onToggleChore={toggleChore} assigneeName={assigneeName}
          onCreate={createEvent}
        />
      )}
    </div>
  );
}

// ── Month ──────────────────────────────────────────────────────────────────────

function MonthView({ byDay, tasksByDay, choresByDay, viewDate, selectedKey, TK, onSelect,
                     selectedEvents, selectedTasks, selectedChores, selLabel, nextEvent,
                     onSent, onComplete, onToggleChore, assigneeName, onCreate }) {
  const year  = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDow    = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const cells = [...Array(firstDow).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <>
      <div className="cal-grid">
        {DOW_SH.map(d => <div key={d} className="cal-dow">{d}</div>)}
        {cells.map((day, i) => {
          if (!day) return <div key={`e${i}`} className="cal-cell empty" />;
          const key  = `${year}-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
          const evs  = byDay.get(key)     ?? [];
          const tsks = tasksByDay.get(key) ?? [];
          const chrs = choresByDay.get(key) ?? [];
          const showEvs  = evs.slice(0, 3);
          const showTsks = tsks.slice(0, Math.max(0, 3 - showEvs.length));
          const showChrs = chrs.slice(0, Math.max(0, 3 - showEvs.length - showTsks.length));
          const overflow = evs.length + tsks.length + chrs.length
                         - showEvs.length - showTsks.length - showChrs.length;
          return (
            <div
              key={key}
              className={`cal-cell${key === TK ? ' today' : ''}${key === selectedKey ? ' selected' : ''}`}
              onClick={() => onSelect(key)}
            >
              <span className="cal-day-num">{day}</span>
              <div className="cal-chips">
                {showEvs.map((e, ei) => (
                  <div key={`e${ei}`} className="cal-chip" style={{ borderLeftColor: e.color }}>{e.title}</div>
                ))}
                {showTsks.map((t, ti) => (
                  <div key={`t${ti}`} className={`cal-task-chip${t.completed ? ' done' : ''}`}>{t.title}</div>
                ))}
                {showChrs.map((c, ci) => (
                  <div key={`c${ci}`} className={`cal-chore-chip${c.done ? ' done' : ''}`}>{c.name}</div>
                ))}
                {overflow > 0 && <div className="cal-chip-more">+{overflow}</div>}
              </div>
            </div>
          );
        })}
      </div>

      <DaySection
        events={selectedEvents} tasks={selectedTasks} chores={selectedChores}
        label={selLabel} nextEvent={nextEvent} dateKey={selectedKey} onCreate={onCreate}
        onSent={onSent} onComplete={onComplete} onToggleChore={onToggleChore} assigneeName={assigneeName}
      />
    </>
  );
}

// ── Week ───────────────────────────────────────────────────────────────────────

function WeekView({ byDay, tasksByDay, choresByDay, viewDate, selectedKey, TK, onSelect, nextEvent,
                    onSent, onComplete, onToggleChore, assigneeName, onCreate }) {
  const ws = weekStart(viewDate);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(ws);
    d.setDate(ws.getDate() + i);
    return d;
  });

  const selEvs   = byDay.get(selectedKey)      ?? [];
  const selTasks = tasksByDay.get(selectedKey) ?? [];
  const selChores = choresByDay.get(selectedKey) ?? [];
  const selLabel = selectedKey === todayKey()
    ? 'Today'
    : new Date(selectedKey + 'T12:00:00').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });

  return (
    <>
      <div className="cal-week-grid">
        {days.map(d => {
          const key  = dayKey(d);
          const evs  = byDay.get(key)     ?? [];
          const tsks = tasksByDay.get(key) ?? [];
          const chrs = choresByDay.get(key) ?? [];
          const showEvs  = evs.slice(0, 2);
          const showTsks = tsks.slice(0, Math.max(0, 2 - showEvs.length));
          const showChrs = chrs.slice(0, Math.max(0, 2 - showEvs.length - showTsks.length));
          const overflow = evs.length + tsks.length + chrs.length
                         - showEvs.length - showTsks.length - showChrs.length;
          const isToday    = key === TK;
          const isSelected = key === selectedKey;
          return (
            <div
              key={key}
              className={`cal-week-col${isSelected ? ' selected' : ''}`}
              onClick={() => onSelect(key)}
            >
              <div className={`cal-week-col-hdr${isToday ? ' today' : ''}`}>
                <span className="cal-week-dow">{DOW_SH[d.getDay()]}</span>
                <span className={`cal-week-num${isToday ? ' today' : ''}`}>{d.getDate()}</span>
              </div>
              <div className="cal-week-events">
                {showEvs.map((e, ei) => (
                  <div key={ei} className="cal-week-event" style={{ borderLeftColor: e.color }}>
                    <div className="cal-week-time">{e.allDay ? '·' : fmt12(e.start)}</div>
                    <div className="cal-week-title">{e.title}</div>
                  </div>
                ))}
                {showTsks.map((t, ti) => (
                  <div key={ti} className={`cal-week-task${t.completed ? ' done' : ''}`}>
                    <div className="cal-week-title">{t.title}</div>
                  </div>
                ))}
                {showChrs.map((c, ci) => (
                  <div key={`c${ci}`} className={`cal-week-chore${c.done ? ' done' : ''}`}>
                    <div className="cal-week-title">{c.name}</div>
                  </div>
                ))}
                {overflow > 0 && <div className="cal-week-overflow">+{overflow}</div>}
              </div>
            </div>
          );
        })}
      </div>

      <DaySection
        events={selEvs} tasks={selTasks} chores={selChores}
        label={selLabel} nextEvent={nextEvent} dateKey={selectedKey} onCreate={onCreate}
        onSent={onSent} onComplete={onComplete} onToggleChore={onToggleChore} assigneeName={assigneeName}
      />
    </>
  );
}

// ── Day ────────────────────────────────────────────────────────────────────────

function DayView({ selectedEvents, selectedTasks, selectedChores, selLabel, nextEvent, selectedKey,
                   onSent, onComplete, onToggleChore, assigneeName, onCreate }) {
  return (
    <DaySection
      events={selectedEvents} tasks={selectedTasks} chores={selectedChores}
      label={selLabel} nextEvent={nextEvent} dateKey={selectedKey} onCreate={onCreate}
      onSent={onSent} onComplete={onComplete} onToggleChore={onToggleChore} assigneeName={assigneeName}
      spacious
    />
  );
}

// ── Day section: chores, then tasks, then events ───────────────────────────────

function DaySection({ events, tasks, chores = [], label, onSent, spacious, nextEvent, onComplete, onToggleChore, assigneeName, dateKey, onCreate }) {
  const total = events.length + tasks.length + chores.length;
  const [adding, setAdding] = useState(false);
  const [title,  setTitle]  = useState('');
  const [time,   setTime]   = useState('');
  const [busy,   setBusy]   = useState(false);
  const [err,    setErr]    = useState(null);

  async function submitEvent(e) {
    e.preventDefault();
    if (!title.trim() || busy) return;
    setBusy(true); setErr(null);
    const res = await onCreate?.(dateKey, title.trim(), time);
    setBusy(false);
    if (res?.ok) { setTitle(''); setTime(''); setAdding(false); }
    else setErr(res?.error === 'CALENDAR_WRITE_SCOPE_MISSING'
      ? 'Calendar is read-only — re-run get-token.js to grant write access.'
      : 'Could not add event.');
  }

  return (
    <div className={`cal-day-section${spacious ? ' spacious' : ''}`}>
      <div className="cal-day-heading">
        <span className="cal-day-heading-label">{label}</span>
        {total > 0 && (
          <span className="cal-day-count">{total} item{total !== 1 ? 's' : ''}</span>
        )}
        {onCreate && (
          <button className="cal-add-btn" onClick={() => { setAdding(a => !a); setErr(null); }}>
            {adding ? 'Cancel' : '+ Add'}
          </button>
        )}
      </div>

      {adding && (
        <form className="cal-add-form" onSubmit={submitEvent}>
          <input
            className="input" placeholder="Event title…" value={title}
            onChange={e => setTitle(e.target.value)} autoFocus
          />
          <input
            type="time" className="input cal-add-time" value={time}
            onChange={e => setTime(e.target.value)} title="Optional time (blank = all day)"
          />
          <button type="submit" className="btn btn-primary" disabled={!title.trim() || busy}>
            {busy ? '…' : 'Add'}
          </button>
        </form>
      )}
      {err && <div className="cal-error" style={{ marginTop: 8 }}>{err}</div>}

      {total === 0 ? (
        <div className="empty-state">
          Nothing scheduled
          {nextEvent && (
            <div className="cal-next-hint">
              Next: <strong>{nextEvent.title}</strong> · {fmtNextDate(nextEvent)}
            </div>
          )}
        </div>
      ) : (
        <div className="cal-day-items">
          {[...chores].sort((a, b) => (a.done ? 1 : 0) - (b.done ? 1 : 0)).map(c => (
            <div key={c.id} className={`cal-task-item cal-chore-item${c.done ? ' done' : ''}`}>
              <input type="checkbox" className="cal-task-cb chore" checked={!!c.done} onChange={() => onToggleChore(c)} />
              <div className="cal-task-body">
                <div className="cal-task-title">{c.name}</div>
                <div className="cal-task-notes">Chore</div>
              </div>
              <span className={`assignee-pill pill-${(c.assignee || 'a').toLowerCase()}`}>
                {assigneeName(c.assignee)}
              </span>
            </div>
          ))}
          {[...tasks].sort((a, b) => (a.completed ? 1 : 0) - (b.completed ? 1 : 0)).map(t => (
            <div key={t.id} className={`cal-task-item${t.completed ? ' done' : ''}`}>
              <input type="checkbox" className="cal-task-cb" checked={!!t.completed} onChange={() => onComplete(t)} />
              <div className="cal-task-body">
                <div className="cal-task-title">{t.title}</div>
                {t.notes && <div className="cal-task-notes">{t.notes}</div>}
              </div>
              {t.listName && t.listName !== 'My Tasks' && (
                <span className="cal-task-list-name">{t.listName}</span>
              )}
            </div>
          ))}
          {events.map(e => (
            <SwipeRow key={e.id} text={`${e.allDay ? 'All day' : fmt12(e.start)} — ${e.title}`} type="event" onSent={onSent}>
              <div className="cal-event-card">
                <div className="cal-event-card-stripe" style={{ background: e.color }} />
                <div className="cal-event-card-body">
                  <div className="cal-event-time">{e.allDay ? 'All day' : fmt12(e.start)}</div>
                  <div className="cal-event-title">{e.title}</div>
                  {e.calendarName && <div className="cal-event-cal">{e.calendarName}</div>}
                </div>
              </div>
            </SwipeRow>
          ))}
        </div>
      )}
    </div>
  );
}
