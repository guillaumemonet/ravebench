// Bruitages synthétisés (rien d'enregistré), tirés d'une graine : deux rendus sont identiques. Coups mono (os, clou de
// cercueil, pas énorme, pelletée de terre, dalle, chaîne, battement de cœur), utilisés par le kit « Tomb » de la
// bibliothèque (tools/tomb_kit.mjs), et scènes longues stéréo (os, os qui frottent, terre, pierre qui racle, chaînes,
// vent, tonnerre lointain, gorge), utilisées par les textures (js/textures.js).
import { rng } from './rng.js';

const TAU = 2 * Math.PI;
function bq(type, f, q, sr) {
  const w = TAU * Math.min(f, sr * 0.45) / sr, al = Math.sin(w) / (2 * q), c = Math.cos(w), a0 = 1 + al;
  let b0, b1, b2;
  if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; } else if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; } else { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; }
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  b0 /= a0; b1 /= a0; b2 /= a0; const a1 = -2 * c / a0, a2 = (1 - al) / a0;
  return x => { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}
const place = (L, R, s, at, pan, g) => { const a = Math.cos((pan + 1) * Math.PI / 4) * g, b = Math.sin((pan + 1) * Math.PI / 4) * g; for (let i = Math.max(0, -at); i < s.length && at + i < L.length; i++) { L[at + i] += s[i] * a; R[at + i] += s[i] * b; } };
const norm = (s, g = 1) => { let p = 0; for (const x of s) p = Math.max(p, Math.abs(x)); if (p) for (let i = 0; i < s.length; i++) s[i] *= g / p; return s; };
// Choc dans un corps : somme de modes amortis [fréquence, durée, niveau].
function modes(sr, sec, list, att = 0.0008) {
  const s = new Float32Array(Math.round(sr * sec));
  for (const [f, d, g] of list) for (let i = 0; i < s.length; i++) { const t = i / sr; s[i] += Math.sin(TAU * f * t) * Math.exp(-t / d) * Math.min(1, t / att) * g; }
  return s;
}

