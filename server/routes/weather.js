import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SETTINGS = path.join(__dirname, '../../data/settings.json');
const router = Router();

// Resolve the configured location: settings.json lat/lon first, then .env.
function location() {
  try {
    const s = JSON.parse(fs.readFileSync(SETTINGS, 'utf8'));
    if (typeof s.lat === 'number' && typeof s.lon === 'number') {
      return { lat: s.lat, lon: s.lon, name: s.locationName || '' };
    }
  } catch {}
  const lat = parseFloat(process.env.WEATHER_LAT);
  const lon = parseFloat(process.env.WEATHER_LON);
  if (!isNaN(lat) && !isNaN(lon)) {
    return { lat, lon, name: process.env.WEATHER_LOCATION || '' };
  }
  return null;
}

let cache = { key: '', at: 0, data: null };
const TTL = 10 * 60 * 1000;

// GET /api/weather — current conditions + 3-day forecast (Open-Meteo, no key)
router.get('/', async (req, res) => {
  const loc = location();
  if (!loc) return res.json({ error: 'NO_LOCATION' });

  const key = `${loc.lat},${loc.lon}`;
  if (cache.key === key && Date.now() - cache.at < TTL) return res.json(cache.data);

  try {
    const url = 'https://api.open-meteo.com/v1/forecast'
      + `?latitude=${loc.lat}&longitude=${loc.lon}`
      + '&current=temperature_2m,weather_code,is_day,apparent_temperature'
      + '&daily=weather_code,temperature_2m_max,temperature_2m_min'
      + '&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=3';
    const r = await fetch(url);
    const d = await r.json();
    if (!d.current) throw new Error('weather provider returned no data');

    const out = {
      locationName: loc.name,
      current: {
        temp:  Math.round(d.current.temperature_2m),
        feels: Math.round(d.current.apparent_temperature),
        code:  d.current.weather_code,
        isDay: !!d.current.is_day,
      },
      daily: (d.daily?.time || []).map((t, i) => ({
        date: t,
        code: d.daily.weather_code[i],
        hi:   Math.round(d.daily.temperature_2m_max[i]),
        lo:   Math.round(d.daily.temperature_2m_min[i]),
      })),
    };
    cache = { key, at: Date.now(), data: out };
    res.json(out);
  } catch (err) {
    res.json({ error: err.message });
  }
});

// GET /api/weather/geocode?q=London — resolve a place name to lat/lon
router.get('/geocode', async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json({ results: [] });
  try {
    const r = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=en&format=json`
    );
    const d = await r.json();
    res.json({
      results: (d.results || []).map(x => ({
        name:    x.name,
        admin1:  x.admin1 || '',
        country: x.country_code || '',
        lat:     x.latitude,
        lon:     x.longitude,
      })),
    });
  } catch (err) {
    res.json({ results: [], error: err.message });
  }
});

export default router;
