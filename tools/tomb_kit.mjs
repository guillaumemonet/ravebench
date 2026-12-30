// Kit « Tomb » : coups d'horreur synthétisés (aucun échantillon) avec js/foley.js, graines fixes (reproductible).
// Clou de cercueil, pas énorme, dalle, chaîne, pelletée de terre, trois os, os qui se brise, battement de cœur en deux coups.
//
// Sortie : sounds/tomb/<coup>.flac (mono, 44,1 kHz, crête à -1 dBFS), la banque « Tomb » dans sounds/banks.json
// (banque de la bibliothèque) et ses sons dans sounds/library.json (FX › Foley ou Impacts, Drums › Percussion).
//
//     node tools/tomb_kit.mjs
// Encodage FLAC par ffmpeg (dans le PATH). Ensuite : python tools/catalog.py --check (rien ne doit manquer).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bone, chainHit, heart, nail, shovel, slab, stomp } from '../js/foley.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'sounds', 'tomb');
const SR = 44100;

// [fichier, nom, couleur, catégorie de mixage, famille, type, rendu]
export const HITS = [
  ['coffin-nail', 'Coffin nail', 9, 'fx', 'FX', 'Foley', sr => nail(sr, 3)],
  ['giant-step', 'Giant step', 9, 'fx', 'FX', 'Impacts', sr => stomp(sr, 7)],
  ['stone-slab', 'Stone slab', 9, 'fx', 'FX', 'Impacts', sr => slab(sr, 11)],
  ['chain', 'Chain', 10, 'fx', 'FX', 'Foley', sr => chainHit(sr, 13)],
  ['shovel', 'Shovel of earth', 10, 'fx', 'FX', 'Foley', sr => shovel(sr, 17, 1.2)],
  ['bone-1', 'Bone 1', 11, 'fx', 'FX', 'Foley', sr => bone(sr, 21, { cracks: 4, spread: 0.05 })],
  ['bone-2', 'Bone 2', 11, 'fx', 'FX', 'Foley', sr => bone(sr, 22, { cracks: 7, spread: 0.11, low: 500, high: 2600 })],
  ['vertebra', 'Vertebra', 11, 'fx', 'FX', 'Foley', sr => bone(sr, 23, { cracks: 2, spread: 0.02, low: 900, high: 3000 })],
  ['bone-snap', 'Bone snap', 11, 'fx', 'FX', 'Foley', sr => bone(sr, 29, { cracks: 14, spread: 0.2, low: 400, high: 3800, thump: 1.6 })],
  ['heart-1', 'Heartbeat 1', 12, 'drums', 'Drums', 'Percussion', sr => heart(sr, 0)],
  ['heart-2', 'Heartbeat 2', 12, 'drums', 'Drums', 'Percussion', sr => heart(sr, 1)],
];

// Fin sans clic (30 ms) et crête à -1 dBFS.
function finish(x) {
  const n = Math.min(x.length, Math.round(0.03 * SR));
  for (let i = 0; i < n; i++) x[x.length - 1 - i] *= i / n;
  let pk = 0;
  for (const v of x) pk = Math.max(pk, Math.abs(v));
  const g = pk ? 10 ** (-1 / 20) / pk : 1;
  return x.map(v => v * g);
}

function wav(x) {
  const b = Buffer.alloc(44 + x.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(x.length * 2, 40);
  x.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2));
  return b;
}

function main() {
  mkdirSync(OUT, { recursive: true });
  const tmp = mkdtempSync(join(tmpdir(), 'tomb-'));
  const pads = [];
  try {
    for (const [file, name, color, cat, , , make] of HITS) {
      const x = finish(make(SR));
      const w = join(tmp, `${file}.wav`);
      writeFileSync(w, wav(x));
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', w, '-compression_level', '8', join(OUT, `${file}.flac`)]);
      pads.push({ file: `tomb/${file}.flac`, name, color, mode: 0, cat });
      console.log(`${file}.flac  ${(x.length / SR).toFixed(2)} s`);
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  // banks.json est écrit par les outils Python (140.0 reste 140.0) : la banque est ajoutée au texte, rien d'autre ne bouge.
  const banksPath = join(ROOT, 'sounds', 'banks.json');
  let text = readFileSync(banksPath, 'utf8').replace(/\r\n/g, '\n');
  const old = text.indexOf(',\n  {\n   "name": "Tomb",');
  const end = text.lastIndexOf('\n ]\n}');
  if (old >= 0) text = text.slice(0, old) + text.slice(end);
  const bank = { name: 'Tomb', library: true, pads: [...pads, ...Array(40 - pads.length).fill(null)] };
  const block = JSON.stringify(bank, null, 1).split('\n').map(l => `  ${l}`).join('\n');
  const at = text.lastIndexOf('\n ]\n}');
  writeFileSync(banksPath, `${text.slice(0, at)},\n${block}${text.slice(at)}`);
  const catPath = join(ROOT, 'sounds', 'library.json');
  const cat = JSON.parse(readFileSync(catPath, 'utf8'));
  cat.sounds = [...cat.sounds.filter(s => !s.file.startsWith('tomb/')), ...HITS.map(([file, , , , family, type]) => ({ file: `tomb/${file}.flac`, family, type, tags: ['horror', 'dark'] }))];
  writeFileSync(catPath, JSON.stringify(cat, null, 1) + '\n');
  console.log('banks.json : banque « Tomb » ; library.json : 11 sons');
}

main();
