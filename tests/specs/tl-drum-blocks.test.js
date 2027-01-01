// Blocs TR de la timeline (TR-909, TR-808) : « Vers la timeline », rendu de l'export (même rendu deux fois, le kit du
// bloc, la grosse caisse qui pompe le sidechain), lecture en direct sur la voie de la machine, bloc rouvert dans sa
// fenêtre (double-clic) et modifié, copie indépendante, bloc de notes -> bloc TR (carte General MIDI) et retour,
// fichier MIDI aller-retour, coupe, enregistrement en motif, anciens projets inchangés.
export default async function (t, A) {
  const S = A.state, TL = A.timeline;
  const sr = A.engine.ctx.sampleRate, bd = () => 60 / S.bpm, at = b => Math.round(b * bd() * sr);
  const rms = (d, a, b) => { let e = 0; for (let i = a; i < b; i++) e += d[i] * d[i]; return Math.sqrt(e / Math.max(1, b - a)); };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const tk of S.tl.tracks) { tk.clips = []; tk.inserts = []; tk.fx = []; tk.auto = {}; tk.bus = null; tk.mute = false; tk.solo = false; tk.arm = false; tk.midi = null; }
  S.tl.tracks[0].arm = true;
  S.tl.playhead = 0;

  // Carte General MIDI : motif -> notes -> motif.
  const pat = A.TR_DEF.emptyPattern();
  pat.bd = [2, 0, 0, 0, 1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0];
  pat.oh = [0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0];
  pat.hc[4] = 1; pat.hc[12] = 2;
  const d0 = A.cleanDrumBlock({ machine: 'tr', pattern: pat, params: S.tr.params, globals: S.tr.globals, mutes: {} });
  const { seq } = A.drumSeq(d0);
  t.ok(seq.some(n => n.note === 36 && n.t === 0 && n.vel === 1) && seq.some(n => n.note === 46) && seq.some(n => n.note === 39), 'notes General MIDI : grosse caisse 36, charley ouvert 46, clap 39');
  t.ok(same(A.seqToDrum('tr', seq).pattern, pat), 'notes du motif -> le même motif');
  const midi = A.readMidi(A.writeMidi([{ name: 'x', channel: 9, notes: seq }], 120, []));
  t.ok(same(A.seqToDrum('tr', midi.tracks[0].notes).pattern, pat), 'fichier MIDI aller-retour : le même motif');
  const imp = A.seqToDrum('tr8', [{ t: 0, len: 0.1, note: 35, vel: 0.9 }, { t: 0.5, len: 0.1, note: 44, vel: 0.5 }, { t: 1, len: 0.1, note: 60, vel: 1 }, { t: 9, len: 0.1, note: 36, vel: 1 }]);
  t.ok(imp.pattern.bd[0] === 2 && imp.pattern.ch[2] === 1 && imp.lost === 2 && imp.moved === 2, 'import 808 : 35 -> BD accentuée, 44 -> CH, deux notes perdues', imp);

  // Fenêtre 909 : « Vers la timeline ».
  A.wm.toggle('tr', true);
  A.closeDrumBlock('tr');
  S.tr.pattern = 7;
  S.tr.patterns[7] = structuredClone(pat);
  A.renderTr();
  t.$('#tr-to-tl').click();
  const clip = S.tl.tracks[0].clips.find(c => c.drum);
  t.ok(clip && clip.drum.machine === 'tr' && clip.len === 16 && clip.start === 0, 'bloc TR-909 de 4 mesures posé sur la piste armée');
  t.ok(same(clip.drum.pattern, pat) && clip.drum.params !== S.tr.params && same(clip.drum.params, S.tr.params), 'motif et kit copiés dans le bloc');

  // Export : le bloc sonne, deux fois pareil ; un autre kit change le son.
  const [a1] = await A.renderSong(0);
  const [a2] = await A.renderSong(0);
  t.ok(rms(a1, 0, at(4)) > 0.01, 'le bloc sonne dans l’export', rms(a1, 0, at(4)));
  const gap = a1.reduce((m, x, i) => Math.max(m, Math.abs(x - a2[i])), 0);
  t.ok(gap === 0, 'deux rendus identiques (bruit tiré du bloc)', gap);
  t.ok(rms(a1, at(12), at(16)) > 0.01, 'le motif se répète sur la longueur du bloc');
  const keep = structuredClone(clip.drum.params);
  clip.drum.params.bd.drive = 1; clip.drum.params.bd.shape = 1;
  const [b1] = await A.renderSong(0);
  t.ok(rms(b1.map((x, i) => x - a1[i]), 0, at(4)) > rms(a1, 0, at(4)) * 0.1, 'kit du bloc : la grosse caisse saturée change le son');
  clip.drum.params = keep;

  // Lecture en direct : sur la voie TR-909 ; la grosse caisse pompe le sidechain.
  const kicks = [];
  const ok = TL.onKick; TL.onKick = (time, ti) => { kicks.push(ti); ok(time, ti); };
  const level = t.meter(A.mixer.input('tr'));
  TL.play(0);
  let peak = 0;
  for (let k = 0; k < 40; k++) { peak = Math.max(peak, level()); await t.wait(25); }
  TL.stop(true);
  TL.onKick = ok;
  t.ok(peak > 0.02, 'lecture : le bloc joue sur la voie TR-909', peak);
  t.ok(kicks.includes(0), 'sa grosse caisse pompe le sidechain');

  // Rouvert dans la 909 (double-clic) : les changements vont dans le bloc.
  const copy = A.cloneBlock(clip);
  S.tl.tracks[1].clips.push(copy);
  const before = JSON.stringify(S.tr.patterns[7]);
  A.tlTap(0, clip); A.tlTap(0, clip);
  t.eq(A.drumEdit.tr, clip.id, 'double-clic : le bloc s’ouvre dans la TR-909');
  t.ok(!t.$('#tr-block').hidden && t.$('#tr-patterns').hidden, 'bandeau du bloc, motifs cachés');
  const sd = A.TR_INSTR.findIndex(i => i.id === 'sd');
  A.drumCells.tr[sd][6].click();
  t.eq(clip.drum.pattern.sd[6], 1, 'case posée dans le bloc');
  t.ok(clip.seq.some(n => n.note === 38 && Math.abs(n.t - 1.5) < 1e-6), 'notes du bloc mises à jour');
  t.eq(JSON.stringify(S.tr.patterns[7]), before, 'motifs de la machine intacts');
  t.eq(copy.drum.pattern.sd[6], 0, 'la copie du bloc ne change pas');
  t.ok(!t.$('#tr-cancel').hidden && t.$('#tr-to-tl').hidden, '« Annuler » à la place de « Vers la timeline »');
  t.$('#tr-ok').click();
  t.ok(A.drumEdit.tr === null && clip.drum.pattern.sd[6] === 1, 'valider : retour aux motifs, le bloc garde la case');
  const kept = JSON.stringify(clip.drum);
  A.openDrumBlock(clip);
  A.drumCells.tr[sd][10].click();
  t.$('#tr-cancel').click();
  t.ok(A.drumEdit.tr === null && JSON.stringify(clip.drum) === kept, 'annuler : le bloc comme à l’ouverture');

  // Coupe au temps 1 : la suite part du 5e pas.
  const second = A.splitClip(1, copy, 1);
  t.ok(second.drum.pattern.bd[0] === copy.drum.pattern.bd[4] && second.drum.pattern.oh[2] === 1, 'coupe : chaque ligne reprend au pas de la coupe');

  // Bloc de notes -> bloc TR-808 -> bloc de notes.
  const plain = { id: 'plain', type: 'note', start: 0, len: 4, pat: 4, seq: [{ t: 0, len: 0.1, note: 36, vel: 1 }, { t: 1, len: 0.1, note: 38, vel: 0.7 }, { t: 1.5, len: 0.1, note: 42, vel: 0.7 }], name: 'n', color: 1, cat: 'drums' };
  S.tl.tracks[2].clips.push(plain);
  A.notesToDrum(plain, 'tr8');
  t.ok(plain.drum?.machine === 'tr8' && plain.drum.pattern.bd[0] === 2 && plain.drum.pattern.sd[4] === 1 && plain.drum.pattern.ch[6] === 1, 'bloc de notes -> bloc TR-808', plain.drum?.pattern);
  const notes1 = JSON.stringify(plain.seq);
  A.drumToNotes(plain);
  t.ok(!plain.drum && JSON.stringify(plain.seq) === notes1, 'bloc TR -> bloc de notes : les mêmes notes');
  const bad = A.cleanTrack({ clips: [{ id: 'b', type: 'note', start: 0, len: 4, seq: [], drum: { machine: 'x' } }] });
  t.ok(!('drum' in bad.clips[0]), 'bloc TR illisible : un bloc de notes');

  // Enregistrement en motif (808).
  for (const tk of S.tl.tracks) { tk.clips = []; tk.arm = false; }
  S.tl.tracks[3].arm = true;
  S.tl.tracks[3].src = 'tr8';
  S.tr8.recMode = 'audio';
  A.wm.toggle('tr8', true);
  t.$('#tr8-recmode').click();
  t.eq(S.tr8.recMode, 'motif', 'bouton : enregistrement en motif');
  t.$('#tl-rec').click();
  await t.until(() => A.drum808.running, 3000, 50);
  await t.wait(1500);
  t.$('#tl-rec').click();
  await t.until(() => S.tl.tracks[3].clips.length, 3000, 50);
  const recd = S.tl.tracks[3].clips;
  t.ok(recd.length >= 1 && recd.every(c => c.drum?.machine === 'tr8' && !c.sampleId), 'prise en motif : des blocs TR-808, pas d’audio', recd.map(c => [c.start, c.len]));
  S.tr8.recMode = 'audio';
}
