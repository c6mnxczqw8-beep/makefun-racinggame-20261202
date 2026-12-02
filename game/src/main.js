// Sundown Ring GP — the meeting itself: countdown lights, three laps
// against three rivals, live HUD, the results table at the flag, and the
// staged ?shot= scenes the screenshots are taken from.

import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, FIELD, LAPS } from './config.js';
import { buildTrack, buildScenery, sectorIndex, SECTOR_COUNT } from './track.js';
import { makeCar, placeOnGrid, aiControl, stepField, raceOrder } from './cars.js';
import { initInput, initGamepad, playerControl, pressed, clearPressed, padPressed, rumblePad, anyPadConnected } from './input.js';
import { initSound, setEngine, beep, finishChord, toggleMute, lapChime, overtakeWhoosh, setCrowd, countdownRev, hornBlast, victoryArpeggio } from './sound.js';
import { paintTrack, makeSkidLayer, stampSkids, renderFrame, fmtTime } from './render.js';
import { stageShot } from './shots.js';
import { pickSeed } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const seed = pickSeed();

const track = buildTrack();
const scenery = buildScenery(track, seed);
const trackImg = paintTrack(track, scenery);
const skids = makeSkidLayer();

const bannerEl = document.getElementById('banner');
const subEl = document.getElementById('subbanner');
const lightsEl = document.getElementById('lights');
const resultsEl = document.getElementById('results');

let cars = [];
let player = null;
let phase = 'countdown';   // countdown -> racing -> finished
let phaseT = 0;
let raceTime = 0;
let lightsShown = -1;
let camX = 0, camY = 0;
let lastTs = null;

// Pausing: P on the keyboard, or Start on a gamepad, freezes the meeting
// mid-race — the physics, the clock and the engine note all hold still
// until the same key resumes it. A restart or a staged shot clears it.
let paused = false;
let padStartWas = false;

// Sector timing: the lap is split in three, and each sector's time is
// kept as the player crosses its gate, so the HUD can show where the
// lap is being won or lost. The stored best lap survives between
// visits, in the browser's own storage, so a returning driver still
// has a time to chase.
let curSector = 0;
let sectorStart = 0;
let sectorTimes = [null, null, null];
let lastLapSectors = [null, null, null];
let lastLapSeen = 1;
let lastPosSeen = 4;
let storedBest = null;

function setBanner(t) { bannerEl.textContent = t; }
function setSub(t) { subEl.textContent = t; }
function setLights(n, go) {
  [...lightsEl.children].forEach((el, i) => {
    el.className = go ? 'go' : i < n ? 'on' : '';
  });
}
function showResults() {
  const order = raceOrder(cars);
  const rows = order.map((car, i) => {
    const time = car.finished ? fmtTime(car.finishTime) : `on lap ${Math.min(car.lap, LAPS)}/${LAPS}`;
    const cls = car === player ? ' class="you"' : '';
    return `<div${cls}>${i + 1}. ${car.def.name} — ${time}</div>`;
  });
  resultsEl.innerHTML = `<div class="head">RESULTS</div>${rows.join('')}${raceRecap(order)}`;
  resultsEl.style.display = 'block';
}

// The foot of the results table: what the meeting added up to for the
// player — where they finished, how long the race took, and the quickest
// sector of the final lap, so there is always a next target even in
// defeat. A dash stands in wherever a number never got set.
function raceRecap(order) {
  const pos = order.findIndex((c) => c === player) + 1;
  const total = player.finished ? fmtTime(player.finishTime) : '—';
  const done = lastLapSectors.filter((t) => t !== null && t !== undefined);
  const best = done.length > 0 ? fmtTime(Math.min(...done)) : '—';
  const verb = pos === 1 ? 'wins the ring' : `comes home P${pos}`;
  return `<div class="small" style="margin-top:8px">YOU ${verb} · race ${total} · best sector ${best}</div>`;
}
function hideResults() { resultsEl.style.display = 'none'; }

