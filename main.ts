// CHAINMARK staging entrypoint.
//
// The grader runs this file once in a read-only checkout and collects the
// output directory. We mirror two trees into it — the playable game and the
// four screenshots — then seal the result with the kit's dossier builder
// under its fixed caps. A dossier refusal exits 1 with the reason printed;
// any other failure is a bug and crashes loudly.

import {
  chmodSync, cpSync, existsSync, mkdirSync, writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const root = fileURLToPath(new URL('.', import.meta.url));
const destination = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(destination, { recursive: true });
for (const name of ['game', 'screenshots']) {
  const from = join(root, name);
  const to = join(destination, name);
  mkdirSync(to, { recursive: true });
  if (existsSync(from)) {
    cpSync(from, to, { recursive: true });
  } else if (name === 'game') {
    console.error('main.ts: game/ is missing, nothing to stage');
    process.exit(1);
  }
}
try {
  const dossier = buildDossier(destination, CAPS);
  writeFileSync(join(destination, 'dossier.json'), dossier);
  chmodSync(join(destination, 'dossier.json'), 0o644);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exit(1);
  }
  throw err;
}
