// Masquage : quelles pistes se disputent la même bande de fréquences sur un passage. Même calcul que l'outil de mesure
// du fouillis : son en mono, trames de 8192 échantillons (une sur deux), fenêtre de Hann, puissance moyenne par bande
// (dB) ; une piste est active au-dessus de -50 dB dans une bande au moins ; dans une bande, les pistes à moins de 6 dB de
// la plus forte (et au-dessus de -48 dB) se masquent.
import { fft } from './slicer.js';

export const MASK_BANDS = [
  { id: 'sub', lo: 30, hi: 90 }, { id: 'low', lo: 90, hi: 250 }, { id: 'lowmid', lo: 250, hi: 600 },
  { id: 'mid', lo: 600, hi: 2000 }, { id: 'presence', lo: 2000, hi: 6000 }, { id: 'high', lo: 6000, hi: 16000 },
];
export const MASK_N = 8192, MASK_ACTIVE = -50, MASK_FLOOR = -48, MASK_RANGE = 6;

// Niveau (dB) de chaque bande d'un son stéréo (canaux L, R) ; null si le passage est trop court (moins de 3 trames).
export function bandLevels(L, R, sr) {
  const n = MASK_N, frames = Math.floor(L.length / n);
  if (L.length < n * 3) return null;
  const win = new Float64Array(n);
  for (let i = 0; i < n; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1));   // Hann symétrique
  const pow = new Float64Array(n / 2 + 1), re = new Float64Array(n), im = new Float64Array(n);
  let used = 0;
  for (let f = 0; f < frames; f += 2) {
    const o = f * n;
    for (let i = 0; i < n; i++) { re[i] = (L[o + i] + (R ?? L)[o + i]) * 0.5 * win[i]; im[i] = 0; }
    fft(re, im);
    for (let k = 0; k <= n / 2; k++) pow[k] += re[k] * re[k] + im[k] * im[k];
    used++;
  }
  const norm = used * n * n * 0.1875;
  return MASK_BANDS.map(({ lo, hi }) => {
    let s = 0;
    for (let k = Math.ceil(lo * n / sr); k <= n / 2 && k * sr / n < hi; k++) s += pow[k];
    return 10 * Math.log10(s / norm + 1e-12);
  });
}

// levels[piste][bande] (dB, ou null) -> par bande : les pistes qui se masquent (de la plus forte à la plus faible),
// et les pistes actives.
export function maskGroups(levels) {
  const active = levels.map(l => !!l && Math.max(...l) > MASK_ACTIVE);
  const bands = MASK_BANDS.map((_, k) => {
    const v = levels.map(l => (l ? l[k] : -120));
    const top = Math.max(...v);
    return v.map((x, i) => [x, i]).filter(([x]) => x > top - MASK_RANGE && x > MASK_FLOOR).sort((a, b) => b[0] - a[0]).map(([, i]) => i);
  });
  return { active, bands };
}
