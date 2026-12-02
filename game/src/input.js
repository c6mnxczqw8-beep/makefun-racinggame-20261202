// Keyboard input for the player car: arrows or WASD, space to drift,
// R to restart the meeting, M to mute. Nothing is read from anywhere else.

const keys = new Set();

export function initInput() {
  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  });
  addEventListener('keyup', (e) => {
    keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  });
}

export function playerControl() {
  const left = keys.has('ArrowLeft') || keys.has('a');
  const right = keys.has('ArrowRight') || keys.has('d');
  const pad = readPad();
  const steer = (left ? -1 : 0) + (right ? 1 : 0) + pad.steer;
  return {
    steer: Math.max(-1, Math.min(1, steer)),
    throttle: keys.has('ArrowUp') || keys.has('w') || pad.throttle ? 1 : 0,
    brake: keys.has('ArrowDown') || keys.has('s') || pad.brake ? 1 : 0,
    drift: keys.has(' ') || pad.drift,
  };
}

// Gamepad driving, for players who would rather hold a controller than a
// keyboard: the left stick steers, the right trigger (or A) accelerates,
// the left trigger (or B) brakes, and the right bumper is the handbrake.
// A pad and the keyboard can share the car — whichever is pressed wins —
// and the pad is entirely optional: no pad, no change to the keyboard.
let padIndex = null;

function deadzone(v) {
  return Math.abs(v) < 0.14 ? 0 : v;
}

export function initGamepad() {
  addEventListener('gamepadconnected', (e) => {
    if (padIndex === null) padIndex = e.gamepad.index;
  });
  addEventListener('gamepaddisconnected', (e) => {
    if (padIndex === e.gamepad.index) padIndex = null;
  });
}

export function readPad() {
  const none = { steer: 0, throttle: false, brake: false, drift: false };
  if (padIndex === null) return none;
  let pad = null;
  try {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    pad = pads ? pads[padIndex] : null;
  } catch {
    return none;
  }
  if (!pad || !pad.connected) return none;
  const stick = deadzone(pad.axes[0] ?? 0);
  const trigger = (i) => (pad.buttons[i] ? pad.buttons[i].value : 0) > 0.25;
  const pressedBtn = (i) => pad.buttons[i] ? pad.buttons[i].pressed : false;
  return {
    steer: stick,
    throttle: trigger(7) || pressedBtn(0),
    brake: trigger(6) || pressedBtn(1),
    drift: pressedBtn(5),
  };
}

// A pad button pressed right now, for one-shot actions the game polls:
// P on the keyboard and Start on the pad both pause the meeting.
export function padPressed(index) {
  if (padIndex === null) return false;
  try {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads ? pads[padIndex] : null;
    return !!pad && !!pad.buttons[index] && pad.buttons[index].pressed;
  } catch {
    return false;
  }
}

// Whether any gamepad is connected right now, for the meeting to say so
// on its help line instead of leaving a player to guess if their pad
// was seen. A pad plugged in later still works — this is only the
// first impression at boot.
export function anyPadConnected() {
  try {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    if (!pads) return false;
    for (const pad of pads) if (pad && pad.connected) return true;
    return false;
  } catch {
    return false;
  }
}

// A short rumble through the pad: an overtake buzzes briefly, the finish
// buzzes longer. A pad without a rumble motor just ignores the call,
// and the game never waits on it.
export function rumblePad(ms) {
  if (padIndex === null) return;
  try {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const pad = pads ? pads[padIndex] : null;
    const act = pad ? pad.vibrationActuator : null;
    if (act && act.playEffect) {
      act.playEffect('dual-rumble', { duration: ms, weakMagnitude: 0.5, strongMagnitude: 0.6 });
    }
  } catch {
    // Rumble is a flourish, not a requirement.
  }
}

export function pressed(key) {
  return keys.has(key);
}

export function clearPressed(key) {
  keys.delete(key);
}
