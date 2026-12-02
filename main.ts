// EMBERCORE hand-in program (Node 22+, standard library only).
//
// The game itself is the static site in game/ (index.html plus ES modules, no
// build step, no network). This program copies game/ and screenshots/ into
// the output directory and writes dossier.json there using the vendored
// make.fun library, so the grader receives exactly what was played locally.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

// Files we write should be readable by whoever collects /output afterwards,
// whatever umask this process was started with.
process.umask(0o022);

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The grader gives this program 10 seconds a run. Copying a few hundred
// kilobytes takes milliseconds, so this guard only ever fires on a stuck
// filesystem — it reports the overrun instead of hanging silently.
const startedAt = Date.now();
const TIME_BUDGET_MS = 8000;

function reportElapsed(): void {
  const elapsed = Date.now() - startedAt;
  if (elapsed > TIME_BUDGET_MS) {
    console.error(`EMBERCORE hand-in warning: ${elapsed} ms elapsed, over the ${TIME_BUDGET_MS} ms internal budget.`);
  }
}

mkdirSync(outDir, { recursive: true, mode: 0o755 });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true, mode: 0o755 });
const shotsHere = join(here, 'screenshots');
if (existsSync(shotsHere)) {
  cpSync(shotsHere, join(outDir, 'screenshots'), { recursive: true });
}

// The caps mirror the scorer's limits: at most 4 screenshots of 256 KiB, at
// most 993 entries and 48 MiB under game/, no game/ path over 1000 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

// Make everything inside the output tree world-readable: directories 0755,
// files 0644. The output root itself is never touched — in the grader it is
// a mount point owned by another user, so chmod-ing it would fail with
// EPERM. Every chmod here is best-effort: a single failure must never abort
// the hand-in, and directories we create already carry mode 0755.
function tryChmod(path: string, mode: number): void {
  try {
    chmodSync(path, mode);
  } catch {
    // Best effort only: leave the entry as copied and keep going.
  }
}

function openTree(dir: string): void {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      tryChmod(path, 0o755);
      openTree(path);
    } else if (entry.isFile()) {
      tryChmod(path, 0o644);
    }
  }
}

function countHandedInFiles(dir: string): { gameFiles: number; screenshots: number } {
  let gameFiles = 0;
  let screenshots = 0;
  const walk = (current: string, prefix: string): void => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      if (entry.isDirectory()) walk(join(current, entry.name), rel);
      else if (entry.isFile()) {
        if (rel.startsWith('game/')) gameFiles += 1;
        else if (rel.startsWith('screenshots/')) screenshots += 1;
      }
    }
  };
  walk(dir, '');
  return { gameFiles, screenshots };
}

try {
  const dossier = buildDossier(outDir, caps);
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  openTree(outDir);
  const handedIn = countHandedInFiles(outDir);
  console.log(
    `EMBERCORE handed in: ${handedIn.gameFiles} game files and ${handedIn.screenshots} screenshots copied to ${outDir}, dossier.json is ${Buffer.byteLength(dossier)} bytes.`,
  );
  reportElapsed();
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(outDir, caps, err));
  process.exitCode = 1;
}

// ---- refusal report -------------------------------------------------------
// buildDossier stops at the first problem it finds. When it refuses, walk
// the output tree and list every file with its size, flagging anything over
// a cap, so a local run shows all the fixes needed in one pass.

interface OutputFile {
  path: string;
  bytes: number;
}

function listOutputFiles(dir: string, prefix = ''): OutputFile[] {
  const found: OutputFile[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) found.push(...listOutputFiles(full, rel));
    else if (entry.isFile()) found.push({ path: rel, bytes: statSync(full).size });
  }
  return found;
}

function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  const lines: string[] = [
    `main.ts: no dossier.json written: buildDossier refused this entry (${err.message})`,
    'output tree:',
  ];
  let files: OutputFile[] = [];
  try {
    files = listOutputFiles(dir).sort((a, b) => a.path.localeCompare(b.path));
  } catch {
    lines.push('  (output tree could not be listed)');
    return lines.join('\n');
  }

  const maxShotBytes = caps.screenshots?.max_bytes ?? 262144;
  const maxShots = caps.screenshots?.max ?? 4;
  const maxGameFiles = caps.game_max_files ?? 993;
  const maxGameBytes = caps.game_max_bytes ?? 50331648;
  const maxPathBytes = caps.game_path_max_bytes ?? 1000;

  let shotCount = 0;
  let gameFiles = 0;
  let gameBytes = 0;
  for (const file of files) {
    const flags: string[] = [];
    if (file.path.startsWith('screenshots/')) {
      shotCount += 1;
      if (file.bytes > maxShotBytes) flags.push(`screenshot over ${maxShotBytes} bytes`);
    }
    if (file.path.startsWith('game/')) {
      gameFiles += 1;
      gameBytes += file.bytes;
      const rel = file.path.slice('game/'.length);
      if (Buffer.byteLength(rel) > maxPathBytes) flags.push(`game path over ${maxPathBytes} bytes`);
      if (file.bytes > maxGameBytes) flags.push(`single file over ${maxGameBytes} bytes`);
    }
    lines.push(`  ${file.path} — ${file.bytes} bytes${flags.length > 0 ? `  <-- ${flags.join('; ')}` : ''}`);
  }

  if (shotCount > maxShots) lines.push(`  <-- ${shotCount} screenshots (max ${maxShots})`);
  if (gameFiles > maxGameFiles) lines.push(`  <-- ${gameFiles} game files (max ${maxGameFiles})`);
  if (gameBytes > maxGameBytes) lines.push(`  <-- game/ totals ${gameBytes} bytes (max ${maxGameBytes})`);
  if (!files.some((f) => f.path === 'game/index.html')) lines.push('  <-- game/index.html is missing');
  if (shotCount === 0) lines.push('  <-- screenshots/ holds no image');

  return lines.join('\n');
}
