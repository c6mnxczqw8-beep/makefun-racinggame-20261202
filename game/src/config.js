// Sundown Ring GP — shared constants: the world, the meeting format and the field.

export const VIEW_W = 1280;
export const VIEW_H = 800;
export const WORLD_W = 1680;
export const WORLD_H = 1120;

export const LAPS = 3;
export const ROAD_HALF = 47;          // half the road's width, world units
export const CAR_LEN = 40;
export const CAR_WID = 21;

// Car physics, per second.
export const ENGINE = 265;            // acceleration at full throttle
export const BRAKE = 330;
export const REVERSE_MAX = 55;
export const TOP_SPEED = 305;         // world units a second on the road
export const GRASS_TOP = 118;         // ... and on the grass
export const DRAG = 0.55;             // rolling drag coefficient
export const GRIP = 9.5;              // lateral grip: how fast velocity aligns to heading
export const DRIFT_GRIP = 2.9;        // grip while the handbrake is held —
// raised from 2.6 so a drift stays steerable instead of washing wide;
// the tail still steps out, but the car answers the wheel sooner.
export const STEER = 2.45;            // steering rate, radians a second at full lock

// The field: name, paint, silhouette extras and AI temperament.
export const FIELD = [
  { name: 'YOU', color: '#f3e2b3', trim: '#e8873a', style: 'wing', skill: 1.0 },
  { name: 'TEAL', color: '#2fa8a0', trim: '#eafaf8', style: 'stripe', skill: 0.965 },
  { name: 'PLUM', color: '#8e4a7d', trim: '#f6d8ee', style: 'fin', skill: 0.945 },
  { name: 'SLATE', color: '#5d6b7a', trim: '#dfe7ee', style: 'plain', skill: 0.925 },
];
