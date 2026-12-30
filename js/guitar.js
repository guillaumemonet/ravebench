// Guitare électrique jouable : une corde pincée (Karplus-Strong) puis un ampli (js/amp.js).
//
// La corde est calculée ici, en JavaScript, une fois par note, par force de frappe et par variante, puis gardée en
// mémoire : le même son en direct et dans l'export (OfflineAudioContext), sans module du fil audio à charger, et le même
// échantillon pour la même graine (deux rendus identiques). La hauteur jouée bouge par la vitesse de lecture
// (`detune`) : vibrato, glissé entre notes liées, légère différence de justesse d'une prise à l'autre.
//
// Corde : une ligne à retard de la longueur d'une période, bouclée sur elle-même à travers un filtre de perte
// (moyenne de deux échantillons, passe-bas d'étouffement) et un passe-tout fractionnaire qui règle la justesse au
// centième près. Excitation : bruit (plus brillant quand on attaque fort), filtré par la position du médiator (un
// creux en peigne), plus un clic de médiator. Une tenue longue (lead, accords) se termine par une boucle fondue :
// la note tient tant que la touche est enfoncée.
//
// Trois jeux (`kind`) :
// - lead : corde peu amortie, tenue compensée (la saturation et le larsen font chanter une note tenue) ;
// - rhythm : power chords ouverts, médiums pleins, tenue plus courte ;
// - mute : jeu étouffé (paume sur le chevalet) : la corde s'éteint en 0,2 s, grave sourd, attaque sèche.
import { rng } from './rng.js';

export const STRING_KINDS = {
  lead:   { t60: 9, avg: 0.12, damp: 1, dur: 3.2, comp: 0.95, loop: true, pick: [0.13, 0.17, 0.21] },
  rhythm: { t60: 5, avg: 0.3, damp: 0.85, dur: 2.6, comp: 0.6, loop: true, pick: [0.11, 0.15, 0.19] },
  mute:   { t60: 0.22, avg: 0.5, damp: 0.32, dur: 0.6, comp: 0, loop: false, pick: [0.1, 0.13, 0.16] },
  // Piano (presets de la famille Claviers) : marteau feutré (excitation sombre, pas de clic), frappé au septième de la
  // corde, deux cordes un peu désaccordées (le battement d'un piano), tenue qui dépend de la hauteur (les graves durent).
  piano:  { t60: f => Math.min(14, Math.max(1.2, 14 * (65 / f) ** 0.55)), avg: 0.2, damp: 0.7, dur: f => Math.min(6, Math.max(1.5, 0.6 * Math.min(14, 14 * (65 / f) ** 0.55))),
    comp: 0, loop: false, pick: [1 / 7, 1 / 7.5, 1 / 8], unison: [-1.3, 1.1], hammer: true },
  // Piano étouffé (feutre entre marteaux et cordes) : court et sourd.
  pianoMuted: { t60: f => Math.min(1.5, Math.max(0.35, 1.2 * (65 / f) ** 0.3)), avg: 0.45, damp: 0.4, dur: 1.6, comp: 0, loop: false,
    pick: [1 / 7, 1 / 7.5, 1 / 8], unison: [-1, 1], hammer: true },
};
export const VEL_LAYERS = [0.45, 0.72, 1];   // forces de frappe calculées (timbre de l'attaque)
export const VARIANTS = 3;                   // prises différentes de la même note (position du médiator, bruit)
const LOOP_SEC = 0.25, FADE_SEC = 0.08;

// Phase (radians, signe compris) d'un filtre numérique de coefficients b (numérateur) et a (dénominateur) à la
// pulsation w.
function phase(b, a, w) {
  const ev = cs => cs.reduce(([re, im], c, k) => [re + c * Math.cos(k * w), im - c * Math.sin(k * w)], [0, 0]);
  const [nr, ni] = ev(b), [dr, di] = ev(a);
  return Math.atan2(ni, nr) - Math.atan2(di, dr);
}
const mag = (b, a, w) => {
  const ev = cs => cs.reduce(([re, im], c, k) => [re + c * Math.cos(k * w), im - c * Math.sin(k * w)], [0, 0]);
  const [nr, ni] = ev(b), [dr, di] = ev(a);
  return Math.hypot(nr, ni) / Math.hypot(dr, di);
};

