// Baisse commandée par une autre piste (insert « duck »), dans le fil audio : entrée 0 = le son de la piste, entrée 1 = le
// son de la piste ou du bus source. Le niveau de crête de la source est suivi de près (relâche de 20 ms) ; de -40 dBFS à
// -20 dBFS, la baisse visée passe de 0 à la profondeur (pleine baisse dès que la source joue franchement). La baisse
// (en dB) rejoint la baisse visée avec l'attaque quand elle se creuse, avec la relâche quand elle remonte. Avec une bande, seule la plage
// [de, à] du son est baissée : son = son + bande × (gain − 1) (bande : passe-haut puis passe-bas du 2e ordre).
// Réglages : paramètres audio (automatisables). Même calcul en direct et à l'export (aucun hasard, aucune horloge).

const FLOOR = -40, SPAN = 20, PEAK_REL = 0.02;

function coefs(type, f, sr) {
  const w = 2 * Math.PI * Math.min(f, sr * 0.45) / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * Math.SQRT1_2), a0 = 1 + al;
  const b = type === 'lp' ? [(1 - cs) / 2, 1 - cs, (1 - cs) / 2] : [(1 + cs) / 2, -(1 + cs), (1 + cs) / 2];
  return [b[0] / a0, b[1] / a0, b[2] / a0, -2 * cs / a0, (1 - al) / a0];
}

class DuckProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'depth', defaultValue: 6, minValue: 0, maxValue: 24, automationRate: 'k-rate' },
      { name: 'attack', defaultValue: 10, minValue: 1, maxValue: 200, automationRate: 'k-rate' },
      { name: 'release', defaultValue: 150, minValue: 10, maxValue: 1000, automationRate: 'k-rate' },
      { name: 'band', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' },
      { name: 'lo', defaultValue: 200, minValue: 20, maxValue: 20000, automationRate: 'k-rate' },
      { name: 'hi', defaultValue: 2000, minValue: 20, maxValue: 20000, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.env = 0;
    this.gr = 0;                                           // baisse en cours (dB)
    this.f = null;                                         // [lo, hi] des coefficients en place
    this.st = [new Float64Array(8), new Float64Array(8)];  // états des filtres de la bande, par canal
  }

  process(inputs, outputs, params) {
    const x = inputs[0], sc = inputs[1], y = outputs[0], n = y[0].length;
    const atk = Math.exp(-1 / (params.attack[0] * 0.001 * sampleRate)), rel = Math.exp(-1 / (params.release[0] * 0.001 * sampleRate));
    const depth = params.depth[0], band = params.band[0] >= 0.5, pk = Math.exp(-1 / (PEAK_REL * sampleRate));
    let lo = params.lo[0], hi = params.hi[0];
    if (lo > hi) [lo, hi] = [hi, lo];
    if (band && (!this.f || this.f[0] !== lo || this.f[1] !== hi)) { this.f = [lo, hi]; this.hp = coefs('hp', lo, sampleRate); this.lp = coefs('lp', hi, sampleRate); }
    const gains = this.gains ??= new Float32Array(n);
    let env = this.env, gr = this.gr;
    for (let i = 0; i < n; i++) {
      let lvl = 0;
      for (let c = 0; c < sc.length; c++) { const v = Math.abs(sc[c][i]); if (v > lvl) lvl = v; }
      env = lvl > env ? lvl : pk * env + (1 - pk) * lvl;
      const db = env > 1e-6 ? 20 * Math.log10(env) : -120;
      const want = depth * (db <= FLOOR ? 0 : db >= FLOOR + SPAN ? 1 : (db - FLOOR) / SPAN);
      gr = want > gr ? atk * gr + (1 - atk) * want : rel * gr + (1 - rel) * want;
      gains[i] = gr > 1e-4 ? Math.pow(10, -gr / 20) : 1;
    }
    this.env = env;
    this.gr = gr;
    for (let c = 0; c < y.length; c++) {
      const src = x[Math.min(c, x.length - 1)], out = y[c];
      if (!src) { out.fill(0); continue; }
      if (!band) { for (let i = 0; i < n; i++) out[i] = src[i] * gains[i]; continue; }
      const s = this.st[c], h = this.hp, l = this.lp;
      for (let i = 0; i < n; i++) {
        const v = src[i];
        // passe-haut (de) puis passe-bas (à), forme directe transposée
        const a = h[0] * v + s[0]; s[0] = h[1] * v - h[3] * a + s[1]; s[1] = h[2] * v - h[4] * a;
        const b = l[0] * a + s[2]; s[2] = l[1] * a - l[3] * b + s[3]; s[3] = l[2] * a - l[4] * b;
        out[i] = v + b * (gains[i] - 1);
      }
    }
    return true;
  }
}

registerProcessor('gk-duck', DuckProcessor);
