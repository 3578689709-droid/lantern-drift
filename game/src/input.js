// Keyboard and mouse input: arrows/WASD thrust, E scan, L land, Enter lift off,
// D dock, S sell, R refuel, 1/2/3 buy upgrades, Esc close/pause, P pause, M mute.
// A mouse click on the star map sets a destination the ship flies to itself.

import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};

export function createInput(canvas, hooks) {
  const keys = new Set();
  let actions = 0;
  let click = null;

  function onKeyDown(event) {
    if (event.repeat) return;
    const mapped = KEYMAP[event.code];
    if (mapped) { keys.add(mapped); event.preventDefault(); return; }
    if (event.code === 'Enter' || event.code === 'Space') { actions |= ACTION_CONFIRM; event.preventDefault(); }
    if (event.code === 'KeyP' || event.code === 'Escape') actions |= ACTION_PAUSE;
    if (event.code === 'KeyM') actions |= ACTION_MUTE;
    if (hooks && hooks.onKey) hooks.onKey(event.code);
  }

  function onKeyUp(event) {
    const mapped = KEYMAP[event.code];
    if (mapped) keys.delete(mapped);
  }

  function onClick(event) {
    const rect = canvas.getBoundingClientRect();
    click = {
      x: ((event.clientX - rect.left) / rect.width) * FIELD.width,
      y: ((event.clientY - rect.top) / rect.height) * FIELD.height,
    };
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('click', onClick);

  return {
    /** Thrust direction this frame, -1..1 on each axis. */
    direction() {
      let x = 0;
      let y = 0;
      if (keys.has('left')) x -= 1;
      if (keys.has('right')) x += 1;
      if (keys.has('up')) y -= 1;
      if (keys.has('down')) y += 1;
      return { x, y };
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeClick() {
      const taken = click;
      click = null;
      return taken;
    },
  };
}
