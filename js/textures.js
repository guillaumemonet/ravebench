// Générateur de textures organiques (synthèse, rien d'enregistré) : bulles de boue, eau qu'on remue, gouttes, souffle
// monstrueux, bois qui grince, cris d'animaux lointains, insectes ; et pour l'horreur (js/foley.js) : os qui craquent,
// os qui frottent, terre qui tombe sur un cercueil, pierre qui racle, chaînes, vent (avec ou sans feuillage), tonnerre lointain, gorge ; ressac
// (vagues sur une côte de galets). Tout vient de la graine : deux rendus des mêmes
// réglages sont identiques. Le résultat devient un bloc audio sur la timeline (js/app/texture-ui.js).
import { SCENES, laughScene, stepsScene } from './foley.js';
import { rng } from './rng.js';

// Les nouvelles sortes s'ajoutent à la fin : la graine d'une texture dépend du rang de sa sorte.
export const TEXTURE_KINDS = ['mud', 'water', 'drops', 'breath', 'wood', 'cries', 'insects', 'bones', 'grind', 'dirt', 'stone', 'chains', 'wind', 'thunder', 'throat', 'laugh', 'steps', 'surf'];
// Réglages : graine, durée (s), densité (0-1), hauteur (demi-tons), distance (0 = tout près, 1 = au loin) ; ressac :
// période des vagues (s), force, galets (0-1) ; vent : feuillage (0 = aucun, le vent d'avant).
export const TEXTURE_RANGES = { dur: [1, 60, 0.5], density: [0, 1, 0.01], pitch: [-12, 12, 1], distance: [0, 1, 0.01],
  period: [4, 20, 0.5], force: [0, 1, 0.01], pebbles: [0, 1, 0.01], foliage: [0, 1, 0.01] };
// Réglages propres à certaines sortes (les autres ne les montrent pas).
export const TEXTURE_ONLY = { period: ['surf'], force: ['surf'], pebbles: ['surf'], foliage: ['wind'], density: TEXTURE_KINDS.filter(k => k !== 'surf') };
export const textureDefaults = () => ({ kind: 'mud', seed: 1, dur: 8, density: 0.5, pitch: 0, distance: 0.3, period: 9, force: 0.6, pebbles: 0.4, foliage: 0 });

export function mergeTexture(saved) {
  const d = textureDefaults();
  if (!saved || typeof saved !== 'object') return d;
  if (TEXTURE_KINDS.includes(saved.kind)) d.kind = saved.kind;
  if (Number.isFinite(saved.seed)) d.seed = Math.max(1, Math.round(saved.seed));
  // Tempo des petits pas (donné au rendu par la fenêtre : celui du morceau à cet endroit ; pas enregistré)
  if (Number.isFinite(saved.bpm) && saved.bpm >= 40 && saved.bpm <= 400) d.bpm = saved.bpm;
  for (const [k, [lo, hi]] of Object.entries(TEXTURE_RANGES)) if (Number.isFinite(saved[k])) d[k] = Math.min(hi, Math.max(lo, saved[k]));
  return d;
}

// ---- Petits outils ----

// Filtre biquad (RBJ) appliqué en place sur [a, b[ ; type 'bp' (gain 1 au centre), 'lp', 'hp'.
function biquad(type, f, q, sr) {
  const w = (2 * Math.PI * Math.min(f, sr * 0.45)) / sr, al = Math.sin(w) / (2 * q), c = Math.cos(w);
  let b0, b1, b2;
  if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; } else if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
  const a0 = 1 + al;
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: (-2 * c) / a0, a2: (1 - al) / a0, x1: 0, x2: 0, y1: 0, y2: 0 };
}
function run(fl, x) {
  const y = fl.b0 * x + fl.b1 * fl.x1 + fl.b2 * fl.x2 - fl.a1 * fl.y1 - fl.a2 * fl.y2;
  fl.x2 = fl.x1; fl.x1 = x; fl.y2 = fl.y1; fl.y1 = y;
  return y;
}
// Moments d'apparition (processus de Poisson) entre 0 et dur, `rate` évènements par seconde ; au moins un (une
// texture rare et courte ne reste pas muette).
function events(r, rate, dur) {
  const out = [];
  if (rate <= 0) return out;
  for (let t = -Math.log(1 - r()) / rate; t < dur; t += -Math.log(1 - r()) / rate) out.push(t);
  if (!out.length) out.push(r() * dur * 0.5);
  return out;
}
// Ajoute un son mono à la sortie stéréo, position `pan` (-1 à 1), à partir de l'échantillon `at`.
function place(L, R, sig, at, pan, gain = 1) {
  const gl = Math.cos(((pan + 1) * Math.PI) / 4) * gain, gr = Math.sin(((pan + 1) * Math.PI) / 4) * gain;
  const n = Math.min(sig.length, L.length - at);
  for (let i = Math.max(0, -at); i < n; i++) { L[at + i] += sig[i] * gl; R[at + i] += sig[i] * gr; }
}

