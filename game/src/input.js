// Keyboard and pointer input. Action names mask raw key codes so gameplay code never sees them.
// confirm / restart / mute are edge-triggered: consume() returns true once per press within a short window.

const EDGE_TRIGGER_WINDOW_MS = 280;

const KEY_ACTIONS = {
  KeyW: ['thrust'],
  ArrowUp: ['thrust'],
  KeyA: ['left'],
  ArrowLeft: ['left'],
  KeyD: ['right'],
  ArrowRight: ['right'],
  KeyS: ['brake'],
  ArrowDown: ['brake'],
  KeyE: ['scan'],
  Space: ['scan', 'confirm'],
  Enter: ['confirm'],
  KeyR: ['restart'],
  KeyM: ['mute']
};

const ACTION_KEYS = {};
for (const code of Object.keys(KEY_ACTIONS)) {
  for (const action of KEY_ACTIONS[code]) {
    if (!ACTION_KEYS[action]) ACTION_KEYS[action] = [];
    ACTION_KEYS[action].push(code);
  }
}

export function createInput(canvas) {
  const keys = new Set();
  const armed = new Map();
  const mouse = { x: 0, y: 0, down: false };
  let clicked = false;

  function arm(action) {
    armed.set(action, Date.now());
  }

  function setPointer(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  }

  function isDown(action) {
    const codes = ACTION_KEYS[action];
    if (!codes) return false;
    for (const code of codes) {
      if (keys.has(code)) return true;
    }
    return false;
  }

  function consume(action) {
    const at = armed.get(action);
    if (at === undefined) return false;
    armed.delete(action);
    return Date.now() - at <= EDGE_TRIGGER_WINDOW_MS;
  }

  function consumeClick() {
    const was = clicked;
    clicked = false;
    return was;
  }

  function onKeyDown(event) {
    const actions = KEY_ACTIONS[event.code];
    if (!actions) return;
    event.preventDefault();
    keys.add(event.code);
    if (event.repeat) return;
    for (const action of actions) arm(action);
  }

  function onKeyUp(event) {
    if (KEY_ACTIONS[event.code]) {
      event.preventDefault();
      keys.delete(event.code);
    }
  }

  function onPointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return;
    setPointer(event);
    mouse.down = true;
    clicked = true;
    arm('confirm');
    arm('restart');
    if (canvas.setPointerCapture && event.pointerId !== undefined) {
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        /* capture is a nicety */
      }
    }
    event.preventDefault();
  }

  function onPointerMove(event) {
    setPointer(event);
  }

  function onPointerUp(event) {
    if (event.button !== undefined && event.button !== 0) return;
    mouse.down = false;
  }

  function onBlur() {
    keys.clear();
    armed.clear();
    mouse.down = false;
  }

  function onContextMenu(event) {
    event.preventDefault();
  }

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp, { passive: false });
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointerDown, { passive: false });
  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerup', onPointerUp, { passive: true });
  window.addEventListener('pointercancel', onPointerUp, { passive: true });
  canvas.addEventListener('contextmenu', onContextMenu);

  return {
    mouse,
    keys,
    isDown,
    consume,
    consumeClick,
    dispose() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('contextmenu', onContextMenu);
      keys.clear();
      armed.clear();
    }
  };
}
