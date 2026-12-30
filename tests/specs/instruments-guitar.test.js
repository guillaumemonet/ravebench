// Guitares jouables : la hauteur mesurée est celle de la note, la tenue ne se coupe pas, deux rendus sont identiques,
// un power chord passe dans une seule saturation, deux prises (graines) diffèrent, et un bloc rend pareil en direct et
// dans l'export.
const SR = 48000;

// Fréquence fondamentale par autocorrélation normalisée, cherchée près de `f0` (± 8 %), affinée par parabole.
function pitchOf(d, from, len, f0) {
  const P = SR / f0;
  const ac = l => { let s = 0, a = 0, b = 0; for (let i = from; i < from + len; i++) { s += d[i] * d[i + l]; a += d[i] * d[i]; b += d[i + l] * d[i + l]; } return s / Math.sqrt(a * b + 1e-12); };
  let best = -2, bl = 0;
  for (let l = Math.floor(P * 0.92); l <= Math.ceil(P * 1.08); l++) { const v = ac(l); if (v > best) { best = v; bl = l; } }
  const a = ac(bl - 1), b = ac(bl), c = ac(bl + 1);
  return SR / (bl + 0.5 * (a - c) / (a - 2 * b + c));
}
const rms = (d, t0, t1) => { let s = 0; const a = Math.round(t0 * SR), b = Math.round(t1 * SR); for (let i = a; i < b; i++) s += d[i] * d[i]; return Math.sqrt(s / (b - a)); };
const cents = (f, note) => 1200 * Math.log2(f / (440 * 2 ** ((note - 69) / 12)));

