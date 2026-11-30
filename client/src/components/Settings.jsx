import { useState } from 'react';

const THEMES = [
  { id: 'light',    label: 'Light',          hint: 'Warm & bright' },
  { id: 'dark',     label: 'Dark',           hint: 'Easy on the eyes' },
  { id: 'contrast', label: 'High contrast',  hint: 'Bold & large' },
];

const ACCENTS = [
  { id: 'indigo', color: '#4F46E5' },
  { id: 'teal',   color: '#0D9488' },
  { id: 'coral',  color: '#E0634F' },
  { id: 'green',  color: '#16A34A' },
];

export default function Settings({ settings, onUpdate, onClose }) {
  const theme  = settings.theme  || 'light';
  const accent = settings.accent || 'indigo';

  const [locQuery, setLocQuery] = useState('');
  const [results,  setResults]  = useState(null);
  const [searching, setSearching] = useState(false);

  async function searchLocation(e) {
    e.preventDefault();
    if (!locQuery.trim()) return;
    setSearching(true);
    try {
      const d = await fetch(`/api/weather/geocode?q=${encodeURIComponent(locQuery.trim())}`).then(r => r.json());
      setResults(d.results || []);
    } catch { setResults([]); }
    setSearching(false);
  }

  function pickLocation(r) {
    const name = [r.name, r.admin1].filter(Boolean).join(', ');
    onUpdate({ locationName: name, lat: r.lat, lon: r.lon });
    setResults(null);
    setLocQuery('');
  }

  return (
    <div className="settings-overlay" onClick={onClose}>
      <div className="settings-sheet" onClick={e => e.stopPropagation()}>
        <div className="settings-head">
          <span>Settings</span>
          <button className="settings-close" onClick={onClose} aria-label="Close">×</button>
        </div>

        <div className="settings-label">Theme</div>
        <div className="theme-grid">
          {THEMES.map(t => (
            <button
              key={t.id}
              className={`theme-card theme-card--${t.id}${theme === t.id ? ' active' : ''}`}
              onClick={() => onUpdate({ theme: t.id })}
            >
              <span className="theme-card-swatch" />
              <span className="theme-card-label">{t.label}</span>
              <span className="theme-card-hint">{t.hint}</span>
            </button>
          ))}
        </div>

        <div className="settings-label">Accent</div>
        <div className="accent-row">
          {ACCENTS.map(a => (
            <button
              key={a.id}
              className={`accent-swatch${accent === a.id ? ' active' : ''}`}
              style={{ background: a.color }}
              onClick={() => onUpdate({ accent: a.id })}
              aria-label={a.id}
            />
          ))}
        </div>

        <div className="settings-label" style={{ marginTop: 24 }}>Night mode</div>
        <label className="settings-toggle">
          <input
            type="checkbox"
            checked={!!settings.autoTheme}
            onChange={e => onUpdate({ autoTheme: e.target.checked })}
          />
          <span>Switch to dark theme at night automatically</span>
        </label>
        {settings.autoTheme && (
          <div className="settings-times">
            <label>Dark from
              <input type="time" value={settings.darkStart || '21:00'}
                     onChange={e => onUpdate({ darkStart: e.target.value })} />
            </label>
            <label>until
              <input type="time" value={settings.darkEnd || '07:00'}
                     onChange={e => onUpdate({ darkEnd: e.target.value })} />
            </label>
          </div>
        )}

        <div className="settings-label" style={{ marginTop: 24 }}>Weather location</div>
        {settings.locationName && (
          <div className="settings-current-loc">📍 {settings.locationName}</div>
        )}
        <form className="settings-loc-form" onSubmit={searchLocation}>
          <input
            className="input"
            placeholder="City or ZIP…"
            value={locQuery}
            onChange={e => setLocQuery(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={searching || !locQuery.trim()}>
            {searching ? '…' : 'Search'}
          </button>
        </form>
        {results && (
          results.length === 0
            ? <div className="settings-loc-empty">No matches.</div>
            : <div className="settings-loc-results">
                {results.map((r, i) => (
                  <button key={i} className="settings-loc-result" onClick={() => pickLocation(r)}>
                    {[r.name, r.admin1, r.country].filter(Boolean).join(', ')}
                  </button>
                ))}
              </div>
        )}
      </div>
    </div>
  );
}
