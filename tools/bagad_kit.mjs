// Kit « Bagad » : percussions de bagad synthétisées (aucun échantillon), graines fixes (reproductible).
// Caisse claire de bagad (peau très tendue, timbre dessus et dessous : un claquement sec, presque sans corps), seule ou en
// pupitre (six caisses à quelques millisecondes, réparties dans l'espace) : frappe, accent, frisé (roulement serré très
// court qui finit sur un coup), fla (un petit coup juste avant le coup), roulement (2 s, crescendo ; le bloc le coupe) ;
// ténors accordés joués à la mailloche (aigu, médium, grave) et grosse caisse.
//
// Sortie : sounds/bagad/<coup>.flac (stéréo, 44,1 kHz, crête à -1 dBFS), la banque « Bagad » dans sounds/banks.json
// (banque de la bibliothèque) et ses sons dans sounds/library.json (Drums › Snares, Percussion, Kicks).
//
//     node tools/bagad_kit.mjs
// Encodage FLAC par ffmpeg (dans le PATH). Ensuite : python tools/catalog.py --check (rien ne doit manquer).
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { rng } from '../js/rng.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'sounds', 'bagad');
const SR = 44100, TAU = 2 * Math.PI;

const hp1 = f => { const a = Math.exp(-TAU * f / SR); let x1 = 0, y = 0; return x => { y = a * (y + x - x1); x1 = x; return y; }; };
const lp1 = f => { const a = 1 - Math.exp(-TAU * f / SR); let y = 0; return x => (y += a * (x - y)); };

// Un coup de caisse claire (un joueur) ajouté à [L, R] à l'échantillon `at` : bruit du timbre (passe-haut, deux pôles)
// et deux modes de la peau ; `accent` grossit le claquement, `g` le niveau, `pan` 0-1.
function stroke(L, R, at, r, { g = 1, accent = 1, pan = 0.5, tone = 395 } = {}) {
  const n = Math.min(L.length - at, Math.round(SR * 0.22));
  const f = tone * (1 + 0.05 * (r() - 0.5)), h = hp1(1700), h2 = hp1(1700), l = lp1(9500), d = (0.028 + 0.02 * accent) * (0.9 + 0.2 * r());
  for (let i = 0; i < n; i++) {
    const t = i / SR, w = l(h2(h(r() * 2 - 1))) * (Math.exp(-t / d) + 0.25 * Math.exp(-t / (d * 2.4)));
    const v = (w * 1.6 + (Math.sin(TAU * f * t) * 0.5 * Math.exp(-t / 0.02) + Math.sin(TAU * f * 1.72 * t) * 0.35 * Math.exp(-t / 0.013)) * accent
      + (i < SR * 0.0012 ? (r() * 2 - 1) * accent : 0)) * g;
    L[at + i] += v * (1 - pan); R[at + i] += v * pan;
  }
}
// Joueurs : un seul au centre, ou un pupitre de six (chacun à sa place, en retard de 0 à 6 ms, sa peau un peu à part).
const players = (section, r) => (section
  ? Array.from({ length: 6 }, (_, p) => ({ late: p ? 0.006 * r() : 0, pan: 0.2 + 0.6 * r(), tone: 395 * (1 + 0.04 * (r() - 0.5)), g: 0.85 + 0.3 * r() }))
  : [{ late: 0, pan: 0.5, tone: 395, g: 1 }]);