// Son d'une corde : Float32Array (mono, `sr` Hz) et la boucle de tenue { start, end } en échantillons (ou null).
export function renderString(opts) {
  const K = STRING_KINDS[opts.kind] ?? STRING_KINDS.rhythm;
  if (!K.unison) return renderOne(opts, K);
  // Plusieurs cordes par note (piano) : chacune un peu désaccordée, avec son propre bruit, additionnées.
  // La durée vient de la note (pas de chaque corde désaccordée) : toutes les cordes ont la même longueur.
  const dur = typeof K.dur === 'function' ? K.dur(opts.freq) : K.dur;
  const parts = K.unison.map((c, k) => renderOne({ ...opts, freq: opts.freq * 2 ** (c / 1200), variant: opts.variant * 5 + k + 1, dur }, K).data);
  const out = new Float32Array(Math.min(...parts.map(d => d.length)));
  for (const d of parts) for (let i = 0; i < out.length; i++) out[i] += d[i] / parts.length;
  // Niveau ramené à la même énergie au début (pas au même pic : un marteau doux a un pic plus bas pour la même énergie) ;
  // c'est la voix qui donne ensuite la nuance (js/audio.js).
  let e = 0, pk = 0;
  const n0 = Math.min(out.length, Math.round(0.2 * opts.sr));
  for (let i = 0; i < n0; i++) { e += out[i] * out[i]; pk = Math.max(pk, Math.abs(out[i])); }
  const g = Math.min(0.15 / (Math.sqrt(e / n0) || 1), 0.95 / (pk || 1));
  for (let i = 0; i < out.length; i++) out[i] *= g;
  return { data: out, loop: null };
}

