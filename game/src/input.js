// Keyboard and pointer input. Held keys steer the ship; one-shot presses (start,
// restart, pause, mute) are queued as bit flags and taken once by the loop, so a
// press between two frames is never lost and never counted twice. The mouse steers
// by position and fires while held, so the game plays with keyboard and mouse alike.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);
const FIRE_KEYS = new Set(['Space', 'KeyJ', 'KeyZ']);

export function createInput(target) {
  let left = false;
  let right = false;
  let fireKey = false;
  let firePointer = false;
  /** The pointer's x in CSS pixels, or null when it never moved over the canvas. */
  let pointerX = null;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (FIRE_KEYS.has(event.code)) fireKey = true;
    else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (FIRE_KEYS.has(event.code)) fireKey = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    fireKey = false;
    firePointer = false;
  });

  target.addEventListener('pointermove', (event) => {
    pointerX = event.clientX;
  });
  target.addEventListener('pointerdown', (event) => {
    pointerX = event.clientX;
    firePointer = true;
    actions |= ACTION_CONFIRM;
  });
  window.addEventListener('pointerup', () => {
    firePointer = false;
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both. */
    direction() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** True while Space (or another fire key) or the pointer is held. */
    firing() {
      return fireKey || firePointer;
    },
    /** The pointer's x in CSS pixels, or null. */
    pointerX() {
      return pointerX;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
