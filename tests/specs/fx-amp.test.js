// Effet d'insert « Ampli » : réglages bornés, pas de saturation numérique en sortie, repliement contenu (comparé à la
// même courbe sans suréchantillonnage), niveau comparable quand on monte le gain, baffle qui coupe le grésillement,
// utilisable sur une piste et dans l'export.
const SR = 48000, N = 32768;

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(a * k), s = Math.sin(a * k);
      const xr = re[i + k + len / 2] * c - im[i + k + len / 2] * s, xi = re[i + k + len / 2] * s + im[i + k + len / 2] * c;
      re[i + k + len / 2] = re[i + k] - xr; im[i + k + len / 2] = im[i + k] - xi; re[i + k] += xr; im[i + k] += xi;
    }
  }
}
// Spectre de puissance (fenêtre de Blackman-Harris) de N échantillons à partir de `from`.
function power(d, from) {
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const x = (2 * Math.PI * i) / (N - 1);
    re[i] = d[from + i] * (0.35875 - 0.48829 * Math.cos(x) + 0.14128 * Math.cos(2 * x) - 0.01168 * Math.cos(3 * x));
  }
  fft(re, im);
  return Array.from({ length: N / 2 }, (_, k) => re[k] * re[k] + im[k] * im[k]);
}
const bin = f => Math.round((f * N) / SR);
// Part (dB) de l'énergie hors des harmoniques de f0 (repliement), sous `top` Hz.
function aliasDb(P, f0, top) {
  let harm = 0, rest = 0;
  for (let k = bin(20); k < bin(top); k++) {
    const f = (k * SR) / N, h = Math.round(f / f0);
    if (h >= 1 && Math.abs(f - h * f0) < 4 * SR / N) harm += P[k]; else rest += P[k];
  }
  return 10 * Math.log10(rest / harm);
}
const band = (P, lo, hi) => { let s = 0; for (let k = bin(lo); k < bin(hi); k++) s += P[k]; return s; };
const rms = (d, a, b) => { let s = 0; for (let i = a; i < b; i++) s += d[i] * d[i]; return Math.sqrt(s / (b - a)); };

