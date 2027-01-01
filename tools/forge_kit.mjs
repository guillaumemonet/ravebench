// Kit « Forge » : métal synthétisé (aucun échantillon), graines fixes (reproductible). Synthèse modale : chaque objet
// sonne sur ses modes propres (rapport à la fondamentale, niveau, durée), excités par un coup (bruit bref, plus clair quand
// le marteau est dur) ; modes en doublets qui battent, un peu répartis dans l'espace.
// Enclume (trois forces : même réglage de niveau, le coup fort est plus clair et plus fort), tôle frappée, tôle à
// tonnerre (qui tremble), porte de fer, rail, tuyau, chaîne qui tombe, rimshot métallique, cloche d'église (partiels hum
// 0,5 / prime 1 / tierce mineure 1,2 / quinte 1,5 / nominal 2…) et glas (grosse cloche, plus grave et plus longue).
// Les cloches gardent leur note (sol et do) : jouables en blocs de notes.
//
// Sortie : sounds/forge/<son>.flac (stéréo, 44,1 kHz, crête à -1 dBFS par groupe), la banque « Forge » dans
// sounds/banks.json (banque de la bibliothèque) et ses sons dans sounds/library.json.
//
//     node tools/forge_kit.mjs
// Encodage FLAC par ffmpeg (dans le PATH). Ensuite : python tools/catalog.py --check (rien ne doit manquer).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rng } from '../js/rng.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'sounds', 'forge');
const SR = 44100, TAU = 2 * Math.PI;

const hp1 = f => { const a = Math.exp(-TAU * f / SR); let x1 = 0, y = 0; return x => { y = a * (y + x - x1); x1 = x; return y; }; };
const lp1 = f => { const a = 1 - Math.exp(-TAU * f / SR); let y = 0; return x => (y += a * (x - y)); };
// Résonateur du 2e ordre (fréquence, durée de décroissance en s) : gain réglé pour un niveau comparable à toute fréquence.
const reson = (f, d) => {
  const r = Math.exp(-1 / (d * SR)), c = 2 * r * Math.cos(TAU * f / SR), g = (1 - r * r) * 0.5;
  let y1 = 0, y2 = 0;
  return x => { const y = g * x + c * y1 - r * r * y2; y2 = y1; y1 = y; return y; };
};
const buf = sec => { const n = Math.round(SR * sec); return [new Float32Array(n), new Float32Array(n)]; };

// Modes [rapport, niveau, durée (s)] sur la fondamentale f, ajoutés à [L, R] à l'instant `at` (s).
// hard : dureté du marteau (0 : feutre, 1 : acier) : les modes aigus et le claquement montent avec elle. g : niveau.
function ring([L, R], r, f, modes, { at = 0, g = 1, hard = 0.6, width = 0.5, beat = 0.0015, click = 0.5 } = {}) {
  const o = Math.round(at * SR), n = L.length - o;
  for (const [k, a, d] of modes) {
    const amp = a * g * (k > 2 ? 0.35 + 0.65 * hard : 1);
    for (const split of [1 - beat, 1 + beat * (0.6 + 0.8 * r())]) {   // doublet : deux modes presque égaux qui battent
      const w = TAU * f * k * split / SR, ph = r() * TAU, pan = 0.5 + (r() - 0.5) * width;
      const len = Math.min(n, Math.round(d * 7 * SR)), dec = Math.exp(-1 / (d * SR));
      let e = amp * 0.5;
      for (let i = 0; i < len; i++) {
        const v = Math.sin(ph + w * i) * e * Math.min(1, i / 30);
        L[o + i] += v * (1 - pan); R[o + i] += v * pan;
        e *= dec;
      }
    }
  }
  // Claquement du coup : bruit bref, plus clair quand le marteau est dur.
  const lp = lp1(1500 + 9000 * hard), lp2 = lp1(1500 + 9000 * hard), m = Math.min(n, Math.round(0.02 * SR));
  for (let i = 0; i < m; i++) { const v = lp2(lp(r() * 2 - 1)) * click * g * Math.exp(-i / (0.003 * SR)); L[o + i] += v; R[o + i] += v; }
}

