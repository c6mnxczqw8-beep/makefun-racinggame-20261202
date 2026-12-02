// WebAudio race sounds, all synthesised: an engine note that follows the
// player car's speed, a skid hiss while drifting, the countdown beeps and
// the finish chord. The context wakes on the first key or click, as
// browsers require; M mutes.

let actx = null;
let engineOsc = null;
let engineGain = null;
let skidGain = null;
let muted = false;

function wake() {
  if (actx) { if (actx.state === 'suspended') actx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  actx = new AC();
  engineOsc = actx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineGain = actx.createGain();
  engineGain.gain.value = 0;
  const engineFilter = actx.createBiquadFilter();
  engineFilter.type = 'lowpass';
  engineFilter.frequency.value = 620;
  engineOsc.connect(engineFilter).connect(engineGain).connect(actx.destination);
  engineOsc.start();
  const skidSrc = actx.createBufferSource();
  const buf = actx.createBuffer(1, actx.sampleRate * 1.2, actx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  skidSrc.buffer = buf; skidSrc.loop = true;
  const skidFilter = actx.createBiquadFilter();
  skidFilter.type = 'bandpass'; skidFilter.frequency.value = 2400;
  skidGain = actx.createGain(); skidGain.gain.value = 0;
  skidSrc.connect(skidFilter).connect(skidGain).connect(actx.destination);
  skidSrc.start();
}

export function initSound() {
  addEventListener('keydown', wake, { once: false });
  addEventListener('pointerdown', wake, { once: false });
}

export function setEngine(speedRatio, drifting) {
  if (!actx) return;
  const t = actx.currentTime;
  const vol = muted ? 0 : 0.028 + speedRatio * 0.05;
  engineOsc.frequency.setTargetAtTime(58 + speedRatio * 165, t, 0.06);
  engineGain.gain.setTargetAtTime(vol, t, 0.09);
  skidGain.gain.setTargetAtTime(muted ? 0 : drifting ? 0.05 : 0, t, 0.05);
}

export function beep(final) {
  if (!actx || muted) return;
  const t = actx.currentTime;
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = 'square';
  o.frequency.value = final ? 880 : 440;
  g.gain.setValueAtTime(0.06, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + (final ? 0.5 : 0.22));
  o.connect(g).connect(actx.destination);
  o.start(t); o.stop(t + (final ? 0.55 : 0.25));
}

export function finishChord() {
  if (!actx || muted) return;
  [523, 659, 784].forEach((f, i) => {
    const t = actx.currentTime + i * 0.13;
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.07, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.6);
    o.connect(g).connect(actx.destination);
    o.start(t); o.stop(t + 0.65);
  });
}

// The winner's arpeggio, played after the finish chord when the player
// takes the flag: a rising run that says the meeting is yours, not just
// over. It is the only sound in the game that plays a little tune.
export function victoryArpeggio() {
  if (!actx || muted) return;
  const notes = [523, 659, 784, 1047, 784, 1047];
  notes.forEach((f, i) => {
    const t = actx.currentTime + 0.45 + i * 0.11;
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.08, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(g).connect(actx.destination);
    o.start(t); o.stop(t + 0.55);
  });
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

// A short two-note chime when a lap is completed: the first note lands on
// the line, the second a beat later, a small reward for surviving a lap.
export function lapChime() {
  if (!actx || muted) return;
  [660, 990].forEach((f, i) => {
    const t = actx.currentTime + i * 0.12;
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.09, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    o.connect(g).connect(actx.destination);
    o.start(t); o.stop(t + 0.45);
  });
}

// A passing whoosh when the player takes a position: filtered noise that
// sweeps down as the rival falls behind, gone in half a second.
export function overtakeWhoosh() {
  if (!actx || muted) return;
  const t = actx.currentTime;
  const len = Math.floor(actx.sampleRate * 0.5);
  const buf = actx.createBuffer(1, len, actx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = actx.createBufferSource();
  src.buffer = buf;
  const filter = actx.createBiquadFilter();
  filter.type = 'bandpass'; filter.Q.value = 1.2;
  filter.frequency.setValueAtTime(3200, t);
  filter.frequency.exponentialRampToValueAtTime(500, t + 0.45);
  const g = actx.createGain();
  g.gain.setValueAtTime(0.12, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
  src.connect(filter).connect(g).connect(actx.destination);
  src.start(t);
}

// The crowd: a low looped murmur that swells on the start straight and
// hushes elsewhere, so the ring feels attended even from the cockpit.
// It starts the first time the meeting asks for it and then just rides
// its gain; stopping it is the mute switch's job, not a second button.
let crowdGain = null;
let crowdStarted = false;

export function setCrowd(level) {
  if (!actx) return;
  if (!crowdStarted) {
    crowdStarted = true;
    const len = Math.floor(actx.sampleRate * 2);
    const buf = actx.createBuffer(1, len, actx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const src = actx.createBufferSource();
    src.buffer = buf; src.loop = true;
    const filter = actx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 420;
    crowdGain = actx.createGain(); crowdGain.gain.value = 0;
    src.connect(filter).connect(crowdGain).connect(actx.destination);
    src.start();
  }
  const t = actx.currentTime;
  crowdGain.gain.setTargetAtTime(muted ? 0 : Math.max(0, Math.min(1, level)) * 0.05, t, 0.4);
}

// A rev while the lights are counting down: the engine note climbs and
// falls with the driver's throttle blips, so the start feels alive even
// before the green. The caller passes how hard the driver is revving.
export function countdownRev(amount) {
  if (!actx) return;
  const t = actx.currentTime;
  const vol = muted ? 0 : 0.02 + amount * 0.05;
  engineOsc.frequency.setTargetAtTime(58 + amount * 220, t, 0.05);
  engineGain.gain.setTargetAtTime(vol, t, 0.07);
}

// The GO horn: a bright two-note blast over the beep, the sound of the
// meeting actually starting, so the green light has a voice.
export function hornBlast() {
  if (!actx || muted) return;
  [587, 880].forEach((f) => {
    const t = actx.currentTime;
    const o = actx.createOscillator(), g = actx.createGain();
    o.type = 'square'; o.frequency.value = f;
    g.gain.setValueAtTime(0.045, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
    o.connect(g).connect(actx.destination);
    o.start(t); o.stop(t + 0.75);
  });
}
