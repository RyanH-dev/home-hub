import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.join(__dirname, '../../data/chores.json');
const router = Router();

function read() {
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); }
  catch { return []; }
}
function write(data) { fs.writeFileSync(FILE, JSON.stringify(data, null, 2)); }

// Chore due dates are plain calendar days (YYYY-MM-DD, no time/zone) so they
// line up with the calendar grid. Anything else — including '' to clear — → null.
function cleanDue(v) {
  return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

// GET /api/chores
router.get('/', (req, res) => res.json(read()));

// POST /api/chores  { name, assignee, due? }
router.post('/', (req, res) => {
  const { name, assignee, due } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'name is required' });
  const item = {
    id: randomUUID(),
    name: name.trim(),
    assignee: assignee === 'B' ? 'B' : 'A',
    due: cleanDue(due),
    done: false,
    createdAt: new Date().toISOString(),
  };
  const items = read();
  items.push(item);
  write(items);
  res.status(201).json(item);
});

// PATCH /api/chores/:id  — toggle done, reassign, or set/clear due date
router.patch('/:id', (req, res) => {
  const items = read();
  const idx = items.findIndex((i) => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  const patch = { ...req.body };
  if ('due' in patch) patch.due = cleanDue(patch.due);
  items[idx] = { ...items[idx], ...patch };
  write(items);
  res.json(items[idx]);
});

// DELETE /api/chores/:id
router.delete('/:id', (req, res) => {
  write(read().filter((i) => i.id !== req.params.id));
  res.json({ ok: true });
});

export default router;
