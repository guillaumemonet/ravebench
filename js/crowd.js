// Foule : une prise de voix reprise par beaucoup de gorges (jusqu'à 60), chacune à sa hauteur et à sa taille (de l'homme
// au lutin : plus aigu, formants plus hauts), à son moment et à sa place, avec une distance et une saturation. Et « faire
// tenir en n temps » : la prise resserrée ou étirée pour durer n temps, à la même hauteur.
// Tout est tiré d'une graine (même rendu à chaque fois). Changement de hauteur : étirement WSOLA puis rééchantillonnage,
// la durée ne change pas, la voix reste sur ses notes. Les hauteurs sont arrondies au quart de ton : une douzaine de rendus
// au plus, partagés par les 60 personnes (le mélange : une lecture par échantillon et par personne).
import { rng } from './rng.js';

export const CROWD_PEOPLE = [1, 4, 8, 16, 30, 60];   // 1 : pas de foule
export const VOICE_FIT = [0, 1, 2, 4, 8, 16];        // temps (0 : la prise garde sa durée)
export const CROWD_DEFAULTS = { crowd: 1, crowdSize: 0.3, crowdLate: 0.3, crowdWidth: 0.8, crowdDist: 0.2, crowdDrive: 0, fit: 0 };

// Étirement WSOLA : la durée × `stretch`, même hauteur. Grains de Hann de 40 ms recouverts de moitié ; chaque grain est
// pris dans l'entrée là où il prolonge le mieux le précédent (recherche à ± 10 ms, corrélation sur un échantillon sur
// quatre) : les périodes de la voix restent en phase, pas de battement au rythme des grains.
export function wsola(x, sr, stretch) {
  const G = Math.max(64, Math.round(0.04 * sr)) & ~3, H = G >> 1, tol = Math.round(0.01 * sr) & ~3;
  const n = Math.max(1, Math.round(x.length * stretch)), out = new Float32Array(n), win = new Float32Array(G);
  for (let j = 0; j < G; j++) win[j] = 0.5 - 0.5 * Math.cos(2 * Math.PI * j / G);
  let prev = 0;   // début (dans l'entrée) du grain précédent
  for (let o = 0, k = 0; o < n; o += H, k++) {
    let best = Math.round(o / stretch);
    if (k) {
      // Ce qui suivait naturellement le grain précédent : x[prev + H ...] ; on cherche le début le plus ressemblant.
      const target = prev + H, center = Math.round(o / stretch);
      let bestScore = -Infinity;
      for (let d = -tol; d <= tol; d += 4) {
        const c = center + d;
        if (c < 0 || c + H >= x.length || target + H >= x.length) continue;
        let sc = 0;
        for (let j = 0; j < H; j += 4) sc += x[c + j] * x[target + j];
        if (sc > bestScore) { bestScore = sc; best = c; }
      }
    }
    best = Math.max(0, Math.min(x.length - 1, best));
    for (let j = 0; j < G && o + j < n; j++) { const q = best + j; if (q < x.length) out[o + j] += x[q] * win[j]; }
    prev = best;
  }
  return out;
}
// Rééchantillonnage linéaire : lu `rate` fois plus vite (hauteur et formants × rate, durée / rate).
export function resample(x, rate, n = Math.floor((x.length - 1) / rate)) {
  const out = new Float32Array(Math.max(0, n));
  for (let i = 0; i < out.length; i++) { const p = i * rate, q = Math.floor(p), f = p - q; out[i] = q + 1 < x.length ? x[q] + (x[q + 1] - x[q]) * f : 0; }
  return out;
}
// Plus aigu (ou plus grave) de `pitch`, même durée : étiré de `pitch` puis relu `pitch` fois plus vite. La voix change de
// taille (formants avec la hauteur). -> Float32Array (même longueur)
export const shiftVoice = (x, sr, pitch) => (Math.abs(pitch - 1) < 1e-3 ? x : resample(wsola(x, sr, pitch), pitch, x.length));

// Fin de la parole : le dernier échantillon au-dessus de -50 dB de la crête (avec 30 ms de marge).
function speechEnd(ch, sr) {
  let pk = 0;
  for (const c of ch) for (let i = 0; i < c.length; i += 4) pk = Math.max(pk, Math.abs(c[i]));
  const th = pk * 0.003;
  for (let i = ch[0].length - 1; i > 0; i--) if (ch.some(c => Math.abs(c[i]) > th)) return Math.min(ch[0].length, i + Math.round(0.03 * sr));
  return ch[0].length;
}

