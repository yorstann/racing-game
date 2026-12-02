// Senja Circuit — everything on screen: the sunset coast, the ribbon of
// asphalt, the cars, the HUD and every menu. One canvas, 1280x720.

import { PALETTE, TRACK_HALF, VIEW_W, VIEW_H, TOTAL_LAPS, fmtTime, ordinal } from './config.js';
import { pointAt } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNT = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSE = 'pause';
export const SCREEN_RESULTS = 'results';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function seeded(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createRenderer(canvas, track) {
  const ctx = canvas.getContext('2d');
  const pts = track.points;
  const N = track.count;

  // --- scenery: palms and tyre stacks placed once, kept off the asphalt ---
  const rng = seeded(20261203);
  const palms = [];
  const tyres = [];
  let guard = 0;
  while (palms.length < 46 && guard++ < 3000) {
    const x = 60 + rng() * 2480;
    const y = 60 + rng() * 1630;
    let ok = true;
    for (let i = 0; i < N; i += 6) {
      const dx = pts[i].x - x;
      const dy = pts[i].y - y;
      if (dx * dx + dy * dy < (TRACK_HALF + 55) * (TRACK_HALF + 55)) { ok = false; break; }
    }
    if (ok) palms.push({ x, y, s: 0.8 + rng() * 0.5, a: rng() * Math.PI * 2 });
  }
  const tyreSpots = [0.06, 0.2, 0.33, 0.47, 0.6, 0.74, 0.88];
  for (const t of tyreSpots) {
    const p = pointAt(track, t, TRACK_HALF + 26);
    tyres.push({ x: p.x, y: p.y });
    const q = pointAt(track, t + 0.004, -(TRACK_HALF + 26));
    tyres.push({ x: q.x, y: q.y });
  }

  // Minimap: track outline pre-scaled into a 220x150 box.
  const mm = { x: 0, y: 0, w: 220, h: 148, pts: [] };
  {
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const p of pts) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
    const sx = (mm.w - 16) / (maxX - minX);
    const sy = (mm.h - 16) / (maxY - minY);
    const s = Math.min(sx, sy);
    const ox = (mm.w - (maxX - minX) * s) / 2;
    const oy = (mm.h - (maxY - minY) * s) / 2;
    for (let i = 0; i < N; i += 4) {
      mm.pts.push([ox + (pts[i].x - minX) * s, oy + (pts[i].y - minY) * s]);
    }
    mm.mapX = (x) => ox + (x - minX) * s;
    mm.mapY = (y) => oy + (y - minY) * s;
  }

  function tracePath(scale = 1) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < N; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  }

  function drawGround(cam, tSec) {
    // Grass base with a soft sunset wash.
    const g = ctx.createLinearGradient(0, cam.y - 400, 0, cam.y + 500);
    g.addColorStop(0, '#7d9b52');
    g.addColorStop(0.6, '#8aa860');
    g.addColorStop(1, '#9aab62');
    ctx.fillStyle = g;
    ctx.fillRect(cam.x - 700, cam.y - 450, 1400, 950);
    // Sea along the north edge with slow rolling foam lines.
    const sea = ctx.createLinearGradient(0, 0, 0, 360);
    sea.addColorStop(0, PALETTE.seaDeep);
    sea.addColorStop(1, PALETTE.sea);
    ctx.fillStyle = sea;
    ctx.fillRect(cam.x - 700, -40, 1400, 380);
    ctx.strokeStyle = 'rgba(191,232,239,0.55)';
    ctx.lineWidth = 3;
    for (let w = 0; w < 4; w++) {
      const wy = 60 + w * 80 + Math.sin(tSec * 0.7 + w * 1.7) * 8;
      ctx.beginPath();
      for (let x = cam.x - 700; x <= cam.x + 700; x += 40) {
        const y = wy + Math.sin(x * 0.012 + tSec * 1.3 + w) * 6;
        if (x === cam.x - 700) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Sand strip between sea and grass.
    ctx.fillStyle = PALETTE.sand;
    ctx.fillRect(cam.x - 700, 340, 1400, 46);
    ctx.fillStyle = 'rgba(217,184,120,0.8)';
    for (let x = 0; x < 2600; x += 90) {
      ctx.beginPath();
      ctx.ellipse(x + 20, 372, 26, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTrack() {
    // Kerbs: red/white blocks on the sharp corners.
    ctx.lineCap = 'butt';
    for (let i = 0; i < N; i++) {
      if (Math.abs(pts[i].curve) < 0.16) continue;
      const j = (i + 1) % N;
      const seg = Math.floor(i / 7) % 2 === 0;
      ctx.strokeStyle = seg ? PALETTE.kerbRed : PALETTE.kerbWhite;
      ctx.lineWidth = 10;
      ctx.beginPath();
      const nx = -pts[i].ty, ny = pts[i].tx;
      ctx.moveTo(pts[i].x + nx * (TRACK_HALF + 2), pts[i].y + ny * (TRACK_HALF + 2));
      ctx.lineTo(pts[j].x + nx * (TRACK_HALF + 2), pts[j].y + ny * (TRACK_HALF + 2));
      ctx.stroke();
    }
    // Asphalt ribbon with a dark shoulder.
    ctx.lineJoin = 'round';
    ctx.strokeStyle = PALETTE.asphaltEdge;
    ctx.lineWidth = TRACK_HALF * 2 + 12;
    tracePath(); ctx.stroke();
    ctx.strokeStyle = PALETTE.asphalt;
    ctx.lineWidth = TRACK_HALF * 2;
    tracePath(); ctx.stroke();
    // Edge lines.
    ctx.strokeStyle = 'rgba(232,228,210,0.85)';
    ctx.lineWidth = 3;
    ctx.setLineDash([]);
    for (const side of [-1, 1]) {
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const p = pts[i % N];
        const x = p.x + -p.ty * side * (TRACK_HALF - 8);
        const y = p.y + p.tx * side * (TRACK_HALF - 8);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    // Centre dashes.
    ctx.strokeStyle = 'rgba(232,228,210,0.5)';
    ctx.lineWidth = 4;
    ctx.setLineDash([26, 34]);
    tracePath(); ctx.stroke();
    ctx.setLineDash([]);
    // Start/finish: a checkered band across the ribbon at sample 0.
    const p0 = pts[0];
    const nx = -p0.ty, ny = p0.tx;
    const alongX = p0.tx, alongY = p0.ty;
    for (let r = -2; r < 2; r++) {
      for (let c = 0; c < 8; c++) {
        const cx = p0.x + nx * (c - 4) * 14.5 + alongX * r * 14.5;
        const cy = p0.y + ny * (c - 4) * 14.5 + alongY * r * 14.5;
        ctx.fillStyle = (r + c) % 2 === 0 ? '#f5f2e8' : '#161616';
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(p0.angle);
        ctx.fillRect(-7.5, -7.5, 15, 15);
        ctx.restore();
      }
    }
  }

  function drawScenery() {
    // Tyre stacks.
    for (const t of tyres) {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(t.x + 3, t.y + 4, 16, 12, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#22252b';
      ctx.beginPath(); ctx.arc(t.x, t.y, 13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#3a3e46';
      ctx.beginPath(); ctx.arc(t.x, t.y, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#191b1f';
      ctx.beginPath(); ctx.arc(t.x, t.y, 4, 0, Math.PI * 2); ctx.fill();
    }
    // Palm trees: shadow, trunk, five fronds, coconuts.
    for (const p of palms) {
      const s = p.s;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(p.x + 6 * s, p.y + 8 * s, 20 * s, 10 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#8a6b46';
      ctx.lineWidth = 5 * s;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + 6 * s, p.y - 16 * s); ctx.stroke();
      ctx.fillStyle = '#3f8f4f';
      for (let f = 0; f < 5; f++) {
        const a = p.a + (f / 5) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(p.x + 6 * s + Math.cos(a) * 15 * s, p.y - 16 * s + Math.sin(a) * 15 * s, 16 * s, 6 * s, a, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#6b4a2a';
      ctx.beginPath(); ctx.arc(p.x + 4 * s, p.y - 14 * s, 3.5 * s, 0, Math.PI * 2); ctx.fill();
    }
    // Grandstand beside the start straight.
    const gs = pointAt(track, 0.965, -(TRACK_HALF + 130));
    ctx.save();
    ctx.translate(gs.x, gs.y);
    ctx.rotate(gs.angle);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    rr(ctx, -170, 2, 340, 60, 8); ctx.fill();
    ctx.fillStyle = '#5b3a6e';
    rr(ctx, -170, -8, 340, 60, 8); ctx.fill();
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 12; i++) { ctx.fillRect(-160 + i * 28, 2, 16, 12); }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SENJA GRANDSTAND', 0, 44);
    ctx.restore();
  }

  function drawSkids(skids) {
    ctx.strokeStyle = 'rgba(20,18,16,0.5)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (const s of skids) {
      ctx.globalAlpha = Math.min(0.55, s.life / 9);
      ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function drawCar(car, isPlayer, tSec) {
    ctx.save();
    ctx.translate(car.x, car.y);
    // Soft shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(3, 5, 22, 13, car.angle, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(car.angle);
    // Body.
    ctx.fillStyle = car.color;
    rr(ctx, -20, -11, 40, 22, 7); ctx.fill();
    // Nose + spoiler.
    ctx.fillStyle = car.roof;
    ctx.fillRect(14, -9, 6, 18);
    ctx.fillRect(-22, -12, 4, 24);
    // Roof + windshield.
    ctx.fillStyle = car.roof;
    rr(ctx, -6, -8, 14, 16, 4); ctx.fill();
    ctx.fillStyle = 'rgba(190,230,255,0.9)';
    ctx.fillRect(6, -7, 4, 14);
    ctx.fillRect(-8, -7, 3, 14);
    // Number + trim.
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(car.number, 1, 0);
    ctx.fillStyle = car.trim ?? '#ffffff';
    ctx.fillRect(-20, -11, 40, 2);
    // Headlight glow at speed.
    if (isPlayer) {
      const glow = ctx.createRadialGradient(20, 0, 2, 20, 0, 60);
      glow.addColorStop(0, 'rgba(255,240,180,0.35)');
      glow.addColorStop(1, 'rgba(255,240,180,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(24, 0, 60, -0.5, 0.5); ctx.fill();
    }
    ctx.restore();
    // Player marker: a small floating chevron so the eye finds its car.
    if (isPlayer) {
      const bob = Math.sin(tSec * 4) * 3;
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.moveTo(car.x, car.y - 34 + bob);
      ctx.lineTo(car.x - 8, car.y - 46 + bob);
      ctx.lineTo(car.x + 8, car.y - 46 + bob);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#7a4d00';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  function drawParticles(particles) {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.life) * 0.7;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 + p.age), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function panel(x, y, w, h, alpha = 0.72) {
    ctx.fillStyle = `rgba(16,12,28,${alpha})`;
    rr(ctx, x, y, w, h, 12); ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.35)';
    ctx.lineWidth = 1.5;
    rr(ctx, x, y, w, h, 12); ctx.stroke();
  }

  function drawHUD(world, screen, tSec) {
    const w = world.state;
    const p = w.player;
    const pos = world.positionOf(p);
    ctx.textBaseline = 'alphabetic';
    // Lap counter, top-left.
    panel(18, 16, 210, 64);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`LAP ${Math.min(p.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 34, 46);
    ctx.fillStyle = '#fff';
    ctx.font = '13px sans-serif';
    ctx.fillText('SENJA CIRCUIT', 34, 66);
    // Position, top-centre.
    panel(VIEW_W / 2 - 70, 16, 140, 64);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(ordinal(pos), VIEW_W / 2, 50);
    ctx.fillStyle = '#ffd166';
    ctx.font = '13px sans-serif';
    ctx.fillText('POSITION', VIEW_W / 2, 68);
    // Speed, top-right.
    panel(VIEW_W - 228, 16, 210, 64);
    const kmh = Math.round(Math.abs(p.speed) * 0.58);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${kmh}`, VIEW_W - 76, 50);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('km/h', VIEW_W - 34, 50);
    // Speed bar.
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    rr(ctx, VIEW_W - 212, 62, 178, 8, 4); ctx.fill();
    ctx.fillStyle = kmh > 200 ? '#ff5a2a' : '#19b8a6';
    rr(ctx, VIEW_W - 212, 62, 178 * Math.min(1, Math.abs(p.speed) / 430), 8, 4); ctx.fill();
    // Lap times, bottom-right.
    panel(VIEW_W - 258, VIEW_H - 108, 240, 92);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('CURRENT', VIEW_W - 242, VIEW_H - 82);
    ctx.fillText('LAST', VIEW_W - 242, VIEW_H - 58);
    ctx.fillText('BEST', VIEW_W - 242, VIEW_H - 34);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 14px monospace';
    const cur = w.running && !w.raceOver ? fmtTime(w.raceMs - p.lapStartMs) : fmtTime(0);
    ctx.fillText(cur, VIEW_W - 150, VIEW_H - 82);
    ctx.fillText(fmtTime(p.lapTimes[p.lapTimes.length - 1]), VIEW_W - 150, VIEW_H - 58);
    ctx.fillText(fmtTime(p.bestLapMs), VIEW_W - 150, VIEW_H - 34);
    // Minimap, bottom-left.
    panel(18, VIEW_H - 166, 252, 150);
    ctx.save();
    ctx.translate(34, VIEW_H - 150);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 8;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    mm.pts.forEach(([x, y], i) => { if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.closePath(); ctx.stroke();
    ctx.strokeStyle = '#e8e4d2';
    ctx.lineWidth = 3;
    ctx.stroke();
    // Finish marker on the minimap.
    ctx.fillStyle = '#fff';
    ctx.fillRect(mm.mapX(pts[0].x) - 3, mm.mapY(pts[0].y) - 3, 6, 6);
    for (const c of w.cars) {
      ctx.fillStyle = c.color;
      ctx.beginPath();
      ctx.arc(mm.mapX(c.x), mm.mapY(c.y), c === p ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('TRACK MAP', 34, VIEW_H - 156);
    // Countdown.
    if (screen === SCREEN_COUNT) {
      const n = Math.ceil(w.countdownMs / 1000);
      ctx.fillStyle = 'rgba(16,12,28,0.45)';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      ctx.fillStyle = n === 0 ? '#19b8a6' : '#ffd166';
      ctx.font = 'bold 140px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(n === 0 ? 'GO!' : String(n), VIEW_W / 2, VIEW_H / 2 + 50);
    }
    // Lap / finish flashes.
    if (w.flash && w.flashUntil > tSec) {
      ctx.fillStyle = '#ffd166';
      ctx.font = 'bold 44px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(w.flash, VIEW_W / 2, 150);
    }
  }

  function button(x, y, w, h, label, hot) {
    ctx.fillStyle = hot ? '#ff5a2a' : 'rgba(255,90,42,0.85)';
    rr(ctx, x, y, w, h, 12); ctx.fill();
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 2;
    rr(ctx, x, y, w, h, 12); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2, y + h / 2 + 8);
    return { x, y, w, h };
  }

  function drawTitle(world, hover) {
    // Sunset sky over the whole screen, then the track peeking through.
    const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
    sky.addColorStop(0, '#2b1a4d');
    sky.addColorStop(0.45, '#b23a6b');
    sky.addColorStop(0.75, '#ff7a4d');
    sky.addColorStop(1, '#ffc46b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    // Sun, high on the right so the title and buttons stay clear.
    const sun = ctx.createRadialGradient(1085, 210, 10, 1085, 210, 240);
    sun.addColorStop(0, 'rgba(255,236,170,0.95)');
    sun.addColorStop(0.4, 'rgba(255,180,90,0.55)');
    sun.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#ffedb0';
    ctx.beginPath(); ctx.arc(1085, 210, 58, 0, Math.PI * 2); ctx.fill();
    // Sea strip at the bottom with a little boat.
    ctx.fillStyle = '#2e7f9e';
    ctx.fillRect(0, 560, VIEW_W, 160);
    ctx.strokeStyle = 'rgba(191,232,239,0.6)';
    ctx.lineWidth = 2;
    for (let w = 0; w < 3; w++) {
      ctx.beginPath();
      for (let x = 0; x <= VIEW_W; x += 30) {
        const y = 600 + w * 40 + Math.sin(x * 0.02 + w * 2) * 5;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.fillStyle = '#5b3a6e';
    ctx.beginPath();
    ctx.moveTo(950, 620); ctx.lineTo(1010, 620); ctx.lineTo(990, 640); ctx.lineTo(970, 640);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(980, 620); ctx.lineTo(980, 585); ctx.lineTo(1005, 612); ctx.closePath(); ctx.fill();
    // Title.
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.font = 'bold 92px sans-serif';
    ctx.fillText('SENJA CIRCUIT', VIEW_W / 2 + 4, 184);
    ctx.fillStyle = '#fff';
    ctx.fillText('SENJA CIRCUIT', VIEW_W / 2, 180);
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('A SUNSET COASTAL RACE  ·  3 LAPS  ·  4 DRIVERS', VIEW_W / 2, 228);
    ctx.fillStyle = '#fff';
    ctx.font = '18px sans-serif';
    ctx.fillText('Outrun Rani, Bimo and Sari as the sun drops into the sea.', VIEW_W / 2, 262);
    // Buttons.
    const btns = [];
    btns.push({ id: 'start', ...button(VIEW_W / 2 - 140, 330, 280, 60, 'START RACE', hover === 'start') });
    btns.push({ id: 'sound', ...button(VIEW_W / 2 - 140, 404, 280, 48, world.soundOn ? 'SOUND: ON' : 'SOUND: OFF', hover === 'sound') });
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = '15px sans-serif';
    ctx.fillText('Arrows / WASD to drive  ·  P pause  ·  R restart  ·  M mute', VIEW_W / 2, 500);
    ctx.fillText('Press Enter or click START RACE', VIEW_W / 2, 524);
    return btns;
  }

  function drawPause(world, hover) {
    ctx.fillStyle = 'rgba(16,12,28,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 56px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', VIEW_W / 2, 260);
    const btns = [];
    btns.push({ id: 'resume', ...button(VIEW_W / 2 - 140, 320, 280, 56, 'RESUME', hover === 'resume') });
    btns.push({ id: 'restart', ...button(VIEW_W / 2 - 140, 392, 280, 56, 'RESTART RACE', hover === 'restart') });
    btns.push({ id: 'quit', ...button(VIEW_W / 2 - 140, 464, 280, 56, 'QUIT TO TITLE', hover === 'quit') });
    return btns;
  }

  function drawResults(world, hover) {
    const res = world.state.results;
    ctx.fillStyle = 'rgba(16,12,28,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 54px sans-serif';
    ctx.fillText('RACE COMPLETE', VIEW_W / 2, 110);
    const win = res.playerPlace === 1;
    ctx.fillStyle = win ? '#19b8a6' : '#fff';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText(win ? 'YOU WIN THE SENJA CIRCUIT!' : `You finished ${ordinal(res.playerPlace)} of 4`, VIEW_W / 2, 152);
    // Results table.
    panel(VIEW_W / 2 - 330, 180, 660, 260);
    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = '#ffd166';
    ctx.textAlign = 'left';
    ctx.fillText('POS', VIEW_W / 2 - 300, 214);
    ctx.fillText('DRIVER', VIEW_W / 2 - 230, 214);
    ctx.fillText('TOTAL', VIEW_W / 2 + 60, 214);
    ctx.fillText('BEST LAP', VIEW_W / 2 + 200, 214);
    ctx.strokeStyle = 'rgba(255,209,102,0.4)';
    ctx.beginPath(); ctx.moveTo(VIEW_W / 2 - 300, 226); ctx.lineTo(VIEW_W / 2 + 300, 226); ctx.stroke();
    res.order.forEach((r, i) => {
      const y = 262 + i * 42;
      ctx.fillStyle = r.name === 'You' ? '#ffd166' : '#fff';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(ordinal(r.place), VIEW_W / 2 - 300, y);
      ctx.fillStyle = r.color;
      ctx.beginPath(); ctx.arc(VIEW_W / 2 - 218, y - 7, 9, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = r.name === 'You' ? '#ffd166' : '#fff';
      ctx.fillText(`${r.name}  #${r.number}`, VIEW_W / 2 - 200, y);
      ctx.font = '17px monospace';
      ctx.fillText(fmtTime(r.totalMs), VIEW_W / 2 + 60, y);
      ctx.fillText(fmtTime(r.bestLapMs), VIEW_W / 2 + 200, y);
    });
    const btns = [];
    btns.push({ id: 'again', ...button(VIEW_W / 2 - 290, 480, 280, 56, 'RACE AGAIN', hover === 'again') });
    btns.push({ id: 'quit', ...button(VIEW_W / 2 + 10, 480, 280, 56, 'QUIT TO TITLE', hover === 'quit') });
    return btns;
  }

  return {
    /**
     * Paint one frame. `screen` picks the overlay; `cam` is the world-space
     * centre the camera looks at; `hover` is the id of the hovered button.
     */
    draw(world, screen, cam, hover, tSec) {
      ctx.save();
      ctx.clearRect(0, 0, VIEW_W, VIEW_H);
      if (screen === SCREEN_TITLE) {
        const btns = drawTitle(world, hover);
        ctx.restore();
        return btns;
      }
      // World-space view.
      const scale = 1;
      ctx.translate(VIEW_W / 2, VIEW_H / 2);
      ctx.scale(scale, scale);
      ctx.translate(-cam.x, -cam.y);
      drawGround(cam, tSec);
      drawTrack();
      drawSkids(world.state.skids);
      drawScenery();
      drawParticles(world.state.particles);
      for (const c of world.state.cars) drawCar(c, c === world.state.player, tSec);
      ctx.restore();
      // Screen-space HUD and overlays.
      if (screen === SCREEN_RACE || screen === SCREEN_COUNT || screen === SCREEN_PAUSE) {
        drawHUD(world, screen, tSec);
      }
      if (screen === SCREEN_PAUSE) return drawPause(world, hover);
      if (screen === SCREEN_RESULTS) return drawResults(world, hover);
      return [];
    },
  };
}
