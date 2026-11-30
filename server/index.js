import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __rootDir  = path.resolve(path.dirname(__filename), '..');
dotenv.config({ path: path.join(__rootDir, '.env') });

import express from 'express';
import cors from 'cors';
import fs from 'fs';
import calendarRouter  from './routes/calendar.js';
import groceriesRouter from './routes/groceries.js';
import choresRouter    from './routes/chores.js';
import settingsRouter  from './routes/settings.js';
import sendListRouter  from './routes/send-list.js';
import notifyRouter    from './routes/notify.js';
import tasksRouter     from './routes/tasks.js';
import systemRouter    from './routes/system.js';
import weatherRouter   from './routes/weather.js';

const __dirname = path.dirname(__filename);
const app       = express();
const PORT      = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// ── API routes ────────────────────────────────────────────────────────────────
app.use('/api/events',    calendarRouter);
app.use('/api/groceries', groceriesRouter);
app.use('/api/chores',    choresRouter);
app.use('/api/settings',  settingsRouter);
app.use('/api/send-list', sendListRouter);
app.use('/notify',        notifyRouter);
app.use('/api/tasks',     tasksRouter);
app.use('/api/system',    systemRouter);
app.use('/api/weather',   weatherRouter);

// ── /api/config — partner names for the phone PWA ────────────────────────────
// Reads saved settings (falls back to .env / defaults) so the phone reflects
// whatever names the user has set in the dashboard UI.
const settingsFile = path.join(__dirname, '../data/settings.json');
app.get('/api/config', (req, res) => {
  const defaults = {
    partnerA: process.env.PARTNER_A_NAME || 'Partner A',
    partnerB: process.env.PARTNER_B_NAME || 'Partner B',
  };
  try {
    const saved = JSON.parse(fs.readFileSync(settingsFile, 'utf8'));
    res.json({ ...defaults, ...saved });
  } catch {
    res.json(defaults);
  }
});

// ── /manifest.json — served dynamically so ?partner is in start_url ──────────
// Must be before express.static() so this handler wins.
app.get('/manifest.json', (req, res) => {
  const partner = req.query.partner === 'b' ? 'b' : 'a';
  const theme   = partner === 'b' ? '#E0634F' : '#4F46E5';
  res.json({
    name:             'Home Hub',
    short_name:       'Hub',
    description:      'Household dashboard notifications',
    start_url:        `/phone?partner=${partner}`,
    display:          'standalone',
    orientation:      'portrait',
    background_color: '#F7F4EE',
    theme_color:      theme,
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' }],
  });
});

// ── Phone PWA — served with NOTIFY_TOKEN injected; never a raw static file ───
const phoneTmpl = path.join(__dirname, 'phone.html');
app.get('/phone', (req, res) => {
  try {
    const html = fs.readFileSync(phoneTmpl, 'utf8')
      .replace('__NOTIFY_TOKEN__', process.env.NOTIFY_TOKEN || '');
    res.setHeader('Content-Type', 'text/html');
    res.send(html);
  } catch {
    res.status(503).send('<p>Phone PWA unavailable.</p>');
  }
});

// ── Static client build ───────────────────────────────────────────────────────
const clientDist = path.join(__dirname, '../client/dist');
app.use(express.static(clientDist));
app.get('*', (req, res) => {
  res.sendFile(path.join(clientDist, 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Home Hub running at http://localhost:${PORT}`);
  if (!process.env.GOOGLE_REFRESH_TOKEN) {
    console.log('  ⚠  Google not connected — run: node scripts/get-token.js');
  }
  if (!process.env.NOTIFY_TOKEN) {
    console.log('  ⚠  NOTIFY_TOKEN not set — phone PWA is open to anyone on the LAN');
  }
});
