// Pianos sombres (cordes frappées) : justes du grave à l'aigu, sensibles à la vélocité (niveau et brillance), version
// étouffée plus courte, version sous l'eau plus sourde, pas de limite de polyphonie, deux rendus identiques.
const SR = 48000;
const rms = (d, t0, t1) => { let s = 0; const a = Math.round(t0 * SR), b = Math.round(t1 * SR); for (let i = a; i < b; i++) s += d[i] * d[i]; return Math.sqrt(s / (b - a)); };
const bright = (d, t0, t1) => { let e = 0, de = 0; for (let i = Math.round(t0 * SR) + 1; i < Math.round(t1 * SR); i++) { e += d[i] * d[i]; de += (d[i] - d[i - 1]) ** 2; } return de / e; };
function pitchOf(d, from, len, f0) {
  const P = SR / f0;
  const ac = l => { let s = 0, a = 0, b = 0; for (let i = from; i < from + len; i++) { s += d[i] * d[i + l]; a += d[i] * d[i]; b += d[i + l] * d[i + l]; } return s / Math.sqrt(a * b + 1e-12); };
  let best = -2, bl = 0;
  for (let l = Math.floor(P * 0.9); l <= Math.ceil(P * 1.1); l++) { const v = ac(l); if (v > best) { best = v; bl = l; } }
  const a = ac(bl - 1), b = ac(bl), c = ac(bl + 1);
  return SR / (bl + 0.5 * (a - c) / (a - 2 * b + c));
}

export default async function (t, A) {
  async function render(id, notes, dur) {
    const ctx = new OfflineAudioContext(2, Math.ceil(dur * SR), SR);
    const e = new A.Engine(ctx);
    const out = ctx.createGain();
    out.connect(ctx.destination);
    notes.forEach((n, i) => {
      e.noteOn(n.note, n.vel ?? 0.8, n.at, `k${i}`, { ...A.presetPatch(id), seed: n.seed ?? 7 + i }, out);
      e.noteOff(n.note, false, n.at + n.len, `k${i}`);
    });
    return (await ctx.startRendering()).getChannelData(0);
  }
  const ids = ['dark_piano', 'muted_piano', 'underwater_piano'];
  t.eq(ids.map(id => A.presetById(id).family), ['keys', 'keys', 'keys'], 'trois pianos dans les Claviers');

  const errs = [];
  for (const note of [26, 38, 50, 62, 74]) {
    const d = await render('dark_piano', [{ note, at: 0.02, len: 1.5 }], 1.6);
    const f = 440 * 2 ** ((note - 69) / 12);
    errs.push(+(1200 * Math.log2(pitchOf(d, Math.round(0.3 * SR), 6000, f) / f)).toFixed(1));
  }
  t.ok(errs.every(c => Math.abs(c) < 10), 'piano sombre : juste de ré1 à ré5 (centièmes)', errs);

  const soft = await render('dark_piano', [{ note: 50, at: 0.02, len: 2, vel: 0.3 }], 2.2), hard = await render('dark_piano', [{ note: 50, at: 0.02, len: 2, vel: 1 }], 2.2);
  t.ok(rms(hard, 0.03, 0.3) > rms(soft, 0.03, 0.3) * 1.8, 'plus fort quand on frappe fort', [rms(soft, 0.03, 0.3), rms(hard, 0.03, 0.3)].map(x => x.toFixed(3)));
  t.ok(bright(hard, 0.03, 0.3) > bright(soft, 0.03, 0.3) * 1.3, 'plus brillant quand on frappe fort', [bright(soft, 0.03, 0.3), bright(hard, 0.03, 0.3)].map(x => x.toFixed(4)));
  t.ok(rms(hard, 1.5, 1.9) < rms(hard, 0.05, 0.3) && rms(hard, 1.5, 1.9) > rms(hard, 0.05, 0.3) * 0.05, 'la note décroît comme une corde frappée, sans s’éteindre d’un coup');

  const dark = await render('dark_piano', [{ note: 50, at: 0.02, len: 2 }], 2.2), muted = await render('muted_piano', [{ note: 50, at: 0.02, len: 2 }], 2.2), under = await render('underwater_piano', [{ note: 50, at: 0.02, len: 2 }], 2.2);
  const tail = d => rms(d, 0.8, 1.2) / rms(d, 0.03, 0.2);
  t.ok(tail(muted) < tail(dark) * 0.3, 'étouffé : beaucoup plus court', [tail(dark), tail(muted)].map(x => x.toFixed(3)));
  t.ok(bright(under, 0.05, 0.5) < bright(dark, 0.05, 0.5) * 0.6, 'sous l’eau : plus sourd', [bright(dark, 0.05, 0.5), bright(under, 0.05, 0.5)].map(x => x.toFixed(4)));

  // Pas de limite de polyphonie : 24 notes ensemble, toutes entendues (la 24e ajoute du son).
  const many = Array.from({ length: 24 }, (_, i) => ({ note: 36 + i * 2, at: 0.02, len: 1 }));
  const full = await render('dark_piano', many, 1.1), less = await render('dark_piano', many.slice(0, 23), 1.1);
  let diff = 0; for (let i = 0; i < full.length; i++) diff = Math.max(diff, Math.abs(full[i] - less[i]));
  t.ok(diff > 0.005, '24 notes ensemble : la 24e sonne aussi', diff);

  const r1 = await render('underwater_piano', [{ note: 45, at: 0.02, len: 1 }, { note: 52, at: 0.3, len: 1 }], 1.5), r2 = await render('underwater_piano', [{ note: 45, at: 0.02, len: 1 }, { note: 52, at: 0.3, len: 1 }], 1.5);
  t.ok(r1.every((x, i) => x === r2[i]), 'deux rendus identiques');

  // Fin de note : toutes les cordes d'une note ont la même longueur (avant, la corde désaccordée vers le haut était plus courte
  // et la fin du son valait NaN, ce qui bloquait filtres et réverbe jusqu'à la fin du rendu).
  const bad = [];
  for (const kind of Object.keys(A.STRING_KINDS)) for (let midi = 24; midi <= 90; midi++) for (const vel of A.VEL_LAYERS) for (let variant = 0; variant < A.VARIANTS; variant++) {
    const { data } = A.renderString({ freq: 440 * 2 ** ((midi - 69) / 12), sr: 22050, kind, vel, variant });
    let ok = data.length > 0;
    for (let i = 0; ok && i < data.length; i++) ok = Number.isFinite(data[i]);
    if (!ok) bad.push(`${kind} ${midi} ${vel} ${variant}`);
  }
  t.eq(bad, [], 'toutes les cordes, notes 24 à 90, toutes forces et variantes : échantillons tous finis');
  const held = await render('dark_piano', [{ note: 62, at: 0.02, len: 8 }, { note: 74, at: 0.02, len: 8 }], 8.5);
  t.ok(held.every(Number.isFinite), 'piano sombre tenu 8 s (si 2 et plus) : rendu hors ligne sans NaN');
}
