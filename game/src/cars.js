// The cars: an arcade physics step (engine force along the nose, velocity
// that grip pulls into line, a handbrake that lets the tail step out) and
// the rival drivers, who follow the centreline, brake for the corner
// sharpness the track measured, and are rubber-banded just enough to keep
// the field close for a whole race.

import {
  ENGINE, BRAKE, REVERSE_MAX, TOP_SPEED, GRASS_TOP, DRAG, GRIP, DRIFT_GRIP,
  STEER, ROAD_HALF, LAPS,
} from './config.js';

export function makeCar(def, index) {
  return {
    def, index,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    speed: 0, steerVis: 0, drifting: false, offTrack: false,
    nearIndex: 0, s: 0, lap: 1, raceDist: 0, lastS: 0,
    lapStart: null, lastLap: null, bestLap: null, finished: false, finishTime: null,
    offset: (index - 1.5) * 9,       // each driver's preferred line offset
    wobble: index * 1.7,             // phase for a gentle line wander
  };
}

// Place the field on the grid behind the start line, two by two.
export function placeOnGrid(cars, track) {
  cars.forEach((car, i) => {
    const back = 34 + Math.floor(i / 2) * 44;
    const side = i % 2 === 0 ? -19 : 19;
    const p = track.pointAt(-back);
    car.x = p.x - Math.sin(p.angle) * side;
    car.y = p.y + Math.cos(p.angle) * side;
    car.angle = p.angle;
    car.vx = 0; car.vy = 0; car.speed = 0;
    const near = track.nearest(car.x, car.y, 0);
    car.nearIndex = near.index;
    car.s = near.s; car.lastS = near.s;
    car.raceDist = near.s - track.length; // grid sits before the line
    car.lap = 1; car.finished = false; car.finishTime = null;
    car.lapStart = null; car.lastLap = null; car.bestLap = null;
  });
}

function stepCar(car, ctrl, dt, track, raceTime) {
  const near = track.nearest(car.x, car.y, car.nearIndex);
  car.nearIndex = near.index;
  car.s = near.s;
  car.offTrack = near.dist > ROAD_HALF - 6;

  // Lap and progress bookkeeping from the centreline arc position.
  let ds = car.s - car.lastS;
  if (ds < -track.length / 2) ds += track.length;
  if (ds > track.length / 2) ds -= track.length;
  car.raceDist += ds;
  car.lastS = car.s;
  const lapNow = Math.floor(car.raceDist / track.length) + 1;
  if (lapNow > car.lap && !car.finished) {
    if (car.lapStart !== null && raceTime !== null) {
      car.lastLap = raceTime - car.lapStart;
      if (car.bestLap === null || car.lastLap < car.bestLap) car.bestLap = car.lastLap;
    }
    car.lap = lapNow;
    car.lapStart = raceTime;
    if (car.lap > LAPS) {
      car.finished = true;
      car.finishTime = raceTime;
      car.lap = LAPS;
    }
  }
  if (car.lapStart === null && raceTime !== null && car.raceDist > 0) car.lapStart = raceTime;

  // Steering: rate grows with speed, fades at the very top end.
  const fwd = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
  const steerAuthority = Math.max(-1, Math.min(1, fwd / 60));
  car.angle += ctrl.steer * STEER * steerAuthority * dt * (fwd < -1 ? -1 : 1);
  car.steerVis = ctrl.steer;

  // Engine and brake along the nose.
  const top = car.offTrack ? GRASS_TOP : TOP_SPEED;
  let fx = 0, fy = 0;
  const nx = Math.cos(car.angle), ny = Math.sin(car.angle);
  if (ctrl.throttle > 0 && fwd < top) { fx += nx * ENGINE * ctrl.throttle; fy += ny * ENGINE * ctrl.throttle; }
  if (ctrl.brake > 0) {
    if (fwd > 8) { fx -= nx * BRAKE * ctrl.brake; fy -= ny * BRAKE * ctrl.brake; }
    else if (fwd > -REVERSE_MAX) { fx -= nx * ENGINE * 0.55 * ctrl.brake; fy -= ny * ENGINE * 0.55 * ctrl.brake; }
  }
  car.vx += fx * dt; car.vy += fy * dt;

  // Drag, then grip: velocity is pulled toward the heading, hard on the
  // road and loosely while drifting, which is what makes the tail swing.
  const dragK = Math.max(0, 1 - DRAG * dt * (car.offTrack ? 1.7 : 1));
  car.vx *= dragK; car.vy *= dragK;
  car.drifting = ctrl.drift && Math.abs(fwd) > 55;
  const grip = car.drifting ? DRIFT_GRIP : GRIP;
  const spd = Math.hypot(car.vx, car.vy);
  if (spd > 0.01) {
    const want = Math.atan2(car.vy, car.vx);
    let diff = car.angle - want;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    const turn = diff * Math.min(1, grip * dt);
    const ca = Math.cos(turn), sa = Math.sin(turn);
    const nvx = car.vx * ca - car.vy * sa;
    car.vy = car.vx * sa + car.vy * ca;
    car.vx = nvx;
  }
  // The grass caps speed hard, whatever the engine says.
  const spd2 = Math.hypot(car.vx, car.vy);
  if (car.offTrack && spd2 > GRASS_TOP) {
    car.vx *= GRASS_TOP / spd2; car.vy *= GRASS_TOP / spd2;
  }
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = Math.hypot(car.vx, car.vy);
  return car.drifting || (car.offTrack && car.speed > 40);
}

