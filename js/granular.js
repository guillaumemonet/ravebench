// Nuage de grains : un son (bloc audio, prise, pad) découpé en grains courts (fenêtre de Hann) rejoués en nuage. Tout
// vient de la graine : les mêmes réglages donnent le même nuage. Le résultat devient un bloc audio (js/app/grain-ui.js).
import { rng } from './rng.js';

export const GRAIN_DIRS = ['fwd', 'rev', 'both'];   // sens des grains : à l'endroit, à l'envers, les deux au hasard
export const GRAIN_BARS = [1, 2, 4, 8, 16];         // longueur du nuage (mesures)
// Réglages : taille (ms), densité (grains par seconde), position de départ dans le son (0-1), dérive (chemin parcouru dans
// le son sur la durée du nuage, −1 à 1), dispersion de la position (0-1 : part du son autour de la position), hauteur
// (demi-tons), dispersion de hauteur (± demi-tons), sens, largeur stéréo (0-1), longueur (mesures), graine.
export const GRAIN_RANGES = { size: [10, 500, 1], density: [1, 200, 1], pos: [0, 1, 0.01], drift: [-1, 1, 0.01], spray: [0, 1, 0.01],
  pitch: [-24, 24, 1], spread: [0, 12, 0.1], width: [0, 1, 0.01] };
export const grainDefaults = () => ({ size: 80, density: 30, pos: 0.2, drift: 0.3, spray: 0.05, pitch: 0, spread: 0, dir: 'fwd', width: 0.6, bars: 4, seed: 1 });

export function mergeGrain(saved) {
  const d = grainDefaults();
  if (!saved || typeof saved !== 'object') return d;
  for (const [k, [lo, hi]] of Object.entries(GRAIN_RANGES)) if (Number.isFinite(saved[k])) d[k] = Math.min(hi, Math.max(lo, saved[k]));
  if (GRAIN_DIRS.includes(saved.dir)) d.dir = saved.dir;
  if (GRAIN_BARS.includes(saved.bars)) d.bars = saved.bars;
  if (Number.isFinite(saved.seed)) d.seed = Math.max(1, Math.round(saved.seed));
  return d;
}

/**
 * Rend un nuage. src : canaux du son (Float32Array, 1 ou 2), srcSr ; sec : durée du nuage (s) ; sr : fréquence de sortie.
 * -> { left, right } (crête à 0,8 ; entrée et sortie en fondu)
 */
export function renderGrains(src, srcSr, settings, sec, sr) {
  const s = mergeGrain(settings);
  const n = Math.max(1, Math.round(sec * sr)), L = new Float32Array(n), R = new Float32Array(n);
  const len = src[0]?.length ?? 0;
  if (len < 2) return { left: L, right: R };
  const r = rng(s.seed * 7907 + 3);
  const g = Math.max(8, Math.round(s.size / 1000 * sr)), step = sr / s.density;
  const win = Float32Array.from({ length: g }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (g - 1)));
  const amp = Math.min(1, 1.6 / Math.sqrt(Math.max(1, g / step)));   // grains qui se recouvrent : niveau tenu
  for (let at = r() * step * 0.5; at < n; at += step * (0.5 + r())) {
    const u = at / n;
    let p = s.pos + s.drift * u + (r() * 2 - 1) * s.spray * 0.5;
    p -= Math.floor(p);   // la position reboucle dans le son
    const rate = Math.pow(2, (s.pitch + (r() * 2 - 1) * s.spread) / 12) * srcSr / sr;
    const rev = s.dir === 'rev' || (s.dir === 'both' && r() < 0.5);
    const pan = (r() * 2 - 1) * s.width, gl = Math.cos((pan + 1) * Math.PI / 4) * amp, gr = Math.sin((pan + 1) * Math.PI / 4) * amp;
    const a = Math.round(at), start = p * (len - 1);
    const c0 = src[0], c1 = src[1] ?? src[0];
    for (let i = 0; i < g && a + i < n; i++) {
      let q = start + (rev ? -i : i) * rate;
      q -= Math.floor(q / len) * len;
      const j = Math.floor(q), f = q - j, j1 = j + 1 < len ? j + 1 : 0, w = win[i];
      const vl = (c0[j] + (c0[j1] - c0[j]) * f) * w, vr = (c1[j] + (c1[j1] - c1[j]) * f) * w;
      // largeur : chaque grain placé dans l'image, la source stéréo gardée au centre
      L[a + i] += (vl * 0.5 + vr * 0.5) * gl * 1.414 * (1 - s.width * 0.5) + vl * gl * s.width * 0.7;
      R[a + i] += (vl * 0.5 + vr * 0.5) * gr * 1.414 * (1 - s.width * 0.5) + vr * gr * s.width * 0.7;
    }
  }
  const fin = Math.min(n >> 1, Math.round(0.01 * sr)), fout = Math.min(n >> 1, Math.round(0.05 * sr));
  for (let i = 0; i < fin; i++) { L[i] *= i / fin; R[i] *= i / fin; }
  for (let i = 0; i < fout; i++) { const k = i / fout; L[n - 1 - i] *= k; R[n - 1 - i] *= k; }
  let pk = 0;
  for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  if (pk > 0) { const k = 0.8 / pk; for (let i = 0; i < n; i++) { L[i] *= k; R[i] *= k; } }
  return { left: L, right: R };
}
