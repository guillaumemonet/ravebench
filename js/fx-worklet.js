// Effets d'insert calculés dans le fil audio : transitoires (gk-trans), filtre en peigne (gk-comb), décalage de hauteur
// de la boucle du shimmer (gk-shift), notch qui bouge (gk-notch), filtre à formants (gk-formant). Réglages : paramètres
// audio (automatisables). Même calcul en direct et à l'export (aucun hasard ; les LFO suivent l'horloge du contexte et
// l'instant du temps 0 du morceau, donnés par la timeline).

// Filtre du 2e ordre (Butterworth) : coefficients normalisés [b0, b1, b2, a1, a2].
function coefs(type, f, sr) {
  const w = 2 * Math.PI * Math.min(f, sr * 0.45) / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * Math.SQRT1_2), a0 = 1 + al;
  const b = type === 'lp' ? [(1 - cs) / 2, 1 - cs, (1 - cs) / 2] : [(1 + cs) / 2, -(1 + cs), (1 + cs) / 2];
  return [b[0] / a0, b[1] / a0, b[2] / a0, -2 * cs / a0, (1 - al) / a0];
}
const coef = sec => Math.exp(-1 / (Math.max(1e-5, sec) * sampleRate));

// Transitoires : renforce ou adoucit l'attaque (Attaque) et la suite (Corps) sans dépendre du niveau du son. Deux paires de
// suiveurs d'enveloppe sur le son (ou sur la bande De - À) : attaque = rapport d'un suiveur rapide à un second qui le suit
// en « Durée » ms et redescend avec lui (grand au début du son, 1 ensuite) ; corps = rapport d'un suiveur à relâche lente à un suiveur à relâche
// rapide (grand pendant que le son retombe). Gain (dB) = Attaque × part d'attaque + Corps × part de corps.
// Avec une bande, seule la plage [de, à] change : son = son + bande × (gain − 1).
class TransProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'attack', defaultValue: 0, minValue: -12, maxValue: 12, automationRate: 'k-rate' },
      { name: 'body', defaultValue: 0, minValue: -12, maxValue: 12, automationRate: 'k-rate' },
      { name: 'time', defaultValue: 10, minValue: 1, maxValue: 50, automationRate: 'k-rate' },
      { name: 'band', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'lo', defaultValue: 40, minValue: 20, maxValue: 20000, automationRate: 'k-rate' },
      { name: 'hi', defaultValue: 8000, minValue: 20, maxValue: 20000, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.e = new Float64Array(4);                           // rapide, lent (attaque), relâche rapide, relâche lente
    this.f = null;
    this.st = [new Float64Array(4), new Float64Array(4)];   // états des filtres de la bande, par canal
    this.fast = coef(0.0002);
    this.rel = coef(0.08);
    this.relFast = coef(0.025);
    this.relSlow = coef(0.35);
  }

  process(inputs, outputs, params) {
    const x = inputs[0], y = outputs[0], n = y[0].length;
    if (!x.length) { for (const c of y) c.fill(0); return true; }
    const A = params.attack[0], B = params.body[0], slow = coef(params.time[0] * 0.001), band = params.band[0] >= 0.5;
    let lo = params.lo[0], hi = params.hi[0];
    if (lo > hi) [lo, hi] = [hi, lo];
    if (band && (!this.f || this.f[0] !== lo || this.f[1] !== hi)) { this.f = [lo, hi]; this.hp = coefs('hp', lo, sampleRate); this.lp = coefs('lp', hi, sampleRate); }
    const bandBuf = band ? (this.bb ??= [new Float32Array(128), new Float32Array(128)]) : null;
    if (band) {
      const h = this.hp, l = this.lp;
      for (let c = 0; c < Math.min(2, y.length); c++) {
        const src = x[Math.min(c, x.length - 1)], s = this.st[c], o = bandBuf[c];
        for (let i = 0; i < n; i++) {
          const v = src[i];
          const a = h[0] * v + s[0]; s[0] = h[1] * v - h[3] * a + s[1]; s[1] = h[2] * v - h[4] * a;
          const b = l[0] * a + s[2]; s[2] = l[1] * a - l[3] * b + s[3]; s[3] = l[2] * a - l[4] * b;
          o[i] = b;
        }
      }
    }
    const gains = this.gains ??= new Float32Array(128);
    const e = this.e, fast = this.fast, rel = this.rel, rf = this.relFast, rs = this.relSlow;
    for (let i = 0; i < n; i++) {
      let lvl = 0;
      const det = band ? bandBuf : x;
      for (let c = 0; c < Math.min(2, det.length); c++) { const v = Math.abs(det[c][i]); if (v > lvl) lvl = v; }
      e[0] = lvl > e[0] ? fast * e[0] + (1 - fast) * lvl : rel * e[0] + (1 - rel) * lvl;
      e[1] = e[0] > e[1] ? slow * e[1] + (1 - slow) * e[0] : e[0];   // suit le suiveur rapide en « Durée », redescend avec lui
      e[2] = lvl > e[2] ? fast * e[2] + (1 - fast) * lvl : rf * e[2] + (1 - rf) * lvl;
      e[3] = lvl > e[3] ? fast * e[3] + (1 - fast) * lvl : rs * e[3] + (1 - rs) * lvl;
      let db = 0;
      if (e[0] > 1e-5) {
        const att = Math.min(1, Math.max(0, 20 * Math.log10(e[0] / Math.max(e[1], 1e-9)) / 3));
        const sus = Math.min(1, Math.max(0, 20 * Math.log10(e[3] / Math.max(e[2], 1e-9)) / 6));
        db = A * att + B * sus;
      }
      gains[i] = db ? Math.pow(10, db / 20) : 1;
    }
    for (let c = 0; c < y.length; c++) {
      const src = x[Math.min(c, x.length - 1)], out = y[c];
      if (!band) { for (let i = 0; i < n; i++) out[i] = src[i] * gains[i]; continue; }
      const b = bandBuf[Math.min(c, 1)];
      for (let i = 0; i < n; i++) out[i] = src[i] + b[i] * (gains[i] - 1);
    }
    return true;
  }
}

