// Senja Circuit — staged scenes for the screenshots. Each one sets the game
// into a real state of its own code (title, mid-race, results) and paints it
// twice, then sets window.__shotReady so the screenshot tool can capture it.

import { buildTrack } from './track.js';
import { createWorld } from './world.js';

export function stageShot(name, seed) {
  const track = buildTrack();
  const world = createWorld(track, seed);
  if (name === 'start') {
    return { track, world, screen: 'title', cam: { x: 1300, y: 900 } };
  }
  if (name === 'play') {
    // Fast-forward the autopilot ~26 seconds so the player is mid-pack,
    // mid-lap, at speed, with rivals in frame.
    world.stageMidRace(26);
    const p = world.state.player;
    return { track, world, screen: 'race', cam: { x: p.x, y: p.y } };
  }
  if (name === 'end') {
    world.stageResults();
    const p = world.state.player;
    return { track, world, screen: 'results', cam: { x: p.x, y: p.y } };
  }
  return { track, world, screen: 'title', cam: { x: 1300, y: 900 } };
}
