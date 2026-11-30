import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GROCERY_FILE = path.join(__dirname, '../../data/groceries.json');
const router = Router();

function readGroceries() {
  try { return JSON.parse(fs.readFileSync(GROCERY_FILE, 'utf8')); }
  catch { return []; }
}

// POST /api/send-list
// Formats the unchecked grocery list and sends via SMS (Twilio) when configured.
// TODO: To enable SMS — run `npm install twilio` and add to .env:
//   TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM, TWILIO_TO
// Without Twilio the formatted list is returned for the client to display as a QR code.
router.post('/', async (req, res) => {
  const unchecked = readGroceries().filter((i) => !i.checked);

  const grouped = unchecked.reduce((acc, item) => {
    const cat = item.category || 'Other';
    (acc[cat] ??= []).push(item.name);
    return acc;
  }, {});

  const body = Object.entries(grouped)
    .map(([cat, names]) => `${cat}:\n${names.map((n) => `  • ${n}`).join('\n')}`)
    .join('\n\n');

  const message = unchecked.length > 0 ? `Grocery List\n\n${body}` : 'Your grocery list is empty.';

  if (process.env.TWILIO_SID && process.env.TWILIO_TOKEN) {
    try {
      const { default: twilio } = await import('twilio');
      const client = twilio(process.env.TWILIO_SID, process.env.TWILIO_TOKEN);
      await client.messages.create({
        body: message,
        from: process.env.TWILIO_FROM,
        to: process.env.TWILIO_TO,
      });
      return res.json({ ok: true, smsSent: true, message });
    } catch (err) {
      return res.status(500).json({ ok: false, smsSent: false, error: err.message });
    }
  }

  // Twilio not configured — return text for QR-code fallback in the client
  res.json({ ok: true, smsSent: false, message });
});

export default router;