// Enclume : « ting » aigu qui sonne longtemps (barre épaisse : modes inharmoniques), un bruit sourd de la masse.
const ANVIL = [[1, 1, 0.9], [2.32, 0.5, 0.55], [2.76, 0.45, 0.45], [3.9, 0.3, 0.3], [5.4, 0.25, 0.22], [6.8, 0.15, 0.15], [8.93, 0.12, 0.1]];
function anvil(seed, force) {
  const r = rng(seed), x = buf(4);
  ring(x, r, 1180, ANVIL, { g: [0.35, 0.6, 1][force], hard: [0.25, 0.6, 1][force], click: [0.6, 1, 1.6][force] });
  ring(x, r, 175, [[1, 0.6, 0.07], [1.6, 0.3, 0.05]], { g: [0.35, 0.6, 1][force], hard: 0.2, click: 0 });
  return x;
}
// Tôle frappée : beaucoup de modes serrés de 150 Hz à 6 kHz (plaque mince), les graves plus longs, un peu de saturation.
function sheetHit(seed) {
  const r = rng(seed), x = buf(2.2), modes = [];
  for (let k = 0; k < 70; k++) { const f = 150 * Math.pow(40, r()); modes.push([f / 150, 0.5 / Math.sqrt(1 + f / 400), 0.25 + 1.1 * Math.pow(150 / f, 0.4)]); }
  ring(x, r, 150, modes, { hard: 0.9, width: 0.9, beat: 0.003, click: 1.4 });
  for (const c of x) for (let i = 0; i < c.length; i++) c[i] = Math.tanh(c[i] * 1.8) / 1.8;
  return x;
}
// Tôle à tonnerre : on la secoue : un bruit qui gonfle et tremble (6 à 9 fois par seconde) dans les résonances graves de
// la tôle, avec des grondements.
function thunderSheet(seed) {
  const r = rng(seed), [L, R] = buf(3.4), n = L.length;
  const bankL = Array.from({ length: 28 }, () => reson(40 * Math.pow(22, r()), 0.15 + 0.5 * r())), bankR = bankL.map(() => reson(40 * Math.pow(22, r()), 0.15 + 0.5 * r()));
  let wob = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, env = Math.min(1, t / 0.08) * Math.exp(-t / 1.1) * (0.6 + 0.4 * Math.sin(TAU * 1.3 * t) ** 2);
    wob += TAU * (6 + 3 * Math.sin(TAU * 0.7 * t)) / SR;
    const x = (r() * 2 - 1) * env * (0.55 + 0.45 * Math.sin(wob));
    let l = 0, rr = 0;
    for (const f of bankL) l += f(x);
    for (const f of bankR) rr += f(x);
    L[i] = l; R[i] = rr;
  }
  return [L, R];
}
// Porte de fer : claquement grave du battant (modes de 70 à 500 Hz), tintement du métal, loquet, quelques réflexions.
function ironDoor(seed) {
  const r = rng(seed), x = buf(2.8), low = [], mid = [];
  for (let k = 0; k < 12; k++) low.push([1 + 6 * r(), 0.7 / (1 + k * 0.15), 0.5 + 0.9 * r()]);
  for (let k = 0; k < 14; k++) mid.push([1 + 4 * r(), 0.25, 0.08 + 0.25 * r()]);
  ring(x, r, 70, low, { hard: 0.4, width: 0.6, click: 1.2 });
  ring(x, r, 620, mid, { hard: 0.8, width: 0.8, click: 0.4 });
  for (const at of [0.004, 0.09, 0.16]) ring(x, r, 2300, [[1, 0.15, 0.03], [1.7, 0.1, 0.02]], { at, hard: 1, click: 0.5, g: at > 0.05 ? 0.5 : 1 });
  const [L, R] = x, dry = L.map((v, i) => (v + R[i]) / 2);
  for (const [dt, gl, gr] of [[0.013, 0.3, 0.25], [0.021, 0.22, 0.3], [0.034, 0.18, 0.15], [0.05, 0.12, 0.14]]) {
    const o = Math.round(dt * SR), o2 = Math.round(dt * 1.11 * SR), fl = lp1(3000), fr = lp1(3000);
    for (let i = 0; i + o2 < L.length; i++) { L[i + o] += fl(dry[i]) * gl; R[i + o2] += fr(dry[i]) * gr; }
  }
  return x;
}
// Rail frappé : barre longue (modes d'une poutre 1 / 2,76 / 5,40 / 8,93 / 13,34, un mode de torsion), il sonne longtemps.
const rail = seed => { const r = rng(seed), x = buf(5); ring(x, r, 420, [[1, 1, 1.3], [1.31, 0.25, 0.7], [2.76, 0.7, 0.9], [5.4, 0.45, 0.55], [8.93, 0.3, 0.35], [13.34, 0.18, 0.2]], { hard: 1, click: 1.2, beat: 0.002 }); return x; };
// Tuyau : tube de métal (mêmes modes de poutre, plus courts) et la résonance de l'air dedans (série harmonique discrète).
function pipe(seed) {
  const r = rng(seed), x = buf(2.4);
  ring(x, r, 640, [[1, 1, 0.5], [2.76, 0.6, 0.32], [5.4, 0.35, 0.2], [8.93, 0.2, 0.12]], { hard: 0.85, click: 1 });
  ring(x, r, 230, [[1, 0.12, 0.2], [2, 0.08, 0.14], [3, 0.05, 0.1]], { hard: 0.3, click: 0 });
  return x;
}
// Chaîne qui tombe : les maillons cliquettent de plus en plus serré, puis le tas s'affaisse et s'arrête.
function chainFall(seed) {
  const r = rng(seed), x = buf(2.2);
  let t = 0.01;
  for (let k = 0; k < 46; k++) {
    const g = (0.5 + 0.5 * r()) * (k < 30 ? 1 : 0.6 * (46 - k) / 16);
    ring(x, r, 1700 + 1900 * r(), [[1, 0.4, 0.05 + 0.04 * r()], [1.58 + 0.2 * r(), 0.22, 0.03], [2.4 + 0.3 * r(), 0.1, 0.02]], { at: t, g, hard: 0.45, width: 1, click: 0.25 });
    t += k < 30 ? 0.06 * Math.pow(0.93, k) + 0.008 * r() : 0.02 + 0.05 * r();
  }
  ring(x, r, 90, [[1, 0.4, 0.09], [2.3, 0.2, 0.05]], { at: t, hard: 0.3, click: 0.8 });   // le tas touche le sol
  return x;
}
// Rimshot métallique : la baguette sur le cercle (claquement sec), le tintement du cercle, la peau en dessous.
function rimshot(seed) {
  const r = rng(seed), x = buf(0.7), [L, R] = x, h = hp1(1800), h2 = hp1(1800);
  ring(x, r, 1650, [[1, 0.6, 0.22], [1.52, 0.35, 0.15], [2.37, 0.25, 0.09], [3.1, 0.15, 0.06]], { hard: 1, click: 1.5 });
  ring(x, r, 330, [[1, 0.5, 0.06], [1.59, 0.25, 0.04]], { hard: 0.5, click: 0 });
  for (let i = 0; i < Math.round(0.03 * SR); i++) { const v = h2(h(r() * 2 - 1)) * 1.2 * Math.exp(-i / (0.006 * SR)); L[i] += v; R[i] += v; }
  return x;
}
// Cloche d'église : partiels d'une cloche accordée sur la prime f (hum, prime, tierce mineure, quinte, nominal, puis les
// aigus), chacun en doublet qui bat ; le battant frappe (un « tong » sourd). dark : plus sourde ; long : durées × long.
const BELL = [[0.5, 0.55, 2.2], [1, 0.7, 1.6], [1.2, 0.55, 1.3], [1.5, 0.35, 1.1], [2, 0.9, 1.0], [2.5, 0.3, 0.7], [3, 0.2, 0.5], [4, 0.18, 0.38], [5.33, 0.1, 0.27], [6.67, 0.06, 0.2]];
function bell(seed, f, { sec = 8, dark = 0, long = 1 } = {}) {
  const r = rng(seed), x = buf(sec);
  ring(x, r, f, BELL.map(([k, a, d]) => [k, k > 2 ? a * (1 - dark) : a, d * long]), { hard: 0.7 - dark * 0.4, width: 0.4, beat: 0.0012, click: 0.7 });
  return x;
}

