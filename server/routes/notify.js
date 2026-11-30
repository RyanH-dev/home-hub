import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname   = path.dirname(fileURLToPath(import.meta.url));
const NOTIF_FILE  = path.join(__dirname, '../../data/notifications.json');
const MAX_HISTORY = 200;

const router = Router();

// One Set per partner — clients only receive their own partner's messages.
const clientsA = new Set();
const clientsB = new Set();

function partnerSet(p) { return p === 'b' ? clientsB : clientsA; }

// ── Helpers ───────────────────────────────────────────────────────────────────

function readHistory() {
  try { return JSON.parse(fs.readFileSync(NOTIF_FILE, 'utf8')); }
  catch { return []; }
}

function appendHistory(entry) {
  const history = readHistory();
  history.push(entry);
  fs.writeFileSync(NOTIF_FILE, JSON.stringify(history.slice(-MAX_HISTORY), null, 2));
}

function checkToken(req, res) {
  const tok = process.env.NOTIFY_TOKEN;
  if (!tok) return true; // no token → open (dev mode)
  if (req.query.token !== tok) {
    res.status(401).json({ error: 'Unauthorized' });
    return false;
  }
  return true;
}

// ── GET /notify/stream?token=…&partner=a|b ───────────────────────────────────

router.get('/stream', (req, res) => {
  if (!checkToken(req, res)) return;

  const partner = req.query.partner === 'b' ? 'b' : 'a';
  const clients = partnerSet(partner);

  res.setHeader('Content-Type',      'text/event-stream');
  res.setHeader('Cache-Control',     'no-cache');
  res.setHeader('Connection',        'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();

  // Send filtered history as the first message so the phone populates instantly
  const history = readHistory().filter(e => e.partner === partner).slice(-50);
  res.write(`data: ${JSON.stringify({ type: 'history', items: history })}\n\n`);

  clients.add(res);

  const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 25_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(res);
  });
});

// ── POST /notify/send ─────────────────────────────────────────────────────────
// Called by the dashboard SwipeRow. No token needed — local action.
// Body: { text, type?, icon?, partner }   partner = "a" | "b"

router.post('/send', (req, res) => {
  const { text, type = 'note', icon, partner } = req.body ?? {};
  if (!text) return res.status(400).json({ error: 'text required' });

  const dest = partner === 'b' ? 'b' : 'a';

  const entry = {
    id:      Date.now().toString(),
    text,
    type,
    icon:    icon ?? null,
    partner: dest,
    ts:      new Date().toISOString(),
  };

  appendHistory(entry);

  const payload = `data: ${JSON.stringify({ type: 'notification', ...entry })}\n\n`;
  for (const client of partnerSet(dest)) client.write(payload);

  res.json({ ok: true, partner: dest, clients: partnerSet(dest).size });
});

// ── GET /notify/history?partner=a|b ──────────────────────────────────────────

router.get('/history', (req, res) => {
  const partner = req.query.partner === 'b' ? 'b' : 'a';
  const items   = readHistory().filter(e => e.partner === partner).slice(-50);
  res.json(items);
});

export default router;
