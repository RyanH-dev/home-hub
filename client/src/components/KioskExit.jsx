import { useRef, useState } from 'react';

// Invisible top-left corner hot-spot. Long-press (~1.5s) reveals an exit
// confirmation; confirming closes the kiosk browser via the server. There is
// no visible control, so day-to-day taps never trigger it.
const HOLD_MS = 1500;

export default function KioskExit() {
  const [confirm, setConfirm] = useState(false);
  const timer = useRef(null);

  function start() {
    timer.current = setTimeout(() => setConfirm(true), HOLD_MS);
  }
  function cancel() {
    clearTimeout(timer.current);
  }

  async function exit() {
    setConfirm(false);
    try { await fetch('/api/system/exit-kiosk', { method: 'POST' }); } catch {}
  }

  return (
    <>
      <div
        className="kiosk-corner"
        onPointerDown={start}
        onPointerUp={cancel}
        onPointerLeave={cancel}
        onPointerCancel={cancel}
      />
      {confirm && (
        <div className="kiosk-exit-overlay" onClick={() => setConfirm(false)}>
          <div className="kiosk-exit-dialog" onClick={e => e.stopPropagation()}>
            <div className="kiosk-exit-title">Exit kiosk?</div>
            <div className="kiosk-exit-msg">This closes the display browser and returns to the desktop.</div>
            <div className="kiosk-exit-actions">
              <button className="btn btn-ghost" onClick={() => setConfirm(false)}>Cancel</button>
              <button className="btn btn-danger" onClick={exit}>Exit</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