// ---------- Coups ----------
// Os : une fibre cède après l'autre ; des micro-chocs secs, irréguliers, dans une petite cavité.
export function bone(sr, seed, { cracks = 6, spread = 0.09, low = 700, high = 3600, thump = 0 } = {}) {
  const r = rng(seed), s = new Float32Array(Math.round(sr * (spread + 0.16)));
  for (let k = 0; k < cracks; k++) {
    const at = Math.round((k ? spread * r() ** 1.4 : 0) * sr), g = k ? 0.3 + 0.6 * r() : 1;
    const fs = [0, 1, 2].map(() => bq('bp', low * (high / low) ** r(), 5 + 6 * r(), sr)), n = Math.round(sr * 0.05), ex = Math.round(sr * (0.0006 + 0.0016 * r()));
    for (let i = 0; i < n && at + i < s.length; i++) { const e = i < ex ? (r() * 2 - 1) * 3 : 0; let v = e * 0.05; for (const f of fs) v += f(e) * 2.2; s[at + i] += v * g; }
  }
  if (thump) for (let i = 0; i < s.length; i++) { const t = i / sr; s[i] += Math.sin(TAU * (70 * t + 60 * 0.02 * (1 - Math.exp(-t / 0.02)))) * Math.exp(-t / 0.06) * thump; }
  return norm(s);
}
// Clou de cercueil : marteau sur planche, caisse creuse dessous.
export function nail(sr, seed) {
  const r = rng(seed), s = modes(sr, 0.5, [[92, 0.09, 1], [148, 0.07, 0.8], [236, 0.05, 0.9], [415, 0.04, 0.8], [790, 0.025, 0.6], [2140, 0.02, 0.22], [3370, 0.012, 0.12]]);
  for (let i = 0; i < sr * 0.004; i++) s[i] += (r() * 2 - 1) * 0.9 * (1 - i / (sr * 0.004));
  for (let i = 0; i < s.length; i++) s[i] = Math.tanh(s[i] * 1.8);
  return norm(s);
}
// Pas énorme : le sol qui tremble, puis la terre qui retombe.
export function stomp(sr, seed) {
  const r = rng(seed), n = Math.round(sr * 0.9), s = new Float32Array(n), lp = bq('lp', 420, 0.8, sr);
  let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / sr; ph += TAU * (40 + 95 * Math.exp(-t / 0.035)) / sr; s[i] = Math.tanh((Math.sin(ph) * Math.exp(-t / 0.2) * 1.6 + lp(r() * 2 - 1) * Math.exp(-t / 0.13) * 1.9) * 1.6); }
  const d = shovel(sr, seed + 1, 0.5); for (let i = 0; i < d.length && i + 3000 < n; i++) s[i + 3000] += d[i] * 0.16;
  return norm(s);
}
// Pelletée de terre : un choc mat sur le bois, puis des centaines de grains de moins en moins nombreux.
export function shovel(sr, seed, sec = 1.1, wood = 0.5) {
  const r = rng(seed), s = new Float32Array(Math.round(sr * sec));
  for (let k = 0; k < 260 * sec; k++) {
    const at = Math.round(-Math.log(1 - 0.97 * r()) * 0.22 * sec * sr), f = bq('bp', 260 + 2300 * r() ** 2, 1.6, sr), n = Math.round(sr * (0.004 + 0.012 * r())), g = 0.25 + 0.75 * r() ** 3;
    for (let i = 0; i < n && at + i < s.length; i++) s[at + i] += f(r() * 2 - 1) * (1 - i / n) * g;
  }
  norm(s, 0.8);
  const w = modes(sr, Math.min(sec, 0.4), [[88, 0.07, 1], [163, 0.05, 0.7], [310, 0.03, 0.4]]); for (let i = 0; i < w.length; i++) s[i] += w[i] * wood;
  return norm(s);
}
// Dalle : pierre lourde qui tombe.
export function slab(sr, seed) {
  const r = rng(seed), s = modes(sr, 1.4, [[47, 0.3, 1.2], [83, 0.16, 0.8], [211, 0.09, 0.9], [367, 0.07, 0.7], [612, 0.05, 0.5], [1130, 0.02, 0.25]]), lp = bq('lp', 900, 0.7, sr);
  for (let i = 0; i < s.length; i++) { const t = i / sr; s[i] = Math.tanh((s[i] + lp(r() * 2 - 1) * Math.exp(-t / 0.07) * 2) * 1.5); }
  return norm(s);
}
export function chainHit(sr, seed, links = 9, spread = 0.3) {
  const r = rng(seed), s = new Float32Array(Math.round(sr * (spread + 0.35)));
  for (let k = 0; k < links; k++) {
    const at = Math.round((k ? spread * r() : 0) * sr), f = 900 + 1500 * r(), g = 0.35 + 0.65 * r();
    const l = modes(sr, 0.2, [[f, 0.035, 1], [f * 1.47, 0.028, 0.7], [f * 2.09, 0.02, 0.5], [f * 2.56, 0.014, 0.3]], 0.0004);
    for (let i = 0; i < l.length && at + i < s.length; i++) s[at + i] += l[i] * g;
  }
  return norm(s);
}
// Cœur : deux bosses graves. which 0 = « poum », 1 = « tac ».
export function heart(sr, which) {
  const n = Math.round(sr * 0.4), s = new Float32Array(n), lo = which ? 47 : 41, amp = which ? 40 : 34, d = which ? 0.055 : 0.085;
  let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / sr; ph += TAU * (lo + amp * Math.exp(-t / 0.03)) / sr; s[i] = Math.tanh(Math.sin(ph) * Math.exp(-t / d) * Math.min(1, t / 0.004) * 2); }
  return norm(s);
}

