// Ampli de guitare : préampli (filtre serré, poussée des médiums), saturation suréchantillonnée, égaliseur (graves,
// médiums, aigus, présence), baffle, niveau. Le même modèle sert aux presets de guitare (js/guitar.js) et à l'effet
// d'insert « Ampli » (js/mixer.js) : sur une guitare, une basse gabber ou un synthé.
//
// - Saturation : courbe tanh légèrement asymétrique (harmoniques paires d'un étage à lampe), suréchantillonnée 4 fois
//   (WaveShaper '4x') : les harmoniques au-dessus de la moitié de la fréquence d'échantillonnage ne se replient pas
//   dans l'aigu.
// - Niveau compensé : le gain de rattrapage est calculé pour qu'une sinusoïde de référence sorte au même niveau
//   efficace quel que soit le gain (monter le gain change le grain, pas le volume).
// - Baffles : 0 = serré moderne (4 × 12", grave tenu, coupure raide vers 5,5 kHz), 1 = large (ouvert, grave plus rond,
//   coupure vers 4,8 kHz), 2 = sans baffle (sortie directe, seulement un passe-bas à 12 kHz contre le grésillement).

// Réglages : [min, max, pas, défaut] (valeurs réelles).
export const AMP_PARAMS = {
  gain: [0, 1, 0.01, 0.5],
  bass: [-12, 12, 0.5, 0],
  mid: [-12, 12, 0.5, 0],
  treble: [-12, 12, 0.5, 0],
  presence: [0, 1, 0.01, 0.3],
  level: [-12, 12, 0.5, 0],
  cab: [0, 2, 1, 0],
};
export const AMP_CABS = 3;
export const ampDefaults = () => Object.fromEntries(Object.entries(AMP_PARAMS).map(([k, v]) => [k, v[3]]));

const PRE = 0.5;            // entrée ramenée de moitié avant la courbe (une crête de 2 reste dans la courbe)
const BIAS = 0.12;          // asymétrie de la courbe
const CURVE = 4097;         // impair : une entrée nulle tombe pile sur un point (0) ; avec un nombre pair, l'ampli au repos
                            // sortait une infime tension continue et Firefox calculait tout l'ampli en permanence
const REF = 0.25;           // crête de la sinusoïde de référence (niveau compensé)

// Gain du préampli (linéaire) : de +3 dB à +48 dB.
export const ampDrive = gain => Math.pow(10, (3 + gain * 45) / 20);
const shape = (x, g) => (Math.tanh(g * x + BIAS) - Math.tanh(BIAS)) / (1 + Math.tanh(BIAS));

export function ampCurve(gain) {
  const g = ampDrive(gain);
  const c = new Float32Array(CURVE);
  for (let i = 0; i < CURVE; i++) c[i] = shape((i / (CURVE - 1)) * 2 - 1, g);
  return c;
}

// Rattrapage : niveau efficace d'une sinusoïde de crête REF avant / après la courbe (composante continue retirée,
// comme le fait le filtre qui suit la saturation).
export function ampMakeup(gain) {
  const g = ampDrive(gain);
  const n = 512;
  let sum = 0, sum2 = 0, ref2 = 0;
  for (let i = 0; i < n; i++) {
    const x = REF * Math.sin((2 * Math.PI * i) / n);
    const y = shape(x * PRE, g);
    sum += y; sum2 += y * y; ref2 += x * x;
  }
  const mean = sum / n;
  const rmsOut = Math.sqrt(Math.max(1e-12, sum2 / n - mean * mean));
  // Au plus 0,75 : la courbe sort au plus ±1, une crête pleine échelle reste sous 0 dBFS même avec les bosses du baffle
  // (ne touche que les gains très faibles, presque sans saturation).
  return Math.min(0.75, Math.sqrt(ref2 / n) / rmsOut);
}