// ---- Les textures ----

// Bulle (fréquence de Minnaert : plus la bulle est grosse, plus elle est grave), qui monte en remontant à la surface.
function bubble(r, sr, f, decay, rise) {
  const n = Math.round(sr * decay * 5), out = new Float32Array(n);
  let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr, e = Math.exp(-t / decay) * Math.min(1, t / 0.002);
    ph += (2 * Math.PI * f * (1 + rise * Math.min(1, t / (decay * 3)))) / sr;
    out[i] = Math.sin(ph) * e;
  }
  return out;
}

const KINDS = {
  // Boue : grosses bulles graves et lentes, un fond épais.
  mud(r, sr, s, L, R, k) {
    for (const t of events(r, 1 + s.density * 9, s.dur)) {
      const f = (60 + 260 * r() ** 2) * k, d = 0.04 + 0.1 * r();
      const sig = bubble(r, sr, f, d, 0.6 + 0.8 * r());
      const lp = biquad('lp', f * 4, 0.7, sr);
      for (let i = 0; i < sig.length; i++) sig[i] = run(lp, sig[i]);
      place(L, R, sig, Math.round(t * sr), (r() * 2 - 1) * 0.6, 0.5 + 0.5 * r());
    }
    // Fond : bruit grave qui respire lentement.
    const lp = biquad('lp', 180 * k, 0.8, sr), lp2 = biquad('lp', 180 * k, 0.8, sr);
    for (let i = 0; i < L.length; i++) {
      const sw = 0.5 + 0.5 * Math.sin((2 * Math.PI * 0.13 * i) / sr + 1.3);
      const v = run(lp, r() * 2 - 1) * 0.5 * (0.3 + 0.7 * sw) * (0.2 + 0.6 * s.density);
      L[i] += v; R[i] += run(lp2, r() * 2 - 1) * 0.5 * (0.3 + 0.7 * sw) * (0.2 + 0.6 * s.density);
    }
  },
  // Eau qu'on remue : des remous (bruit filtré qui tourne) et beaucoup de petites bulles claires.
  water(r, sr, s, L, R, k) {
    const bands = [400, 900, 1800].map(f => [biquad('bp', f * k, 1.2, sr), biquad('bp', f * k, 1.2, sr)]);
    const rate = 0.3 + 0.5 * s.density;
    for (let i = 0; i < L.length; i++) {
      const t = i / sr, swirl = Math.sin(2 * Math.PI * rate * t), lvl = 0.06 * (0.5 + 0.5 * Math.abs(Math.sin(2 * Math.PI * rate * 0.5 * t + 0.4)));
      let l = 0, rr = 0;
      bands.forEach(([a, b], j) => { l += run(a, r() * 2 - 1) / (j + 1); rr += run(b, r() * 2 - 1) / (j + 1); });
      L[i] += l * lvl * (1 + 0.6 * swirl); R[i] += rr * lvl * (1 - 0.6 * swirl);
    }
    for (const t of events(r, 8 + s.density * 60, s.dur)) {
      const f = (500 + 2500 * r() ** 1.5) * k;
      place(L, R, bubble(r, sr, f, 0.004 + 0.012 * r(), 0.3 + 0.5 * r()), Math.round(t * sr), r() * 2 - 1, 0.12 + 0.2 * r());
    }
  },
  // Gouttes : rares, un petit choc puis le « plic » (bulle claire qui monte), chacune à sa place.
  drops(r, sr, s, L, R, k) {
    for (const t of events(r, 0.5 + s.density * 7, s.dur)) {
      const f = (900 + 2600 * r()) * k, at = Math.round(t * sr), pan = (r() * 2 - 1) * 0.8;
      const sig = bubble(r, sr, f, 0.012 + 0.025 * r(), 0.4 + 0.9 * r());
      const click = Math.round(0.0015 * sr);
      for (let i = 0; i < click; i++) sig[i] += (r() * 2 - 1) * 0.5 * (1 - i / click);
      place(L, R, sig, at, pan, 0.4 + 0.5 * r());
    }
  },
  // Souffle monstrueux : inspirations et expirations lentes, bruit dans des formants graves, avec un grognement.
  breath(r, sr, s, L, R, k) {
    const forms = [220, 520, 950].map((f, j) => ({ f: biquad('bp', f * k, 3, sr), g: [1, 0.6, 0.3][j] }));
    const hp = biquad('hp', 60, 0.7, sr);
    const period = 5 - 2.5 * s.density;
    let t = 0, i0 = 0;
    while (i0 < L.length) {
      const inhale = period * (0.35 + 0.1 * r()), exhale = period * (0.45 + 0.15 * r()), pause = period * 0.15 * r();
      const growl = (28 + 20 * r()) * k, amp = 0.6 + 0.4 * r();
      const n = Math.round((inhale + exhale + pause) * sr), ni = Math.round(inhale * sr), ne = Math.round(exhale * sr);
      for (let i = 0; i < n && i0 + i < L.length; i++) {
        let env, g;
        if (i < ni) { env = Math.sin((Math.PI * i) / ni) ** 2 * 0.55; g = 0.15; }
        else if (i < ni + ne) { env = Math.sin((Math.PI * (i - ni)) / ne) ** 1.5; g = 0.8; }
        else { env = 0; g = 0; }
        const noise = r() * 2 - 1;
        const rough = 1 - g + g * (0.5 + 0.5 * Math.sin((2 * Math.PI * growl * (i0 + i)) / sr)) ** 3 * 2;
        let v = 0;
        for (const fo of forms) v += run(fo.f, noise) * fo.g;
        v = run(hp, v) * env * amp * rough * 2.2;
        L[i0 + i] += v; R[i0 + i] += v * 0.92;
      }
      i0 += n;
      t += n / sr;
    }
  },
  // Bois qui grince : frottement collé-glissé (salves d'impulsions dont la cadence change lentement) dans les
  // résonances d'une planche.
  wood(r, sr, s, L, R, k) {
    for (const t of events(r, 0.25 + s.density * 1.5, s.dur)) {
      const len = 0.4 + 1.4 * r(), n = Math.round(len * sr), sig = new Float32Array(n);
      const modes = [280, 690, 1370, 2350].map(f => biquad('bp', f * k * (0.9 + 0.2 * r()), 14, sr));
      const r0 = 25 + 60 * r(), r1 = 40 + 160 * r(), wob = 2 + 5 * r();
      let ph = 0;
      for (let i = 0; i < n; i++) {
        const x = i / n, env = Math.sin(Math.PI * x) ** 0.7;
        ph += (r0 + (r1 - r0) * x + 15 * Math.sin(2 * Math.PI * wob * x)) / sr;
        let imp = 0;
        if (ph >= 1) { ph -= 1; imp = 1 + 0.3 * (r() - 0.5); }
        imp += (r() - 0.5) * 0.02;
        let v = 0;
        modes.forEach((m, j) => { v += run(m, imp) / (1 + j * 0.6); });
        sig[i] = v * env * 3;
      }
      place(L, R, sig, Math.round(t * sr), (r() * 2 - 1) * 0.5, 0.5 + 0.5 * r());
    }
  },
  // Cris d'animaux lointains : un appel qui monte puis retombe, harmoniques, vibrato, une gorge (formant).
  cries(r, sr, s, L, R, k) {
    for (const t of events(r, 0.12 + s.density * 0.6, Math.max(0.1, s.dur - 1))) {
      const len = 0.6 + 1.4 * r(), n = Math.round(len * sr), sig = new Float32Array(n);
      const f0 = (280 + 500 * r()) * k, up = 1.2 + 0.6 * r(), vib = 5 + 3 * r();
      const form = biquad('bp', f0 * (2.2 + r()), 2, sr);
      let ph = 0;
      for (let i = 0; i < n; i++) {
        const x = i / n, cont = 1 + (up - 1) * Math.sin(Math.PI * Math.min(1, x * 1.3)) - 0.25 * x * x;
        ph += (2 * Math.PI * f0 * cont * (1 + 0.015 * Math.sin(2 * Math.PI * vib * i / sr))) / sr;
        let v = 0;
        for (let h = 1; h <= 6; h++) v += Math.sin(ph * h) / h ** 1.3;
        const env = Math.min(1, x / 0.08) * Math.min(1, (1 - x) / 0.25);
        sig[i] = (run(form, v) * 2 + v * 0.25) * env;
      }
      place(L, R, sig, Math.round(t * sr), (r() * 2 - 1) * 0.9, 0.35 + 0.4 * r());
    }
  },
  // Insectes : des grillons (salves de 3 à 5 impulsions vers 4,5 kHz), chacun à sa cadence et à sa place ; avec beaucoup
  // de densité, un bourdonnement de fond.
  insects(r, sr, s, L, R, k) {
    const count = 1 + Math.round(s.density * 7);
    for (let c = 0; c < count; c++) {
      const f = (3800 + 1400 * r()) * k, pan = (r() * 2 - 1) * 0.9, gain = 0.15 + 0.2 * r();
      const every = 0.35 + 0.6 * r(), pulses = 3 + Math.floor(r() * 3), pr = 25 + 15 * r();
      const pulse = Math.round(sr * 0.012), sig = new Float32Array(pulse);
      for (let i = 0; i < pulse; i++) sig[i] = Math.sin((2 * Math.PI * f * i) / sr) * Math.sin((Math.PI * i) / pulse) ** 2;
      for (let t = r() * every; t < s.dur; t += every * (0.92 + 0.16 * r())) {
        if (r() < 0.15) continue;   // un silence de temps en temps
        for (let p = 0; p < pulses; p++) place(L, R, sig, Math.round((t + p / pr) * sr), pan, gain);
      }
    }
    if (s.density > 0.6) {
      const g = (s.density - 0.6) * 0.15, bp = biquad('bp', 6200 * k, 4, sr), bp2 = biquad('bp', 6000 * k, 4, sr);
      for (let i = 0; i < L.length; i++) {
        const am = 0.5 + 0.5 * Math.sin((2 * Math.PI * 180 * i) / sr);
        L[i] += run(bp, r() * 2 - 1) * am * g; R[i] += run(bp2, r() * 2 - 1) * am * g;
      }
    }
  },
};

