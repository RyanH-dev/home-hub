import { Router } from 'express';
import { fetchAllEvents, listCalendars, createEvent } from '../auth.js';

const router = Router();

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

// POST /api/events — create a calendar event on the primary calendar.
// Body: { title, date: "YYYY-MM-DD", time?: "HH:MM" }
router.post('/', async (req, res) => {
  if (!process.env.GOOGLE_REFRESH_TOKEN) {
    return res.status(400).json({ ok: false, error: 'NOT_CONNECTED' });
  }
  const title = String(req.body?.title || '').trim();
  const date  = String(req.body?.date  || '').trim();
  const time  = req.body?.time ? String(req.body.time).trim() : '';
  if (!title)              return res.status(400).json({ ok: false, error: 'title required' });
  if (!DATE_RE.test(date)) return res.status(400).json({ ok: false, error: 'valid date required' });
  if (time && !TIME_RE.test(time)) return res.status(400).json({ ok: false, error: 'invalid time' });
  try {
    const ev = await createEvent({ title, date, time });
    res.status(201).json({ ok: true, id: ev.id });
  } catch (err) {
    const msg = err.message || '';
    if (err.code === 403 || /insufficient|scope/i.test(msg)) {
      return res.status(403).json({ ok: false, error: 'CALENDAR_WRITE_SCOPE_MISSING' });
    }
    res.status(500).json({ ok: false, error: msg });
  }
});

// GET /api/events
router.get('/', async (req, res) => {
  if (!process.env.GOOGLE_REFRESH_TOKEN) {
    return res.json({
      events: [],
      error: 'GOOGLE_REFRESH_TOKEN not set — run: node scripts/get-token.js',
    });
  }
  try {
    const events = await fetchAllEvents(90);
    res.json({ events });
  } catch (err) {
    res.status(500).json({ events: [], error: err.message });
  }
});

// GET /api/events/calendars
// Returns all calendars the account has access to, with id, name, and color.
// Visit this in a browser to discover IDs for the CALENDAR_IDS .env variable.
router.get('/calendars', async (req, res) => {
  if (!process.env.GOOGLE_REFRESH_TOKEN) {
    return res.json({ calendars: [], error: 'GOOGLE_REFRESH_TOKEN not set' });
  }
  try {
    const calendars = await listCalendars();
    res.json({ calendars });
  } catch (err) {
    res.status(500).json({ calendars: [], error: err.message });
  }
});

export default router;