function renderOne({ freq, sr, kind = 'rhythm', vel = 0.8, variant = 0, dur: forced }, K) {
  const t60 = typeof K.t60 === 'function' ? K.t60(freq) : K.t60;
  const dur = forced ?? (typeof K.dur === 'function' ? K.dur(freq) : K.dur);
  const r = rng(0x9e3779b9 ^ Math.round(freq * 1000) ^ (variant * 7919) ^ Math.round(vel * 1000) * 31 ^ kind.length * 104729);
  const w = (2 * Math.PI * freq) / sr;
  const period = sr / freq;
  // Filtres de la boucle : moyenne (1 - s) + s z^-1, étouffement à un pôle y += a (x - y).
  // Les notes aiguës passent plus souvent dans le filtre : moins de perte par tour pour qu'elles tiennent aussi.
  const s = K.loop || K.hammer ? K.avg * Math.min(1, 440 / freq) : K.avg, a = K.damp;
  const avgB = [1 - s, s], dampB = [a], dampA = [1, -(1 - a)];
  const lossDelay = -(phase(avgB, [1], w) + phase(dampB, dampA, w)) / w;
  // Passe-tout (C + z^-1) / (1 + C z^-1) : un retard fractionnaire entre 0,3 et 1,3 échantillon.
  let rest = period - lossDelay;
  let L = Math.floor(rest - 0.3);
  let frac = rest - L;
  const apDelay = C => -phase([C, 1], [1, C], w) / w;
  let lo = -0.999, hi = 0.999;   // le retard du passe-tout diminue quand C augmente
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (apDelay(m) > frac) lo = m; else hi = m; }
  const C = (lo + hi) / 2;
  // Perte par tour : -60 dB en t60 secondes à la fréquence de la note, filtres compris.
  const want = Math.pow(10, -3 / (t60 * freq));
  const rho = Math.min(0.99995, want / (mag(avgB, [1], w) * mag(dampB, dampA, w)));

  // Excitation : bruit filtré (brillance = vélocité), creux en peigne de la position du médiator.
  const exc = new Float32Array(L);
  const bright = K.hammer ? 0.06 + 0.5 * vel * vel : 0.2 + 0.8 * vel * vel;   // marteau feutré : plus sombre
  let lp = 0;
  for (let i = 0; i < L; i++) { lp += bright * ((r() * 2 - 1) - lp); exc[i] = lp; }
  const pk = Math.max(1, Math.round(K.pick[variant % K.pick.length] * L));
  const line = new Float32Array(L);
  let peak = 0;
  for (let i = 0; i < L; i++) { line[i] = exc[i] - exc[(i - pk + L) % L] * 0.9; peak = Math.max(peak, Math.abs(line[i])); }
  let mean = 0;
  for (let i = 0; i < L; i++) mean += line[i] / L;
  for (let i = 0; i < L; i++) line[i] = (line[i] - mean) / (peak || 1);

  const n = Math.round(dur * sr);
  const out = new Float32Array(n);
  let idx = 0, prev = 0, d1 = 0, apx = 0, apy = 0;
  for (let i = 0; i < n; i++) {
    const v = line[idx];
    out[i] = v;
    const avg = (1 - s) * v + s * prev; prev = v;
    d1 += a * (avg - d1);
    const ap = C * d1 + apx - C * apy; apx = d1; apy = ap;
    line[idx] = rho * ap;
    idx = idx + 1 === L ? 0 : idx + 1;
  }

  // Tenue compensée : l'enveloppe lente remonte en partie vers le niveau de l'attaque (la note chante).
  if (K.comp > 0) {
    const win = Math.max(64, Math.round(period * 2));
    const env = new Float32Array(Math.ceil(n / win));
    for (let k = 0; k < env.length; k++) {
      let m = 0;
      for (let i = k * win; i < Math.min(n, (k + 1) * win); i++) m = Math.max(m, Math.abs(out[i]));
      env[k] = m;
    }
    // Référence : le niveau juste après l'attaque (entre 50 et 150 ms), une fois le premier éclat passé.
    const part = env.slice(Math.round(0.05 * sr / win), Math.max(Math.round(0.05 * sr / win) + 1, Math.round(0.15 * sr / win)));
    const ref = part.reduce((x, y) => x + y, 0) / part.length;
    let g0 = 1;
    for (let i = 0; i < n; i++) {
      const k = Math.min(env.length - 1, i / win), k0 = Math.floor(k), x = k - k0;
      const e = env[k0] * (1 - x) + env[Math.min(env.length - 1, k0 + 1)] * x;
      const g = Math.min(40, Math.pow(ref / Math.max(1e-6, e), K.comp));
      g0 += (g - g0) * 0.0005;
      out[i] *= g0;
    }
  }

  // Clic du médiator : quelques millisecondes de bruit aigu, plus fort quand on attaque fort.
  const click = K.hammer ? 0 : Math.round(0.004 * sr);
  let hp = 0, hx = 0;
  for (let i = 0; i < click; i++) {
    const x = r() * 2 - 1;
    hp = 0.6 * (hp + x - hx); hx = x;
    out[i] += hp * 0.25 * vel * (1 - i / click) ** 2;
  }

  // Niveau : même crête d'attaque pour toutes les notes.
  let pk2 = 0;
  for (let i = 0; i < Math.min(n, Math.round(0.1 * sr)); i++) pk2 = Math.max(pk2, Math.abs(out[i]));
  const norm = 0.6 / (pk2 || 1);
  for (let i = 0; i < n; i++) out[i] *= norm;

  // Boucle de tenue : une longueur entière de périodes à la fin, fondue sur ce qui la précède (raccord sans clic).
  let loop = null;
  if (K.loop) {
    const len = Math.round(Math.round((LOOP_SEC * sr) / period) * period);
    const end = n, start = end - len;
    const fade = Math.min(Math.round(FADE_SEC * sr), start);
    for (let i = 0; i < fade; i++) {
      const x = i / fade;   // 0 -> 1 vers la fin : la fin rejoint ce qui précède le début de la boucle
      const gIn = Math.sin((x * Math.PI) / 2), gOut = Math.cos((x * Math.PI) / 2);
      out[end - fade + i] = out[end - fade + i] * gOut + out[start - fade + i] * gIn;
    }
    loop = { start, end };
  }
  return { data: out, loop };
}

// Sons déjà calculés (toutes les instances du moteur, export compris), les plus anciens oubliés au-delà de CACHE_MAX.
const cache = new Map();
const CACHE_MAX = 240;
export function stringBuffer(ctx, { midi, kind, layer, variant }) {
  const key = `${kind}|${midi}|${layer}|${variant}|${ctx.sampleRate}`;
  let hit = cache.get(key);
  if (hit) { cache.delete(key); cache.set(key, hit); return hit; }
  const freq = 440 * Math.pow(2, (midi - 69) / 12);
  const { data, loop } = renderString({ freq, sr: ctx.sampleRate, kind, vel: VEL_LAYERS[layer], variant });
  const buffer = new AudioBuffer({ length: data.length, numberOfChannels: 1, sampleRate: ctx.sampleRate });
  buffer.copyToChannel(data, 0);
  hit = { buffer, loop };
  cache.set(key, hit);
  if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  return hit;
}
export const clearStringCache = () => cache.clear();
