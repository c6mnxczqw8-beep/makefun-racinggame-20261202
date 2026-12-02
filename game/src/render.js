// Rendering: the circuit is painted once onto a world-size canvas (grass
// with mow stripes, red-and-white kerbs, asphalt, the chequered start
// line, trees and tyre stacks), skid marks collect on a second layer, and
// each frame the camera follows the player car over both, draws the four
// cars with their distinct silhouettes, and finishes with a minimap that
// shows the whole ring and every car as a dot.

import { VIEW_W, VIEW_H, WORLD_W, WORLD_H, ROAD_HALF, CAR_LEN, CAR_WID, LAPS } from './config.js';
import { CORNER_NAMES, sectorBoundaries } from './track.js';

function traceCentreline(ctx, track) {
  ctx.beginPath();
  track.pts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
  ctx.closePath();
}

export function paintTrack(track, scenery) {
  const cv = document.createElement('canvas');
  cv.width = WORLD_W; cv.height = WORLD_H;
  const ctx = cv.getContext('2d');

  // Grass with broad mow stripes.
  ctx.fillStyle = '#4d7c3a';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  ctx.fillStyle = '#527f3e';
  for (let x = 0; x < WORLD_W; x += 150) ctx.fillRect(x, 0, 75, WORLD_H);
  ctx.fillStyle = 'rgba(255, 244, 190, 0.10)';
  ctx.fillRect(0, 0, WORLD_W, 130);

  // Infield pond, a sandy patch and the grandstand by the start straight.
  ctx.fillStyle = '#7fb3c8';
  ctx.beginPath(); ctx.ellipse(855, 560, 150, 92, 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9b183';
  ctx.beginPath(); ctx.ellipse(430, 560, 120, 74, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#8a8f96';
  ctx.fillRect(620, 985, 430, 44);
  ctx.fillStyle = '#e8873a';
  for (let i = 0; i < 12; i++) ctx.fillRect(636 + i * 34, 995, 24, 24);
  ctx.fillStyle = '#5d6b7a';
  ctx.fillRect(610, 1029, 450, 8);

  // Kerbs: a wide red stroke dashed with white, under the asphalt.
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  traceCentreline(ctx, track);
  ctx.strokeStyle = '#d8402f';
  ctx.lineWidth = ROAD_HALF * 2 + 16;
  ctx.stroke();
  traceCentreline(ctx, track);
  ctx.strokeStyle = '#f2ede2';
  ctx.lineWidth = ROAD_HALF * 2 + 16;
  ctx.setLineDash([46, 46]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Asphalt and its edge lines.
  traceCentreline(ctx, track);
  ctx.strokeStyle = '#4a4a50';
  ctx.lineWidth = ROAD_HALF * 2;
  ctx.stroke();
  traceCentreline(ctx, track);
  ctx.strokeStyle = 'rgba(245,245,240,0.85)';
  ctx.lineWidth = ROAD_HALF * 2 - 6;
  ctx.stroke();
  traceCentreline(ctx, track);
  ctx.strokeStyle = '#4a4a50';
  ctx.lineWidth = ROAD_HALF * 2 - 12;
  ctx.stroke();
  // Centre dashes.
  traceCentreline(ctx, track);
  ctx.strokeStyle = 'rgba(250, 246, 220, 0.5)';
  ctx.lineWidth = 3;
  ctx.setLineDash([30, 42]);
  ctx.stroke();
  ctx.setLineDash([]);

  // The chequered start/finish line at s = 0.
  const p = track.pointAt(0);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle + Math.PI / 2);
  const sq = (ROAD_HALF * 2) / 8;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#151515' : '#f5f2ea';
      ctx.fillRect(-ROAD_HALF + c * sq, -13 + r * 9, sq, 9);
    }
  }
  ctx.restore();

  // Corner names painted on the grass beside the road, where a driver
  // glancing across the infield can read them: the hairpin, the S-curves
  // and the final sweep, each set just outside the kerb on the inside of
  // its corner so the letters sit on grass, never on asphalt.
  ctx.save();
  ctx.textAlign = 'center';
  ctx.font = '800 26px "Avenir Next", "Segoe UI", system-ui, sans-serif';
  for (const corner of CORNER_NAMES) {
    const p = track.pointAt(corner.at * track.length);
    const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
    const x = p.x + nx * (ROAD_HALF + 62);
    const y = p.y + ny * (ROAD_HALF + 62);
    ctx.fillStyle = 'rgba(12, 18, 10, 0.55)';
    ctx.fillText(corner.label, x + 2, y + 2);
    ctx.fillStyle = 'rgba(255, 244, 190, 0.92)';
    ctx.fillText(corner.label, x, y);
  }
  ctx.restore();

  // Sector gates: slim chequered ticks across the road where each sector
  // ends, so a driver can see the timing lines they are chasing. The
  // gates come from the track's own boundaries, the same ones the timer
  // uses, so the paint and the clock never disagree.
  for (const gate of sectorBoundaries(track.length)) {
    const p = track.pointAt(gate);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle + Math.PI / 2);
    const sq = (ROAD_HALF * 2) / 8;
    for (let c = 0; c < 8; c++) {
      ctx.fillStyle = c % 2 === 0 ? '#151515' : '#f5f2ea';
      ctx.fillRect(-ROAD_HALF + c * sq, -4, sq, 8);
    }
    ctx.restore();
  }

  // Tyre stacks, then trees with a soft shadow.
  for (const st of scenery.stacks) {
    ctx.fillStyle = st.tone > 0.5 ? '#d8402f' : '#e8e4da';
    ctx.beginPath(); ctx.arc(st.x, st.y, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2b2b2e';
    ctx.beginPath(); ctx.arc(st.x, st.y, 4.5, 0, Math.PI * 2); ctx.fill();
  }
  for (const t of scenery.trees) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(t.x + 6, t.y + 8, t.r, t.r * 0.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = t.tone > 0.5 ? '#3c6b2f' : '#477a35';
    ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath(); ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.55, 0, Math.PI * 2); ctx.fill();
  }
  return cv;
}

