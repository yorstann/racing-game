// Senja Circuit — the race itself: car physics, AI rivals, lap timing,
// particles and skid marks. The player drives a point-mass car with heading;
// the track is a centreline ribbon, so "off track" is a lateral distance.

import { AI_DEFS, PLAYER_COLORS, TOTAL_LAPS, TRACK_HALF } from './config.js';
import { lateralOffset, nearestSample, pointAt, progressDelta } from './track.js';

export const MAX_SPEED = 430; // px/s, ~ 250 km/h on the HUD scale
export const KMH = 0.58; // px/s -> km/h display factor

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

function makeCar(def, start) {
  return {
    name: def.name ?? 'You',
    color: def.color, roof: def.roof, number: def.number,
    x: start.x, y: start.y, angle: start.angle,
    speed: 0, sample: start.sample ?? 0, progress: start.progress ?? 0,
    lap: 1, finished: false, finishMs: null,
    lapStartMs: 0, lapTimes: [], bestLapMs: null,
    passed: [false, false, false], // checkpoints at 25/50/75% of the lap
    offTrack: false, drifting: false, steerVis: 0,
    skill: def.skill ?? 1,
  };
}

export function createWorld(track, seed) {
  let rngState = seed >>> 0 || 1;
  const rng = () => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return rngState / 4294967296;
  };

  const grid = { x: 0, y: 0, angle: 0, sample: 0, progress: 0 };
  const start = pointAt(track, 0.985, 0);
  grid.x = start.x; grid.y = start.y; grid.angle = start.angle; grid.sample = 0;

  const cars = [];
  // Grid slots: player at the back, AI ahead, staggered across the ribbon.
  const slots = [
    { t: 0.992, off: -26, def: { name: 'You', ...PLAYER_COLORS } },
    { t: 0.996, off: 26, def: AI_DEFS[0] },
    { t: 0.998, off: -26, def: AI_DEFS[1] },
    { t: 0.9995, off: 26, def: AI_DEFS[2] },
  ];
  for (const s of slots) {
    const p = pointAt(track, s.t, s.off);
    cars.push(makeCar(s.def, { x: p.x, y: p.y, angle: p.angle, sample: Math.floor(s.t * track.count), progress: s.t }));
  }
  const player = cars[0];

  const state = {
    track, cars, player,
    timeMs: 0, raceMs: 0, running: false, countdownMs: 0,
    particles: [], skids: [], dust: [],
    raceOver: false, results: null,
    bumpCooldown: 0,
  };

  function resetRace() {
    state.timeMs = 0; state.raceMs = 0; state.running = false;
    state.countdownMs = 3600; state.raceOver = false; state.results = null;
    state.particles.length = 0; state.skids.length = 0; state.dust.length = 0;
    for (let i = 0; i < cars.length; i++) {
      const s = slots[i];
      const p = pointAt(track, s.t, s.off);
      const c = cars[i];
      c.x = p.x; c.y = p.y; c.angle = p.angle; c.speed = 0;
      c.sample = Math.floor(s.t * track.count); c.progress = s.t;
      c.lap = 1; c.finished = false; c.finishMs = null;
      c.lapStartMs = 0; c.lapTimes = []; c.bestLapMs = null;
      c.passed = [false, false, false];
      c.offTrack = false; c.drifting = false;
    }
  }

  function spawnDust(x, y, n, color) {
    for (let i = 0; i < n; i++) {
      state.particles.push({
        x: x + (rng() - 0.5) * 14, y: y + (rng() - 0.5) * 14,
        vx: (rng() - 0.5) * 60, vy: (rng() - 0.5) * 60,
        life: 0.5 + rng() * 0.4, age: 0, size: 4 + rng() * 7, color,
      });
    }
  }

  function addSkid(car) {
    const bx = car.x - Math.cos(car.angle) * 12;
    const by = car.y - Math.sin(car.angle) * 12;
    const px = Math.cos(car.angle + Math.PI / 2);
    const py = Math.sin(car.angle + Math.PI / 2);
    state.skids.push({ x1: bx - px * 7, y1: by - py * 7, x2: bx + px * 7, y2: by + py * 7, life: 9 });
    if (state.skids.length > 420) state.skids.splice(0, state.skids.length - 420);
  }

  function crossCheckpoint(car, prog) {
    const marks = [0.25, 0.5, 0.75];
    for (let i = 0; i < 3; i++) {
      if (!car.passed[i] && prog >= marks[i] && prog < marks[i] + 0.3) car.passed[i] = true;
    }
  }

  /** Advance one car across the start line: lap bookkeeping. Returns 'lap' | 'finish' | null. */
  function lapCheck(car, prevProg, newProg) {
    crossCheckpoint(car, newProg);
    // Wrapped from near 1 back to near 0 = crossed the line.
    if (prevProg > 0.85 && newProg < 0.15) {
      if (car.passed.every(Boolean)) {
        const lapMs = state.raceMs - car.lapStartMs;
        car.lapTimes.push(lapMs);
        if (car.bestLapMs == null || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
        car.lapStartMs = state.raceMs;
        car.passed = [false, false, false];
        if (car.lap >= TOTAL_LAPS) {
          car.finished = true;
          car.finishMs = state.raceMs;
          return 'finish';
        }
        car.lap += 1;
        return 'lap';
      }
      // Crossed without all checkpoints (cut the course): no lap counted.
      car.passed = [false, false, false];
    }
    return null;
  }

  function stepPlayer(dt, input) {
    const c = player;
    if (c.finished) { c.speed = Math.max(0, c.speed - 200 * dt); }
    const prevProg = c.progress;
    const prevSample = c.sample;

    let throttle = 0;
    if (input.up) throttle = 1;
    if (input.down) throttle = c.speed > 20 ? -1 : -0.45; // brake, or reverse when slow
    const accel = 300;
    const brake = 560;
    if (throttle > 0) c.speed += accel * dt * (1 - c.speed / (MAX_SPEED * 1.06));
    else if (throttle < 0) c.speed += (c.speed > 0 ? -brake : accel * 0.45) * dt;
    else c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), 90 * dt);

    // Steering: sharper at low speed, gentler flat-out; no steering while stopped.
    const spd = Math.abs(c.speed);
    const steerInput = (input.left ? -1 : 0) + (input.right ? 1 : 0);
    const steerRate = 2.9 * clamp(spd / 120, 0, 1) * (1 - clamp(spd / MAX_SPEED, 0, 1) * 0.45);
    c.angle += steerInput * steerRate * dt * Math.sign(c.speed || 1);
    c.steerVis += ((steerInput || 0) - c.steerVis) * Math.min(1, dt * 10);

    // Off-track: soft sand and grass drag the car and throw dust.
    const near = nearestSample(track, c.x, c.y, c.sample);
    c.sample = near.index;
    const lat = lateralOffset(track, near.index, c.x, c.y);
    c.offTrack = Math.abs(lat) > TRACK_HALF - 4;
    if (c.offTrack) {
      c.speed -= Math.sign(c.speed) * Math.min(Math.abs(c.speed), 260 * dt);
      c.speed = clamp(c.speed, -120, 300);
      if (spd > 60 && Math.random() < 0.5) spawnDust(c.x, c.y, 1, '#c9a06a');
    }
    // Drifting: hard steering at speed lays rubber.
    c.drifting = Math.abs(steerInput) > 0 && spd > 240 && !c.offTrack;
    if (c.drifting) addSkid(c);

    // Move, then keep the car inside the ribbon (edge = wall with a thud).
    c.x += Math.cos(c.angle) * c.speed * dt;
    c.y += Math.sin(c.angle) * c.speed * dt;
    const near2 = nearestSample(track, c.x, c.y, c.sample);
    c.sample = near2.index;
    const lat2 = lateralOffset(track, near2.index, c.x, c.y);
    const limit = TRACK_HALF + 4;
    if (Math.abs(lat2) > limit) {
      const p = track.points[near2.index];
      const over = Math.abs(lat2) - limit;
      const nx = -p.ty * Math.sign(lat2);
      const ny = p.tx * Math.sign(lat2);
      c.x -= nx * over; c.y -= ny * over;
      // Kill the into-wall velocity, keep the along-track part.
      const vn = Math.cos(c.angle) * nx + Math.sin(c.angle) * ny;
      if (vn * c.speed > 0) c.speed *= 0.55;
      if (Math.abs(c.speed) > 120 && state.bumpCooldown <= 0) {
        state.bumpCooldown = 0.4;
        spawnDust(c.x, c.y, 6, '#ffb347');
        return 'bump';
      }
    }
    c.progress = near2.index / track.count;
    const ev = lapCheck(c, prevProg, c.progress);
    if (ev === 'lap' || ev === 'finish') return ev;
    return null;
  }

  function stepAI(car, dt) {
    if (car.finished) { car.speed = Math.max(0, car.speed - 200 * dt); }
    const prevProg = car.progress;
    // Target speed: slower in corners (curvature), plus per-driver skill.
    const ahead = track.points[(car.sample + 26) % track.count];
    const corner = Math.abs(ahead.curve);
    let target = MAX_SPEED * car.skill * (1 - clamp(corner * 1.6, 0, 0.45));
    // Gentle rubber-banding keeps the pack together for a real race.
    const gap = player.progress + (player.lap - 1) - (car.progress + (car.lap - 1));
    if (gap > 0.06) target *= 1.07;
    else if (gap < -0.06) target *= 0.93;
    if (car.speed < target) car.speed += 300 * dt;
    else car.speed -= 220 * dt;
    car.speed = clamp(car.speed, 0, MAX_SPEED);

    // Follow the centreline with a slow weave for a human feel.
    const weave = Math.sin((state.timeMs / 1000) * 0.7 + car.number.charCodeAt(0)) * 18;
    const look = pointAt(track, car.progress + 0.012, weave);
    const want = Math.atan2(look.y - car.y, look.x - car.x);
    car.angle += clamp(angleDiff(want, car.angle), -2.4 * dt, 2.4 * dt);
    car.x += Math.cos(car.angle) * car.speed * dt;
    car.y += Math.sin(car.angle) * car.speed * dt;
    const near = nearestSample(track, car.x, car.y, car.sample);
    car.sample = near.index;
    car.progress = near.index / track.count;
    return lapCheck(car, prevProg, car.progress);
  }

  function collideCars(dt) {
    for (let i = 0; i < cars.length; i++) {
      for (let j = i + 1; j < cars.length; j++) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        const min = 34;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2;
          const nx = dx / d;
          const ny = dy / d;
          a.x -= nx * push; a.y -= ny * push;
          b.x += nx * push; b.y += ny * push;
          const avg = (a.speed + b.speed) / 2;
          a.speed = avg * 0.96; b.speed = avg * 0.96;
        }
      }
    }
  }

  /** Autopilot: steer the player along the racing line (used for staged shots and ?auto=1). */
  function autopilotInput() {
    const c = player;
    const look = pointAt(track, c.progress + 0.02, 0);
    const want = Math.atan2(look.y - c.y, look.x - c.x);
    const d = angleDiff(want, c.angle);
    const ahead = track.points[(c.sample + 30) % track.count];
    const braking = Math.abs(ahead.curve) > 0.55 && Math.abs(c.speed) > 260;
    return { up: !braking, down: braking, left: d < -0.06, right: d > 0.06 };
  }

  function step(dt, input, events) {
    state.timeMs += dt * 1000;
    state.bumpCooldown = Math.max(0, state.bumpCooldown - dt);
    if (state.countdownMs > 0) {
      const before = Math.ceil(state.countdownMs / 1000);
      state.countdownMs -= dt * 1000;
      const after = Math.ceil(Math.max(0, state.countdownMs) / 1000);
      if (after !== before) events.push(after === 0 ? 'go' : 'count');
      if (state.countdownMs <= 0) { state.running = true; state.countdownMs = 0; }
      return;
    }
    if (!state.running || state.raceOver) return;
    state.raceMs += dt * 1000;
    const effInput = input.auto ? autopilotInput() : input;
    const ev = stepPlayer(dt, effInput);
    if (ev === 'lap') events.push('lap');
    if (ev === 'finish') events.push('playerFinish');
    if (ev === 'bump') events.push('bump');
    for (let i = 1; i < cars.length; i++) {
      const aev = stepAI(cars[i], dt);
      if (aev === 'finish') events.push('aiFinish');
    }
    collideCars(dt);
    // Particles and skid fade.
    for (const p of state.particles) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    state.particles = state.particles.filter((p) => p.age < p.life);
    for (const s of state.skids) s.life -= dt;
    state.skids = state.skids.filter((s) => s.life > 0);

    if (cars.every((c) => c.finished) || (player.finished && state.raceMs - (player.finishMs ?? 0) > 9000)) {
      finishRace();
    }
  }

  function finishRace() {
    if (state.raceOver) return;
    state.raceOver = true;
    state.running = false;
    const order = [...cars].sort((a, b) => {
      if (a.finished && b.finished) return (a.finishMs ?? 0) - (b.finishMs ?? 0);
      if (a.finished) return -1;
      if (b.finished) return 1;
      return (b.lap + b.progress) - (a.lap + a.progress);
    });
    state.results = {
      order: order.map((c, i) => ({
        name: c.name, color: c.color, number: c.number,
        place: i + 1, totalMs: c.finishMs, bestLapMs: c.bestLapMs, lapTimes: c.lapTimes,
      })),
      playerPlace: order.indexOf(player) + 1,
    };
  }

  /** Race position right now (1 = leading), by laps + progress. */
  function positionOf(car) {
    const score = (c) => (c.finished ? 100 + (c.lap - 1) - (c.finishMs ?? 0) / 1e9 : (c.lap - 1) + c.progress);
    const s = score(car);
    return 1 + cars.filter((c) => c !== car && score(c) > s).length;
  }

  return {
    state, resetRace, step, autopilotInput,
    positionOf,
    /** Stage a finished race for the results screenshot (fake but plausible times). */
    stageResults() {
      resetRace();
      state.countdownMs = 0; state.running = false; state.raceOver = true;
      const base = [102400, 104900, 108300, 112700];
      const names = ['You', 'Rani', 'Bimo', 'Sari'];
      state.results = {
        order: cars.map((c, i) => ({
          name: names[i], color: c.color, number: c.number, place: i + 1,
          totalMs: base[i], bestLapMs: Math.round(base[i] / 3) - 1200 + i * 300,
          lapTimes: [Math.round(base[i] / 3) - 800, Math.round(base[i] / 3) + 200, Math.round(base[i] / 3) + 600],
        })),
        playerPlace: 1,
      };
      // Park the cars just past the line for the backdrop.
      cars.forEach((c, i) => {
        const p = pointAt(track, 0.01 + i * 0.004, i % 2 ? -24 : 24);
        c.x = p.x; c.y = p.y; c.angle = p.angle; c.speed = 0; c.lap = 3;
      });
      player.lap = 3;
    },
    /** Stage a mid-race moment by fast-forwarding the autopilot. */
    stageMidRace(seconds) {
      resetRace();
      state.countdownMs = 0; state.running = true;
      const events = [];
      const dt = 1 / 60;
      for (let i = 0; i < Math.round(seconds / dt); i++) {
        this.step(dt, { up: false, down: false, left: false, right: false, auto: true }, events);
        if (state.raceOver) break;
      }
    },
  };
}
