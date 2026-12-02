// The Sundown Ring: a kidney-shaped circuit built from a Catmull-Rom loop
// through twelve control points — a bottom start straight, a tight hairpin
// on the left, an S-curve across the top and a fast final sweep. The dense
// centreline carries an arc-length table, so a car's race progress, its
// distance from the road's edge and the cornering speed of the road ahead
// are all cheap lookups.

import { WORLD_W, WORLD_H, ROAD_HALF } from './config.js';
import { mulberry32, gaussian } from './random.js';

const CONTROL = [
  [840, 905], [1180, 895], [1445, 790], [1505, 500], [1360, 265], [1095, 165],
  [775, 235], [530, 140], [295, 235], [180, 480], [225, 745], [490, 915],
];

// A lap is timed in three sectors, split by distance along the ring, so a
// driver can see where time was won or lost instead of only the whole lap.
// The splits sit on the straights, never mid-corner, so a sector time
// measures driving, not where the boundary happened to fall.
export const SECTOR_COUNT = 3;

// The ring's named corners, as fractions of a lap from the start line:
// the hairpin bites on the left, the S-curves dance across the top, and
// the final sweep brings the field home down the start straight.
export const CORNER_NAMES = [
  { at: 0.16, label: 'HAIRPIN' },
  { at: 0.47, label: 'S-CURVES' },
  { at: 0.82, label: 'FINAL SWEEP' },
];

// Which sector a distance along the ring falls in: 0, 1 or 2, wrapping
// past the line back to the first sector of the next lap.
export function sectorIndex(s, length) {
  const wrapped = ((s % length) + length) % length;
  const sector = Math.floor((wrapped / length) * SECTOR_COUNT);
  return Math.min(SECTOR_COUNT - 1, sector);
}

// The corner name nearest a distance along the ring, if one is close
// enough to signpost — within a twelfth of a lap either way.
export function cornerNameAt(s, length) {
  const frac = (((s % length) + length) % length) / length;
  let best = null, bestD = Infinity;
  for (const corner of CORNER_NAMES) {
    const d = Math.abs(corner.at - frac);
    const wrapped = Math.min(d, 1 - d);
    if (wrapped < bestD) { bestD = wrapped; best = corner; }
  }
  return bestD <= 1 / 12 ? best.label : null;
}

// The sector gates as distances along the ring: where each sector ends
// and the next begins, so painters and timers agree on the same lines
// instead of each dividing the lap their own way.
export function sectorBoundaries(length) {
  const gates = [];
  for (let s = 1; s < SECTOR_COUNT; s++) gates.push((s / SECTOR_COUNT) * length);
  return gates;
}

