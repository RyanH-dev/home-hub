import { useEffect } from 'react';

// Click-and-drag anywhere to scroll the given element vertically.
//
// The kiosk is driven with a mouse, where the only way to scroll a long page
// is to aim at the 4px-wide scrollbar — fiddly on a 7" screen. This lets you
// grab anywhere in the content and drag. Touch is left alone so the native
// flick-scroll (and the horizontal SwipeRow gesture) keep working untouched.
export default function useDragScroll(ref) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    const THRESHOLD = 6; // px of movement before a press becomes a drag
    let startY = 0, startScroll = 0, pointerId = null;
    let active = false, dragging = false;

    function onPointerDown(e) {
      // Mouse/pen only; touch uses native scrolling.
      if (e.pointerType === 'touch') return;
      if (e.button !== 0) return;
      // Don't hijack drags that start on a control the user means to operate.
      if (e.target.closest('input, textarea, select, button, a, [data-no-dragscroll]')) return;
      active = true;
      dragging = false;
      startY = e.clientY;
      startScroll = el.scrollTop;
      pointerId = e.pointerId;
    }

    function onPointerMove(e) {
      if (!active) return;
      const dy = e.clientY - startY;
      if (!dragging) {
        if (Math.abs(dy) < THRESHOLD) return;
        dragging = true;
        el.setPointerCapture?.(pointerId);
        el.classList.add('drag-scrolling');
      }
      el.scrollTop = startScroll - dy;
      e.preventDefault();
    }

    function endDrag() {
      if (!active) return;
      active = false;
      if (dragging) {
        el.releasePointerCapture?.(pointerId);
        el.classList.remove('drag-scrolling');
        // Swallow the click that the browser fires after the drag so we don't
        // accidentally toggle a checkbox or open something at the drop point.
        const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
        el.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => el.removeEventListener('click', swallow, { capture: true }), 0);
      }
      dragging = false;
    }

    el.addEventListener('pointerdown', onPointerDown);
    el.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);
    return () => {
      el.removeEventListener('pointerdown', onPointerDown);
      el.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', endDrag);
      window.removeEventListener('pointercancel', endDrag);
    };
  }, [ref]);
}