// ---------- Scènes longues : (r, sr, L, R, densité, hauteur) ; elles ajoutent à L et R ----------
// Moments d'apparition (Poisson) entre 0 et dur (au moins un : une scène courte et rare ne reste pas muette).
const times = (r, rate, dur) => { dur = Math.max(0.05, dur); const o = []; for (let t = -Math.log(1 - r()) / rate; t < dur; t += -Math.log(1 - r()) / rate) o.push(t); return o.length ? o : [r() * dur * 0.5]; };
export const SCENES = {
  // Vent : trois sifflements graves qui dérivent, bourrasques lentes.
  wind(r, sr, L, R, d) {
    for (const [o, ph] of [[L, 0], [R, 1.7]]) {
      const w = [230, 410, 760].map((f, j) => ({ f, j, y1: 0, y2: 0, p: r() * TAU })), air = bq('lp', 500, 0.7, sr);
      for (let i = 0; i < o.length; i++) {
        const t = i / sr, x = r() * 2 - 1, gust = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(TAU * 0.07 * t + ph) * Math.sin(TAU * 0.031 * t + 0.6)) ** 1.6;
        let v = air(x) * 0.5;
        for (const b of w) {
          const f = b.f * (1 + 0.35 * Math.sin(TAU * (0.09 + 0.04 * b.j) * t + b.p) + 0.25 * (gust - 0.5)), k = 2 * Math.sin(Math.PI * f / sr);   // filtre d'état : fréquence mobile
          b.y1 += k * b.y2; const h = x - b.y1 - 0.07 * b.y2; b.y2 += k * h; v += b.y2 * 0.16 / (1 + b.j * 0.8);
        }
        o[i] += v * gust * (0.4 + 0.6 * d);
      }
    }
  },
  // Tonnerre : claquement étouffé puis roulement, très loin.
  thunder(r, sr, L, R, d) {
    for (const t of times(r, 0.05 + 0.16 * d, L.length / sr - 5)) {
      const n = Math.round(sr * 5.5), pan = r() * 1.2 - 0.6, bumps = Array.from({ length: 9 }, () => [r() ** 1.5 * 3.6, 0.12 + 0.5 * r(), 0.3 + 0.7 * r()]), s = new Float32Array(n), a = bq('lp', 130, 0.8, sr), b = bq('lp', 320, 0.7, sr);
      for (let i = 0; i < n; i++) { const u = i / sr; let e = 0; for (const [c, w, g] of bumps) if (u > c) e += g * Math.min(1, (u - c) / 0.05) * Math.exp(-(u - c) / w); const x = r() * 2 - 1; s[i] = (a(x) * 3 + b(x) * 0.7 * Math.exp(-u / 0.9)) * e * Math.min(1, (n - i) / sr); }
      place(L, R, norm(s, 0.9), Math.round(t * sr), pan, 1);
    }
  },
  bones(r, sr, L, R, d, k) { for (const t of times(r, 0.3 + 2.2 * d, L.length / sr)) place(L, R, bone(sr, 1 + Math.floor(r() * 1e6), { cracks: 2 + Math.floor(r() * 7), spread: 0.03 + 0.22 * r(), low: 500 * k, high: 3000 * k }), Math.round(t * sr), r() * 1.4 - 0.7, 0.25 + 0.75 * r() ** 2); },
  // Os qui frottent : craquements de plus en plus serrés, puis qui lâchent.
  grind(r, sr, L, R, d, k) {
    for (const t of times(r, 0.15 + 0.4 * d, L.length / sr - 1)) {
      const len = 0.7 + 1.6 * r(), pan = r() - 0.5; let u = 0;
      while (u < len) { place(L, R, bone(sr, 1 + Math.floor(r() * 1e6), { cracks: 1, spread: 0.01, low: 350 * k, high: 1500 * k }), Math.round((t + u) * sr), pan, 0.15 + 0.45 * (u / len)); u += (0.075 - 0.055 * u / len) * (0.6 + 0.8 * r()); }
      place(L, R, bone(sr, 1 + Math.floor(r() * 1e6), { cracks: 8, low: 500 * k }), Math.round((t + len) * sr), pan, 0.9);
    }
  },
  dirt(r, sr, L, R, d) { for (const t of times(r, 0.2 + 0.7 * d, L.length / sr - 0.5)) place(L, R, shovel(sr, 1 + Math.floor(r() * 1e6), 0.8 + 0.9 * r(), 0.3 + 0.5 * r()), Math.round(t * sr), r() - 0.5, 0.4 + 0.6 * r()); },
  // Pierre qui racle : frottement collé-glissé, grave et granuleux, par poussées.
  stone(r, sr, L, R, d, k) {
    const dur = L.length / sr; let t = Math.min(0.2 + r(), dur * 0.1);
    while (t < Math.max(dur - 1, dur * 0.5)) {
      const len = Math.min(dur - t, 1.8 + 2.6 * r()), n = Math.round(len * sr), s = new Float32Array(n), a = bq('bp', 105 * k, 1.5, sr), b = bq('bp', 340 * k, 2.2, sr), c = bq('bp', 910 * k, 2.5, sr); let ph = 0, g = 1;
      for (let i = 0; i < n; i++) { const x = i / n; ph += (17 + 16 * x + 7 * Math.sin(TAU * 0.9 * i / sr)) / sr; if (ph >= 1) { ph--; g = 0.35 + 0.65 * r(); } const e = (r() * 2 - 1) * (0.25 + g * (1 - ph) ** 3 * 2); s[i] = Math.tanh((a(e) * 2.6 + b(e) * 1.2 + c(e) * 0.45) * 1.6) * Math.sin(Math.PI * x) ** 0.5; }
      place(L, R, norm(s, 0.9), Math.round(t * sr), r() * 0.8 - 0.4, 1); t += len + (1 - d) * 3 * r() + 0.3;
    }
  },
  chains(r, sr, L, R, d) {
    const lp = [bq('lp', 3800, 0.7, sr), bq('lp', 3800, 0.7, sr)], l = new Float32Array(L.length), q = new Float32Array(L.length);
    for (const t of times(r, 0.12 + 0.35 * d, L.length / sr - 1.5)) { const len = 0.8 + 1.8 * r(), pan = r() * 1.2 - 0.6; for (let u = 0; u < len; u += 0.09 + 0.17 * r()) place(l, q, chainHit(sr, 1 + Math.floor(r() * 1e6), 3, 0.05), Math.round((t + u) * sr), pan + 0.4 * (u / len - 0.5), (0.3 + 0.5 * r()) * Math.sin(Math.PI * (0.1 + 0.85 * u / len))); }
    for (let i = 0; i < L.length; i++) { L[i] += lp[0](l[i]); R[i] += lp[1](q[i]); }
  },
  // Gorge : impulsions très graves et irrégulières dans trois formants ; choke = l'air se coupe par saccades.
  throat(r, sr, L, R, d, k) {
    const dur = L.length / sr; let t = Math.min(0.3 + 1.2 * r(), dur * 0.1);
    while (t < Math.max(dur - 0.6, dur * 0.5)) {
      const len = Math.min(dur - t, 0.9 + 2 * r()), choke = r() < 0.45, n = Math.round(len * sr), s = new Float32Array(n), F = [[430, 5, 1], [820, 6, 0.6], [2100, 7, 0.16]].map(([f, q, g]) => [bq('bp', f * k * (0.92 + 0.16 * r()), q, sr), g]), f0 = (38 + 22 * r()) * k, hp = bq('hp', 55, 0.7, sr);
      let ph = 0, per = 1, a = 1, cut = 1, next = 0;
      for (let i = 0; i < n; i++) {
        const x = i / n; ph += f0 * (1 + 0.25 * Math.sin(Math.PI * x)) / per / sr;
        let e = (r() * 2 - 1) * 0.05; if (ph >= 1) { ph--; per = 0.82 + 0.4 * r(); a = 0.5 + 0.5 * r(); e += 6 * a; }
        if (choke && i >= next) { cut = r() < 0.45 ? 0.04 : 1; next = i + sr * (0.035 + 0.09 * r()); }
        let v = e * 0.05; for (const [f, g] of F) v += f(e) * g; s[i] = v * (choke ? cut : 1) * Math.sin(Math.PI * x) ** 0.6;
      }
      norm(s); for (let i = 0; i < n; i++) s[i] = hp(Math.tanh(s[i] * 3));
      place(L, R, norm(s, 0.9), Math.round(t * sr), r() * 0.5 - 0.25, 1); t += len + (1.2 - d) * 2.5 * r() + 0.2;
    }
  },
};