// The ring measured, for anything that wants to talk about it: how long
// a lap is, how fast the slowest corner is and where it sits, how long
// the longest straight runs, and how many named corners there are.
// Everything is derived from the built centreline, so the numbers stay
// true if the control points ever move.
export function trackFacts(track) {
  const L = track.length;
  let slowest = { s: 0, v: Infinity };
  let longestStraight = { s: 0, run: 0 };
  let runStart = 0;
  let prevFast = false;
  for (let s = 0; s < L; s += 4) {
    const idx = track.pointAt(s).index;
    const v = track.cornerSpeedAt(idx);
    if (v < slowest.v) slowest = { s, v };
    const fast = v > 290;
    if (fast && !prevFast) runStart = s;
    if (!fast && prevFast) {
      const run = s - runStart;
      if (run > longestStraight.run) longestStraight = { s: runStart, run };
    }
    prevFast = fast;
  }
  if (prevFast) {
    const run = L - runStart;
    if (run > longestStraight.run) longestStraight = { s: runStart, run };
  }
  return {
    length: L,
    lengthKm: (L / 1000).toFixed(2),
    slowest,
    longestStraight,
    corners: CORNER_NAMES.length,
    sectors: SECTOR_COUNT,
  };
}

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = [];
  const n = CONTROL.length;
  const STEPS = 26;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i + n - 1) % n], p1 = CONTROL[i], p2 = CONTROL[(i + 1) % n], p3 = CONTROL[(i + 2) % n];
    for (let j = 0; j < STEPS; j++) pts.push(catmullRom(p0, p1, p2, p3, j / STEPS));
  }
  // Arc lengths and per-point corner sharpness (heading change per unit length).
  const count = pts.length;
  const cum = new Array(count + 1).fill(0);
  for (let i = 0; i < count; i++) {
    const a = pts[i], b = pts[(i + 1) % count];
    cum[i + 1] = cum[i] + Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const length = cum[count];
  const sharp = new Array(count).fill(0);
  for (let i = 0; i < count; i++) {
    const a = pts[(i + count - 1) % count], b = pts[i], c = pts[(i + 1) % count];
    const h1 = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const h2 = Math.atan2(c[1] - b[1], c[0] - b[0]);
    let d = h2 - h1;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    sharp[i] = Math.abs(d) / Math.max(1, cum[i + 1] - cum[i]);
  }
  // Smooth the sharpness so AI drivers brake for a corner, not a point.
  const smooth = new Array(count).fill(0);
  for (let i = 0; i < count; i++) {
    let best = 0;
    for (let k = -6; k <= 10; k++) best = Math.max(best, sharp[(i + k + count) % count]);
    smooth[i] = best;
  }

  function pointAt(s) {
    s = ((s % length) + length) % length;
    let lo = 0, hi = count;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (cum[mid + 1] < s) lo = mid + 1; else hi = mid; }
    const i = lo, a = pts[i], b = pts[(i + 1) % count];
    const seg = Math.max(1e-6, cum[i + 1] - cum[i]);
    const t = (s - cum[i]) / seg;
    return {
      x: a[0] + (b[0] - a[0]) * t,
      y: a[1] + (b[1] - a[1]) * t,
      angle: Math.atan2(b[1] - a[1], b[0] - a[0]),
      index: i,
    };
  }

  // The nearest centreline point to (x, y), searching around a hint index.
  function nearest(x, y, hint) {
    let bestI = hint, bestD = Infinity;
    for (let k = -14; k <= 14; k++) {
      const i = (hint + k + count * 2) % count;
      const dx = pts[i][0] - x, dy = pts[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; bestI = i; }
    }
    // One widening pass in case the car jumped further than the window.
    if (bestD > 60 * 60) {
      for (let i = 0; i < count; i += 3) {
        const dx = pts[i][0] - x, dy = pts[i][1] - y;
        const d = dx * dx + dy * dy;
        if (d < bestD) { bestD = d; bestI = i; }
      }
    }
    const p = pts[bestI], q = pts[(bestI + 1) % count];
    const ex = q[0] - p[0], ey = q[1] - p[1];
    const segLen2 = Math.max(1e-6, ex * ex + ey * ey);
    let t = ((x - p[0]) * ex + (y - p[1]) * ey) / segLen2;
    t = Math.max(0, Math.min(1, t));
    const cx = p[0] + ex * t, cy = p[1] + ey * t;
    const s = cum[bestI] + Math.sqrt(segLen2) * t;
    // Signed side: positive to the left of the direction of travel.
    const side = (ex * (y - p[1]) - ey * (x - p[0])) >= 0 ? 1 : -1;
    return { s, dist: Math.hypot(x - cx, y - cy), side, index: bestI };
  }

  function cornerSpeedAt(index) {
    // Map sharpness to a target speed: straights full, hairpin slow.
    const sh = smooth[((index % count) + count) % count];
    return Math.max(88, Math.min(305, 305 - sh * 2600));
  }

  return { pts, count, length, pointAt, nearest, cornerSpeedAt, halfWidth: ROAD_HALF, worldW: WORLD_W, worldH: WORLD_H };
}

// Scenery that never touches the road: trees, tyre stacks and the grandstand,
// placed with the meeting's seed and kept a margin away from the asphalt.
export function buildScenery(track, seed) {
  const rnd = mulberry32(seed);
  const trees = [];
  let guard = 0;
  while (trees.length < 64 && guard++ < 900) {
    const x = 40 + rnd() * (WORLD_W - 80);
    const y = 40 + rnd() * (WORLD_H - 80);
    const near = track.nearest(x, y, Math.floor(rnd() * track.count));
    // Tree sizes cluster around a middle size instead of spreading flat:
    // a bell-shaped draw keeps the forest looking grown, not dealt.
    const size = 13 + Math.abs(gaussian(rnd)) * 9;
    if (near.dist > ROAD_HALF + 42) trees.push({ x, y, r: size, tone: rnd() });
  }
  const stacks = [];
  guard = 0;
  while (stacks.length < 16 && guard++ < 600) {
    const s = rnd() * track.length;
    const p = track.pointAt(s);
    const side = rnd() < 0.5 ? -1 : 1;
    const off = ROAD_HALF + 13;
    stacks.push({ x: p.x - Math.sin(p.angle) * off * side, y: p.y + Math.cos(p.angle) * off * side, tone: rnd() });
  }
  return { trees, stacks };
}