// Coups d'une figure : [instant (s), niveau, accent] joués par chaque joueur (le hasard de chacun : sa graine).
function snare(seed, section, sec, hits) {
  const L = new Float32Array(Math.round(SR * sec)), R = new Float32Array(L.length), r = rng(seed);
  for (const p of players(section, r)) {
    const rp = rng(Math.floor(r() * 1e9));
    for (const [t, g, accent] of hits) {
      const at = Math.round((t + p.late + (section ? 0.0015 * (rp() - 0.5) : 0)) * SR);
      if (at >= 0 && at < L.length) stroke(L, R, at, rp, { g: g * p.g, accent, pan: p.pan, tone: p.tone });
    }
  }
  return [L, R];
}
// Roulement serré (les baguettes rebondissent : un coup toutes les ~30 ms, chaque coup un peu au hasard), de `from` à `to`
// secondes, niveau de g0 à g1.
const buzz = (from, to, g0, g1, r) => {
  const out = [];
  for (let t = from; t < to; t += 0.028 + 0.006 * r()) out.push([t, (g0 + (g1 - g0) * (t - from) / (to - from)) * (0.75 + 0.25 * r()), 0.35]);
  return out;
};
const frise = (seed, section) => { const r = rng(seed + 1); return snare(seed, section, 0.5, [...buzz(0, 0.16, 0.25, 0.55, r), [0.17, 1, 1.4]]); };
const flam = (seed, section) => snare(seed, section, 0.4, [[0, 0.35, 0.5], [0.03, 1, 1.3]]);
const roll = (seed, section) => {
  const r = rng(seed + 1), [L, R] = snare(seed, section, 2.3, buzz(0, 2, 0.3, 0.9, r));
  const fade = Math.round(SR * 0.3);   // fin du roulement : les dernières notes s'éteignent
  for (let i = 0; i < fade; i++) { const k = L.length - 1 - i, g = i / fade; L[k] *= g; R[k] *= g; }
  return [L, R];
};
// Ténor et grosse caisse : peau accordée frappée à la mailloche (la hauteur monte un peu au coup), un claquement de feutre.
function skin(seed, { f = 150, sec = 0.6, d = 0.16, bend = 0.25, slap = 0.3 } = {}) {
  const r = rng(seed), n = Math.round(SR * sec), s = new Float32Array(n), l = lp1(f * 9);
  let a = 0, b = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, k = 1 + bend * Math.exp(-t / 0.03);
    a += TAU * f * k / SR; b += TAU * f * 1.59 * k / SR;
    s[i] = Math.tanh((Math.sin(a) * Math.exp(-t / d) + 0.45 * Math.sin(b) * Math.exp(-t / (d * 0.5)) + l(r() * 2 - 1) * slap * Math.exp(-t / 0.012) * 3) * 1.4);
  }
  return [s, s.slice()];
}

// Grosse caisse de bagad : grand fût à deux peaux non étouffées, frappé à la mailloche de feutre. Une peau ronde ne sonne
// pas comme deux sinus : ses modes sont inharmoniques (zéros de Bessel : 1, 1,59, 2,14, 2,30…), les aigus s'éteignent
// vite, la peau de résonance répond un peu plus haut (battements), la hauteur baisse légèrement en fin d'attaque ;
// le feutre donne un « tok » sourd, l'air du fût un grondement de bruit grave, la salle quelques réflexions (stéréo).
const MODES = [[1, 1], [1.59, 0.55], [2.14, 0.42], [2.3, 0.3], [2.65, 0.26], [2.92, 0.2], [3.16, 0.17], [3.5, 0.13], [3.6, 0.11], [4.06, 0.09], [4.15, 0.08], [4.6, 0.06]];
function bassDrum(seed, { f = 52, sec = 1.5 } = {}) {
  const r = rng(seed), n = Math.round(SR * sec), L = new Float32Array(n), R = new Float32Array(n);
  const modes = [];
  for (const [k, a] of MODES) {
    const d = 0.55 / k ** 1.1;   // les modes aigus s'éteignent plus vite
    modes.push({ w: TAU * f * k * (1 + 0.004 * (r() - 0.5)) / SR, a, d, ph: 0 });
    modes.push({ w: TAU * f * k * (1.018 + 0.01 * r()) / SR, a: a * 0.45, d: d * 0.8, ph: 0 });   // peau de résonance
  }
  const tok = lp1(1400), tokH = hp1(180), rumble = lp1(160), rumble2 = lp1(160), dry = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR, glide = 1 + 0.06 * Math.exp(-t / 0.05);   // tension de la peau sous le coup
    let v = 0;
    for (const m of modes) { m.ph += m.w * glide; v += m.a * Math.sin(m.ph) * Math.exp(-t / m.d); }
    const x = r() * 2 - 1, atk = Math.min(1, t / 0.0015);
    v = v * atk * 0.6
      + tok(tokH(x)) * 2.2 * Math.exp(-t / 0.009)                              // feutre contre la peau
      + rumble2(rumble(x)) * 9 * Math.min(1, t / 0.012) * Math.exp(-t / 0.32);   // air du fût
    dry[i] = v;
  }
  // Salle : quelques réflexions, pas les mêmes à gauche et à droite, plus sourdes.
  const refl = [[0.011, 0.32, 0.29], [0.017, 0.26, 0.31], [0.023, 0.27, 0.2], [0.031, 0.18, 0.2], [0.043, 0.13, 0.15]];
  L.set(dry); R.set(dry);
  for (const [dt, gl, gr] of refl) {
    const o = Math.round(dt * SR), o2 = Math.round(dt * 1.13 * SR), fl = lp1(2500), fr = lp1(2500);
    for (let i = 0; i + o2 < n; i++) { L[i + o] += fl(dry[i]) * gl; R[i + o2] += fr(dry[i]) * gr; }
  }
  return [L, R];
}

