import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.join(__dirname, '../../data/settings.json');
const router = Router();

const DEFAULTS = {
  partnerA: 'Partner A',
  partnerB: 'Partner B',
  theme:    'light',
  accent:   'indigo',
  // Weather location (resolved via geocoding in the Settings UI)
  locationName: '',
  lat: null,
  lon: null,
  // Auto dark theme at night
  autoTheme: false,
  darkStart: '21:00',
  darkEnd:   '07:00',
};

const THEMES  = ['light', 'dark', 'contrast'];
const ACCENTS = ['indigo', 'teal', 'coral', 'green'];
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function read() {
  try { return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; }
  catch { return { ...DEFAULTS }; }
}
function write(data) { fs.writeFileSync(FILE, JSON.stringify(data, null, 2)); }

router.get('/', (req, res) => res.json(read()));

router.put('/', (req, res) => {
  const current = read();
  const b = req.body ?? {};
  const updated = { ...current };

  if (b.partnerA !== undefined) updated.partnerA = String(b.partnerA).trim() || 'Partner A';
  if (b.partnerB !== undefined) updated.partnerB = String(b.partnerB).trim() || 'Partner B';
  if (THEMES.includes(b.theme))   updated.theme  = b.theme;
  if (ACCENTS.includes(b.accent)) updated.accent = b.accent;
  if (b.locationName !== undefined) updated.locationName = String(b.locationName).slice(0, 80);
  if (typeof b.lat === 'number' || b.lat === null) updated.lat = b.lat;
  if (typeof b.lon === 'number' || b.lon === null) updated.lon = b.lon;
  if (typeof b.autoTheme === 'boolean') updated.autoTheme = b.autoTheme;
  if (TIME_RE.test(b.darkStart)) updated.darkStart = b.darkStart;
  if (TIME_RE.test(b.darkEnd))   updated.darkEnd   = b.darkEnd;

  write(updated);
  res.json(updated);
});

export default router;
