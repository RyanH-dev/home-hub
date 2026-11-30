import { useState, useEffect, useRef } from 'react';
import Clock from './components/Clock.jsx';
import Calendar from './components/Calendar.jsx';
import Groceries from './components/Groceries.jsx';
import Chores from './components/Chores.jsx';
import Toast from './components/Toast.jsx';
import Settings from './components/Settings.jsx';
import KioskExit from './components/KioskExit.jsx';
import Today from './components/Today.jsx';
import Weather from './components/Weather.jsx';
import OnScreenKeyboard from './components/OnScreenKeyboard.jsx';
import useDragScroll from './hooks/useDragScroll.js';

const IconHome = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M3 9.5L12 3l9 6.5"/>
    <path d="M5 10v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V10"/>
    <path d="M9 21v-6h6v6"/>
  </svg>
);

const IconGear = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3"/>
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
  </svg>
);

const IconCalendar = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="18" rx="2"/>
    <line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/>
    <line x1="3" y1="10" x2="21" y2="10"/>
  </svg>
);

const IconGroceries = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/>
    <line x1="3" y1="6" x2="21" y2="6"/>
    <path d="M16 10a4 4 0 0 1-8 0"/>
  </svg>
);

const IconChores = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 11l3 3L22 4"/>
    <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
  </svg>
);

const TABS = [
  { id: 'today',     label: 'Today',     Icon: IconHome      },
  { id: 'calendar',  label: 'Calendar',  Icon: IconCalendar  },
  { id: 'groceries', label: 'Groceries', Icon: IconGroceries },
  { id: 'chores',    label: 'Chores',    Icon: IconChores    },
];

// Is the current time within the [start, end) night window? Handles the usual
// overnight case where start (e.g. 21:00) is later than end (e.g. 07:00).
function inDarkWindow(start = '21:00', end = '07:00') {
  const now = new Date();
  const cur = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const s = sh * 60 + sm, e = eh * 60 + em;
  return s <= e ? (cur >= s && cur < e) : (cur >= s || cur < e);
}

// Ambient background scene: season (N. hemisphere) + day/night + a weather
// category, applied as data-* attributes and rendered by CSS gradients.
// `weather` = the /api/weather `current` object (or null → fall back to clock).
function computeScene(weather) {
  const now = new Date();
  const m = now.getMonth(); // 0=Jan
  const season =
    (m === 11 || m <= 1) ? 'winter' :
    (m <= 4)             ? 'spring' :
    (m <= 7)             ? 'summer' : 'autumn';

  const isDay = weather ? !!weather.isDay : (now.getHours() >= 7 && now.getHours() < 19);

  const code = weather?.code;
  let wx = 'clear';
  if (code == null)                                                wx = 'clear';
  else if ([0, 1].includes(code))                                  wx = 'clear';
  else if ([2, 3, 45, 48].includes(code))                          wx = 'cloud';
  else if ((code >= 71 && code <= 77) || code === 85 || code === 86) wx = 'snow';
  else if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) wx = 'rain';
  else                                                             wx = 'cloud';

  return { season, sky: isDay ? 'day' : 'night', wx };
}

export default function App() {
  const [activeTab, setActiveTab] = useState('today');
  const [settings, setSettings]   = useState({ partnerA: 'Partner A', partnerB: 'Partner B', theme: 'light', accent: 'indigo' });
  const [showSettings, setShowSettings] = useState(false);
  const [toastKey, setToastKey]   = useState(0);
  const [toastMsg, setToastMsg]   = useState('');
  const [, setTick]               = useState(0);
  const [weather, setWeather]     = useState(null);
  const toastTimer = useRef(null);
  const mainRef    = useRef(null);

  useDragScroll(mainRef);

  function showMessage(msg) {
    clearTimeout(toastTimer.current);
    setToastMsg(msg);
    setToastKey(k => k + 1);
    toastTimer.current = setTimeout(() => setToastKey(0), 2400);
  }

  function showToast(partner) {
    const name = partner === 'b' ? settings.partnerB : settings.partnerA;
    showMessage(`Sent to ${name} ✈`);
  }

  useEffect(() => {
    fetch('/api/settings').then(r => r.json()).then(setSettings).catch(() => {});
  }, []);

  // Weather drives the ambient background (day/night + condition). Refreshed on
  // the server's 10-min cache cadence; null when unavailable → clock fallback.
  useEffect(() => {
    let alive = true;
    const load = () => fetch('/api/weather').then(r => r.json())
      .then(d => { if (alive) setWeather(d && !d.error ? d.current : null); })
      .catch(() => {});
    load();
    const t = setInterval(load, 10 * 60 * 1000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  // Re-evaluate the night schedule once a minute.
  useEffect(() => {
    const t = setInterval(() => setTick(x => x + 1), 60 * 1000);
    return () => clearInterval(t);
  }, []);

  // Apply theme + accent to the document root. When auto-dark is on and we're
  // inside the night window, force dark regardless of the manual theme choice.
  useEffect(() => {
    const night = settings.autoTheme && inDarkWindow(settings.darkStart, settings.darkEnd);
    const el = document.documentElement;
    el.dataset.theme  = night ? 'dark' : (settings.theme || 'light');
    el.dataset.accent = settings.accent || 'indigo';
    // Ambient seasonal / weather background (re-evaluated on the minute tick).
    const scene = computeScene(weather);
    el.dataset.season = scene.season;
    el.dataset.sky    = scene.sky;
    el.dataset.wx     = scene.wx;
  });

  function updateSettings(patch) {
    setSettings(prev => ({ ...prev, ...patch }));
    fetch('/api/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }).catch(() => {});
  }

  return (
    <div className="app">
      <header className="header">
        <span className="header-title">Home Hub</span>
        <div className="header-right">
          <Weather compact />
          <Clock />
          <button className="header-gear" onClick={() => setShowSettings(true)} aria-label="Settings">
            <IconGear />
          </button>
        </div>
      </header>

      <main className="tab-content" ref={mainRef}>
        {activeTab === 'today'     && <Today     settings={settings} onNavigate={setActiveTab} />}
        {activeTab === 'calendar'  && <Calendar  settings={settings} onSent={showToast} />}
        {activeTab === 'groceries' && <Groceries settings={settings} onSent={showToast} onToast={showMessage} />}
        {activeTab === 'chores'    && <Chores    settings={settings} onUpdateSettings={updateSettings} onSent={showToast} />}
      </main>

      {showSettings && (
        <Settings settings={settings} onUpdate={updateSettings} onClose={() => setShowSettings(false)} />
      )}

      <KioskExit />
      <OnScreenKeyboard />

      {toastKey > 0 && <Toast key={toastKey} message={toastMsg} />}

      <nav className="tab-bar">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            className={`tab-btn${activeTab === id ? ' active' : ''}`}
            onClick={() => setActiveTab(id)}
          >
            <span className="tab-icon"><Icon /></span>
            <span className="tab-label">{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
