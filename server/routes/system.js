import { Router } from 'express';
import { exec } from 'child_process';

const router = Router();

// POST /api/system/exit-kiosk — close the kiosk browser, returning to the
// desktop. Convenience for the wall display (no keyboard); local use only.
// Tries the common Chromium process names; ignores "no process" errors.
router.post('/exit-kiosk', (req, res) => {
  exec('pkill -f chromium-browser || pkill -f chromium || pkill -f chrome', () => {});
  res.json({ ok: true });
});

export default router;
