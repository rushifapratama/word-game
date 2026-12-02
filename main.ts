// LETTER LOOM — the entry program (Node 22, standard library only).
//
// It hands the game in: it copies this repository's game/ (plain static files
// a desktop browser loads offline — game/index.html and its ES modules, no
// library and no network request) and screenshots/ into the output directory,
// then writes /output/dossier.json with the vendored make.fun library, the
// summary the judge reads.
//
//   node main.ts                       build into $MAKEFUN_OUTPUT_DIR, or /output
//   node main.ts --check               build into a throwaway directory, rebuild
//                                      the dossier from it and compare byte for
//                                      byte, then report every gate problem found
//   node main.ts --summary             build, then print the entry's file/byte summary
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Deterministic: the same repository always writes the same bytes — the copy
// is byte for byte and buildDossier is a pure function of the files.

import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const args = new Set(process.argv.slice(2));
const wantCheck = args.has('--check');
const wantSummary = args.has('--summary');
const outDir = wantCheck
  ? mkdtempSync(join(tmpdir(), 'letter-loom-check-'))
  : (process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

// The scorer's own caps (reference/gate.json): game/ is at most 993 entries and
// 48 MiB, screenshots/ at most 4 images of 256 KiB each, and the dossier text at
// most 160 KiB — the caps below refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function isPngOrJpeg(path: string): boolean {
  const head = readFileSync(path).subarray(0, 8);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return head.equals(png) || (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff);
}

/** Walk a directory tree and return every entry's relative path and size. */
function walkTree(root: string): { path: string; bytes: number; isDir: boolean }[] {
  const found: { path: string; bytes: number; isDir: boolean }[] = [];
  const stack = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    const dir = rel === '' ? root : join(root, rel);
    let entries: ReturnType<typeof readdirSync>;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      const full = join(root, path);
      if (entry.isDirectory()) {
        found.push({ path, bytes: 0, isDir: true });
        stack.push(path);
      } else if (entry.isFile()) {
        found.push({ path, bytes: statSync(full).size, isDir: false });
      } else {
        found.push({ path, bytes: 0, isDir: false });
      }
    }
  }
  return found.sort((a, b) => (a.path < b.path ? -1 : 1));
}

/** Copy game/ and screenshots/ into out, then write dossier.json. */
function build(out: string): void {
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(refusalReport(out, err));
    process.exitCode = 1;
    throw err;
  }
}

/**
 * Every gate problem in a built output directory, one line each: the caps the
 * scorer would refuse on (game size/count, index.html size, screenshot count,
 * size and format), so a local --check reads them before the entry is sent.
 */
function gateProblems(out: string): string[] {
  const problems: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const gameRoot = join(out, 'game');
  if (!existsSync(gameRoot) || !lstatSync(gameRoot).isDirectory()) {
    problems.push('game/ is missing or not a directory');
  } else {
    const entries = walkTree(gameRoot);
    if (entries.length > 993) problems.push(`game/ has ${n(entries.length)} entries (max 993)`);
    const bytes = entries.filter((e) => !e.isDir).reduce((sum, e) => sum + e.bytes, 0);
    if (bytes > 50331648) problems.push(`game/ files total ${n(bytes)} bytes (max 48 MiB)`);
    const index = entries.find((e) => e.path === 'index.html');
    if (!index) problems.push('game/index.html is missing');
    else if (index.bytes > 1048576) problems.push(`game/index.html is ${n(index.bytes)} bytes (max 1 MiB)`);
    for (const entry of entries) {
      if (Buffer.byteLength(entry.path) > 1000) problems.push(`game/${entry.path}: path over 1,000 bytes`);
    }
  }
  const shotsRoot = join(out, 'screenshots');
  if (!existsSync(shotsRoot) || !lstatSync(shotsRoot).isDirectory()) {
    problems.push('screenshots/ is missing or not a directory');
  } else {
    const shots = readdirSync(shotsRoot)
      .filter((name) => !name.startsWith('.') && lstatSync(join(shotsRoot, name)).isFile())
      .sort();
    if (shots.length < 3 || shots.length > 4) problems.push(`screenshots/ holds ${shots.length} images (need 3 or 4)`);
    for (const name of shots) {
      const full = join(shotsRoot, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) problems.push(`screenshots/${name}: bad name`);
      if (statSync(full).size > 262144) problems.push(`screenshots/${name} is ${n(statSync(full).size)} bytes (max 256 KiB)`);
      if (!isPngOrJpeg(full)) problems.push(`screenshots/${name} is neither PNG nor JPEG`);
    }
  }
  const dossierPath = join(out, 'dossier.json');
  if (!existsSync(dossierPath)) {
    problems.push('dossier.json was not written');
  } else {
    const dossier = readFileSync(dossierPath);
    if (dossier.length > 1572864) problems.push(`dossier.json is ${n(dossier.length)} bytes (max 1.5 MiB)`);
    const rebuilt = buildDossier(out, caps);
    if (!dossier.equals(Buffer.from(rebuilt))) problems.push('dossier.json does not match a fresh buildDossier run');
  }
  return problems;
}

/** What main.ts prints on stderr when buildDossier refuses: the gate problems plus its own words. */
function refusalReport(out: string, err: Error): string {
  let found: string[] = [];
  try {
    found = gateProblems(out);
  } catch {
    // A file that went away mid-walk: buildDossier's own words still follow.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}

/** Print a short summary of a built output directory. */
function printSummary(out: string): void {
  const gameEntries = walkTree(join(out, 'game'));
  const gameFiles = gameEntries.filter((e) => !e.isDir);
  const gameBytes = gameFiles.reduce((sum, e) => sum + e.bytes, 0);
  const shots = readdirSync(join(out, 'screenshots'))
    .filter((name) => !name.startsWith('.'))
    .sort()
    .map((name) => ({ name, bytes: statSync(join(out, 'screenshots', name)).size }));
  const dossierBytes = statSync(join(out, 'dossier.json')).size;
  const lines = [
    `game/: ${gameFiles.length} files, ${gameBytes.toLocaleString('en-US')} bytes`,
    ...gameFiles.map((f) => `  game/${f.path} (${f.bytes.toLocaleString('en-US')} bytes)`),
    `screenshots/: ${shots.length} images`,
    ...shots.map((s) => `  screenshots/${s.name} (${s.bytes.toLocaleString('en-US')} bytes)`),
    `dossier.json: ${dossierBytes.toLocaleString('en-US')} bytes`,
  ];
  console.log(lines.join('\n'));
}

try {
  build(outDir);
} catch {
  if (!wantCheck) process.exit(1);
  console.error('check: build failed');
  process.exit(1);
}

if (wantCheck) {
  const problems = gateProblems(outDir);
  rmSync(outDir, { recursive: true, force: true });
  if (problems.length > 0) {
    console.error(`check: FAILED (${problems.length} problem${problems.length === 1 ? '' : 's'}):`);
    for (const problem of problems) console.error(`  ${problem}`);
    process.exit(1);
  }
  console.log('check: OK — dossier matches a fresh buildDossier run; game, screenshots and caps all pass.');
} else if (wantSummary) {
  printSummary(outDir);
}
