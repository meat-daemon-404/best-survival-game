// Emberkeep — the entrypoint (Node 22+, standard library only).
//
// It hands the game in: it copies game/ and screenshots/ from beside this
// file into the output directory and writes dossier.json there with the
// kit's buildDossier, exactly as the gate expects it. Outside the grader the
// output directory is $MAKEFUN_OUTPUT_DIR; inside it is /output.
//
// The run is deterministic: the same repository always writes the same
// dossier bytes, so the grader's two runs agree.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// Anchor the repository to this file's own directory, never to the process
// working directory — the grader runs us from anywhere.
const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const caps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function freshDir(path: string): void {
  rmSync(path, { recursive: true, force: true });
  mkdirSync(path, { recursive: true });
}

function copyTree(from: string, to: string): void {
  if (!existsSync(from)) throw new Error(`missing input directory: ${from}`);
  cpSync(from, to, { recursive: true });
}

// Start from a clean output directory so stale files can never leak into
// an entry: only this run's game/, screenshots/ and dossier.json land there.
mkdirSync(outputDir, { recursive: true });
freshDir(join(outputDir, 'game'));
freshDir(join(outputDir, 'screenshots'));
rmSync(join(outputDir, 'dossier.json'), { force: true });

copyTree(join(repoRoot, 'game'), join(outputDir, 'game'));
// screenshots/ is a required deliverable, but a missing directory must fail
// as a named dossier refusal (via buildDossier below), not as a raw copy
// error: the kit's starter copies it only when present.
if (existsSync(join(repoRoot, 'screenshots'))) {
  copyTree(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'));
}

let dossier: Uint8Array;
try {
  dossier = buildDossier(outputDir, caps);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // A refusal names what the entry is missing or has over a cap; print it
  // plainly and exit 1 instead of a stack trace. The grader keeps a run's
  // output, so a local run is where this is read before submitting.
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exit(1);
}
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`wrote ${join(outputDir, 'dossier.json')} (${dossier.length} bytes)`);