// ---- Petites créatures (textures « ricanements » et « petits pas ») ----

// Ricanements : des rieurs (densité = combien, et combien de fois) ; chaque rire est une suite d'éclats « ha / hi / hè »
// de plus en plus graves et serrés, un souffle « h » avant chacun. La voix est synthétisée : impulsions glottiques (dents
// de scie adoucies) dans deux formants ; k = hauteur (k > 1 : plus petit, plus aigu, formants plus hauts).
const VOWELS = [[850, 1350], [340, 2300], [600, 1900], [450, 1050]];
export function laughScene(r, sr, L, R, density, k) {
  const dur = L.length / sr, voices = 1 + Math.round(density * 5);
  for (let v = 0; v < voices; v++) {
    const base = 300 * k * (0.8 + 0.6 * r()), size = Math.sqrt(k) * (1.1 + 0.3 * r()), pan = voices > 1 ? r() * 1.6 - 0.8 : 0;
    let t = r() * Math.min(1.5, dur * 0.3);
    while (t < dur - 0.3) {
      const [f1, f2] = VOWELS[Math.floor(r() * VOWELS.length)], bursts = 4 + Math.floor(r() * 6), every = 0.085 + 0.05 * r();
      const len = Math.round(sr * (bursts * every + 0.15)), s = new Float32Array(len);
      const b1 = bq('bp', f1 * size, 5, sr), b2 = bq('bp', f2 * size, 7, sr), bh = bq('hp', 1800, 0.7, sr);
      let ph = 0, at = 0;
      for (let b = 0; b < bursts; b++) {
        const f0 = base * (1.25 - 0.4 * b / Math.max(1, bursts - 1)) * (1 + 0.05 * (r() - 0.5)), m = Math.round(sr * every * (0.6 + 0.15 * r()));
        const g = (1 - 0.45 * b / bursts) * (0.8 + 0.4 * r()), hn = Math.round(sr * 0.018);
        for (let i = 0; i < m + hn && at + i < len; i++) {
          let x = 0;
          if (i < hn) x = (r() * 2 - 1) * 0.5 * (i / hn);   // « h »
          else {
            const u = (i - hn) / m;
            ph += f0 * (1 + 0.04 * Math.sin(TAU * 7 * i / sr)) / sr;
            ph -= Math.floor(ph);
            x = (ph * 2 - 1) * Math.sin(Math.PI * Math.min(1, u)) ** 0.6 + (r() * 2 - 1) * 0.08;
          }
          s[at + i] += (b1(x) * 1.2 + b2(x) * 0.8 + bh(x) * (i < hn ? 1 : 0.15)) * g;
        }
        at += Math.round(sr * every * (0.9 + 0.2 * r()));
      }
      place(L, R, norm(s, 0.7 + 0.3 * r()), Math.round(t * sr), pan + (r() - 0.5) * 0.2, 1 / Math.sqrt(voices));
      t += bursts * every + 0.4 + (3.5 - 2.8 * density) * (0.5 + r());
    }
  }
}

