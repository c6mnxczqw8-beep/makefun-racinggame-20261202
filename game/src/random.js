// A tiny seeded random source (mulberry32): the same seed grows the same
// circuit scenery and the same staged scenes, every run.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickSeed() {
  const raw = new URLSearchParams(location.search).get('seed');
  const n = raw === null ? NaN : Number(raw);
  return Number.isFinite(n) ? n : 20261202;
}

// A bell-shaped draw from a seeded source, by the Box–Muller pair: two
// uniform draws become one roughly normal value, centred on 0 with a
// spread near 1, so scenery sizes and wander cluster instead of
// spreading flat. The second draw of each pair is kept for next time.
export function gaussian(rnd) {
  if (gaussian.spare !== undefined) {
    const v = gaussian.spare;
    gaussian.spare = undefined;
    return v;
  }
  let u = 0, v = 0;
  while (u === 0) u = rnd();
  v = rnd();
  const mag = Math.sqrt(-2 * Math.log(u));
  gaussian.spare = mag * Math.sin(2 * Math.PI * v);
  return mag * Math.cos(2 * Math.PI * v);
}

// Shuffle a list in place, Fisher–Yates, driven by the same seeded
// source, so a shuffled order is repeatable for a given seed.
export function shuffle(rnd, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = list[i];
    list[i] = list[j];
    list[j] = tmp;
  }
  return list;
}

// Pick one entry from a list with the seeded source, for the odd
// either/or a race meeting needs: which side a stack sits, which
// grandstand flag flies, that sort of small decision.
export function pick(rnd, list) {
  if (list.length === 0) return undefined;
  return list[Math.floor(rnd() * list.length)];
}
