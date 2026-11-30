import { Router } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FILE = path.join(__dirname, '../../data/groceries.json');
const router = Router();

const VALID_CATEGORIES = [
  'Produce', 'Dairy', 'Meat & Fish', 'Pantry',
  'Frozen', 'Beverages', 'Personal Care', 'Other',
];

function read() {
  try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); }
  catch { return []; }
}
function write(data) { fs.writeFileSync(FILE, JSON.stringify(data, null, 2)); }

// GET /api/groceries
router.get('/', (req, res) => res.json(read()));

// POST /api/groceries  { name, category }
router.post('/', (req, res) => {
  const { name, category } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'name is required' });
  const item = {
    id: randomUUID(),
    name: name.trim(),
    category: VALID_CATEGORIES.includes(category) ? category : 'Other',
    checked: false,
    addedAt: new Date().toISOString(),
  };
  const items = read();
  items.push(item);
  write(items);
  res.status(201).json(item);
});

// PATCH /api/groceries/:id  — toggle checked (or update any field)
router.patch('/:id', (req, res) => {
  const items = read();
  const idx = items.findIndex((i) => i.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Not found' });
  items[idx] = { ...items[idx], ...req.body };
  write(items);
  res.json(items[idx]);
});

// DELETE /api/groceries/:id
router.delete('/:id', (req, res) => {
  write(read().filter((i) => i.id !== req.params.id));
  res.json({ ok: true });
});

export default router;
