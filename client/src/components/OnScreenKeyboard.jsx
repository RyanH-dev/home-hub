import { useState, useEffect, useRef } from 'react';

// In-app touch keyboard. Independent of the OS/compositor: it watches focus on
// the hub's own text fields and types into the focused element by driving the
// native value setter + dispatching an input event (so React's onChange fires).

const LETTER_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
  ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l'],
  ['shift', 'z', 'x', 'c', 'v', 'b', 'n', 'm', 'back'],
];

const SYMBOL_ROWS = [
  ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
  ['-', '_', '/', ':', ';', '(', ')', '&', '@'],
  ['.', ',', '?', '!', "'", '"', '+', '#', '='],
  ['%', '*', '<', '>', '[', ']', '$', '~', 'back'],
];

// Which inputs deserve the keyboard (text-like only — not checkboxes, times…)
const TEXT_TYPES = ['text', 'search', 'email', 'url', 'tel', 'password', ''];
function isTextField(el) {
  if (!el) return false;
  if (el.tagName === 'TEXTAREA') return true;
  if (el.tagName !== 'INPUT') return false;
  return TEXT_TYPES.includes((el.getAttribute('type') || '').toLowerCase());
}

function setNativeValue(el, value) {
  const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function replaceSelection(el, text) {
  const start = el.selectionStart ?? el.value.length;
  const end   = el.selectionEnd ?? el.value.length;
  setNativeValue(el, el.value.slice(0, start) + text + el.value.slice(end));
  const pos = start + text.length;
  try { el.setSelectionRange(pos, pos); } catch {}
}

function backspace(el) {
  const start = el.selectionStart ?? el.value.length;
  const end   = el.selectionEnd ?? el.value.length;
  if (start !== end) {
    setNativeValue(el, el.value.slice(0, start) + el.value.slice(end));
    try { el.setSelectionRange(start, start); } catch {}
  } else if (start > 0) {
    setNativeValue(el, el.value.slice(0, start - 1) + el.value.slice(end));
    try { el.setSelectionRange(start - 1, start - 1); } catch {}
  }
}

export default function OnScreenKeyboard() {
  const [visible, setVisible] = useState(false);
  const [shift,   setShift]   = useState(false);
  const [mode,    setMode]    = useState('letters'); // 'letters' | 'symbols'
  const targetRef = useRef(null);
  const hideTimer = useRef(null);

  useEffect(() => {
    function onFocusIn(e) {
      if (isTextField(e.target)) {
        clearTimeout(hideTimer.current);
        targetRef.current = e.target;
        setVisible(true);
        setTimeout(() => e.target.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50);
      }
    }
    function onFocusOut() {
      hideTimer.current = setTimeout(() => { setVisible(false); targetRef.current = null; }, 120);
    }
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);
    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
    };
  }, []);

  if (!visible) return null;

  function press(key) {
    const el = targetRef.current;
    if (key === 'mode')  { setMode(m => (m === 'letters' ? 'symbols' : 'letters')); return; }
    if (!el) return;
    if (key === 'shift') { setShift(s => !s); return; }
    if (key === 'back')  { backspace(el); return; }
    if (key === 'space') { replaceSelection(el, ' '); return; }
    if (key === 'done')  { el.blur(); setVisible(false); targetRef.current = null; return; }
    replaceSelection(el, shift && mode === 'letters' ? key.toUpperCase() : key);
    if (shift) setShift(false); // one-shot shift
  }

  // preventDefault on pointer-down keeps the text field focused (the button
  // never steals focus), and fires the action immediately for touch.
  const keyProps = (key) => ({ onPointerDown: (e) => { e.preventDefault(); press(key); } });

  const rows = mode === 'letters' ? LETTER_ROWS : SYMBOL_ROWS;

  return (
    <div className="osk" onPointerDown={(e) => e.preventDefault()}>
      {rows.map((row, ri) => (
        <div className="osk-row" key={ri}>
          {row.map(key => {
            if (key === 'shift') return (
              <button key="shift" className={`osk-key osk-wide${shift ? ' active' : ''}`} {...keyProps('shift')}>⇧</button>
            );
            if (key === 'back') return (
              <button key="back" className="osk-key osk-wide" {...keyProps('back')}>⌫</button>
            );
            return (
              <button key={key} className="osk-key" {...keyProps(key)}>
                {shift && mode === 'letters' ? key.toUpperCase() : key}
              </button>
            );
          })}
        </div>
      ))}
      <div className="osk-row">
        <button className="osk-key osk-wide" {...keyProps('mode')}>{mode === 'letters' ? '&#' : 'ABC'}</button>
        <button className="osk-key osk-space" {...keyProps('space')}>space</button>
        <button className="osk-key osk-done" {...keyProps('done')}>Done</button>
      </div>
    </div>
  );
}