// Scènes d'horreur (js/foley.js) : mêmes réglages (densité, hauteur ; la distance et la durée viennent ensuite).
for (const kind of ['bones', 'grind', 'dirt', 'stone', 'chains', 'wind', 'thunder', 'throat']) KINDS[kind] = (r, sr, s, L, R, k) => SCENES[kind](r, sr, L, R, s.density, k);
// Vent dans le feuillage : des feuilles qui bruissent avec les bourrasques (mêmes bourrasques que le vent), par
// frémissements rapides ; tirées d'une autre suite de la graine : le vent lui-même ne change pas.
const windPlain = KINDS.wind;
KINDS.wind = (r, sr, s, L, R, k) => {
  windPlain(r, sr, s, L, R, k);
  if (!(s.foliage > 0)) return;
  const q = rng(s.seed * 104723 + 17), TAU = 2 * Math.PI;
  [L, R].forEach((o, c) => {
    const ph = c ? 1.7 : 0, a = biquad('bp', 3800 * k, 0.9, sr), b = biquad('hp', 1800, 0.7, sr);
    let fl = 0, target = 0, next = 0;
    for (let i = 0; i < o.length; i++) {
      const t = i / sr, gust = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(TAU * 0.07 * t + ph) * Math.sin(TAU * 0.031 * t + 0.6)) ** 1.6;
      if (i >= next) { target = q() ** 2; next = i + Math.round(sr * (0.03 + 0.09 * q())); }   // frémissements
      fl += (target - fl) * 0.004;
      o[i] += run(b, run(a, q() * 2 - 1)) * gust * gust * (0.3 + 0.7 * fl) * s.foliage * 0.9;
    }
  });
};
// Ressac : des vagues toutes les `period` s (un peu irrégulières) : la houle qui gonfle (grondement grave), la vague qui
// se brise (souffle large, plus clair et plus fort avec la force), l'écume qui s'étale, puis le retrait qui roule les
// galets (petits chocs secs de plus en plus serrés).
KINDS.surf = (r, sr, s, L, R, k) => {
  const dur = L.length / sr, F = s.force;
  for (let t0 = -s.period * r() * 0.6; t0 < dur; t0 += s.period * (0.8 + 0.4 * r())) {
    const crash = t0 + s.period * (0.3 + 0.15 * r()), len = s.period * 1.2, n = Math.round(len * sr), pan = r() * 0.6 - 0.3;
    const swellL = new Float32Array(n), body = new Float32Array(n), wash = new Float32Array(n);
    const lo = biquad('lp', 180 * k, 0.7, sr), lo2 = biquad('lp', 180 * k, 0.7, sr), hs = biquad('hp', 900, 0.7, sr);
    let cut = biquad('lp', 5000, 0.7, sr);
    const tc = crash - t0;
    for (let i = 0; i < n; i++) {
      const u = i / sr, x = r() * 2 - 1;
      const sw = Math.min(1, u / tc) ** 2 * (u < tc ? 1 : Math.exp(-(u - tc) / 1.2));
      swellL[i] = run(lo2, run(lo, x)) * sw * (1.5 + 2.5 * F);
      if (i % 256 === 0 && u > tc) cut = Object.assign(biquad('lp', (1500 + 7000 * F) * Math.exp(-(u - tc) / 1.5) * k + 400, 0.7, sr), { x1: cut.x1, x2: cut.x2, y1: cut.y1, y2: cut.y2 });
      const br = u < tc ? 0 : Math.min(1, (u - tc) / (0.08 + 0.2 * (1 - F))) * Math.exp(-(u - tc) / (0.9 + 0.6 * F));
      body[i] = u < tc ? 0 : run(cut, x) * br * (0.4 + 0.9 * F);
      const wsh = u < tc ? 0 : Math.min(1, (u - tc) / 0.6) * Math.exp(-(u - tc) / (len * 0.35));
      wash[i] = run(hs, x) * wsh * 0.25 * (0.3 + 0.7 * F);
    }
    place(L, R, swellL, Math.round(t0 * sr), 0, 1);
    place(L, R, body, Math.round(t0 * sr), pan - 0.35, 0.8); place(L, R, body, Math.round(t0 * sr), pan + 0.35, 0.8);
    place(L, R, wash, Math.round(t0 * sr), -pan, 1);
    // Galets roulés par le retrait : chocs brefs (deux résonances aiguës), de plus en plus serrés puis qui s'arrêtent.
    if (s.pebbles > 0) {
      const from = crash + 0.8, to = crash + len * 0.75, rate = 20 + 160 * s.pebbles;
      for (let t = from; t < to; t += -Math.log(1 - r()) / (rate * Math.sin(Math.PI * (t - from) / (to - from)) ** 2 + 1)) {
        const m = Math.round(sr * 0.012), c = new Float32Array(m), f1 = (2200 + 3800 * r()) * k, f2 = f1 * (1.4 + 0.5 * r());
        for (let i = 0; i < m; i++) { const u = i / sr, e = Math.exp(-u / 0.0022); c[i] = (Math.sin(2 * Math.PI * f1 * u) + 0.6 * Math.sin(2 * Math.PI * f2 * u)) * e; }
        place(L, R, c, Math.round(t * sr), r() * 1.6 - 0.8, (0.1 + 0.25 * r()) * (0.4 + 0.6 * s.pebbles));
      }
    }
  }
};
// Petites créatures : ricanements ; petits pas calés sur le tempo (120 BPM si la fenêtre n'en donne pas).
KINDS.laugh = (r, sr, s, L, R, k) => laughScene(r, sr, L, R, s.density, k);
KINDS.steps = (r, sr, s, L, R, k) => stepsScene(r, sr, L, R, s.density, k, 60 / (s.bpm ?? 120));

