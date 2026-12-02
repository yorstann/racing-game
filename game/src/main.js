// Senja Circuit — boot and the one loop: read input, advance the world in
// fixed 1/60 s steps, paint. Screens: title, countdown, race, pause, results.
// ?shot=start|play|end (with &seed=N) stages a scene for a screenshot and
// sets window.__shotReady. ?auto=1 lets the autopilot drive the player.

import { TOTAL_LAPS, VIEW_W, VIEW_H } from './config.js';
import { buildTrack } from './track.js';
import { createWorld, KMH } from './world.js';
import { createRenderer, SCREEN_TITLE, SCREEN_COUNT, SCREEN_RACE, SCREEN_PAUSE, SCREEN_RESULTS } from './render.js';
import { createInput, ACTION } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const auto = params.get('auto') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : (Math.floor(Math.random() * 4294967296) || 7);

const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const track = buildTrack();
const world = createWorld(track, seed);
const renderer = createRenderer(canvas, track);
const input = createInput(canvas);
const audio = createAudio();

let screen = SCREEN_TITLE;
let bestMs = readBest();
let cam = { x: 1300, y: 900 };
let camAngle = 0;
let hover = null;
let last = performance.now();
let accumulator = 0;
let flashUntil = 0;
let lastLapShown = 1;
let soundOn = true;

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem('senja-best-lap') ?? '0', 10) || 0; }
  catch { return 0; }
}
function saveBest(value) {
  try { window.localStorage.setItem('senja-best-lap', String(value)); }
  catch { /* storage off: best lap lasts this visit only */ }
}

function setStatus(text) {
  statusEl.textContent = text;
}

function startRace() {
  audio.unlock();
  world.resetRace();
  screen = SCREEN_COUNT;
  lastLapShown = 1;
  setStatus('Race starting. Three laps of the Senja Circuit.');
}

function showResults() {
  screen = SCREEN_RESULTS;
  const r = world.state.results;
  if (r && r.playerPlace === 1) audio.fanfare();
  if (world.state.player.bestLapMs && (bestMs === 0 || world.state.player.bestLapMs < bestMs)) {
    bestMs = world.state.player.bestLapMs;
    saveBest(bestMs);
  }
  setStatus(`Race complete. You finished ${r ? r.playerPlace : '?'} of 4.`);
}

/** React to world events (lap, finish, countdown beeps). */
function handleEvents(events) {
  for (const ev of events) {
    if (ev === 'count') audio.countBeep(false);
    if (ev === 'go') { audio.countBeep(true); setStatus('Go!'); }
    if (ev === 'lap') {
      audio.lapBeep();
      const p = world.state.player;
      if (p.lap > lastLapShown) {
        lastLapShown = p.lap;
        world.state.flash = p.lap >= TOTAL_LAPS ? 'FINAL LAP' : `LAP ${p.lap}`;
        world.state.flashUntil = performance.now() / 1000 + 2;
        setStatus(`Lap ${p.lap} of ${TOTAL_LAPS}.`);
      }
    }
    if (ev === 'playerFinish') {
      world.state.flash = 'FINISH!';
      world.state.flashUntil = performance.now() / 1000 + 2.5;
      setStatus('You crossed the finish line.');
    }
    if (ev === 'bump') audio.bump();
  }
}

function update(dt, tSec) {
  // Global keys.
  if (input.consume('mute')) {
    soundOn = !audio.toggleMute();
  }
  if (screen === SCREEN_TITLE) {
    if (input.consume('confirm')) startRace();
  } else if (screen === SCREEN_RACE || screen === SCREEN_COUNT) {
    if (input.consume('pause')) {
      screen = SCREEN_PAUSE;
      audio.engineOff();
      setStatus('Paused.');
    }
    if (input.consume('restart')) startRace();
  } else if (screen === SCREEN_PAUSE) {
    if (input.consume('pause') || input.consume('confirm')) {
      screen = world.state.countdownMs > 0 ? SCREEN_COUNT : SCREEN_RACE;
    }
    if (input.consume('restart')) startRace();
  } else if (screen === SCREEN_RESULTS) {
    if (input.consume('restart') || input.consume('confirm')) startRace();
  }

  // Mouse clicks on this frame's buttons are handled after paint registers them.
  const click = input.consumeClick();
  if (click) handleClick(click);

  // Advance the world.
  if (screen === SCREEN_COUNT || screen === SCREEN_RACE) {
    const events = [];
    world.step(dt, { ...ACTION, auto }, events);
    handleEvents(events);
    if (screen === SCREEN_COUNT && world.state.running) screen = SCREEN_RACE;
    if (world.state.raceOver && screen !== SCREEN_RESULTS) showResults();
    const p = world.state.player;
    audio.engine(Math.min(1, Math.abs(p.speed) / 430), p.drifting, p.offTrack);
  } else {
    audio.engineOff();
  }

  // Camera: follow the player, eased; on the title it drifts over the coast.
  if (screen === SCREEN_TITLE) {
    const t = tSec * 0.05;
    cam.x = 1300 + Math.sin(t) * 220;
    cam.y = 900 + Math.cos(t * 0.7) * 120;
  } else {
    const p = world.state.player;
    const k = 1 - Math.pow(0.001, dt);
    cam.x += (p.x + Math.cos(p.angle) * 60 - cam.x) * k;
    cam.y += (p.y + Math.sin(p.angle) * 60 - cam.y) * k;
  }
  camAngle = world.state.player.angle;
}