// Baffles : filtres [type, fréquence, Q, gain dB].
const CABS = [
  [['highpass', 80, 0.7], ['peaking', 120, 1, 2.5], ['peaking', 600, 1, -2], ['peaking', 2400, 1.2, 2.5],
    ['lowpass', 5500, 0.8], ['lowpass', 6500, 0.6], ['peaking', 8500, 2, -10]],
  [['highpass', 55, 0.6], ['peaking', 200, 0.7, 2.5], ['peaking', 1600, 0.9, 2.5],
    ['lowpass', 4800, 0.8], ['lowpass', 6000, 0.6], ['peaking', 7500, 2, -8]],
  [['lowpass', 12000, 0.7]],
];

function biquad(ctx, [type, freq, q, gain = 0]) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  f.gain.value = gain;
  return f;
}

// -> { input, output, update(p) } ; p : voir AMP_PARAMS (les réglages absents gardent leur défaut).
// part : 'all' (l'ampli entier), 'head' (préampli et saturation seuls) ou 'tail' (le reste, linéaire : filtre de la
// composante continue, égaliseur, baffle, rattrapage, niveau). head puis tail = all, nœud pour nœud.
export function buildAmp(ctx, init = {}, part = 'all') {
  const head = part !== 'tail', tail = part !== 'head';
  const input = ctx.createGain();
  const output = ctx.createGain();
  let pre, push, shaper, bass, mid, treble, presence, makeup, level, cabs;
  let node = input;
  if (head) {
    pre = ctx.createGain();
    pre.gain.value = PRE;
    const tight = biquad(ctx, ['highpass', 100, 0.5]);            // grave serré avant la saturation (pas de bouillie)
    push = biquad(ctx, ['peaking', 900, 0.7, 0]);                 // poussée des médiums, qui suit le gain
    shaper = ctx.createWaveShaper();
    shaper.oversample = '4x';
    node = input.connect(pre).connect(tight).connect(push).connect(shaper);
  }
  if (tail) {
    const dc = biquad(ctx, ['highpass', 20, 0.7]);
    bass = biquad(ctx, ['lowshelf', 120, 0.7]);
    mid = biquad(ctx, ['peaking', 650, 0.8]);
    treble = biquad(ctx, ['highshelf', 2800, 0.7]);
    presence = biquad(ctx, ['peaking', 4000, 0.7]);
    makeup = ctx.createGain();
    level = ctx.createGain();
    node.connect(dc).connect(bass).connect(mid).connect(treble).connect(presence);
    makeup.connect(level).connect(output);
    cabs = CABS.map(list => {
      const nodes = list.map(d => biquad(ctx, d));
      for (let i = 1; i < nodes.length; i++) nodes[i - 1].connect(nodes[i]);
      nodes[nodes.length - 1].connect(makeup);
      return nodes[0];
    });
  } else node.connect(output);
  let cab = -1, gain = -1;
  const p = ampDefaults();
  const amp = {
    input, output, params: p,
    // Réglages automatisables (timeline) : [paramètre audio, valeur du réglage -> valeur du paramètre].
    auto: k => (!tail ? null : ({ bass: [[bass.gain, v => v]], mid: [[mid.gain, v => v]], treble: [[treble.gain, v => v]],
      presence: [[presence.gain, v => v * 9]], level: [[level.gain, v => Math.pow(10, v / 20)]] })[k] ?? null),
    update(next = {}) {
      Object.assign(p, next);
      const now = ctx.currentTime;
      const set = (param, v) => { if (now > 0) param.setTargetAtTime(v, now, 0.02); else param.value = v; };
      if (p.gain !== gain) {
        gain = p.gain;
        if (head) { shaper.curve = ampCurve(gain); set(push.gain, gain * 6); }
        if (tail) set(makeup.gain, ampMakeup(gain));
      }
      if (!tail) return;
      set(bass.gain, p.bass);
      set(mid.gain, p.mid);
      set(treble.gain, p.treble);
      set(presence.gain, p.presence * 9);
      set(level.gain, Math.pow(10, p.level / 20));
      const c = Math.min(AMP_CABS - 1, Math.max(0, Math.round(p.cab)));
      if (c !== cab) {   // un seul baffle branché (et calculé) à la fois
        if (cab >= 0) presence.disconnect(cabs[cab]);
        presence.connect(cabs[c]);
        cab = c;
      }
    },
  };
  amp.update(init);
  return amp;
}
