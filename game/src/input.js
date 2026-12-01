// Emberkeep — keyboard + mouse state. The loop reads a fresh snapshot every
// frame; one-shot actions (swing, eat, build, pause, mute) are edges the loop
// consumes once, so holding a key never double-fires them.

export function createInput(canvas) {
  const keys = new Set();
  const state = {
    mouseX: 0, // in canvas pixels; converted to field coords by the loop
    mouseY: 0,
    mouseDown: false,
    clicked: false, // one-shot: a fresh mouse press this frame
    // One-shot action edges, consumed by readInput().
    swing: false,
    eat: false,
    build: null, // 'fire' | 'wall' | 'torch' | null
    pause: false,
    mute: false,
    restart: false,
    start: false,
    _keys: keys,
  };

  const codeOf = (e) => e.code;

  function onKeyDown(e) {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
    if (e.repeat) return;
    keys.add(codeOf(e));
    if (e.code === 'Space') state.swing = true;
    if (e.code === 'KeyE') state.eat = true;
    if (e.code === 'Digit1') state.build = 'fire';
    if (e.code === 'Digit2') state.build = 'wall';
    if (e.code === 'Digit3') state.build = 'torch';
    if (e.code === 'KeyP' || e.code === 'Escape') state.pause = true;
    if (e.code === 'KeyM') state.mute = true;
    if (e.code === 'KeyR') state.restart = true;
    if (e.code === 'Space' || e.code === 'Enter') state.start = true;
  }

  function onKeyUp(e) {
    keys.delete(codeOf(e));
  }

  function onMouseMove(e) {
    const r = canvas.getBoundingClientRect();
    state.mouseX = e.clientX - r.left;
    state.mouseY = e.clientY - r.top;
  }

  function onMouseDown(e) {
    onMouseMove(e);
    state.mouseDown = true;
    state.clicked = true;
    state.swing = true;
  }

  function onMouseUp() {
    state.mouseDown = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  return state;
}

// Read the current held state into a world input, then clear the one-shot
// edges so each press acts exactly once. mouseToField converts the canvas
// pixel position into logical field coordinates for aiming and building.
export function readInput(state, mouseToField) {
  const k = state._keys;
  let mx = 0;
  let my = 0;
  if (k.has('KeyA') || k.has('ArrowLeft')) mx -= 1;
  if (k.has('KeyD') || k.has('ArrowRight')) mx += 1;
  if (k.has('KeyW') || k.has('ArrowUp')) my -= 1;
  if (k.has('KeyS') || k.has('ArrowDown')) my += 1;
  const aim = mouseToField(state.mouseX, state.mouseY);
  const input = {
    moveX: mx,
    moveY: my,
    sprint: k.has('ShiftLeft') || k.has('ShiftRight'),
    aimX: aim.x,
    aimY: aim.y,
    swing: state.swing || state.clicked,
    build: state.build,
    eat: state.eat,
  };
  state.swing = false;
  state.clicked = false;
  state.build = null;
  state.eat = false;
  return input;
}

// Screen-level edges (pause, mute, restart, start) are read separately so the
// play loop never swallows them while it is busy with the world.
export function readScreenEdges(state) {
  const out = {
    pause: state.pause,
    mute: state.mute,
    restart: state.restart,
    start: state.start,
  };
  state.pause = false;
  state.mute = false;
  state.restart = false;
  state.start = false;
  return out;
}