export function makeSkidLayer() {
  const cv = document.createElement('canvas');
  cv.width = WORLD_W; cv.height = WORLD_H;
  return { cv, ctx: cv.getContext('2d'), last: new Map() };
}

export function stampSkids(layer, cars, sliding) {
  const ctx = layer.ctx;
  ctx.strokeStyle = 'rgba(22, 20, 18, 0.5)';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  for (const car of cars) {
    const key = car.index;
    const backX = car.x - Math.cos(car.angle) * 14;
    const backY = car.y - Math.sin(car.angle) * 14;
    const sideX = -Math.sin(car.angle) * 8, sideY = Math.cos(car.angle) * 8;
    const wheels = [
      [backX + sideX, backY + sideY],
      [backX - sideX, backY - sideY],
    ];
    if (sliding.includes(car)) {
      const prev = layer.last.get(key);
      if (prev) {
        ctx.beginPath();
        ctx.moveTo(prev[0][0], prev[0][1]); ctx.lineTo(wheels[0][0], wheels[0][1]);
        ctx.moveTo(prev[1][0], prev[1][1]); ctx.lineTo(wheels[1][0], wheels[1][1]);
        ctx.stroke();
      }
      layer.last.set(key, wheels);
    } else {
      layer.last.delete(key);
    }
  }
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(2, 4, CAR_LEN / 2, CAR_WID / 2 + 2, 0, 0, Math.PI * 2); ctx.fill();
  // Wheels, the front pair turned with the steering.
  ctx.fillStyle = '#191919';
  const wy = CAR_WID / 2;
  for (const [wx, wyy, front] of [[13, -wy, 1], [13, wy, 1], [-13, -wy, 0], [-13, wy, 0]]) {
    ctx.save();
    ctx.translate(wx, wyy);
    if (front) ctx.rotate(car.steerVis * 0.4);
    ctx.fillRect(-5, -2.6, 10, 5.2);
    ctx.restore();
  }
  // Body.
  ctx.fillStyle = car.def.color;
  ctx.beginPath();
  ctx.roundRect(-CAR_LEN / 2, -CAR_WID / 2, CAR_LEN, CAR_WID, 6);
  ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.roundRect(-CAR_LEN / 2, -CAR_WID / 2, 11, CAR_WID, 5);
  ctx.fill();
  // Silhouette extras per car: a wing, a stripe or a roof fin.
  ctx.fillStyle = car.def.trim;
  if (car.def.style === 'wing') {
    ctx.fillRect(-CAR_LEN / 2 - 2, -CAR_WID / 2 - 2.5, 5, CAR_WID + 5);
    ctx.fillRect(-6, -3.4, 17, 6.8);
  } else if (car.def.style === 'stripe') {
    ctx.fillRect(-CAR_LEN / 2, -3.4, CAR_LEN, 6.8);
  } else if (car.def.style === 'fin') {
    ctx.beginPath();
    ctx.moveTo(-4, 0); ctx.lineTo(-15, -6.5); ctx.lineTo(-15, 6.5); ctx.closePath(); ctx.fill();
    ctx.fillRect(-4, -3, 12, 6);
  } else {
    ctx.fillRect(-4, -3.4, 13, 6.8);
  }
  // Cockpit and nose.
  ctx.fillStyle = '#22303c';
  ctx.beginPath(); ctx.roundRect(-3, -6.4, 12, 12.8, 4); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(CAR_LEN / 2 - 4, -CAR_WID / 2 + 2.5, 2.6, 4.6);
  ctx.fillRect(CAR_LEN / 2 - 4, CAR_WID / 2 - 7.1, 2.6, 4.6);
  ctx.restore();
}