// Filtre en peigne à réinjection : y = x + réinjection × passe-bas(y retardé d'une période de `freq`) ; délai fractionnaire
// (interpolation linéaire), amortissement des aigus dans la boucle. Niveau du son traité compensé selon la réinjection ;
// sortie = son × (1 − mix) + son traité × mix (mix à zéro : son intact).
const COMB_MIN = 30;
class CombProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'freq', defaultValue: 110, minValue: COMB_MIN, maxValue: 2000, automationRate: 'k-rate' },
      { name: 'fb', defaultValue: 0.7, minValue: -0.95, maxValue: 0.95, automationRate: 'k-rate' },
      { name: 'damp', defaultValue: 0.3, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'mix', defaultValue: 0.5, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.size = Math.ceil(sampleRate / COMB_MIN) + 4;
    this.buf = [new Float32Array(this.size), new Float32Array(this.size)];
    this.lp = new Float64Array(2);
    this.w = 0;
  }

  process(inputs, outputs, params) {
    const x = inputs[0], y = outputs[0], n = y[0].length;
    const D = sampleRate / Math.min(2000, Math.max(COMB_MIN, params.freq[0])), fb = params.fb[0], d = params.damp[0] * 0.9, mix = params.mix[0];
    const norm = Math.pow(1 - Math.abs(fb), 0.7), size = this.size, di = Math.floor(D), fr = D - di;
    let w = this.w;
    for (let c = 0; c < y.length; c++) {
      const src = x.length ? x[Math.min(c, x.length - 1)] : null, out = y[c], buf = this.buf[Math.min(c, 1)];
      let lp = this.lp[Math.min(c, 1)], wc = w;
      for (let i = 0; i < n; i++) {
        const v = src ? src[i] : 0;
        let r0 = wc - di; if (r0 < 0) r0 += size;
        let r1 = r0 - 1; if (r1 < 0) r1 += size;
        const del = buf[r0] * (1 - fr) + buf[r1] * fr;
        lp = (1 - d) * del + d * lp;
        const s = v + fb * lp;
        buf[wc] = s;
        out[i] = v * (1 - mix) + s * norm * mix;
        if (++wc >= size) wc = 0;
      }
      this.lp[Math.min(c, 1)] = lp;
      if (c === y.length - 1) w = wc;
    }
    this.w = w;
    return true;
  }
}