/**
 * Faire tenir la parole (de `pre` secondes jusqu'à sa fin) en `seconds` : resserrée ou étirée (de 1/4 à 4 fois), même
 * hauteur ; ce qui précède `pre` (consonnes d'attaque) suit le même rapport. -> { channels: [gauche, droite], pre, stretch }
 */
export function fitVoice([left, right], sr, seconds, pre = 0) {
  const end = speechEnd([left, right], sr), dur = end / sr - pre;
  if (!(seconds > 0) || dur <= 0.05) return { channels: [left, right], pre, stretch: 1 };
  const stretch = Math.min(4, Math.max(0.25, seconds / dur));
  return { channels: [left, right].map(c => wsola(c.subarray(0, end), sr, stretch)), pre: pre * stretch, stretch };
}

/**
 * La foule. o : { people, size (0 homme - 1 lutin), late (0-1 : écart dans le temps, jusqu'à 250 ms), width (0-1 :
 * étalement gauche-droite), distance (0-1), drive (0-1), seed }. -> { left, right } (la première voix part à l'heure,
 * les autres un peu après : la prise s'allonge d'autant).
 */
export function crowdVoice([left, right], sr, o = {}) {
  const people = Math.max(1, Math.min(60, o.people | 0));
  const mono = new Float32Array(left.length);
  for (let i = 0; i < mono.length; i++) mono[i] = (left[i] + right[i]) * 0.5;
  const r = rng(((o.seed ?? 1) * 7919 + 13) >>> 0), size = o.size ?? 0.3, late = (o.late ?? 0.3) * 0.25, width = o.width ?? 0.8;
  const voices = Array.from({ length: people }, (_, k) => ({
    // Hauteur : de l'homme (± 1,5 demi-ton) au lutin (+ 9 demi-tons) ; chacun à sa place, à son moment, à son niveau.
    pitch: 2 ** (Math.round((size * 9 + (r() - 0.5) * 3) * 2) / 24),   // au quart de ton (rendus partagés)
    delay: k ? late * r() * r() : 0,
    pan: k ? (r() * 2 - 1) * width : 0,
    gain: k ? 0.55 + 0.45 * r() : 1,
  }));
  const tail = Math.round((late + 0.12) * sr), n = mono.length + tail;
  const L = new Float32Array(n), R = new Float32Array(n);
  const norm = 1 / Math.sqrt(people);
  // Les voix de même hauteur (au quart de ton) partagent leur rendu.
  const cache = new Map();
  for (const v of voices) {
    const key = Math.round(Math.log2(v.pitch) * 24);
    if (!cache.has(key)) cache.set(key, shiftVoice(mono, sr, v.pitch));
    const y = cache.get(key), at = Math.round(v.delay * sr);
    const gl = Math.cos((v.pan + 1) * Math.PI / 4) * Math.SQRT2 * v.gain * norm, gr = Math.sin((v.pan + 1) * Math.PI / 4) * Math.SQRT2 * v.gain * norm;
    for (let i = 0; i < y.length && at + i < n; i++) { L[at + i] += y[i] * gl; R[at + i] += y[i] * gr; }
  }
  // Distance : moins d'aigus (un pôle, de 14 kHz à 1,8 kHz), trois réflexions proches, moins de niveau.
  const dist = o.distance ?? 0;
  if (dist > 0.01) {
    const a = 1 - Math.exp(-2 * Math.PI * (14000 * (1800 / 14000) ** dist) / sr);
    const taps = [[0.013, 0.5], [0.027, 0.35], [0.041, 0.25]].map(([d, g]) => [Math.round(d * sr), g * dist]);
    for (const c of [L, R]) {
      let y = 0;
      for (let i = 0; i < n; i++) c[i] = (y += a * (c[i] - y));
      for (let i = n - 1; i >= 0; i--) for (const [d, g] of taps) if (i >= d) c[i] += c[i - d] * g;
    }
  }
  // Saturation : la foule qui hurle (tanh, plus fort avant, ramenée ensuite).
  const drive = o.drive ?? 0;
  let pk = 0;
  for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  if (drive > 0.01 && pk > 0) {
    const k = 1 + drive * 9;
    for (let i = 0; i < n; i++) { L[i] = Math.tanh(L[i] / pk * k); R[i] = Math.tanh(R[i] / pk * k); }
    pk = 0;
    for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  }
  const g = pk > 0 ? 0.89 * (1 - 0.4 * dist) / pk : 1;
  for (let i = 0; i < n; i++) { L[i] *= g; R[i] *= g; }
  return { left: L, right: R };
}
