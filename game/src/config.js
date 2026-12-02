// Senja Circuit — shared constants, track shape and palette.
// A sunset coastal circuit: one closed loop hugging a beach on its south
// straight and a lagoon on its north side. All original art and names.

export const WORLD_W = 2600;
export const WORLD_H = 1750;
export const TRACK_HALF = 58; // half the asphalt width, in world pixels
export const TOTAL_LAPS = 3;
export const VIEW_W = 1280;
export const VIEW_H = 720;

// Control points of the circuit centreline, in order around the loop.
// The start/finish straight is the long bottom run (points 0..4).
export const CONTROL = [
  [430, 1180], [760, 1380], [1180, 1420], [1620, 1380], [2060, 1400],
  [2330, 1160], [2390, 820], [2210, 520], [1860, 380], [1460, 430],
  [1200, 640], [920, 470], [570, 420], [310, 640], [270, 920],
];

// How many centreline samples the spline is baked into.
export const SAMPLES = 900;

export const PLAYER_COLORS = {
  body: '#ff5a2a', roof: '#d63d12', trim: '#ffd166', number: '7',
};
export const AI_DEFS = [
  { name: 'Rani', color: '#19b8a6', roof: '#0e7d70', number: '12', skill: 0.94 },
  { name: 'Bimo', color: '#8b5cf6', roof: '#6a3fd4', number: '23', skill: 0.90 },
  { name: 'Sari', color: '#f5c518', roof: '#c79a08', number: '41', skill: 0.86 },
];

export const PALETTE = {
  grassLight: '#8aa860', grassDark: '#74914e', sand: '#e8c98f', sandDark: '#d9b878',
  sea: '#2e7f9e', seaDeep: '#1f5f7d', seaFoam: '#bfe8ef',
  asphalt: '#3b3f47', asphaltEdge: '#2b2e35', kerbRed: '#d94f3d', kerbWhite: '#f2ead8',
  line: '#e8e4d2', startLine: '#111111',
  sunsetTop: '#ff9a52', sunsetMid: '#ff6b6b', sunsetLow: '#7b2f8b',
};

export const fmtTime = (ms) => {
  if (ms == null || !Number.isFinite(ms)) return '--:--.---';
  const total = Math.max(0, Math.round(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const rem = total % 1000;
  return `${m}:${String(s).padStart(2, '0')}.${String(rem).padStart(3, '0')}`;
};

export const ordinal = (n) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);