// Soft car-to-car bumps: overlapping cars push apart and trade a little speed.
export function collide(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0.01 && d < 30) {
        const push = (30 - d) / 2;
        const ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        a.vx *= 0.94; a.vy *= 0.94; b.vx *= 0.94; b.vy *= 0.94;
      }
    }
  }
}

// A rival's controls for this step: aim at a lookahead point on its line,
// throttle or brake toward the corner speed there, rubber-banded to the player.
// A rival arriving much too fast for the corner ahead pulls the handbrake and
// drifts through it, like the player can — the drift scrubs speed while the
// car keeps pointing at its line, so it is a cornering tool, not a mistake.
export function aiControl(car, track, player, dt) {
  const look = 26 + car.speed * 0.55;
  const target = track.pointAt(car.s + look);
  const wob = Math.sin(car.raceDist * 0.004 + car.wobble) * 5;
  const off = car.offset + wob;
  const tx = target.x - Math.sin(target.angle) * off;
  const ty = target.y + Math.cos(target.angle) * off;
  let want = Math.atan2(ty - car.y, tx - car.x) - car.angle;
  while (want > Math.PI) want -= 2 * Math.PI;
  while (want < -Math.PI) want += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, want * 2.6));

  const aheadIndex = track.pointAt(car.s + look + 30).index;
  let corner = track.cornerSpeedAt(aheadIndex) * car.def.skill;
  // Rubber band: a rival far behind gains a little, one far ahead eases off.
  if (player) {
    const gap = player.raceDist - car.raceDist;
    corner *= gap > 260 ? 1.07 : gap < -260 ? 0.94 : 1.0;
  }
  const fwd = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
  let throttle = 0, brake = 0;
  if (fwd < corner - 6) throttle = 1;
  else if (fwd > corner + 14) brake = 0.85;
  else throttle = 0.35;
  if (car.offTrack) { throttle = 1; brake = 0; }
  // Drift the corner when arriving far too fast: the loose grip scrubs speed
  // while the steering still points at the line. Never drift off-track.
  const drift = !car.offTrack && fwd > corner + 40;
  // Blocking: a rival with the player right on its gearbox weaves gently
  // across the road, so the slipstream overtake is a decision, not a
  // gift. Only the car ahead blocks, only when the gap is under a
  // straight's length, and only a nudge — never a swerve into the grass.
  let finalSteer = steer;
  if (player && player !== car) {
    const gap = car.raceDist - player.raceDist;
    if (gap > 0 && gap < 130) {
      finalSteer = Math.max(-1, Math.min(1, steer + Math.sin(car.raceDist * 0.02 + car.wobble * 3) * 0.45));
    }
  }
  return { steer: finalSteer, throttle, brake, drift };
}

// Slipstream: a car tucked right behind another punches a smaller hole
// in the air, so it picks up a little extra speed down the straights.
// The gap has to be close and the cars near the same line, and the
// boost only ever adds speed — it never steers, brakes or brakes the
// car ahead, so it rewards following, not ramming.
const DRAFT_RANGE = 78;
const DRAFT_BOOST = 1.035;

function applyDraft(cars) {
  for (const car of cars) {
    let best = null, bestGap = Infinity;
    for (const other of cars) {
      if (other === car) continue;
      const gap = other.raceDist - car.raceDist;
      if (gap <= 0 || gap > DRAFT_RANGE || gap >= bestGap) continue;
      const dx = other.x - car.x, dy = other.y - car.y;
      const dist = Math.hypot(dx, dy);
      if (dist > DRAFT_RANGE) continue;
      const nx = Math.cos(car.angle), ny = Math.sin(car.angle);
      const along = (dx * nx + dy * ny) / Math.max(1, dist);
      if (along < 0.86) continue;
      best = other; bestGap = gap;
    }
    if (best) {
      const boost = 1 + (DRAFT_BOOST - 1) * (1 - bestGap / DRAFT_RANGE);
      car.vx *= boost; car.vy *= boost;
      car.speed = Math.hypot(car.vx, car.vy);
    }
  }
}

export function stepField(cars, controls, dt, track, raceTime) {
  const sliding = [];
  cars.forEach((car, i) => {
    if (stepCar(car, controls[i], dt, track, raceTime)) sliding.push(car);
  });
  collide(cars);
  applyDraft(cars);
  return sliding;
}

// Race order: finished cars by finish time, then by distance covered.
export function raceOrder(cars) {
  return [...cars].sort((a, b) => {
    if (a.finished && b.finished) return (a.finishTime ?? 0) - (b.finishTime ?? 0);
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.raceDist - a.raceDist;
  });
}
