// Senja Circuit — the hand-in program (Node 22, standard library only).
// It copies this repo's game/ and screenshots/ into the output directory and
// writes /output/dossier.json with buildDossier from the vendored make.fun
// library. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   MAKEFUN_OUTPUT_DIR=out node main.ts
//
// One rule matters more than the rest: in the grader's sandbox /output is a
// root-owned mount this program cannot remove, so the output directory itself
// is never deleted — only the entries inside it are cleared before copying.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

/** One-line summary of what is actually wrong, for a local run to read. */
function describeOutput(dir: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const gameDir = join(dir, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) problems.push('game/index.html is missing');
  const shotsDir = join(dir, 'screenshots');
  if (existsSync(shotsDir)) {
    for (const name of readdirSync(shotsDir).sort()) {
      const p = join(shotsDir, name);
      if (!lstatSync(p).isFile()) continue;
      const bytes = lstatSync(p).size;
      const max = caps.screenshots?.max_bytes ?? 262144;
      if (bytes > max) problems.push(`screenshots/${name} is ${bytes} bytes (max ${max})`);
    }
  } else {
    problems.push('screenshots/ is missing');
  }
  return problems;
}

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Make the output directory, then empty only what is inside it.
mkdirSync(out, { recursive: true });
for (const entry of readdirSync(out)) {
  rmSync(join(out, entry), { recursive: true, force: true });
}

const gameSrc = join(here, 'game');
const shotsSrc = join(here, 'screenshots');
if (!existsSync(gameSrc)) {
  console.error('main.ts: game/ is missing beside main.ts');
  process.exitCode = 1;
} else {
  cpSync(gameSrc, join(out, 'game'), { recursive: true });
  if (existsSync(shotsSrc)) cpSync(shotsSrc, join(out, 'screenshots'), { recursive: true });

  // The scorer's own caps: text shapes the dossier bytes; the rest refuse an
  // entry the scorer would refuse (more than 4 screenshots or one over
  // 256 KiB; more than 993 files in game/ or 48 MiB of game files in all,
  // or a path under game/ over 1000 bytes).
  const caps: DossierCaps = {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  };
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
    console.log(`main.ts: wrote ${join(out, 'dossier.json')}`);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: no dossier.json written: ${err.message}`);
      for (const line of describeOutput(out, caps)) console.error(`  ${line}`);
      process.exitCode = 1;
    } else {
      throw err;
    }
  }
}
