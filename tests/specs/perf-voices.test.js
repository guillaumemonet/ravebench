// Voix moins coûteuses (Firefox), même son : la dérive lente des sonneurs se pose par marches sur la hauteur au lieu d'un
// signal branché sur chaque oscillateur ; le grain de l'anche passe par la ligne à retard de la note (effet Doppler) ;
// la guitare lead garde une saturation par note mais partage l'égaliseur et le baffle.
const SR = 48000;
function pitchOf(d, from, len, f0) {
  const P = SR / f0;
  const ac = l => { let s = 0, a = 0, b = 0; for (let i = from; i < from + len; i++) { s += d[i] * d[i + l]; a += d[i] * d[i]; b += d[i + l] * d[i + l]; } return s / Math.sqrt(a * b + 1e-12); };
  let best = -2, bl = 0;
  for (let l = Math.floor(P * 0.9); l <= Math.ceil(P * 1.1); l++) { const v = ac(l); if (v > best) { best = v; bl = l; } }
  const a = ac(bl - 1), b = ac(bl), c = ac(bl + 1);
  return SR / (bl + 0.5 * (a - c) / (a - 2 * b + c));
}

export default async function (t, A) {
  async function render(id, notes, dur, spy) {
    const ctx = new OfflineAudioContext(2, Math.ceil(dur * SR), SR);
    const e = new A.Engine(ctx);
    const out = ctx.createGain();
    out.connect(ctx.destination);
    const made = [];
    if (spy) { const mk = ctx.createBufferSource.bind(ctx); ctx.createBufferSource = () => { const s = mk(); made.push(s); return s; }; }
    notes.forEach((n, i) => {
      e.noteOn(n.note, 0.8, n.at, `k${i}`, { ...A.presetPatch(id), seed: 21 + i, hold: n.len }, out);
      e.noteOff(n.note, false, n.at + n.len, `k${i}`);
    });
    await new Promise(r => setTimeout(r, 30));   // réponse de la réverbe (posée juste après la création du moteur), comme l'export
    const buf = await ctx.startRendering();
    return { data: buf.getChannelData(0), e, made };
  }

  // Chœur d'hommes : plus aucune source de bruit branchée sur la hauteur des oscillateurs (dérive en marches), une seule
  // source pour le grain de l'anche (sur la ligne à retard).
  const choir = await render('male_choir', [{ note: 50, at: 0.05, len: 1.5 }], 2, true);
  const onWobble = choir.made.filter(s => s.buffer === choir.e.wobbleBuf).length, onInt = choir.made.filter(s => s.buffer === choir.e.wobbleInt).length;
  t.ok(onWobble === 0 && onInt === 1, 'chœur : dérive sans signal sur les oscillateurs, grain de l’anche par la ligne à retard', { onWobble, onInt });

  // Justesse : la dérive et le grain bougent autour de la note sans l'écarter (cornemuse, bourdon, chœur, cor de guerre).
  const errs = {};
  for (const [id, note] of [['cornemuse', 69], ['bourdon', 57], ['male_choir', 62], ['war_horn', 50]]) {
    const p = A.presetPatch(id);
    const f = 440 * 2 ** ((note + (p.cfg.octave ?? 0) - 69) / 12);
    const { data } = await render(id, [{ note, at: 0.05, len: 3 }], 3.2);
    errs[id] = +(1200 * Math.log2(pitchOf(data, Math.round(1.5 * SR), 16000, f) / f)).toFixed(1);
  }
  t.ok(Object.values(errs).every(c => Math.abs(c) < 15), 'justes malgré la dérive et le grain (centièmes)', errs);

  // Une note longue (bourdon de 40 s) : la dérive est posée sur toute sa durée (pas de saut, pas de valeur non valide).
  const long = await render('bourdon', [{ note: 50, at: 0.05, len: 40 }], 41);
  t.ok(long.data.every(Number.isFinite) && Math.abs(long.data[Math.round(39 * SR)]) + Math.abs(long.data[Math.round(39 * SR) + 100]) > 0, 'bourdon tenu 40 s : son valide jusqu’au bout');

  // Déterminisme : deux rendus identiques (graines des blocs).
  const a = await render('cornemuse', [{ note: 62, at: 0.05, len: 1 }, { note: 65, at: 0.6, len: 1 }], 1.8), b = await render('cornemuse', [{ note: 62, at: 0.05, len: 1 }, { note: 65, at: 0.6, len: 1 }], 1.8);
  t.ok(a.data.every((x, i) => x === b.data[i]), 'deux rendus identiques');

  // Guitare lead : des notes rapides, chacune avec sa saturation, partagent l'égaliseur et le baffle.
  const lead = await render('guitar_lead', Array.from({ length: 16 }, (_, i) => ({ note: 62 + (i % 4), at: 0.05 + i * 0.1, len: 0.09 })), 2);
  t.ok(lead.data.every(Number.isFinite) && lead.data.some(x => Math.abs(x) > 0.01), 'lead rapide : son valide');
}