// [fichier, nom, couleur, catégorie de mixage, famille, type, note, groupe de niveau, rendu]
export const HITS = [
  ['anvil-1', 'Anvil light', 8, 'drums', 'Drums', 'Percussion', null, 'anvil', () => anvil(501, 0)],
  ['anvil-2', 'Anvil', 8, 'drums', 'Drums', 'Percussion', null, 'anvil', () => anvil(502, 1)],
  ['anvil-3', 'Anvil heavy', 8, 'drums', 'Drums', 'Percussion', null, 'anvil', () => anvil(503, 2)],
  ['sheet-hit', 'Sheet metal hit', 9, 'fx', 'FX', 'Impacts', null, null, () => sheetHit(511)],
  ['thunder-sheet', 'Thunder sheet', 9, 'fx', 'FX', 'Foley', null, null, () => thunderSheet(512)],
  ['iron-door', 'Iron door', 10, 'fx', 'FX', 'Impacts', null, null, () => ironDoor(521)],
  ['rail', 'Rail', 10, 'drums', 'Drums', 'Percussion', null, null, () => rail(522)],
  ['pipe', 'Metal pipe', 10, 'drums', 'Drums', 'Percussion', null, null, () => pipe(523)],
  ['chain-fall', 'Falling chain', 11, 'fx', 'FX', 'Foley', null, null, () => chainFall(531)],
  ['rimshot', 'Metal rimshot', 11, 'drums', 'Drums', 'Snares', null, null, () => rimshot(532)],
  ['church-bell', 'Church bell', 3, 'keys', 'Keys', 'Bells', 'G', null, () => bell(541, 196)],
  ['knell', 'Death knell', 3, 'keys', 'Keys', 'Bells', 'C', null, () => bell(542, 130.81, { sec: 11, dark: 0.35, long: 1.5 })],
];

