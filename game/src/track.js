// Senja Circuit — the circuit itself: a Catmull-Rom spline baked into samples,
// plus the queries the cars need (nearest sample, tangent, curvature, lap math).

import { CONTROL, SAMPLES, TRACK_HALF, WORLD_W, WORLD_H } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Bake the closed spline into evenly indexed samples with tangent + curvature. */
export function buildTrack() {
  const n = CONTROL.length;
  const raw = [];
  const per = Math.floor(SAMPLES / n);
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let k = 0; k < per; k++) raw.push(catmullRom(p0, p1, p2, p3, k / per));
  }
  const count = raw.length;
  const pts = raw.map(([x, y], i) => {
    const a = raw[(i - 1 + count) % count];
    const b = raw[(i + 1) % count];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    return { x, y, tx: dx / len, ty: dy / len, angle: Math.atan2(dy, dx), curve: 0 };
  });
  // Curvature: how sharply the tangent turns, for kerbs and AI braking.
  for (let i = 0; i < count; i++) {
    const prev = pts[(i - 6 + count) % count].angle;
    const next = pts[(i + 6) % count].angle;
    let d = next - prev;
    while (d > Math.PI) d -= 2 * Math.PI;
    while (d < -Math.PI) d += 2 * Math.PI;
    pts[i].curve = d;
  }
  return { points: pts, count };
}

/** Signed lateral offset of a point from the centreline sample `i` (negative = left). */
export function lateralOffset(track, i, x, y) {
  const p = track.points[i];
  const dx = x - p.x;
  const dy = y - p.y;
  return dx * -p.ty + dy * p.tx;
}

/**
 * Nearest centreline sample to (x, y). The hint index is the car's last known
 * sample; the search walks a window around it and falls back to a full scan
 * only when the car is far from the hint (teleport / first frame).
 */
export function nearestSample(track, x, y, hint) {
  const { points, count } = track;
  let best = hint;
  let bestD = Infinity;
  const window = 60;
  for (let k = -window; k <= window; k++) {
    const i = (((hint + k) % count) + count) % count;
    const dx = points[i].x - x;
    const dy = points[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) { bestD = d; best = i; }
  }
  if (bestD > TRACK_HALF * TRACK_HALF * 9) {
    for (let i = 0; i < count; i++) {
      const dx = points[i].x - x;
      const dy = points[i].y - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** Point on the centreline at progress t in [0,1), plus a lateral offset. */
export function pointAt(track, t, offset = 0) {
  const idx = ((t % 1) + 1) % 1 * track.count;
  const i0 = Math.floor(idx) % track.count;
  const i1 = (i0 + 1) % track.count;
  const f = idx - Math.floor(idx);
  const a = track.points[i0];
  const b = track.points[i1];
  const x = a.x + (b.x - a.x) * f - a.ty * offset;
  const y = a.y + (b.y - a.y) * f + a.tx * offset;
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  return { x, y, angle };
}

/** Progress delta between two sample indices, wrapped to (-0.5, 0.5]. */
export function progressDelta(from, to, count) {
  let d = (to - from) / count;
  if (d > 0.5) d -= 1;
  if (d <= -0.5) d += 1;
  return d;
}

/** World bounds for the scenery layer. */
export function worldBounds() {
  return { w: WORLD_W, h: WORLD_H };
}