// Distance : moins d'aigus, moins de niveau direct, plus de salle (réverbération de Schroeder : 4 peignes, 2 passe-tout).
function distanceFx(L, R, sr, dist) {
  if (dist <= 0) return;
  const cut = 16000 * Math.pow(1200 / 16000, dist);
  for (const ch of [L, R]) {
    let a = biquad('lp', cut, 0.7, sr), b = biquad('lp', cut, 0.7, sr);
    for (let i = 0; i < ch.length; i++) ch[i] = run(b, run(a, ch[i]));
  }
  const wet = 0.15 + 0.75 * dist, dry = 1 - 0.7 * dist;
  const combsMs = [[29.7, 37.1, 41.1, 43.7], [30.5, 36.3, 40.7, 44.9]], fb = 0.78 + 0.12 * dist;
  [L, R].forEach((ch, c) => {
    const combs = combsMs[c].map(ms => ({ buf: new Float32Array(Math.round((ms * sr) / 1000)), i: 0, lp: 0 }));
    const aps = [5, 1.7].map(ms => ({ buf: new Float32Array(Math.round((ms * sr) / 1000)), i: 0 }));
    for (let n = 0; n < ch.length; n++) {
      const x = ch[n];
      let y = 0;
      for (const cb of combs) {
        const o = cb.buf[cb.i];
        cb.lp = o * 0.6 + cb.lp * 0.4;   // amortissement : la salle perd ses aigus
        cb.buf[cb.i] = x + cb.lp * fb;
        cb.i = (cb.i + 1) % cb.buf.length;
        y += o;
      }
      y *= 0.25;
      for (const ap of aps) {
        const o = ap.buf[ap.i], v = y + o * 0.5;
        ap.buf[ap.i] = v;
        ap.i = (ap.i + 1) % ap.buf.length;
        y = o - v * 0.5;
      }
      ch[n] = x * dry + y * wet;
    }
  });
}

