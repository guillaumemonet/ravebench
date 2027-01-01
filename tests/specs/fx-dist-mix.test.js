// Distorsion et distorsion multibande : Mix (distorsion parallèle) et Asymétrie. À 100 % et 0 : le son d'avant, rien de
// plus branché ; Mix 0 : le son sec calé à l'échantillon près ; Mix 50 % = la moitié de chaque (aucun décalage entre sec et
// saturé) ; asymétrie : harmonique paire, pas de composante continue ; anciens projets : 100 % et 0.
export default async function (t, A) {
  const SR = 48000, N = SR;
  const rms = (d, a = 0, b = d.length) => { let s = 0; for (let i = a; i < b; i++) s += d[i] * d[i]; return Math.sqrt(s / Math.max(1, b - a)); };
  const diff = (a, b, from = 2400) => { let s = 0; for (let i = from; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s / (a.length - from)); };
  const fx = (type, p) => ({ type, p: { ...A.newFx(type).p, ...p } });
  // Signal : 110 Hz + 1 760 Hz + un coup bref (les trois bandes de la multibande sont touchées).
  const src = ctx => {
    const b = ctx.createBuffer(1, N, SR), d = b.getChannelData(0);
    for (let i = 0; i < N; i++) d[i] = 0.5 * Math.sin(2 * Math.PI * 110 * i / SR) + 0.2 * Math.sin(2 * Math.PI * 1760 * i / SR) + (i % 12000 < 40 ? 0.3 : 0);
    const s = ctx.createBufferSource(); s.buffer = b; s.start(); return s;
  };
  const sine = ctx => { const o = ctx.createOscillator(); o.frequency.value = 200; const g = ctx.createGain(); g.gain.value = 0.7; o.start(); return o.connect(g); };
  async function through(f, make = src) {
    const ctx = new OfflineAudioContext(1, N, SR);
    const node = A.buildInsert(ctx, f);
    node.update(f.p);
    make(ctx).connect(node.input);
    node.output.connect(ctx.destination);
    return (await ctx.startRendering()).getChannelData(0);
  }

  t.eq([A.cleanInsert({ type: 'dist', p: { drive: 0.5, shape: 2 } }).p, A.cleanInsert({ type: 'mdist', p: {} }).p].map(p => [p.mix, p.asym]), [[1, 0], [1, 0]], 'ancien projet : Mix 100 %, asymétrie 0');
  t.ok(A.FX_AUTO.dist.includes('mix') && A.FX_AUTO.mdist.includes('mix'), 'Mix automatisable');

  for (const type of ['dist', 'mdist']) {
    const base = type === 'dist' ? { drive: 0.8, shape: 1 } : { a1: 0.7, a2: 0.6, a3: 0.5 };
    const wet = await through(fx(type, base));
    const dry = await through(fx(type, { ...base, mix: 0 }));
    const half = await through(fx(type, { ...base, mix: 0.5 }));
    const mixed = half.map((_, i) => 0.5 * wet[i] + 0.5 * dry[i]);
    t.ok(diff(half, mixed) < 1e-3, `${type} : Mix 50 % = moitié sec + moitié saturé (calés)`, diff(half, mixed));
    // Mix 0 : le son sec (la multibande : ses trois bandes sans saturation, même phase), au plus au retard du
    // suréchantillonnage près (quelques échantillons, le même que celui du saturé).
    const ctx = new OfflineAudioContext(1, N, SR); src(ctx).connect(ctx.destination);
    const raw = (await ctx.startRendering()).getChannelData(0);
    const lagged = L => diff(dry.subarray(L), raw.subarray(0, N - L));
    let best = [1, 0];
    for (let L = 0; L < 64; L++) best = Math.min(best[0], lagged(L)) === best[0] ? best : [lagged(L), L];
    if (type === 'dist') t.ok(best[0] < 2e-3, 'dist : Mix 0 = le son sec', best);
    else t.ok(rms(dry, 2400) > 0.9 * rms(raw, 2400) && rms(dry, 2400) < 1.1 * rms(raw, 2400), 'mdist : Mix 0 = le son sec (même niveau, passe-tout)', [rms(dry, 2400), rms(raw, 2400)]);
    // Bande sans saturation en parallèle : calée elle aussi.
    if (type === 'mdist') {
      const b = { ...base, a2: 0 }, w = await through(fx(type, { ...b, mix: 0.9999 })), d = await through(fx(type, { ...b, mix: 0 })), h = await through(fx(type, { ...b, mix: 0.5 }));
      t.ok(diff(h, h.map((_, i) => 0.5 * w[i] + 0.5 * d[i])) < 1e-3, 'mdist : une bande sans saturation reste calée en parallèle');
    }
    // Asymétrie : 2e harmonique d'un sinus, pas de composante continue.
    const h2 = d => { let re = 0, im = 0; for (let i = SR / 2; i < N; i++) { const w = 2 * Math.PI * 400 * i / SR; re += d[i] * Math.cos(w); im += d[i] * Math.sin(w); } return Math.hypot(re, im) / (N / 2); };
    const mean = d => d.slice(SR / 2).reduce((a, b) => a + b, 0) / (N - SR / 2);
    const sym = await through(fx(type, { ...base, asym: 0 }), sine), asy = await through(fx(type, { ...base, asym: 0.6 }), sine);
    t.ok(h2(asy) > 10 * h2(sym) + 1e-4 && Math.abs(mean(asy)) < 2e-3 && rms(asy, SR / 2) > 0.1, `${type} : asymétrie = harmonique paire, sans continu`, [h2(sym), h2(asy), mean(asy)]);
  }
  // Silence : reste un silence avec une courbe décentrée.
  const c = A.asymCurve(0.8, 'hard', 0.5);
  t.eq(c[(c.length - 1) / 2], 0, 'courbe décentrée : entrée nulle -> 0');
  // 100 % et 0 : rien de plus n'est branché (même son qu'avant, octet pour octet).
  const d1 = await through(fx('dist', { drive: 0.6 }));
  const ctx = new OfflineAudioContext(1, N, SR);
  const sh = ctx.createWaveShaper(); sh.oversample = '2x'; sh.curve = A.distCurve(0.6, 'tube');
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 16000 - 0.6 * 8000;
  const tr = ctx.createGain(); tr.gain.value = 1 - 0.6 * 0.35;
  src(ctx).connect(sh).connect(lp).connect(tr).connect(ctx.destination);
  const old = (await ctx.startRendering()).getChannelData(0);
  t.ok(diff(d1, old, SR * 0.3) < 1e-6, 'distorsion à 100 % : le son d’avant', diff(d1, old));
}
