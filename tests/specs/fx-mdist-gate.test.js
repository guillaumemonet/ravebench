// Distorsion multibande (insert « mdist ») : somme plate et neutre sans quantité, chaque bande saturée à part ; réverbe
// coupée net (option gate de l'insert reverb) : plus rien après la durée + la fermeture, en ms ou en fraction de temps ;
// les anciennes réverbes ne changent pas ; kick du designer en deux bandes de saturation (Séparation).
export default async function (t, A) {
  const SR = 48000;
  const rms = (d, a = 0, b = d.length) => { let s = 0; for (let i = a; i < b; i++) s += d[i] * d[i]; return Math.sqrt(s / Math.max(1, b - a)); };
  const fx = (type, p) => ({ type, p: { ...A.newFx(type).p, ...p } });
  // Rend `make(ctx)` (source) à travers l'insert ; `prep(node)` avant le rendu.
  async function through(f, make, dur = 1, prep) {
    const ctx = new OfflineAudioContext(1, Math.round(dur * SR), SR);
    const node = A.buildInsert(ctx, f);
    node.update(f.p);
    prep?.(node);
    make(ctx).connect(node.input);
    node.output.connect(ctx.destination);
    return (await ctx.startRendering()).getChannelData(0);
  }
  const sine = f => ctx => { const o = ctx.createOscillator(); o.frequency.value = f; o.start(); const g = ctx.createGain(); g.gain.value = 0.5; return o.connect(g); };

  // Sans quantité ni niveau : le son passe tel quel (rien n'est branché).
  const neutral = { a1: 0, a2: 0, a3: 0 };
  const src = sine(440);
  const dry = await through(fx('dist', { drive: 0 }), src, 0.2, n => { n.input.disconnect(); n.input.connect(n.output); });
  const same = await through(fx('mdist', neutral), src, 0.2);
  t.ok(same.every((x, i) => x === dry[i]), 'quantités à zéro : le son passe tel quel');

  // Bandes branchées (niveau automatisé) mais sans saturation : la somme des trois bandes est plate.
  const flat = {};
  for (const f of [80, 200, 700, 2500, 6000]) {
    const out = await through(fx('mdist', neutral), sine(f), 1, n => n.auto('l1'));
    flat[f] = +(20 * Math.log10(rms(out, SR / 2) / (0.5 / Math.SQRT2))).toFixed(2);
  }
  t.ok(Object.values(flat).every(db => Math.abs(db) < 0.3), 'bandes sans saturation : somme plate (dB)', flat);

  // Une bande saturée : seul son registre se charge d'harmoniques. Grave saturé « tube », aigu replié : un sinus grave
  // change, un sinus aigu très peu (et inversement).
  const low = fx('mdist', { a1: 0.9, s1: 2, a2: 0, a3: 0 });
  const lowOn80 = await through(low, sine(80), 0.5), lowOn6k = await through(low, sine(6000), 0.5);
  const ref80 = await through(fx('mdist', neutral), sine(80), 0.5, n => n.auto('l1')), ref6k = await through(fx('mdist', neutral), sine(6000), 0.5, n => n.auto('l1'));
  const diff = (a, b) => rms(a.map((x, i) => x - b[i]), SR / 10);
  t.ok(diff(lowOn80, ref80) > 0.05 && diff(lowOn6k, ref6k) < 0.01, 'grave saturé : le grave change, l’aigu presque pas', { grave: diff(lowOn80, ref80), aigu: diff(lowOn6k, ref6k) });
  const high = fx('mdist', { a1: 0, a2: 0, a3: 0.9, s3: 3 });
  const highOn80 = await through(high, sine(80), 0.5), highOn6k = await through(high, sine(6000), 0.5);
  t.ok(diff(highOn6k, ref6k) > 0.05 && diff(highOn80, ref80) < 0.01, 'aigu replié : l’aigu change, le grave presque pas', { grave: diff(highOn80, ref80), aigu: diff(highOn6k, ref6k) });

  // Réverbe : une impulsion, puis plus rien après la durée + la fermeture (le son sec est déjà passé).
  const click = ctx => { const b = ctx.createBuffer(1, 64, SR); b.getChannelData(0)[0] = 1; const s = ctx.createBufferSource(); s.buffer = b; s.start(0.05); return s; };
  const gated = await through(fx('reverb', { size: 2, mix: 1, gate: 1, hold: 200, close: 30 }), click, 1.2);
  const open = await through(fx('reverb', { size: 2, mix: 1 }), click, 1.2);
  const at = s => Math.round(s * SR);
  const during = rms(gated, at(0.1), at(0.2));
  t.ok(during > 1e-5, 'gate : la réverbe sonne pendant sa durée', during);
  t.ok(rms(gated, at(0.05 + 0.23 + 0.005), at(1.1)) < during * 1e-3, 'gate : plus rien après 200 + 30 ms', rms(gated, at(0.3), at(1.1)));
  t.ok(rms(open, at(0.4), at(1.1)) > rms(open, at(0.1), at(0.2)) * 0.05, 'sans gate : la queue continue');
  const ratio = rms(gated, at(0.06), at(0.25)) / rms(open, at(0.06), at(0.25));
  t.ok(ratio > 0.3 && ratio < 4, 'gate : niveau comparable à la réverbe ordinaire', ratio);

  // En fraction de temps : une noire à 120 BPM = 500 ms.
  A.setInsertBpm(() => 120);
  const quarter = await through(fx('reverb', { size: 2, mix: 1, gate: 1, sync: 4, close: 20 }), click, 1.2);
  const q1 = rms(quarter, at(0.4), at(0.5));
  t.ok(q1 > 1e-5 && rms(quarter, at(0.05 + 0.52 + 0.005), at(1.1)) < q1 * 1e-3, 'gate à la noire (120 BPM) : coupée après 500 + 20 ms');
  A.setInsertBpm(() => A.state.bpm);

  // Ancienne réverbe (sans réglages de gate) : réglages par défaut, même réponse qu'avant.
  t.eq(A.cleanInsert({ type: 'reverb', p: { size: 1.5, mix: 0.4 } }).p, { size: 1.5, mix: 0.4, gate: 0, sync: 0, hold: 250, close: 40, shimmer: 0, shInt: 0, shTone: 6000, room: 0 }, 'ancienne réverbe : gate et shimmer éteints, la salle');
  const ctx = new OfflineAudioContext(2, 10, SR), len = Math.floor(SR * 1.5), old = A.impulse(ctx, 1.5).getChannelData(0);
  let okOld = old.length === len;
  for (let i = 0; i < len && okOld; i += 97) okOld = old[i] === old[i];
  t.ok(okOld && Math.abs(old[len - 1]) < 1e-6, 'réponse ordinaire inchangée (longueur, fin à zéro)');

  // Kick : Séparation à zéro = une seule saturation (comme avant) ; en deux bandes, le son change.
  const base = { ...A.state.kick.params };
  delete base.split; delete base.topDrive; delete base.topShape;
  const kA = await A.synthKick(base, SR, { only: 'tail' }), kB = await A.synthKick({ ...base, split: 0 }, SR, { only: 'tail' });
  const kC = await A.synthKick({ ...base, split: 0.5, topDrive: 0.9, topShape: 0.75 }, SR, { only: 'tail' });
  // Écart relatif, au gain près (le clic, tiré au hasard, change un peu la normalisation du kick).
  const rel = (a, b) => {
    let ab = 0, bb = 0;
    for (let i = 0; i < a.length; i++) { ab += a[i] * (b[i] ?? 0); bb += (b[i] ?? 0) ** 2; }
    const g = ab / Math.max(1e-12, bb);
    return rms(a.map((x, i) => x - g * (b[i] ?? 0))) / Math.max(1e-9, rms(a));
  };
  t.ok(rel(kA, kB) < 0.02, 'kick : Séparation à zéro, même queue', rel(kA, kB));
  t.ok(kC.every(Number.isFinite) && rel(kA, kC) > 0.05, 'kick : deux bandes de saturation, la queue change', rel(kA, kC));
  t.ok(A.KICK_LAYERS.tail.includes('split') && A.KICK_LAYERS.tail.includes('topShape'), 'réglages dans la couche Queue (mode expert)');
}
