// STARFALL — Deep Survey: keyboard + mouse input.
// Keys are read every frame; land/takeoff are edge-triggered (true once per
// press). Clicking a planet sets it as the nav target (main.js does the
// screen-to-world hit test from the click position exposed here).

export const ACTION_CONFIRM = 1 << 0;
export const ACTION_PAUSE = 1 << 1;
export const ACTION_MUTE = 1 << 2;
export const ACTION_RESTART = 1 << 3;
export const ACTION_LOG = 1 << 4;

const TURN_KEYS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };

export function createInput(canvas) {
  const keys = new Set();
  let actions = 0;
  let landPressed = false;
  let takeoffPressed = false;
  let click = null; // {x, y} in canvas pixels, consumed by main.js

  function onKeyDown(e) {
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'Enter' || e.code === 'Space') actions |= ACTION_CONFIRM;
    if (e.code === 'KeyP' || e.code === 'Escape') actions |= ACTION_PAUSE;
    if (e.code === 'KeyM') actions |= ACTION_MUTE;
    if (e.code === 'KeyR') actions |= ACTION_RESTART;
    if (e.code === 'KeyL') actions |= ACTION_LOG;
    if (e.code === 'KeyE') { landPressed = true; takeoffPressed = true; }
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  }
  function onKeyUp(e) { keys.delete(e.code); }
  function onClick(e) {
    const rect = canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * canvas.width;
    const y = ((e.clientY - rect.top) / rect.height) * canvas.height;
    click = { x, y };
    actions |= ACTION_CONFIRM;
  }
  function onBlur() { keys.clear(); }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('click', onClick);

  return {
    /** -1 (left), 0, or 1 (right) — steering in space, driving on a surface. */
    direction() {
      let d = 0;
      for (const code of keys) if (TURN_KEYS[code]) d += TURN_KEYS[code];
      return d < 0 ? -1 : d > 0 ? 1 : 0;
    },
    thrust() {
      return keys.has('ArrowUp') || keys.has('KeyW') || keys.has('Space');
    },
    brake() {
      return keys.has('ArrowDown') || keys.has('KeyS');
    },
    takeActions() {
      const a = actions;
      actions = 0;
      return a;
    },
    /** True once per E press, while in space mode. */
    takeLand() {
      const v = landPressed;
      landPressed = false;
      return v;
    },
    /** True once per E press, while on a surface. */
    takeTakeoff() {
      const v = takeoffPressed;
      takeoffPressed = false;
      return v;
    },
    /** Latest click in canvas pixels, or null; consumed on read. */
    takeClick() {
      const c = click;
      click = null;
      return c;
    },
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('click', onClick);
    },
  };
}