function handleClick(click) {
  // Buttons are re-registered each paint into `currentButtons`.
  for (const b of currentButtons) {
    if (click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h) {
      audio.unlock();
      if (b.id === 'start' || b.id === 'again' || b.id === 'restart') startRace();
      else if (b.id === 'resume') screen = world.state.countdownMs > 0 ? SCREEN_COUNT : SCREEN_RACE;
      else if (b.id === 'quit') { screen = SCREEN_TITLE; setStatus('Senja Circuit. Press Enter to race.'); }
      else if (b.id === 'sound') { soundOn = !audio.toggleMute(); }
      return;
    }
  }
}

let currentButtons = [];

function frame(now) {
  const tSec = now / 1000;
  let dt = (now - last) / 1000;
  last = now;
  if (dt > MAX_FRAME) dt = MAX_FRAME;
  accumulator += dt;
  let steps = 0;
  while (accumulator >= STEP && steps < 5) {
    update(STEP, tSec);
    accumulator -= STEP;
    steps++;
  }
  if (steps === 5) accumulator = 0;

  // Hover state for buttons: track the last mouse position.
  world.soundOn = soundOn;
  const btns = renderer.draw(world, screen, cam, hover, tSec);
  currentButtons = btns;
  input.setButtons(btns);
  requestAnimationFrame(frame);
}

canvas.addEventListener('mousemove', (e) => {
  const r = canvas.getBoundingClientRect();
  const x = (e.clientX - r.left) * (canvas.width / r.width);
  const y = (e.clientY - r.top) * (canvas.height / r.height);
  hover = null;
  for (const b of currentButtons) {
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) hover = b.id;
  }
});

// Debug handle for playtesting: state, not cheats for the player.
window.__senja = {
  screen: () => screen,
  state: () => {
    const w = world.state;
    const p = w.player;
    return {
      screen, lap: p.lap, speedKmh: Math.round(Math.abs(p.speed) * KMH),
      progress: +p.progress.toFixed(3), position: world.positionOf(p),
      raceMs: Math.round(w.raceMs), countdownMs: Math.round(w.countdownMs),
      raceOver: w.raceOver, finished: p.finished,
      player: { x: Math.round(p.x), y: Math.round(p.y), sample: p.sample },
      ai: w.cars.slice(1).map((c) => ({ name: c.name, lap: c.lap, progress: +c.progress.toFixed(3), finished: c.finished })),
      results: w.results,
    };
  },
  start: () => startRace(),
  bestLapMs: () => bestMs,
};

if (shot) {
  // Staged screenshot mode: paint the scene twice, then signal readiness.
  const staged = stageShot(shot, seed);
  screen = staged.screen;
  cam = staged.cam;
  // Rebind the staged world into the shared handles the renderer reads.
  world.state = staged.world.state;
  world.resetRace = staged.world.resetRace;
  world.step = staged.world.step;
  world.positionOf = staged.world.positionOf;
  world.stageResults = staged.world.stageResults;
  world.stageMidRace = staged.world.stageMidRace;
  world.autopilotInput = staged.world.autopilotInput;
  world.soundOn = true;
  let painted = 0;
  function paint() {
    renderer.draw(world, screen, cam, null, performance.now() / 1000);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
} else {
  setStatus('Senja Circuit. Press Enter or click Start Race.');
  requestAnimationFrame(frame);
}
