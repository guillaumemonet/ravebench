// Inserts Transitoires (trans) et Peigne (comb), réverbe Shimmer, peigne dans la queue du kick : neutres à zéro (le son
// passe tel quel), attaque renforcée sans dépendre du niveau, corps, bande ; période du peigne, peigne qui suit la note ;
// queue du shimmer qui monte d'une octave et s'éteint ; anciennes réverbes et anciens kicks inchangés.
export default async function (t, A) {
  const SR = 48000;
  const rms = (d, a = 0, b = d.length) => { let s = 0; for (let i = a; i < b; i++) s += d[i] * d[i]; return Math.sqrt(s / Math.max(1, b - a)); };
  const peak = (d, a, b) => { let m = 0; for (let i = a; i < b; i++) m = Math.max(m, Math.abs(d[i])); return m; };
  const db = (a, b) => 20 * Math.log10(a / b);
  const at = s => Math.round(s * SR);
  const fx = (type, p) => ({ type, p: { ...A.newFx(type).p, ...p } });
  async function through(f, make, dur = 1, prep) {
    const ctx = new OfflineAudioContext(1, Math.round(dur * SR), SR);
    await A.loadFxWorklet(ctx);
    const node = A.buildInsert(ctx, f);
    node.update(f.p);
    prep?.(node);
    make(ctx).connect(node.input);
    node.output.connect(ctx.destination);
    return (await ctx.startRendering()).getChannelData(0);
  }
  // Coup de kick : sinus à 60 Hz qui retombe, à 0,1 s.
  const hit = (level = 0.8) => ctx => {
    const o = ctx.createOscillator(); o.frequency.value = 60;
    const g = ctx.createGain(); g.gain.setValueAtTime(0, 0); g.gain.setValueAtTime(level, 0.1); g.gain.setTargetAtTime(0, 0.1, 0.12);
    o.start(); return o.connect(g);
  };
  const same = (a, b) => a.every((x, i) => x === b[i]);

  // Transitoires à zéro : le son passe tel quel.
  const dry = await through(fx('trans', {}), hit(), 0.6);
  const ref = await through(fx('dist', { drive: 0 }), hit(), 0.6, n => { n.input.disconnect(); n.input.connect(n.output); });
  t.ok(same(dry, ref), 'transitoires à zéro : son intact');

  // Attaque +6 dB sur 8 ms : le début du coup monte, la suite ne bouge pas ; pareil à -20 dB (ne dépend pas du niveau).
  const gain = async level => {
    const a = await through(fx('trans', { attack: 6, time: 8 }), hit(level), 0.6), d = await through(fx('trans', {}), hit(level), 0.6);
    return { head: db(peak(a, at(0.1), at(0.106)), peak(d, at(0.1), at(0.106))), tail: db(rms(a, at(0.2), at(0.4)), rms(d, at(0.2), at(0.4))) };
  };
  const loud = await gain(0.8), soft = await gain(0.08);
  t.ok(loud.head > 3 && loud.head < 6.5 && Math.abs(loud.tail) < 0.5, 'attaque +6 dB : le début monte, la suite non (dB)', loud);
  t.ok(Math.abs(soft.head - loud.head) < 0.5, 'même renfort 20 dB plus bas', { loud: loud.head, soft: soft.head });
  // Corps +6 dB : la suite monte.
  const body = await through(fx('trans', { body: 6 }), hit(), 0.6);
  t.ok(db(rms(body, at(0.2), at(0.4)), rms(dry, at(0.2), at(0.4))) > 2, 'corps +6 dB : la suite du son monte');
  // Bande 2 - 8 kHz : un coup grave n'est presque pas touché.
  const band = await through(fx('trans', { attack: 12, band: 1, lo: 2000, hi: 8000 }), hit(), 0.6);
  t.ok(Math.abs(db(peak(band, at(0.1), at(0.106)), peak(dry, at(0.1), at(0.106)))) < 0.5, 'bande 2 - 8 kHz : le grave ne change pas');

  // Peigne : mix à zéro = son intact ; une impulsion revient toutes les périodes (200 Hz = 240 échantillons).
  const click = ctx => { const b = ctx.createBuffer(1, 8, SR); b.getChannelData(0)[0] = 1; const s = ctx.createBufferSource(); s.buffer = b; s.start(0); return s; };
  t.ok(same(await through(fx('comb', { mix: 0 }), hit(), 0.4), await through(fx('trans', {}), hit(), 0.4)), 'peigne, mix à zéro : son intact');
  const echoes = await through(fx('comb', { freq: 200, fb: 0.9, damp: 0, mix: 1 }), click, 0.1);
  const maxAt = (d, a, b) => { let k = a; for (let i = a; i < b; i++) if (Math.abs(d[i]) > Math.abs(d[k])) k = i; return k; };
  t.eq([maxAt(echoes, 100, 400), maxAt(echoes, 340, 620)], [240, 480], 'peigne à 200 Hz : échos tous les 240 échantillons');
  // Suit la note : la3 (220 Hz) jouée -> période de 218 échantillons.
  const follow = await through(fx('comb', { freq: 100, fb: 0.9, damp: 0, mix: 1, follow: 1 }), click, 0.1, n => n.note(57, 0));
  t.eq(maxAt(follow, 100, 400), 218, 'suit la note : la3 jouée, peigne à 220 Hz');

  // Shimmer à zéro : la même réverbe qu'avant. Taille jusqu'à 10 s ; courbes d'automation de la taille inchangées.
  const tone = ctx => { const o = ctx.createOscillator(); o.frequency.value = 440; const g = ctx.createGain(); g.gain.setValueAtTime(0.5, 0); g.gain.setValueAtTime(0, 0.3); o.start(); return o.connect(g); };
  const oldRev = await through(A.cleanInsert({ type: 'reverb', p: { size: 2, mix: 0.5 } }), tone, 1.5);
  const newRev = await through(fx('reverb', { size: 2, mix: 0.5, shimmer: 0 }), tone, 1.5);
  t.ok(same(oldRev, newRev), 'shimmer à zéro : même réverbe qu’avant');
  t.eq(A.cleanInsert({ type: 'reverb', p: { size: 10 } }).p.size, 10, 'taille de réverbe jusqu’à 10 s');
  t.eq(A.insAutoValue('reverb', 'size', 1), 6, 'courbe de taille : toujours 0,3 - 6 s (anciens projets)');
  // Shimmer à l'octave : la queue gagne de l'énergie à 880 Hz, puis s'éteint (pas d'emballement).
  const goertzel = (d, f, a, b) => { const w = 2 * Math.PI * f / SR, c = 2 * Math.cos(w); let s1 = 0, s2 = 0; for (let i = a; i < b; i++) { const s0 = d[i] + c * s1 - s2; s2 = s1; s1 = s0; } return Math.sqrt(s1 * s1 + s2 * s2 - c * s1 * s2) / (b - a); };
  const plain = await through(fx('reverb', { size: 3, mix: 1 }), tone, 6), shim = await through(fx('reverb', { size: 3, mix: 1, shimmer: 1, shInt: 0 }), tone, 6);
  const up = goertzel(shim, 880, at(1), at(2)) / Math.max(1e-9, goertzel(plain, 880, at(1), at(2)));
  t.ok(up > 2, 'shimmer : la queue monte d’une octave (énergie à 880 Hz)', up);
  t.ok(shim.every(Number.isFinite) && rms(shim, at(5), at(6)) < rms(shim, at(1), at(2)), 'shimmer : la queue s’éteint', { debut: rms(shim, at(1), at(2)), fin: rms(shim, at(5), at(6)) });

  // Kick : peigne à zéro = même queue qu'avant ; avec le peigne, la queue change.
  const base = { ...A.state.kick.params };
  delete base.comb; delete base.combTune; delete base.combFb;
  const rel = (a, b) => {
    let ab = 0, bb = 0;
    for (let i = 0; i < a.length; i++) { ab += a[i] * (b[i] ?? 0); bb += (b[i] ?? 0) ** 2; }
    const g = ab / Math.max(1e-12, bb);
    return rms(a.map((x, i) => x - g * (b[i] ?? 0))) / Math.max(1e-9, rms(a));
  };
  const kA = await A.synthKick(base, SR, { only: 'tail' }), kB = await A.synthKick({ ...base, comb: 0 }, SR, { only: 'tail' });
  const kC = await A.synthKick({ ...base, comb: 0.7, combFb: 0.9 }, SR, { only: 'tail' });
  t.ok(rel(kA, kB) < 0.02, 'kick : peigne à zéro, même queue', rel(kA, kB));
  t.ok(kC.every(Number.isFinite) && rel(kA, kC) > 0.05, 'kick : peigne dans la queue, le son change', rel(kA, kC));
  t.ok(['comb', 'combTune', 'combFb'].every(k => A.KICK_LAYERS.tail.includes(k)), 'réglages du peigne dans la couche Queue');
}