// Décalage de hauteur (boucle du shimmer) : deux lectures d'une ligne à retard qui glissent à la vitesse voulue, en
// fondu croisé sur des fenêtres de 60 ms (décaleur granulaire classique).
const WIN = 0.06;
class ShiftProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [{ name: 'semis', defaultValue: 12, minValue: -24, maxValue: 24, automationRate: 'k-rate' }];
  }

  constructor() {
    super();
    this.win = Math.round(WIN * sampleRate);
    this.size = this.win * 2 + 4;
    this.buf = [new Float32Array(this.size), new Float32Array(this.size)];
    this.w = 0;
    this.ph = 0;
  }

  process(inputs, outputs, params) {
    const x = inputs[0], y = outputs[0], n = y[0].length;
    const step = (1 - Math.pow(2, params.semis[0] / 12)) / this.win;   // variation du retard par échantillon (en fenêtres)
    const size = this.size, win = this.win;
    let w = this.w, ph = this.ph;
    for (let i = 0; i < n; i++) {
      ph += step; ph -= Math.floor(ph);
      const p2 = (ph + 0.5) % 1;
      const g1 = Math.sin(Math.PI * ph), g2 = Math.sin(Math.PI * p2);
      for (let c = 0; c < y.length; c++) {
        const buf = this.buf[Math.min(c, 1)];
        if (c < 2) buf[w] = x.length ? x[Math.min(c, x.length - 1)][i] : 0;
        const read = del => { const pos = w - 2 - del * win; const p = pos < 0 ? pos + size : pos; const a = Math.floor(p), f = p - a; return buf[a % size] * (1 - f) + buf[(a + 1) % size] * f; };
        y[c][i] = read(ph) * g1 * g1 + read(p2) * g2 * g2;
      }
      if (++w >= size) w = 0;
    }
    this.w = w;
    this.ph = ph;
    return true;
  }
}

// LFO calé sur les mesures : phase 0..1 à l'instant t, d'après l'instant du temps 0 du morceau (origin), la durée d'un
// temps (spb) et la période en mesures (4 temps). Le même à l'export et en direct (la timeline donne origin et spb).
const lfoAt = (t, origin, spb, bars) => { const u = (t - origin) / (spb * 4 * bars); return u - Math.floor(u); };
// Filtre du 2e ordre appliqué à un bloc : coefficients [b0, b1, b2, a1, a2], état s (2 valeurs), de i0 à i1.
function biquad(k, s, src, dst, i0, i1, add = 0, g = 1) {
  for (let i = i0; i < i1; i++) {
    const v = src[i], o = k[0] * v + s[0];
    s[0] = k[1] * v - k[3] * o + s[1]; s[1] = k[2] * v - k[4] * o;
    dst[i] = add ? dst[i] + o * g : o * g;
  }
}
const BLOCK = 32;   // coefficients recalculés tous les 32 échantillons (LFO, automation)

// Notch : le son moins une part g de sa bande autour de la fréquence (passe-bande à 0 dB au sommet, largeur en octaves
// entre les points à -3 dB) : au centre il reste 1 − g = la profondeur (jusqu'à -60 dB), loin de la fréquence rien ne
// change. Le LFO balaie la fréquence de ± lfo / 2 octaves sur `rate` mesures (0 : fixe).
class NotchProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    const k = (name, defaultValue, minValue, maxValue) => ({ name, defaultValue, minValue, maxValue, automationRate: 'k-rate' });
    return [k('freq', 1000, 20, 20000), k('width', 1, 0.05, 4), k('depth', -30, -60, 0), k('rate', 0, 0, 64), k('lfo', 1, 0, 6),
      k('origin', 0, -1e7, 1e7), k('spb', 0.5, 0.05, 10)];
  }
  constructor() { super(); this.st = [new Float64Array(2), new Float64Array(2)]; this.k = new Float64Array(5); }
  process(inputs, outputs, params) {
    const x = inputs[0], y = outputs[0], n = y[0].length;
    if (!x.length) { for (const c of y) c.fill(0); return true; }
    const f0 = params.freq[0], bw = params.width[0], g = 1 - Math.pow(10, params.depth[0] / 20), rate = params.rate[0], depth = params.lfo[0];
    const origin = params.origin[0], spb = params.spb[0], k = this.k;
    for (let i0 = 0; i0 < n; i0 += BLOCK) {
      const t = currentTime + i0 / sampleRate;
      const f = rate > 0 ? f0 * Math.pow(2, depth / 2 * Math.sin(2 * Math.PI * lfoAt(t, origin, spb, rate))) : f0;
      const w = 2 * Math.PI * Math.min(Math.max(f, 10), sampleRate * 0.45) / sampleRate, sn = Math.sin(w), cs = Math.cos(w);
      const al = sn * Math.sinh(Math.LN2 / 2 * bw * w / sn), a0 = 1 + al;
      k[0] = al / a0; k[1] = 0; k[2] = -al / a0; k[3] = -2 * cs / a0; k[4] = (1 - al) / a0;
      const i1 = Math.min(n, i0 + BLOCK);
      for (let c = 0; c < y.length; c++) {
        const src = x[Math.min(c, x.length - 1)], out = y[c];
        biquad(k, this.st[Math.min(c, 1)], src, out, i0, i1, 0, -g);
        for (let i = i0; i < i1; i++) out[i] += src[i];
      }
    }
    return true;
  }
}

