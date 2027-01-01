// Inserts Notch mobile, Formants et Écho court : rien de branché quand ils n'ont rien à faire ; creux jusqu'à -60 dB, LFO
// calé sur les mesures (même rendu à chaque fois, phase donnée par la timeline) ; voyelles A / I et taille de la bouche,
// niveau proche de l'entrée ; écho en millisecondes, réinjection, ping-pong gauche / droite.
export default async function (t, A) {
  const SR = 48000;
  const rms = (d, a = 0, b = d.length) => { let s = 0; for (let i = a; i < b; i++) s += d[i] * d[i]; return Math.sqrt(s / Math.max(1, b - a)); };
  const db = (a, b) => 20 * Math.log10(a / b);
  const at = s => Math.round(s * SR);
  const fx = (type, p) => ({ type, p: { ...A.newFx(type).p, ...p } });
  async function through(f, make, dur = 1, prep, ch = 1) {
    const ctx = new OfflineAudioContext(ch, Math.round(dur * SR), SR);
    await A.loadFxWorklet(ctx);
    const node = A.buildInsert(ctx, f);
    node.update(f.p);
    prep?.(node);
    make(ctx).connect(node.input);
    node.output.connect(ctx.destination);
    const b = await ctx.startRendering();
    return ch === 1 ? b.getChannelData(0) : [b.getChannelData(0), b.getChannelData(1)];
  }
  const sine = (f, g = 0.5) => ctx => { const o = ctx.createOscillator(); o.frequency.value = f; const a = ctx.createGain(); a.gain.value = g; o.start(); return o.connect(a); };
  const saw = ctx => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 110; const a = ctx.createGain(); a.gain.value = 0.3; o.start(); return o.connect(a); };
  const click = ctx => { const b = ctx.createBuffer(1, SR, SR); b.getChannelData(0)[0] = 1; const s = ctx.createBufferSource(); s.buffer = b; s.start(); return s; };
  const same = (a, b) => a.every((x, i) => x === b[i]);

  t.eq(['notch', 'formant', 'echo'].map(k => Object.keys(A.cleanInsert({ type: k }).p).length), [5, 6, 6], 'réglages par défaut');
  t.ok(A.FX_AUTO.notch.includes('depth') && A.FX_AUTO.formant.includes('pos') && A.FX_AUTO.echo.includes('time'), 'automatisables');

  // Rien à faire : le son passe tel quel.
  const ref = await through(fx('notch', { depth: 0 }), sine(1000), 0.3);
  const raw = await through(fx('dist', { drive: 0 }), sine(1000), 0.3, n => { n.input.disconnect(); n.input.connect(n.output); });
  const mix0 = await through(fx('formant', { mix: 0 }), sine(1000), 0.3), echo0 = await through(fx('echo', { mix: 0 }), sine(1000), 0.3);
  t.ok(same(ref, raw) && same(mix0, raw) && same(echo0, raw), 'notch à 0 dB, formants et écho à mix 0 : son intact');

  // Notch -60 dB, étroit, à 1 kHz : le 1 kHz disparaît, le 4 kHz ne bouge pas.
  const cut = await through(fx('notch', { freq: 1000, width: 0.3, depth: -60 }), sine(1000), 0.5);
  const far = await through(fx('notch', { freq: 1000, width: 0.3, depth: -60 }), sine(4000), 0.5);
  t.ok(db(rms(cut, at(0.2)), 0.5 / Math.SQRT2) < -40, 'notch -60 dB : la fréquence visée disparaît (dB)', db(rms(cut, at(0.2)), 0.5 / Math.SQRT2));
  t.ok(Math.abs(db(rms(far, at(0.2)), 0.5 / Math.SQRT2)) < 0.5, 'deux octaves plus haut : inchangé');

  // LFO sur 1 mesure à 120 BPM (2 s), temps 0 à l'instant 0 : à 0 s le creux est sur 1 kHz, à 0,5 s il est monté.
  const lfo = fx('notch', { freq: 1000, width: 0.3, depth: -60, rate: A.LFO_BARS.indexOf(1), lfo: 2 });
  const sweep = await through(lfo, sine(1000), 2, n => n.sync(0, 0.5, 0));
  const again = await through(lfo, sine(1000), 2, n => n.sync(0, 0.5, 0));
  const lvl = s => db(rms(sweep, at(s - 0.003), at(s + 0.003)), 0.5 / Math.SQRT2);
  t.ok(lvl(1.0) < -15 && lvl(0.5) > -3 && lvl(1.5) > -3, 'LFO : le creux balaie en mesure (1 kHz coupé à 0 et 1 s, libre à 0,5 et 1,5 s)', [lvl(0.5), lvl(1.0), lvl(1.5)]);
  t.ok(same(sweep, again), 'même rendu à chaque fois');
  // Timeline : la phase vient du temps du morceau (instant du temps 0 et durée d'un temps au temps joué).
  const seen = [];
  A.Timeline.prototype.syncLfo.call({}, [{ sync: (...a) => seen.push(a) }, null], { bdAt: () => 0.5, at: b => 10 + (b - 4) * 0.5 }, 4, 10);
  t.eq(seen, [[8, 0.5, 10]], 'timeline : temps 0 recalé d’après le temps joué');

  // Formants : A (F1 650 Hz) et I (F1 290 Hz) sur une dent de scie à 110 Hz ; bouche de géant plus grave.
  const goertzel = (d, f) => { let re = 0, im = 0; for (let i = at(0.2); i < d.length; i++) { const w = 2 * Math.PI * f * i / SR; re += d[i] * Math.cos(w); im += d[i] * Math.sin(w); } return Math.hypot(re, im); };
  const va = await through(fx('formant', { pos: 0 }), saw, 0.6), vi = await through(fx('formant', { pos: 2 }), saw, 0.6);
  const giant = await through(fx('formant', { pos: 0, mouth: 2 }), saw, 0.6), dryS = await through(fx('formant', { mix: 0 }), saw, 0.6);
  t.ok(goertzel(va, 660) > 3 * goertzel(va, 330) && goertzel(vi, 330) > 3 * goertzel(vi, 660), 'A : fort vers 650 Hz ; I : fort vers 300 Hz');
  t.ok(goertzel(giant, 440) > goertzel(giant, 660), 'bouche de géant : formants plus bas');
  t.ok(Math.abs(db(rms(va, at(0.2)), rms(dryS, at(0.2)))) < 6, 'niveau proche du son sec (dB)', db(rms(va, at(0.2)), rms(dryS, at(0.2))));

  // Écho court 100 ms : un coup, puis son écho à 100 ms ; réinjection : un 2e à 200 ms ; ping-pong : gauche puis droite.
  const pk = (d, s) => { let m = 0; for (let i = at(s) - 20; i < at(s) + 60; i++) m = Math.max(m, Math.abs(d[i])); return m; };
  const e1 = await through(fx('echo', { time: 100, fb: 0, mix: 0.5, lo: 20, hi: 20000 }), click, 0.5);
  t.ok(pk(e1, 0.1) > 0.2 && pk(e1, 0.2) < 0.01, 'écho à 100 ms, sans réinjection : un seul', [pk(e1, 0.1), pk(e1, 0.2)]);
  const e2 = await through(fx('echo', { time: 100, fb: 0.5, mix: 0.5, lo: 20, hi: 20000 }), click, 0.5);
  t.ok(pk(e2, 0.2) > 0.08 && pk(e2, 0.2) < pk(e2, 0.1), 'réinjection : un 2e écho plus faible à 200 ms', [pk(e2, 0.1), pk(e2, 0.2)]);
  const [L, R] = await through(fx('echo', { time: 100, fb: 0.5, mix: 0.5, lo: 20, hi: 20000, ping: 1 }), click, 0.5, null, 2);
  t.ok(pk(L, 0.1) > 5 * pk(R, 0.1) && pk(R, 0.2) > 5 * pk(L, 0.2), 'ping-pong : 1er écho à gauche, 2e à droite', [pk(L, 0.1), pk(R, 0.1), pk(L, 0.2), pk(R, 0.2)]);
}