export default async function (t, A) {
  t.ok(A.FX_TYPES.amp && ['gain', 'bass', 'mid', 'treble', 'presence', 'level', 'cab'].every(k => k in A.FX_TYPES.amp), 'effet Ampli avec ses 7 réglages');
  t.eq(A.cleanInsert({ type: 'amp', p: { gain: 7, cab: 9, bass: -40 } }).p, { ...A.ampDefaults(), gain: 1, cab: 2, bass: -12 }, 'réglages ramenés dans leurs bornes');
  t.eq(A.fxParamLabel('amp', 'cab', 0), A.t('fx.cab.0'), 'nom du baffle affiché');

  // Rendu d'un signal à travers un ampli (ou une autre chaîne) : gen(i) -> échantillon.
  async function through(build, gen, sec = 1) {
    const ctx = new OfflineAudioContext(1, Math.round(sec * SR), SR);
    const buf = ctx.createBuffer(1, Math.round(sec * SR), SR);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = gen(i);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const node = build(ctx);
    src.connect(node.input);
    node.output.connect(ctx.destination);
    src.start();
    return (await ctx.startRendering()).getChannelData(0);
  }
  const amp = p => ctx => A.buildAmp(ctx, p);
  const sine = (f, a) => i => a * Math.sin((2 * Math.PI * f * i) / SR);
  // Guitare simplifiée : quelques harmoniques d'un la grave qui s'éteignent.
  const guitar = i => { const x = i / SR; let s = 0; for (let h = 1; h <= 8; h++) s += Math.sin(2 * Math.PI * 110 * h * x) / h; return 0.3 * s * Math.exp(-x * 1.5); };

  // Pas de saturation numérique : même un signal à pleine échelle (et au-delà) ressort sous 0 dBFS, à tous les gains.
  const peaks = [];
  for (const gain of [0, 0.5, 1]) for (const cab of [0, 1, 2]) {
    const out = await through(amp({ gain, cab }), sine(220, 1.4), 0.5);
    let pk = 0;
    for (const v of out) pk = Math.max(pk, Math.abs(v));
    peaks.push(+pk.toFixed(3));
  }
  t.ok(peaks.every(p => p < 1), 'pas de saturation numérique en sortie (crête < 0 dBFS, entrée à +3 dBFS)', peaks);

  // Niveau comparable quand on monte le gain : au plus 6 dB d'écart entre gain 0,2 et gain 1.
  const levels = [];
  for (const gain of [0.2, 0.5, 0.8, 1]) levels.push(rms(await through(amp({ gain }), guitar, 1), 2400, 24000));
  const spread = 20 * Math.log10(Math.max(...levels) / Math.min(...levels));
  t.ok(spread < 6, 'niveau de sortie comparable quand on monte le gain (écart en dB)', spread.toFixed(1));

  // Repliement : une sinusoïde aiguë à fond, sans baffle (le pire cas) ; comparé à la même courbe sans suréchantillonnage.
  const raw = ctx => { const sh = ctx.createWaveShaper(); sh.curve = A.ampCurve(1); sh.oversample = 'none'; const g = ctx.createGain(); g.gain.value = 0.5; g.connect(sh); return { input: g, output: sh }; };
  const f0 = 2960;
  const withOs = aliasDb(power(await through(amp({ gain: 1, cab: 2 }), sine(f0, 0.5), 1), 4800), f0, 11000);
  const noOs = aliasDb(power(await through(raw, sine(f0, 0.5), 1), 4800), f0, 11000);
  t.ok(withOs < -30 && withOs < noOs - 10, 'repliement contenu : énergie hors harmoniques sous 11 kHz (dB, ampli / sans suréchantillonnage)', { ampli: withOs.toFixed(1), brut: noOs.toFixed(1) });

  // Baffle : au-dessus de 8 kHz, au moins 30 dB sous la bande 1 à 3 kHz (pas de grésillement) ; sans baffle, bien plus d'aigu.
  const P0 = power(await through(amp({ gain: 1, cab: 0 }), guitar, 1), 4800);
  const P2 = power(await through(amp({ gain: 1, cab: 2 }), guitar, 1), 4800);
  const fizz = P => 10 * Math.log10(band(P, 8000, 16000) / band(P, 1000, 3000));
  t.ok(fizz(P0) < -30 && fizz(P2) > fizz(P0) + 15, 'baffle serré : aigus coupés au-dessus de 5 à 6 kHz (dB au-dessus de 8 kHz / 1-3 kHz)', { serré: fizz(P0).toFixed(1), sansBaffle: fizz(P2).toFixed(1) });
  const P1 = power(await through(amp({ gain: 1, cab: 1 }), guitar, 1), 4800);
  t.ok(fizz(P1) < -30, 'baffle large : aigus coupés aussi', fizz(P1).toFixed(1));

  // Ampli en deux parties (guitare lead : une saturation par note, égaliseur et baffle partagés) : saturation puis reste
  // = l'ampli entier, échantillon pour échantillon.
  {
    const settings = { gain: 0.8, bass: -1, mid: 4, treble: 1, presence: 0.45, level: -3, cab: 1 };
    const split = ctx => { const h = A.buildAmp(ctx, settings, 'head'), tl = A.buildAmp(ctx, settings, 'tail'); h.output.connect(tl.input); return { input: h.input, output: tl.output }; };
    const whole = await through(ctx => A.buildAmp(ctx, settings), guitar, 1), parts = await through(split, guitar, 1);
    let d = 0;
    for (let i = 0; i < whole.length; i++) d = Math.max(d, Math.abs(whole[i] - parts[i]));
    t.ok(d < 1e-5, 'saturation + reste = ampli entier', d);
  }
  // Silence en entrée = zéro en sortie de la courbe (nombre impair de points : 0 tombe sur un point). Avec un nombre pair,
  // l'ampli au repos sortait une infime tension continue et Firefox calculait tout ce qui suit en permanence.
  {
    const c = A.ampCurve(0.8), tube = A.distCurve(0.5, 'tube');
    t.ok(c.length % 2 === 1 && c[(c.length - 1) / 2] === 0 && tube.length % 2 === 1 && tube[(tube.length - 1) / 2] === 0, 'courbes d’ampli et de saturation « tube » : 0 au milieu');
  }

  // Sur une piste de la timeline (une basse gabber) et dans l'export.
  const S = A.state;
  for (const tk of S.tl.tracks) tk.clips = [];
  S.tl.tracks[0].clips.push({ id: 'amp-bass', type: 'note', preset: 'bass', cat: 'bass', color: 1, start: 0, len: 2, loop: false, name: 'Basse',
    seq: [0, 0.5, 1, 1.5].map(x => ({ t: x, len: 0.4, note: 38, vel: 0.9 })), pat: 2 });
  const [dry] = await A.renderSong();
  S.tl.tracks[0].inserts = [A.newFx('amp')];
  A.timeline.rebuildInserts?.(0);
  const [wet] = await A.renderSong();
  let diff = 0, pk = 0;
  for (let i = 0; i < Math.min(dry.length, wet.length); i++) { diff = Math.max(diff, Math.abs(dry[i] - wet[i])); pk = Math.max(pk, Math.abs(wet[i])); }
  t.ok(diff > 0.01 && pk > 0.01 && pk < 1.01, 'insert Ampli sur une piste : rendu dans l’export', { diff, pk });
  t.eq(A.cleanTrack(JSON.parse(JSON.stringify(S.tl.tracks[0]))).inserts[0].type, 'amp', 'l’insert est enregistré avec la piste');
  S.tl.tracks[0].inserts = [];
  for (const tk of S.tl.tracks) tk.clips = [];
}