// Fin en fondu (le dernier quart, 1,5 s au plus : la résonance s'éteint sans être coupée) ; crête à -1 dBFS, la même pour
// tout un groupe (les trois enclumes gardent leurs écarts de niveau).
function finish(list) {
  for (const [L, R] of list) {
    const n = Math.min(Math.round(L.length / 4), Math.round(1.5 * SR));
    for (let i = 0; i < n; i++) { const g = 0.5 - 0.5 * Math.cos(Math.PI * i / n); L[L.length - 1 - i] *= g; R[R.length - 1 - i] *= g; }
  }
  let pk = 0;
  for (const [L, R] of list) for (let i = 0; i < L.length; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  const g = pk ? 10 ** (-1 / 20) / pk : 1;
  return list.map(([L, R]) => [L.map(v => v * g), R.map(v => v * g)]);
}

function wav([L, R]) {
  const n = L.length, b = Buffer.alloc(44 + n * 4);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28);
  b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  const q = v => Math.round(Math.max(-1, Math.min(1, v)) * 32767);
  for (let i = 0; i < n; i++) { b.writeInt16LE(q(L[i]), 44 + i * 4); b.writeInt16LE(q(R[i]), 46 + i * 4); }
  return b;
}

function main() {
  mkdirSync(OUT, { recursive: true });
  const tmp = mkdtempSync(join(tmpdir(), 'forge-'));
  const pads = [];
  try {
    const rendered = new Map();
    for (const h of HITS) rendered.set(h[0], h[8]());
    const groups = new Map();
    for (const h of HITS) { const k = h[7] ?? h[0]; groups.set(k, [...(groups.get(k) ?? []), h[0]]); }
    for (const files of groups.values()) finish(files.map(f => rendered.get(f))).forEach((x, i) => rendered.set(files[i], x));
    for (const [file, name, color, cat] of HITS) {
      const x = rendered.get(file), w = join(tmp, `${file}.wav`);
      writeFileSync(w, wav(x));
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', w, '-compression_level', '8', join(OUT, `${file}.flac`)]);
      pads.push({ file: `forge/${file}.flac`, name, color, mode: 0, cat });
      console.log(`${file}.flac  ${(x[0].length / SR).toFixed(2)} s`);
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  // banks.json est écrit par les outils Python (140.0 reste 140.0) : la banque est ajoutée au texte, rien d'autre ne bouge.
  const banksPath = join(ROOT, 'sounds', 'banks.json');
  let text = readFileSync(banksPath, 'utf8').replace(/\r\n/g, '\n');
  const old = text.indexOf(',\n  {\n   "name": "Forge",');
  if (old >= 0) {   // ancienne version : retirée (elle va jusqu'à la banque suivante ou à la fin)
    const next = text.indexOf(',\n  {\n   "name": ', old + 4);
    text = text.slice(0, old) + text.slice(next >= 0 ? next : text.lastIndexOf('\n ]\n}'));
  }
  const bank = { name: 'Forge', library: true, pads: [...pads, ...Array(40 - pads.length).fill(null)] };
  const block = JSON.stringify(bank, null, 1).split('\n').map(l => `  ${l}`).join('\n');
  const at = text.lastIndexOf('\n ]\n}');
  writeFileSync(banksPath, `${text.slice(0, at)},\n${block}${text.slice(at)}`);
  const catPath = join(ROOT, 'sounds', 'library.json');
  const cat = JSON.parse(readFileSync(catPath, 'utf8'));
  cat.sounds = [...cat.sounds.filter(s => !s.file.startsWith('forge/')),
    ...HITS.map(([file, , , , family, type, note]) => ({ file: `forge/${file}.flac`, family, type, ...(note ? { note } : {}), tags: ['industrial', 'metal'] }))];
  writeFileSync(catPath, `${JSON.stringify(cat, null, 1)}\n`);
  console.log(`banks.json : banque « Forge » ; library.json : ${HITS.length} sons`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