// Petits pas : une foule de pas (sabots, cailloux) autour de chaque croche du tempo (beat : durée d'un temps, s) ; densité =
// combien de pieds ; certains tombent sur du bois. k = hauteur (des pieds plus petits sonnent plus haut).
export function stepsScene(r, sr, L, R, density, k, beat) {
  const n = L.length, dur = n / sr, feet = 2 + Math.round(density * 34), ah = Math.exp(-TAU * 120 / sr);
  for (let t = 0; t < dur; t += beat / 2) {
    const c = Math.max(1, Math.round(feet * (0.85 + 0.3 * r())));
    for (let j = 0; j < c; j++) {
      const at = Math.round((t + (r() + r() - 1) * beat * 0.22) * sr), far = r(), g = (0.15 + 0.85 * (1 - far) ** 2) / Math.sqrt(c), pan = r() * 2 - 1;
      const gl = Math.cos((pan + 1) * Math.PI / 4) * g, gr = Math.sin((pan + 1) * Math.PI / 4) * g;
      // Filtres à un pôle en ligne (passe-bas : plus sourd au loin ; passe-haut 120 Hz) : rien d'alloué par pas.
      const al = 1 - Math.exp(-TAU * Math.min(sr * 0.4, (500 + 2600 * (1 - far)) * k) / sr), d = 0.006 + 0.014 * r();
      const wood = r() < 0.3 ? TAU * (500 + 900 * r()) * k / sr : 0, m = Math.round(sr * d * 4), dec = Math.exp(-1 / (sr * d)), wdec = Math.exp(-1 / (sr * 0.008));
      let yl = 0, yh = 0, x1 = 0, e = 1.6, w = 0.4;
      for (let i = 0; i < m; i++) {
        const o = at + i;
        if (o >= n) break;
        yl += al * (r() * 2 - 1 - yl);
        yh = ah * (yh + yl - x1); x1 = yl;
        const v = yh * e + (wood ? Math.sin(wood * i) * w : 0);
        e *= dec; w *= wdec;
        if (o >= 0) { L[o] += v * gl; R[o] += v * gr; }
      }
    }
  }
}
