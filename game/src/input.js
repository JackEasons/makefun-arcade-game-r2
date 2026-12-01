// Keyboard + mouse input for EMBERCORE. Tracks held keys, one-shot presses
// and the mouse in canvas coordinates (the canvas is 1280x720 internally and
// CSS-scaled, so pointer positions are mapped back into game space).

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'KeyP', 'KeyR', 'Enter', 'Escape',
]);

export function createInput(canvas, viewW, viewH) {
  const held = new Set();
  const pressed = new Set();
  const state = {
    mouseX: viewW / 2,
    mouseY: viewH / 3,
    mouseDown: false,
    clicked: false,
    anyGesture: false,
  };

  function onKeyDown(event) {
    if (GAME_KEYS.has(event.code)) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
    state.anyGesture = true;
  }

  function onKeyUp(event) {
    held.delete(event.code);
  }

  function toGameCoords(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = viewW / Math.max(1, rect.width);
    const scaleY = viewH / Math.max(1, rect.height);
    state.mouseX = (event.clientX - rect.left) * scaleX;
    state.mouseY = (event.clientY - rect.top) * scaleY;
  }

  function onMouseMove(event) {
    toGameCoords(event);
  }

  function onMouseDown(event) {
    toGameCoords(event);
    state.mouseDown = true;
    state.clicked = true;
    state.anyGesture = true;
  }

  function onMouseUp() {
    state.mouseDown = false;
  }

  function onBlur() {
    held.clear();
    state.mouseDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  window.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  window.addEventListener('blur', onBlur);

  return {
    state,
    isDown(...codes) {
      return codes.some((code) => held.has(code));
    },
    // True exactly once per physical press.
    consumePress(...codes) {
      for (const code of codes) {
        if (pressed.has(code)) {
          pressed.delete(code);
          return true;
        }
      }
      return false;
    },
    consumeClick() {
      const was = state.clicked;
      state.clicked = false;
      return was;
    },
    // Snapshot the controls as one frame of intent for world.update.
    frame() {
      let mx = 0;
      let my = 0;
      if (held.has('KeyA') || held.has('ArrowLeft')) mx -= 1;
      if (held.has('KeyD') || held.has('ArrowRight')) mx += 1;
      if (held.has('KeyW') || held.has('ArrowUp')) my -= 1;
      if (held.has('KeyS') || held.has('ArrowDown')) my += 1;
      const len = Math.hypot(mx, my);
      if (len > 0) {
        mx /= len;
        my /= len;
      }
      return {
        mx,
        my,
        aimX: state.mouseX,
        aimY: state.mouseY,
        fire: state.mouseDown || held.has('Space'),
      };
    },
    // Drop one-shot presses that accumulated while another state handled them.
    flushPresses() {
      pressed.clear();
      state.clicked = false;
    },
  };
}
