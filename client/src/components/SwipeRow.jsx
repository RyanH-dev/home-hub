import { useRef, useState, useEffect } from 'react';

const SWIPE_THRESHOLD = 100; // px — must travel this far
const SWIPE_MAX_MS    = 500; // ms — must complete within this window

export default function SwipeRow({ text, type = 'note', onSent, children }) {
  const rowRef       = useRef(null);
  const latestText   = useRef(text);
  const latestType   = useRef(type);
  const latestOnSent = useRef(onSent);
  const [dx,    setDx]    = useState(0);
  // idle | dragging | flying-right | flying-left
  const [phase, setPhase] = useState('idle');

  useEffect(() => { latestText.current   = text;   }, [text]);
  useEffect(() => { latestType.current   = type;   }, [type]);
  useEffect(() => { latestOnSent.current = onSent; }, [onSent]);

  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;

    let startPoint = null; // { x, y, t }

    function onTouchStart(e) {
      const t = e.touches[0];
      startPoint = { x: t.clientX, y: t.clientY, t: Date.now() };
      setPhase('idle');
      setDx(0);
    }

    function onTouchMove(e) {
      if (!startPoint) return;
      const deltaX = e.touches[0].clientX - startPoint.x;
      const absDx  = Math.abs(deltaX);
      const deltaY = Math.abs(e.touches[0].clientY - startPoint.y);

      // Cancel if vertical intent is dominant
      if (deltaY > 40 && deltaY > absDx) {
        startPoint = null;
        setDx(0);
        setPhase('idle');
        return;
      }

      // Capture once clearly horizontal (either direction)
      if (absDx > 10 && absDx > deltaY * 2) {
        e.preventDefault();
        setDx(deltaX);
        setPhase('dragging');
      }
    }

    function onTouchEnd(e) {
      if (!startPoint) return;
      const endX      = e.changedTouches[0]?.clientX ?? startPoint.x;
      const deltaX    = endX - startPoint.x;
      const elapsed   = Date.now() - startPoint.t;
      startPoint = null;

      if (elapsed <= SWIPE_MAX_MS) {
        if (deltaX >= SWIPE_THRESHOLD) {
          // ── Right swipe → Partner A ──────────────────────────────────────
          setPhase('flying-right');
          fetch('/notify/send', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ text: latestText.current, type: latestType.current, partner: 'a' }),
          }).catch(() => {});
          latestOnSent.current?.('a');
          setTimeout(() => { setPhase('idle'); setDx(0); }, 480);

        } else if (deltaX <= -SWIPE_THRESHOLD) {
          // ── Left swipe → Partner B ───────────────────────────────────────
          setPhase('flying-left');
          fetch('/notify/send', {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body:    JSON.stringify({ text: latestText.current, type: latestType.current, partner: 'b' }),
          }).catch(() => {});
          latestOnSent.current?.('b');
          setTimeout(() => { setPhase('idle'); setDx(0); }, 480);

        } else {
          setDx(0);
          setPhase('idle');
        }
      } else {
        setDx(0);
        setPhase('idle');
      }
    }

    el.addEventListener('touchstart', onTouchStart, { passive: true  });
    el.addEventListener('touchmove',  onTouchMove,  { passive: false });
    el.addEventListener('touchend',   onTouchEnd,   { passive: true  });
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove',  onTouchMove);
      el.removeEventListener('touchend',   onTouchEnd);
    };
  }, []);

  let style;
  if (phase === 'flying-right') {
    style = {
      transform:  'translateX(110vw) rotate(12deg)',
      opacity:    0,
      transition: 'transform 0.3s ease-out, opacity 0.22s ease',
      willChange: 'transform',
    };
  } else if (phase === 'flying-left') {
    style = {
      transform:  'translateX(-110vw) rotate(-12deg)',
      opacity:    0,
      transition: 'transform 0.3s ease-out, opacity 0.22s ease',
      willChange: 'transform',
    };
  } else if (phase === 'dragging' && dx !== 0) {
    // Rotation follows direction: positive dx → clockwise, negative → counterclockwise
    const rotation = Math.sign(dx) * Math.min(Math.abs(dx) * 0.06, 10);
    style = {
      transform:  `translateX(${dx}px) rotate(${rotation}deg)`,
      transition: 'none',
      willChange: 'transform',
    };
  } else {
    style = {
      transform:  'translateX(0) rotate(0deg)',
      transition: 'transform 0.28s ease-out',
      willChange: 'transform',
    };
  }

  return (
    <div ref={rowRef} className="swipe-row" style={style}>
      {children}
    </div>
  );
}
