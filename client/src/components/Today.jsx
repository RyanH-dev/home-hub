import { useState, useEffect, useCallback } from 'react';
import Weather from './Weather.jsx';

function fmt12(s) {
  const d = new Date(s), h = d.getHours(), m = d.getMinutes();
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}
function dayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function localKey(start) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(start)) return start;
  return dayKey(new Date(start));
}
function fmtNextDate(e) {
  const d = new Date(e.allDay ? e.start + 'T12:00:00' : e.start);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export default function Today({ settings = {}, onNavigate }) {
  const [events,    setEvents]    = useState([]);
  const [tasks,     setTasks]     = useState([]);
  const [groceries, setGroceries] = useState([]);
  const [chores,    setChores]    = useState([]);
  const [calError,  setCalError]  = useState(false);

  const load = useCallback(async () => {
    const [ev, tk, gr, ch] = await Promise.all([
      fetch('/api/events').then(r => r.json()).catch(() => ({ error: 'fetch' })),
      fetch('/api/tasks').then(r => r.json()).catch(() => ({})),
      fetch('/api/groceries').then(r => r.json()).catch(() => []),
      fetch('/api/chores').then(r => r.json()).catch(() => []),
    ]);
    setCalError(Boolean(ev.error));
    setEvents(ev.events || []);
    setTasks((tk.tasks || []).filter(t => t.due));
    setGroceries(Array.isArray(gr) ? gr : []);
    setChores(Array.isArray(ch) ? ch : []);
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 5 * 60 * 1000);
    return () => clearInterval(t);
  }, [load]);

  const TK    = dayKey(new Date());
  const h     = new Date().getHours();
  const greet = h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
  const names = [settings.partnerA, settings.partnerB].filter(Boolean).join(' & ');

  const todayEvents = events.filter(e => localKey(e.start) === TK);
  const todayTasks  = tasks.filter(t => t.due.slice(0, 10) === TK && !t.completed);
  const todayChores = chores.filter(c => c.due?.slice(0, 10) === TK && !c.done);
  const nextEvent   = todayEvents.length === 0 ? events.find(e => localKey(e.start) > TK) : null;

  const scheduledCount = todayEvents.length + todayTasks.length + todayChores.length;
  const assigneeName   = a => (a === 'B' ? settings.partnerB : settings.partnerA) || (a === 'B' ? 'Partner B' : 'Partner A');

  const groceriesLeft = groceries.filter(i => !i.checked).length;
  const choresLeft    = chores.filter(c => !c.done).length;

  return (
    <div className="today-root">
      <div className="today-greet">{greet}{names ? `, ${names}` : ''}</div>

      <Weather />

      <div className="today-section">
        <div className="today-section-hdr">
          <span>Today</span>
          <button className="today-link" onClick={() => onNavigate?.('calendar')}>Calendar →</button>
        </div>
        {calError && (
          <div className="today-cal-error">
            ⚠ Calendar isn’t connected — events can’t be loaded. Re-run <code>node scripts/get-token.js</code> on the Pi.
          </div>
        )}
        {scheduledCount === 0 ? (
          <div className="empty-state">
            {calError ? 'No chores or tasks due today' : 'Nothing scheduled today'}
            {nextEvent && (
              <div className="cal-next-hint">
                Next: <strong>{nextEvent.title}</strong> · {fmtNextDate(nextEvent)}
              </div>
            )}
          </div>
        ) : (
          <div className="today-items">
            {todayChores.map(c => (
              <div key={c.id} className="today-item today-item--chore" onClick={() => onNavigate?.('chores')}>
                <span className="today-item-dot">▪</span>
                <span className="today-item-title">{c.name}</span>
                <span className={`assignee-pill pill-${(c.assignee || 'a').toLowerCase()} today-item-who`}>
                  {assigneeName(c.assignee)}
                </span>
              </div>
            ))}
            {todayTasks.map(t => (
              <div key={t.id} className="today-item today-item--task">
                <span className="today-item-dot">○</span>
                <span className="today-item-title">{t.title}</span>
              </div>
            ))}
            {todayEvents.map(e => (
              <div key={e.id} className="today-item">
                <span className="today-item-time">{e.allDay ? 'All day' : fmt12(e.start)}</span>
                <span className="today-item-title">{e.title}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="today-stats">
        <button className="today-stat" onClick={() => onNavigate?.('groceries')}>
          <span className="today-stat-num">{groceriesLeft}</span>
          <span className="today-stat-label">Groceries to get</span>
        </button>
        <button className="today-stat" onClick={() => onNavigate?.('chores')}>
          <span className="today-stat-num">{choresLeft}</span>
          <span className="today-stat-label">Chores left</span>
        </button>
      </div>
    </div>
  );
}
