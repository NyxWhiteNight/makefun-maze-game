// Hand-in entry point for the make.fun maze-game bounty.
// Copies game/ and screenshots/ into the output directory (MAKEFUN_OUTPUT_DIR
// or /output) and writes dossier.json built by the vendored kit helper.
// Node 22+ standard library only; run with: node main.ts

import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const rootDir = dirname(fileURLToPath(import.meta.url));

try {
  mkdirSync(outDir, { recursive: true });
  cpSync(join(rootDir, 'game'), join(outDir, 'game'), { recursive: true });
  cpSync(join(rootDir, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
  const dossier = buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
  writeFileSync(join(outDir, 'dossier.json'), dossier);
  console.log(`dossier written to ${join(outDir, 'dossier.json')} (${dossier.length} bytes)`);
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`dossier error: ${error.message}`);
    process.exit(1);
  }
  throw error;
}
