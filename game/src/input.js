// FARLIGHT SURVEY — keyboard and mouse input.
// One object owns every key the game listens to, so the state machine
// never touches DOM events directly. Held keys answer isDown();
// edge-triggered actions (confirm / restart / mute) answer consume(),
// which fires once per press no matter how long the key is held.
// Holding the mouse button means "steer toward the pointer and thrust".

const KEYMAP = {
  thrust: ['KeyW', 'ArrowUp'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  brake: ['KeyS', 'ArrowDown'],
  scan: ['KeyE', 'Space'],
  confirm: ['Enter', 'NumpadEnter'],
  restart: ['KeyR'],
  mute: ['KeyM']
};

// Keys whose default browser behaviour would scroll the page or worse.
const SWALLOW = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

export function createInput(canvas) {
  const held = new Set();
  const edges = new Set();
  const mouse = { x: 0, y: 0, down: false };

  function onDown(e) {
    if (SWALLOW.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    for (const [action, codes] of Object.entries(KEYMAP)) {
      if (codes.includes(e.code)) edges.add(action);
    }
  }

  function onUp(e) {
    held.delete(e.code);
  }

  function onBlur() {
    held.clear();
    mouse.down = false;
  }

  function trackMouse(e) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
  }

  window.addEventListener('keydown', onDown);
  window.addEventListener('keyup', onUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('mousemove', trackMouse);
  canvas.addEventListener('mousedown', (e) => {
    trackMouse(e);
    mouse.down = true;
    edges.add('confirm');
  });
  canvas.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('mouseleave', () => { mouse.down = false; });

  return {
    isDown(action) {
      const codes = KEYMAP[action] || [];
      return codes.some((c) => held.has(c));
    },
    // Edge-triggered: true once per press, then consumed.
    consume(action) {
      if (edges.has(action)) {
        edges.delete(action);
        return true;
      }
      return false;
    },
    mouse
  };
}