// [fichier, nom, couleur, type, rendu]
export const HITS = [
  ['snare', 'Pipe snare', 4, 'Snares', () => snare(101, false, 0.3, [[0, 1, 1]])],
  ['snare-accent', 'Pipe snare accent', 4, 'Snares', () => snare(102, false, 0.35, [[0, 1, 1.6]])],
  ['snare-frise', 'Pipe snare frise', 4, 'Snares', () => frise(103, false)],
  ['snare-flam', 'Pipe snare flam', 4, 'Snares', () => flam(104, false)],
  ['snare-roll', 'Pipe snare roll', 4, 'Snares', () => roll(105, false)],
  ['section', 'Snare section', 5, 'Snares', () => snare(201, true, 0.3, [[0, 1, 1]])],
  ['section-accent', 'Snare section accent', 5, 'Snares', () => snare(202, true, 0.35, [[0, 1, 1.6]])],
  ['section-frise', 'Snare section frise', 5, 'Snares', () => frise(203, true)],
  ['section-flam', 'Snare section flam', 5, 'Snares', () => flam(204, true)],
  ['section-roll', 'Snare section roll', 5, 'Snares', () => roll(205, true)],
  ['tenor-high', 'Tenor high', 6, 'Percussion', () => skin(301, { f: 196, sec: 0.55, d: 0.13, slap: 0.35 })],
  ['tenor-mid', 'Tenor mid', 6, 'Percussion', () => skin(302, { f: 147, sec: 0.6, d: 0.15, slap: 0.3 })],
  ['tenor-low', 'Tenor low', 6, 'Percussion', () => skin(303, { f: 110, sec: 0.7, d: 0.18, slap: 0.28 })],
  ['bass', 'Bagad bass drum', 7, 'Kicks', () => bassDrum(304)],
];

// Fin sans clic (20 ms) et crête à -1 dBFS (même gain sur les deux canaux).
function finish([L, R]) {
  const n = Math.min(L.length, Math.round(0.02 * SR));
  for (let i = 0; i < n; i++) { L[L.length - 1 - i] *= i / n; R[R.length - 1 - i] *= i / n; }
  let pk = 0;
  for (let i = 0; i < L.length; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  const g = pk ? 10 ** (-1 / 20) / pk : 1;
  return [L.map(v => v * g), R.map(v => v * g)];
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
  const tmp = mkdtempSync(join(tmpdir(), 'bagad-'));
  const pads = [];
  try {
    for (const [file, name, color, , make] of HITS) {
      const x = finish(make());
      const w = join(tmp, `${file}.wav`);
      writeFileSync(w, wav(x));
      execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', w, '-compression_level', '8', join(OUT, `${file}.flac`)]);
      pads.push({ file: `bagad/${file}.flac`, name, color, mode: 0, cat: 'drums' });
      console.log(`${file}.flac  ${(x[0].length / SR).toFixed(2)} s`);
    }
  } finally { rmSync(tmp, { recursive: true, force: true }); }
  // banks.json est écrit par les outils Python (140.0 reste 140.0) : la banque est ajoutée au texte, rien d'autre ne bouge.
  const banksPath = join(ROOT, 'sounds', 'banks.json');
  let text = readFileSync(banksPath, 'utf8').replace(/\r\n/g, '\n');
  const old = text.indexOf(',\n  {\n   "name": "Bagad",');
  if (old >= 0) {   // ancienne version : retirée (elle va jusqu'à la banque suivante ou à la fin)
    const next = text.indexOf(',\n  {\n   "name": ', old + 4);
    text = text.slice(0, old) + text.slice(next >= 0 ? next : text.lastIndexOf('\n ]\n}'));
  }
  const bank = { name: 'Bagad', library: true, pads: [...pads, ...Array(40 - pads.length).fill(null)] };
  const block = JSON.stringify(bank, null, 1).split('\n').map(l => `  ${l}`).join('\n');
  const at = text.lastIndexOf('\n ]\n}');
  writeFileSync(banksPath, `${text.slice(0, at)},\n${block}${text.slice(at)}`);
  const catPath = join(ROOT, 'sounds', 'library.json');
  const cat = JSON.parse(readFileSync(catPath, 'utf8'));
  cat.sounds = [...cat.sounds.filter(s => !s.file.startsWith('bagad/')), ...HITS.map(([file, , , type]) => ({ file: `bagad/${file}.flac`, family: 'Drums', type, tags: ['breton', 'pipe band'] }))];
  writeFileSync(catPath, `${JSON.stringify(cat, null, 1)}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
