// Senja Circuit — input: keyboard (arrows / WASD) plus mouse clicks on
// canvas buttons. Buttons are registered by the screens with a rect and a
// callback; hit-testing happens on click so menus work with a mouse alone.

export const ACTION = {
  up: false, down: false, left: false, right: false,
  pause: false, confirm: false, restart: false, mute: false,
};

const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  KeyP: 'pause', Escape: 'pause',
  Enter: 'confirm', Space: 'confirm',
  KeyR: 'restart', KeyM: 'mute',
};

export function createInput(canvas) {
  const pressed = new Set();
  const buttons = [];
  let clickPos = null;

  const edge = { pause: false, confirm: false, restart: false, mute: false };

  function sync() {
    ACTION.up = pressed.has('up');
    ACTION.down = pressed.has('down');
    ACTION.left = pressed.has('left');
    ACTION.right = pressed.has('right');
  }

  window.addEventListener('keydown', (e) => {
    const name = KEYMAP[e.code];
    if (!name) return;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat) {
      if (name === 'pause') edge.pause = true;
      if (name === 'confirm') edge.confirm = true;
      if (name === 'restart') edge.restart = true;
      if (name === 'mute') edge.mute = true;
    }
    pressed.add(name);
    sync();
  });
  window.addEventListener('keyup', (e) => {
    const name = KEYMAP[e.code];
    if (!name) return;
    pressed.delete(name);
    sync();
  });
  window.addEventListener('blur', () => { pressed.clear(); sync(); });

  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX - r.left) * (canvas.width / r.width);
    const y = (e.clientY - r.top) * (canvas.height / r.height);
    clickPos = { x, y };
    // Hit-testing happens in main.js against the buttons of the last paint.
  });

  return {
    /** Register this frame's clickable buttons (replaced every frame). */
    setButtons(list) { buttons.length = 0; buttons.push(...list); },
    /** True once when the matching key was pressed since the last call. */
    consume(name) {
      const v = edge[name];
      if (v) edge[name] = false;
      return v;
    },
    /** True once when the canvas was clicked since the last call. */
    consumeClick() {
      const v = clickPos;
      clickPos = null;
      return v;
    },
  };
}