export default async function (t, A) {
  // Rendu hors ligne de notes d'un preset : [{ note, at, len, vel, seed, from }] -> canal gauche.
  async function render(id, notes, dur) {
    const ctx = new OfflineAudioContext(2, Math.ceil(dur * SR), SR);
    const e = new A.Engine(ctx);
    const out = ctx.createGain();
    out.connect(ctx.destination);
    notes.forEach((n, i) => {
      const patch = { ...A.presetPatch(id), seed: n.seed ?? 11 + i };
      e.noteOn(n.note, n.vel ?? 0.85, n.at, `k${i}`, patch, out, n.from);
      e.noteOff(n.note, false, n.at + n.len, `k${i}`);
    });
    const buf = await ctx.startRendering();
    return { data: buf.getChannelData(0), engine: e, out };
  }

  t.ok(['guitar_lead', 'guitar_rhythm', 'guitar_mute'].every(id => A.presetById(id).id === id && A.presetById(id).family === 'guitars'), 'trois presets dans la famille Guitares');
  t.ok(A.FAMILIES.includes('guitars'), 'famille affichée');

  // Hauteur : sur toute l'étendue conseillée de chaque preset.
  const ranges = { guitar_lead: [50, 62, 74, 86], guitar_rhythm: [38, 45, 50, 62], guitar_mute: [38, 45, 50, 62] };
  for (const [id, notes] of Object.entries(ranges)) {
    const errs = [];
    for (const note of notes) {
      const { data } = await render(id, [{ note, at: 0.02, len: 0.6 }], 0.8);
      errs.push(+cents(pitchOf(data, Math.round(0.08 * SR), 3000, 440 * 2 ** ((note - 69) / 12)), note).toFixed(1));
    }
    t.ok(errs.every(c => Math.abs(c) < 12), `${id} : la hauteur mesurée est celle de la note (centièmes)`, errs);
  }

  // Tenue : une note de lead de 7 s (plus longue que la corde calculée, qui boucle) sonne encore à la fin ; un accord tenu aussi.
  {
    const { data } = await render('guitar_lead', [{ note: 62, at: 0.02, len: 7 }], 7.4);
    const a = rms(data, 0.2, 0.5), z = rms(data, 6.5, 6.9);
    t.ok(z > a * 0.3, 'lead : une note tenue 7 s ne se coupe pas', { début: a.toFixed(3), fin: z.toFixed(3) });
    t.ok(rms(data, 7.25, 7.4) < z * 0.2, 'lead : la note s’arrête au relâchement');
    const r = await render('guitar_rhythm', [38, 45, 50].map(note => ({ note, at: 0.02, len: 5 })), 5.3);
    t.ok(rms(r.data, 4.5, 4.9) > rms(r.data, 0.2, 0.5) * 0.15, 'accord : la tenue de 5 s ne se coupe pas');
    t.ok(rms(r.data, 5.15, 5.3) < rms(r.data, 4.5, 4.9) * 0.2, 'accord : fin de note nette');
  }

  // Jeu étouffé : sec, net en doubles croches à 165 BPM.
  {
    const s16 = 60 / 165 / 4;
    const { data } = await render('guitar_mute', Array.from({ length: 8 }, (_, i) => ({ note: 38, at: 0.02 + i * s16, len: s16 * 0.9 })), 1);
    const on = [], off = [];
    for (let i = 0; i < 8; i++) { const t0 = 0.02 + i * s16; on.push(rms(data, t0 + 0.002, t0 + 0.02)); off.push(rms(data, t0 + s16 - 0.012, t0 + s16 - 0.001)); }
    t.ok(on.every((v, i) => v > off[i] * 1.5), 'étouffé : chaque double croche attaque nettement au-dessus de la fin de la précédente', { on: on.map(v => v.toFixed(3)), off: off.map(v => v.toFixed(3)) });
  }

  // Déterminisme : même graine = mêmes échantillons ; autre graine = autre prise.
  {
    const notes = [{ note: 50, at: 0.02, len: 0.5, seed: 5 }, { note: 57, at: 0.02, len: 0.5, seed: 6 }];
    const a = await render('guitar_rhythm', notes, 0.7), b = await render('guitar_rhythm', notes, 0.7);
    let diff = 0;
    for (let i = 0; i < a.data.length; i++) diff = Math.max(diff, Math.abs(a.data[i] - b.data[i]));
    t.eq(diff, 0, 'deux rendus de la même graine sont identiques');
    const c = await render('guitar_rhythm', notes.map(n => ({ ...n, seed: n.seed + 100 })), 0.7);
    let d2 = 0;
    for (let i = 0; i < a.data.length; i++) d2 = Math.max(d2, Math.abs(a.data[i] - c.data[i]));
    t.ok(d2 > 0.01, 'une autre graine donne une autre prise (double prise gauche / droite)', d2);
  }

  // Un power chord : une seule saturation pour ses trois notes ; le lead : un ampli par note.
  {
    const r = await render('guitar_rhythm', [38, 45, 50].map(note => ({ note, at: 0.02, len: 0.3 })), 0.4);
    t.eq(r.engine.ampBuses.get(r.out)?.size, 1, 'power chord : tonique, quinte et octave dans le même ampli');
    const l = await render('guitar_lead', [62, 65].map(note => ({ note, at: 0.02, len: 0.3 })), 0.4);
    // Lead : la saturation est propre à chaque note (les tierces restent propres) ; l'égaliseur et le baffle, linéaires,
    // sont partagés (même son, bien moins de calcul).
    const keys = [...(l.engine.ampBuses?.get(l.out)?.keys() ?? [])];
    t.ok(keys.length === 1 && keys[0].startsWith('tail'), 'lead : une saturation par note, égaliseur et baffle partagés', keys);
  }

  // Notes liées du lead : la seconde part de la hauteur de la première et glisse vers la sienne.
  {
    const { data } = await render('guitar_lead', [{ note: 69, at: 0.02, len: 0.6, from: 64 }], 0.7);
    const early = cents(pitchOf(data, Math.round(0.022 * SR), 400, 440 * 2 ** (-5 / 12) * 1.05), 69);
    const late = cents(pitchOf(data, Math.round(0.3 * SR), 2000, 440), 69);
    t.ok(early < -150 && Math.abs(late) < 12, 'glissé : départ plus bas, arrivée juste', { départ: early.toFixed(0), arrivée: late.toFixed(1) });
  }

  // Timeline : un riff sur deux pistes (gauche / droite) ; deux exports identiques, chaque piste a sa propre prise.
  {
    const S = A.state;
    for (const tk of S.tl.tracks) tk.clips = [];
    const riff = id => ({ id, type: 'note', preset: 'guitar_mute', cat: 'lead', color: 1, start: 0, len: 2, loop: false, name: 'Riff',
      seq: Array.from({ length: 8 }, (_, i) => ({ t: i * 0.25, len: 0.22, note: i % 4 === 3 ? 41 : 38, vel: 0.9 })), pat: 2 });
    S.tl.tracks[0].clips.push(riff('g-left'));
    S.tl.tracks[1].clips.push(riff('g-right'));
    S.tl.tracks[0].pan = -1; S.tl.tracks[1].pan = 1;
    A.timeline.updateTrack?.(0); A.timeline.updateTrack?.(1);
    const [l1, r1] = await A.renderSong();
    const [l2] = await A.renderSong();
    let diff = 0, peak = 0;
    for (let i = 0; i < l1.length; i++) { diff = Math.max(diff, Math.abs(l1[i] - l2[i])); peak = Math.max(peak, Math.abs(l1[i])); }
    t.ok(peak > 0.01, 'le riff sonne dans l’export', peak);
    t.eq(diff, 0, 'deux exports du même projet sont identiques');
    let lr = 0;
    for (let i = 0; i < l1.length; i++) lr = Math.max(lr, Math.abs(l1[i] - r1[i]));
    t.ok(lr > 0.01, 'les deux pistes du même riff diffèrent (double prise)', lr);
    const [s0] = await A.renderSong(0);
    const [s0b] = await A.renderSong(0);
    let ds = 0;
    for (let i = 0; i < s0.length; i++) ds = Math.max(ds, Math.abs(s0[i] - s0b[i]));
    t.eq(ds, 0, 'export par piste : identique d’un rendu à l’autre');
    for (const tk of S.tl.tracks) { tk.clips = []; tk.pan = 0; }
  }
}
