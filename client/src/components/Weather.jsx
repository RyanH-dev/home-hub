import { useState, useEffect, useCallback } from 'react';

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// WMO weather code → [label, emoji]
function wx(code, isDay = true) {
  const m = {
    0:  ['Clear',            isDay ? '☀️' : '🌙'],
    1:  ['Mostly clear',     isDay ? '🌤️' : '🌙'],
    2:  ['Partly cloudy',    '⛅'],
    3:  ['Overcast',         '☁️'],
    45: ['Fog',              '🌫️'], 48: ['Fog', '🌫️'],
    51: ['Drizzle',          '🌦️'], 53: ['Drizzle', '🌦️'], 55: ['Drizzle', '🌦️'],
    56: ['Freezing drizzle', '🌧️'], 57: ['Freezing drizzle', '🌧️'],
    61: ['Rain',             '🌧️'], 63: ['Rain', '🌧️'], 65: ['Heavy rain', '🌧️'],
    66: ['Freezing rain',    '🌧️'], 67: ['Freezing rain', '🌧️'],
    71: ['Snow',             '🌨️'], 73: ['Snow', '🌨️'], 75: ['Heavy snow', '❄️'], 77: ['Snow', '🌨️'],
    80: ['Showers',          '🌦️'], 81: ['Showers', '🌦️'], 82: ['Heavy showers', '🌧️'],
    85: ['Snow showers',     '🌨️'], 86: ['Snow showers', '🌨️'],
    95: ['Thunderstorm',     '⛈️'], 96: ['Thunderstorm', '⛈️'], 99: ['Thunderstorm', '⛈️'],
  };
  return m[code] || ['—', '🌡️'];
}

export default function Weather({ compact = false }) {
  const [data, setData]   = useState(null);
  const [state, setState] = useState('loading'); // loading | ok | none | error

  const load = useCallback(async () => {
    try {
      const d = await fetch('/api/weather').then(r => r.json());
      if (d.error === 'NO_LOCATION') return setState('none');
      if (d.error) return setState('error');
      setData(d);
      setState('ok');
    } catch { setState('error'); }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 10 * 60 * 1000);
    return () => clearInterval(t);
  }, [load]);

  if (state !== 'ok' || !data) {
    if (compact) return null;
    if (state === 'none')    return <div className="wx-card wx-empty">Set your location in Settings ⚙ to see weather.</div>;
    if (state === 'loading') return <div className="wx-card wx-empty">Loading weather…</div>;
    return null;
  }

  const [label, icon] = wx(data.current.code, data.current.isDay);

  if (compact) {
    return (
      <div className="wx-chip" title={label}>
        <span className="wx-chip-icon">{icon}</span>
        <span className="wx-chip-temp">{data.current.temp}°</span>
      </div>
    );
  }

  return (
    <div className="wx-card">
      <div className="wx-now">
        <div className="wx-now-icon">{icon}</div>
        <div className="wx-now-main">
          <div className="wx-now-temp">{data.current.temp}°</div>
          <div className="wx-now-label">
            {label}
            {data.current.feels !== data.current.temp ? ` · Feels ${data.current.feels}°` : ''}
          </div>
        </div>
      </div>
      <div className="wx-days">
        {data.daily.map((d, i) => {
          const [, di] = wx(d.code);
          const dt = new Date(d.date + 'T12:00:00');
          return (
            <div key={d.date} className="wx-day">
              <div className="wx-day-dow">{i === 0 ? 'Today' : DOW[dt.getDay()]}</div>
              <div className="wx-day-icon">{di}</div>
              <div className="wx-day-temps"><span className="wx-hi">{d.hi}°</span> <span className="wx-lo">{d.lo}°</span></div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