/**
 * Rend une texture. s : { kind, seed, dur, density, pitch, distance } ; sr : fréquence d'échantillonnage.
 * -> { left, right, sr } (crête de 0,8 tout près à 0,44 au loin ; entrée et sortie en fondu)
 */
export function renderTexture(settings, sr) {
  const s = mergeTexture(settings);
  const n = Math.round(s.dur * sr), L = new Float32Array(n), R = new Float32Array(n);
  const r = rng(s.seed * 7919 + TEXTURE_KINDS.indexOf(s.kind) * 104729 + 1);
  KINDS[s.kind](r, sr, s, L, R, Math.pow(2, s.pitch / 12));
  // Cris : toujours un peu au loin (ils viennent d'ailleurs).
  distanceFx(L, R, sr, s.kind === 'cries' ? Math.max(0.35, s.distance) : s.distance);
  const fin = Math.min(n >> 1, Math.round(0.03 * sr)), fout = Math.min(n >> 1, Math.round(0.4 * sr));
  for (let i = 0; i < fin; i++) { L[i] *= i / fin; R[i] *= i / fin; }
  for (let i = 0; i < fout; i++) { const g = i / fout; L[n - 1 - i] *= g; R[n - 1 - i] *= g; }
  let pk = 0;
  for (let i = 0; i < n; i++) pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i]));
  const target = 0.8 * (1 - 0.45 * s.distance);   // au loin : moins fort
  if (pk > 0) { const g = Math.min(target / pk, 8); for (let i = 0; i < n; i++) { L[i] *= g; R[i] *= g; } }
  return { left: L, right: R, sr };
}