const BEST_KEY = 'sundown-ring-gp-best-lap';

// The best lap the browser remembers from an earlier visit, if any:
// a private window or a cleared store just means no time to chase.
function loadStoredBest() {
  try {
    const v = Number(localStorage.getItem(BEST_KEY));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

function storeBest(t) {
  try {
    localStorage.setItem(BEST_KEY, String(t));
  } catch {
    // Storage can be off; the meeting runs exactly the same without it.
  }
}

// Freeze or resume the meeting. Pausing only holds the race: the camera
// keeps framing the player, and the banner says so in plain words.
function togglePause() {
  if (phase !== 'racing') return;
  paused = !paused;
  if (paused) {
    setBanner('PAUSED');
    setSub('P or Start to resume');
  } else {
    setBanner('');
    setSub('');
  }
}

// The sector text the HUD shows: the sector being driven, plus the time
// of the sector just completed, so a driver sees the gain or loss at once.
function sectorText() {
  const prev = (curSector + SECTOR_COUNT - 1) % SECTOR_COUNT;
  const last = sectorTimes[prev];
  const done = last === null || last === undefined ? '' : ` · LAST ${fmtTime(last)}`;
  return `SECTOR ${curSector + 1}/${SECTOR_COUNT}${done}`;
}

function reset() {
  cars = FIELD.map((def, i) => makeCar(def, i));
  player = cars[0];
  placeOnGrid(cars, track);
  skids.ctx.clearRect(0, 0, WORLD_W, WORLD_H);
  skids.last.clear();
  phase = 'countdown';
  phaseT = 0;
  raceTime = 0;
  lightsShown = -1;
  paused = false;
  padStartWas = false;
  curSector = 0;
  sectorStart = 0;
  sectorTimes = [null, null, null];
  lastLapSectors = [null, null, null];
  lastLapSeen = 1;
  lastPosSeen = 4;
  storedBest = loadStoredBest();
  if (storedBest !== null && player.bestLap === null) player.bestLap = storedBest;
  hideResults();
  setBanner('SUNDOWN RING GP');
  setSub('3 laps · first to the flag takes the ring');
  setLights(0, false);
  camX = player.x; camY = player.y;
}

function controls() {
  if (phase !== 'racing') return cars.map(() => ({ steer: 0, throttle: 0, brake: 0, drift: false }));
  return cars.map((car) => car === player ? playerControl() : aiControl(car, track, player));
}

function clampCam() {
  camX = Math.max(VIEW_W / 2, Math.min(WORLD_W - VIEW_W / 2, camX));
  camY = Math.max(VIEW_H / 2, Math.min(WORLD_H - VIEW_H / 2, camY));
}

function frame(ts) {
  if (lastTs === null) lastTs = ts;
  let dt = Math.min(0.05, (ts - lastTs) / 1000);
  lastTs = ts;

  if (pressed('r')) { clearPressed('r'); reset(); }
  if (pressed('m')) { clearPressed('m'); toggleMute(); }
  if (pressed('p')) { clearPressed('p'); togglePause(); }
  const startDown = padPressed(9);
  if (startDown && !padStartWas) togglePause();
  padStartWas = startDown;

  // While paused the clock, the cars and the lights all hold still; the
  // frame below still draws, so the meeting sits frozen on screen.
  if (!paused) {
    if (phase === 'countdown') {
    phaseT += dt;
    const lit = Math.min(4, Math.floor(phaseT / 0.8));
    if (lit !== lightsShown) {
      lightsShown = lit;
      setLights(lit, false);
      if (lit > 0) beep(false);
    }
    if (phaseT >= 3.4) {
      phase = 'racing';
      setLights(4, true);
      setBanner('GO!');
      setSub('');
      beep(true);
      hornBlast();
      setTimeout(() => { setLights(0, false); if (phase === 'racing') setBanner(''); }, 700);
    }
    // Revving on the grid: hold the throttle while the lights count and
    // the engine answers, so the start is something you play, not watch.
    countdownRev(playerControl().throttle ? 1 : 0.25);
  } else if (phase === 'racing') {
    const sub = 3;
    const sdt = dt / sub;
    for (let k = 0; k < sub; k++) {
      raceTime += sdt;
      const sliding = stepField(cars, controls(), sdt, track, raceTime);
      stampSkids(skids, cars, sliding);
    }
    const orderNow = raceOrder(cars);
    // Sectors: crossing a gate banks the sector just driven, and the
    // clock for the new one starts from this instant.
    const sNow = sectorIndex(player.s, track.length);
    if (sNow !== curSector) {
      sectorTimes[curSector] = raceTime - sectorStart;
      sectorStart = raceTime;
      curSector = sNow;
    }
    // A new lap chimes, the sector clock restarts, and a best lap is
    // remembered for the next visit as soon as one is set.
    if (player.lap !== lastLapSeen) {
      lastLapSeen = player.lap;
      if (player.lap > 1 && player.lap <= LAPS) lapChime();
      lastLapSectors = sectorTimes;
      sectorTimes = [null, null, null];
      sectorStart = raceTime;
      curSector = 0;
    }
    if (player.bestLap !== null && (storedBest === null || player.bestLap < storedBest)) {
      storedBest = player.bestLap;
      storeBest(player.bestLap);
    }
    // A position gained whooshes past; the crowd swells near the line
    // and hushes out on the far side of the ring.
    const posNow = orderNow.findIndex((c) => c === player) + 1;
    if (posNow < lastPosSeen) { overtakeWhoosh(); rumblePad(120); }
    lastPosSeen = posNow;
    const toLine = Math.min(player.s, track.length - player.s);
    setCrowd(Math.max(0, 1 - toLine / 520));
    if (player.lap === LAPS && orderNow[0] === player && !player.finished) setSub('FINAL LAP');
    if (player.finished) {
      phase = 'finished';
      setBanner('FINISH');
      setSub('The chequered flag falls on the Sundown Ring');
      showResults();
      finishChord();
      if (orderNow[0] === player) victoryArpeggio();
      rumblePad(350);
    }
  }
  }

  camX += (player.x - camX) * Math.min(1, dt * 5);
  camY += (player.y - camY) * Math.min(1, dt * 5);
  clampCam();
  renderFrame(ctx, {
    trackImg, skidCv: skids.cv, track, cars, player, camX, camY,
    order: raceOrder(cars), raceTime: phase === 'countdown' ? 0 : raceTime,
    sectorText: sectorText(),
    phase,
  });
  setEngine(player.speed / 305, player.drifting);
  requestAnimationFrame(frame);
}

// Boot: a staged still for a screenshot, or the live meeting.
initInput();
initGamepad();
initSound();
// If a pad is already plugged in, say so on the help line — the driver
// should know the controller was seen before the lights go out.
if (anyPadConnected()) {
  const help = document.getElementById('help');
  if (help) help.textContent += ' · gamepad connected';
}
reset();
const shot = params.get('shot');
if (shot) {
  const game = {
    track, cars, player,
    step: (ctrls, dt, t) => stepField(cars, ctrls, dt, track, t),
    stamp: (sliding) => stampSkids(skids, cars, sliding),
    setBanner, setSub, setLights, showResults,
    setRaceTime: (t) => { raceTime = t; },
  };
  stageShot(shot, game);
  if (shot !== 'start') lightsEl.style.display = 'none';
  if (shot === 'finish') phase = 'finished';
  camX = player.x; camY = player.y;
  clampCam();
  renderFrame(ctx, {
    trackImg, skidCv: skids.cv, track, cars, player, camX, camY,
    order: raceOrder(cars), raceTime,
    sectorText: sectorText(),
    phase,
  });
  window.__shotReady = true;
} else {
  requestAnimationFrame(frame);
}
