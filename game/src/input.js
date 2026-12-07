// Keyboard and mouse: WASD or arrows to move, Shift to sprint, left click or J to
// pass toward the pointer, Space, K or right click to shoot at goal, P or Escape to
// pause, Enter or click to confirm. The mouse position is reported in canvas pixels.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_PASS = 4;
export const ACTION_SHOOT = 8;

/** Read the player's controls from a canvas element. */
export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, inside: false };
  let actions = 0;
  let passQueued = false;
  let shootQueued = false;

  function toCanvas(event) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / Math.max(1, rect.width);
    const scaleY = canvas.height / Math.max(1, rect.height);
    return { x: (event.clientX - rect.left) * scaleX, y: (event.clientY - rect.top) * scaleY };
  }

  function keyDown(event) {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) event.preventDefault();
    keys.add(key);
    if (key === 'Enter' || key === ' ') actions |= ACTION_CONFIRM;
    if (key === 'p' || key === 'P' || key === 'Escape') actions |= ACTION_PAUSE;
    if (key === 'j' || key === 'J') passQueued = true;
    if (key === 'k' || key === 'K') shootQueued = true;
  }

  function keyUp(event) {
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    keys.delete(key);
  }

  function mouseMove(event) {
    const p = toCanvas(event);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.inside = true;
  }

  function mouseDown(event) {
    const p = toCanvas(event);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.inside = true;
    if (event.button === 0) {
      passQueued = true;
      actions |= ACTION_CONFIRM;
    } else if (event.button === 2) {
      shootQueued = true;
    }
    event.preventDefault();
  }

  function contextMenu(event) {
    event.preventDefault();
  }

  function blur() {
    keys.clear();
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('mousemove', mouseMove);
  canvas.addEventListener('mousedown', mouseDown);
  canvas.addEventListener('contextmenu', contextMenu);
  window.addEventListener('blur', blur);

  /** The movement direction this frame, normalised, from keys. */
  function direction() {
    let x = 0;
    let y = 0;
    if (keys.has('a') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('d') || keys.has('ArrowRight')) x += 1;
    if (keys.has('w') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('s') || keys.has('ArrowDown')) y += 1;
    const len = Math.hypot(x, y);
    if (len > 0) {
      x /= len;
      y /= len;
    }
    return { x, y };
  }

  /** One-shot actions since the last call (confirm, pause, pass, shoot), then cleared. */
  function takeActions() {
    let out = actions;
    actions = 0;
    if (passQueued) {
      out |= ACTION_PASS;
      passQueued = false;
    }
    if (shootQueued) {
      out |= ACTION_SHOOT;
      shootQueued = false;
    }
    return out;
  }

  return {
    direction,
    takeActions,
    sprinting() {
      return keys.has('Shift');
    },
    mouse,
  };
}