// Filtre à formants : trois résonances (F1, F2, F3) d'une voyelle, position continue A - E - I - O - U (0..4), taille de
// la bouche (toutes les fréquences multipliées), résonance (largeur des bandes), LFO sur la position (± lfo / 2 voyelles
// sur `rate` mesures), mix avec le son sec. Tableau : voix d'homme (ténor), fréquences (Hz), niveaux (dB), largeurs (Hz).
const VOWELS = [
  [[650, 1080, 2650], [0, -6, -7], [80, 90, 120]],    // A
  [[400, 1700, 2600], [0, -14, -12], [70, 80, 100]],  // E
  [[290, 1870, 2800], [0, -15, -18], [40, 90, 100]],  // I
  [[400, 800, 2600], [0, -10, -12], [40, 80, 100]],   // O
  [[350, 600, 2700], [0, -20, -17], [40, 60, 100]],   // U
];
const FORMANT_MAKEUP = 4;
class FormantProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    const k = (name, defaultValue, minValue, maxValue) => ({ name, defaultValue, minValue, maxValue, automationRate: 'k-rate' });
    return [k('pos', 0, 0, 4), k('reso', 0.5, 0, 1), k('size', 1, 0.5, 1.5), k('rate', 0, 0, 64), k('lfo', 1, 0, 4), k('mix', 1, 0, 1),
      k('origin', 0, -1e7, 1e7), k('spb', 0.5, 0.05, 10)];
  }
  constructor() {
    super();
    this.st = [0, 1, 2].map(() => [new Float64Array(2), new Float64Array(2)]);
    this.k = [0, 1, 2].map(() => new Float64Array(5));
    this.g = new Float64Array(3);
    this.wet = [new Float32Array(128), new Float32Array(128)];
  }
  process(inputs, outputs, params) {
    const x = inputs[0], y = outputs[0], n = y[0].length;
    if (!x.length) { for (const c of y) c.fill(0); return true; }
    const p0 = params.pos[0], reso = params.reso[0], size = params.size[0], rate = params.rate[0], depth = params.lfo[0], mix = params.mix[0];
    const origin = params.origin[0], spb = params.spb[0], bwk = 2.2 - 1.9 * reso;
    for (let i0 = 0; i0 < n; i0 += BLOCK) {
      let pos = p0;
      if (rate > 0) pos += depth / 2 * Math.sin(2 * Math.PI * lfoAt(currentTime + i0 / sampleRate, origin, spb, rate));
      pos = Math.min(4, Math.max(0, pos));
      const a = Math.min(3, Math.floor(pos)), fr = pos - a, V = VOWELS[a], W = VOWELS[a + 1];
      for (let j = 0; j < 3; j++) {
        const f = (V[0][j] + (W[0][j] - V[0][j]) * fr) * size, bw = (V[2][j] + (W[2][j] - V[2][j]) * fr) * size * bwk;
        this.g[j] = Math.pow(10, (V[1][j] + (W[1][j] - V[1][j]) * fr) / 20);
        const w = 2 * Math.PI * Math.min(f, sampleRate * 0.45) / sampleRate, sn = Math.sin(w), cs = Math.cos(w);
        const al = sn / (2 * (f / bw)), a0 = 1 + al, k = this.k[j];   // passe-bande, 0 dB au sommet (Q = f / largeur)
        k[0] = al / a0; k[1] = 0; k[2] = -al / a0; k[3] = -2 * cs / a0; k[4] = (1 - al) / a0;
      }
      const i1 = Math.min(n, i0 + BLOCK);
      for (let c = 0; c < y.length; c++) {
        const src = x[Math.min(c, x.length - 1)], wet = this.wet[Math.min(c, 1)], ch = Math.min(c, 1);
        for (let j = 0; j < 3; j++) biquad(this.k[j], this.st[j][ch], src, wet, i0, i1, j, this.g[j]);
        const out = y[c];
        for (let i = i0; i < i1; i++) out[i] = src[i] * (1 - mix) + wet[i] * FORMANT_MAKEUP * mix;
      }
    }
    return true;
  }
}

registerProcessor('gk-trans', TransProcessor);
registerProcessor('gk-comb', CombProcessor);
registerProcessor('gk-shift', ShiftProcessor);
registerProcessor('gk-notch', NotchProcessor);
registerProcessor('gk-formant', FormantProcessor);
