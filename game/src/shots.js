// Staged scenes for the screenshots (?shot=start|race|drift|finish&seed=N):
// each one places the field on the circuit, runs real physics steps with
// the game's own controls, and leaves the HUD saying what a player would
// see. Deterministic: the same seed stages the same frame.

import { aiControl } from './cars.js';
import { trackFacts } from './track.js';

// A staged duel: the player and the teal rival nose to tail through the
// slowest corner, the two of them alone in frame, so a screenshot can
// show the slipstream overtake the meeting is built around. The spot is
// chosen from the track's own measurements, not a hard-coded guess.
function stageDuel(game) {
  const { track, cars, player } = game;
  const L = track.length;
  const facts = trackFacts(track);
  const corner = facts.slowest;
  placeAt(player, track, corner.s - 130, 212, corner.s - 130);
  placeAt(cars[1], track, corner.s - 60, 214, corner.s - 60);
  placeAt(cars[2], track, corner.s + 420, 196, corner.s + 420);
  placeAt(cars[3], track, corner.s + 700, 190, corner.s + 700);
  const ai = aiForAll(game);
  let t = runSteps(game, 0.9, ai, 41.2);
  const a1 = track.pointAt(corner.s + 40).angle;
  const a0 = track.pointAt(corner.s - 40).angle;
  let diff = a1 - a0;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steerSign = diff >= 0 ? 1 : -1;
  t = runSteps(game, 0.55, (car) => car === player
    ? { steer: steerSign * 0.6, throttle: 0.7, brake: 0, drift: true }
    : ai(car), t);
  game.setRaceTime(t);
  game.setBanner('DUEL AT THE HAIRPIN');
  game.setSub('Slipstream the teal car — then take the corner');
}

function placeAt(car, track, sPos, speed, raceDist) {
  const p = track.pointAt(sPos);
  car.x = p.x; car.y = p.y; car.angle = p.angle;
  car.vx = Math.cos(p.angle) * speed;
  car.vy = Math.sin(p.angle) * speed;
  const near = track.nearest(car.x, car.y, p.index);
  car.nearIndex = near.index;
  car.s = near.s; car.lastS = near.s;
  car.raceDist = raceDist;
  car.lap = Math.floor(raceDist / track.length) + 1;
}

function runSteps(game, seconds, controlFor, startTime) {
  const dt = 1 / 60;
  let t = startTime;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    const ctrls = game.cars.map((car, idx) => controlFor(car, idx));
    const sliding = game.step(ctrls, dt, t);
    game.stamp(sliding);
    t += dt;
  }
  return t;
}

const aiForAll = (game) => (car) => aiControl(car, game.track, game.player);

export function stageShot(name, game) {
  const { track, cars, player } = game;
  const L = track.length;

  if (name === 'duel') {
    stageDuel(game);
    return;
  }

  if (name === 'start') {
    game.setLights(2, false);
    game.setBanner('SUNDOWN RING GP');
    game.setSub('3 laps · first to the flag takes the ring');
    game.setRaceTime(0);
    return;
  }

  if (name === 'race') {
    placeAt(player, track, L * 0.42, 268, L + L * 0.42);
    player.bestLap = 67.8; player.lapStart = 36.3;
    placeAt(cars[1], track, L * 0.42 + 130, 262, L + L * 0.42 + 130);
    placeAt(cars[2], track, L * 0.42 - 170, 258, L + L * 0.42 - 170);
    placeAt(cars[3], track, L * 0.42 - 340, 252, L + L * 0.42 - 340);
    const t = runSteps(game, 0.7, aiForAll(game), 74.3);
    game.setRaceTime(t);
    game.setBanner('');
    game.setSub('');
    return;
  }

  if (name === 'drift') {
    // Find the slowest corner (the hairpin) and stage the player sliding
    // through it, handbrake on, with a rival in shot behind.
    let bestS = 0, bestV = Infinity;
    for (let s = 0; s < L; s += 8) {
      const idx = track.pointAt(s).index;
      const v = track.cornerSpeedAt(idx);
      if (v < bestV) { bestV = v; bestS = s; }
    }
    placeAt(player, track, bestS - 200, 208, bestS - 200);
    placeAt(cars[1], track, bestS - 390, 202, bestS - 390);
    placeAt(cars[2], track, bestS - 620, 198, bestS - 620);
    placeAt(cars[3], track, bestS + 300, 150, bestS + 300);
    const ai = aiForAll(game);
    let t = runSteps(game, 0.9, ai, 23.6);
    const a1 = track.pointAt(bestS + 40).angle;
    const a0 = track.pointAt(bestS - 40).angle;
    let diff = a1 - a0;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    const steerSign = diff >= 0 ? 1 : -1;
    t = runSteps(game, 0.6, (car) => car === player
      ? { steer: steerSign * 0.7, throttle: 0.55, brake: 0.15, drift: true }
      : ai(car), t);
    game.setRaceTime(t);
    game.setBanner('');
    game.setSub('');
    return;
  }

  if (name === 'finish') {
    placeAt(player, track, L - 170, 288, 2 * L + (L - 170));
    player.bestLap = 66.4; player.lastLap = 67.9; player.lapStart = 135.6;
    placeAt(cars[1], track, L * 0.80, 255, 2 * L + L * 0.80);
    placeAt(cars[2], track, L * 0.55, 248, 2 * L + L * 0.55);
    placeAt(cars[3], track, L * 0.31, 240, 2 * L + L * 0.31);
    const ai = aiForAll(game);
    let t = 201.5;
    for (let i = 0; i < 240 && !player.finished; i++) {
      const ctrls = game.cars.map((car) => ai(car));
      const sliding = game.step(ctrls, 1 / 60, t);
      game.stamp(sliding);
      t += 1 / 60;
    }
    game.setRaceTime(t);
    game.setBanner('FINISH');
    game.setSub('The chequered flag falls on the Sundown Ring');
    game.showResults();
    return;
  }
}