// Speed lines at the screen edges while the player is sliding fast:
// short white streaks that rush past the camera, so a drift reads as
// speed, not just a sideways car. They only appear while drifting above
// a brisk pace, and fade out as the car straightens up.
// A red edge glow while the player is off the road: the grass slows the
// car, and the vignette makes sure the driver notices why. It fades in
// with speed, so a slow cut across a corner barely tints the frame.
// Confetti over the finish: gold, white and orange pieces drifting down
// the screen once the flag has fallen, so the results table lands in a
// celebration rather than a quiet frame. The pieces are placed by a
// fixed hash of their index, so the same race time always shows the
// same fall — the screenshot stays deterministic.
function drawConfetti(ctx, raceTime) {
  const palette = ['#ffd75e', '#f5f2ea', '#e8873a', '#2fa8a0', '#8e4a7d'];
  const hash = (i) => {
    const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  ctx.save();
  for (let i = 0; i < 70; i++) {
    const x = hash(i) * VIEW_W;
    const fall = (hash(i + 70) * VIEW_H + raceTime * 70) % VIEW_H;
    const sway = Math.sin(raceTime * 2 + i) * 14;
    const size = 4 + hash(i + 140) * 5;
    ctx.fillStyle = palette[i % palette.length];
    ctx.globalAlpha = 0.9;
    ctx.save();
    ctx.translate(x + sway, fall);
    ctx.rotate(raceTime * (0.5 + hash(i + 210)) + i);
    ctx.fillRect(-size / 2, -size / 4, size, size / 2);
    ctx.restore();
  }
  ctx.restore();
}

function drawOffTrackVignette(ctx, player) {
  if (!player.offTrack) return;
  const strength = Math.min(0.5, 0.14 + player.speed / 620);
  const grad = ctx.createRadialGradient(
    VIEW_W / 2, VIEW_H / 2, Math.min(VIEW_W, VIEW_H) * 0.32,
    VIEW_W / 2, VIEW_H / 2, Math.max(VIEW_W, VIEW_H) * 0.72,
  );
  grad.addColorStop(0, 'rgba(216, 64, 47, 0)');
  grad.addColorStop(1, `rgba(216, 64, 47, ${strength})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

// A gold chevron over the race leader's car, so the eye can find the
// front of the field at a glance in a four-car pack.
function drawLeaderMark(ctx, leader) {
  if (!leader) return;
  ctx.save();
  ctx.translate(leader.x, leader.y - CAR_LEN / 2 - 14);
  ctx.fillStyle = '#ffd75e';
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-9, -5); ctx.lineTo(0, 5); ctx.lineTo(9, -5);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawSpeedLines(ctx, player) {
  if (!player.drifting || player.speed < 150) return;
  const strength = Math.min(1, (player.speed - 150) / 130);
  const heading = Math.atan2(player.vy, player.vx);
  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.34 * strength})`;
  ctx.lineWidth = 2.5;
  ctx.lineCap = 'round';
  for (let i = 0; i < 10; i++) {
    const a = heading + Math.PI + (i / 10 - 0.5) * 1.9;
    const r = 330 + (i % 3) * 70;
    const cx = VIEW_W / 2 + Math.cos(a) * r;
    const cy = VIEW_H / 2 + Math.sin(a) * r;
    const len = 26 + (i % 4) * 12;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(heading) * len, cy + Math.sin(heading) * len);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMinimap(ctx, track, cars) {
  const w = 218, h = 146, x0 = VIEW_W - w - 14, y0 = 12;
  ctx.fillStyle = 'rgba(12, 18, 10, 0.62)';
  ctx.beginPath(); ctx.roundRect(x0, y0, w, h, 10); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2; ctx.stroke();
  const sx = (w - 26) / track.worldW, sy = (h - 26) / track.worldH;
  const s = Math.min(sx, sy);
  const ox = x0 + (w - track.worldW * s) / 2, oy = y0 + (h - track.worldH * s) / 2;
  ctx.beginPath();
  track.pts.forEach(([x, y], i) => { const px = ox + x * s, py = oy + y * s; if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
  ctx.closePath();
  ctx.strokeStyle = '#e8e4da'; ctx.lineWidth = 5; ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.def.color;
    ctx.beginPath(); ctx.arc(ox + car.x * s, oy + car.y * s, car.index === 0 ? 5 : 4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.4; ctx.stroke();
  }
}

export function fmtTime(t) {
  if (t === null || t === undefined) return '—';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

export function renderFrame(ctx, view) {
  const { trackImg, skidCv, track, cars, player, camX, camY, order } = view;
  ctx.fillStyle = '#39592c';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  ctx.translate(VIEW_W / 2 - camX, VIEW_H / 2 - camY);
  ctx.drawImage(trackImg, 0, 0);
  ctx.drawImage(skidCv, 0, 0);
  for (const car of [...cars].sort((a, b) => a.index - b.index)) drawCar(ctx, car);
  drawLeaderMark(ctx, order[0]);
  ctx.restore();
  drawSpeedLines(ctx, player);
  drawOffTrackVignette(ctx, player);
  drawMinimap(ctx, track, cars);
  if (view.phase === 'finished') drawConfetti(ctx, view.raceTime);

  // HUD panels.
  document.getElementById('lap-line').textContent = `LAP ${Math.min(player.lap, LAPS)}/${LAPS}`;
  const pos = order.findIndex((c) => c === player) + 1;
  document.getElementById('pos-line').textContent = `POS ${pos}/${cars.length}`;
  document.getElementById('time-line').textContent = `TIME ${fmtTime(view.raceTime)}`;
  document.getElementById('best-line').textContent = `BEST ${fmtTime(player.bestLap)}`;
  const sectorEl = document.getElementById('sector-line');
  if (sectorEl) sectorEl.textContent = view.sectorText ?? 'SECTOR —';
  document.getElementById('speed-num').textContent = String(Math.round(player.speed * 0.62));
  document.getElementById('gear-line').textContent = player.offTrack ? 'ON THE GRASS!' : player.drifting ? 'DRIFTING' : 'SUNDOWN RING';
}
