// Blocs 303 de la timeline : motif de 1 à 64 pas, « Vers la timeline », rouvert dans la 303 (double-clic) et modifié,
// copie indépendante, rendu de l'export (réglages automatisés, même rendu deux fois), lecture en direct sur la voie
// TB-303, bloc de notes -> bloc 303 (grille, glissés, accents, notes perdues) et retour, fichier MIDI aller-retour,
// coupe d'un bloc, enregistrement en motif, anciens projets inchangés.
export default async function (t, A) {
  const S = A.state, TL = A.timeline;
  const sr = A.engine.ctx.sampleRate, bd = () => 60 / S.bpm, at = b => Math.round(b * bd() * sr);
  const rms = (d, a, b) => { let e = 0; for (let i = a; i < b; i++) e += d[i] * d[i]; return Math.sqrt(e / Math.max(1, b - a)); };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // Motifs égaux à l'oreille : mêmes pas joués, mêmes hauteurs (do aigu = do à l'octave +), accents et glissés.
  const heard = list => list.map(s => (s.gate ? [A.stepNote(s), s.acc, s.slide] : 0));
  const sameHeard = (a, b) => same(heard(a), heard(b));
  for (const tk of S.tl.tracks) { tk.clips = []; tk.inserts = []; tk.fx = []; tk.auto = {}; tk.bus = null; tk.mute = false; tk.solo = false; tk.arm = false; tk.midi = null; }
  S.tl.tracks[0].arm = true;
  S.tl.playhead = 0;

  // Aller-retour notes <-> motif (24 pas : glissés, accents, octaves, même note glissée deux fois).
  const st = (note, o = {}) => ({ note, gate: true, acc: false, slide: false, oct: 0, ...o });
  const rest = () => ({ note: 0, gate: false, acc: false, slide: false, oct: 0 });
  const steps = Array.from({ length: 24 }, rest);
  Object.assign(steps, { 0: st(0, { acc: true }), 2: st(3, { slide: true }), 3: st(3, { slide: true }), 4: st(7), 6: st(0, { oct: 1, acc: true }), 9: st(10, { oct: -1 }), 15: st(12, { slide: true }), 16: st(5), 23: st(2, { slide: true }) });
  const { seq, pat } = A.acidSeq(steps);
  t.eq(pat, 6, '24 pas = 6 temps');
  t.ok(sameHeard(A.seqToSteps(seq, pat).steps, steps), 'notes du motif -> le même motif');
  const midi = A.readMidi(A.writeMidi([{ name: 'x', channel: 0, program: 38, notes: seq }], 120, []));
  t.ok(sameHeard(A.seqToSteps(midi.tracks[0].notes, pat).steps, steps), 'fichier MIDI aller-retour : le même motif (même note glissée comprise)');
  const imp = A.seqToSteps([{ t: 0, len: 0.2, note: 41, vel: 0.7 }, { t: 0.02, len: 0.1, note: 44, vel: 0.95 }, { t: 0.5, len: 0.6, note: 80, vel: 0.7 }, { t: 0.75, len: 0.1, note: 48, vel: 0.7 }, { t: 9, len: 0.1, note: 48, vel: 0.7 }], 2);
  t.eq([imp.steps.length, imp.lost, imp.moved], [8, 2, 1], 'import : 8 pas, deux notes perdues (même pas, au-delà), une ramenée d’octave');
  t.ok(imp.steps[0].gate && imp.steps[0].note === 3 && imp.steps[0].acc, 'même pas : la plus forte gardée, accentuée', imp.steps[0]);
  t.ok(imp.steps[2].slide && imp.steps[2].oct === 1 && !imp.steps[3].slide, 'note qui déborde = glissé ; trop aiguë ramenée à l’octave +', imp.steps.slice(2, 4));

  // Fenêtre : longueur du motif, grille, « Vers la timeline ».
  A.wm.toggle('acid', true);
  A.closeAcidBlock();
  S.acid.pattern = 0;
  S.acid.patterns[0] = steps.map(s => ({ ...s }));
  A.renderAcid();
  t.eq(t.$$('#acid-grid .acid-cell').length, 17 * 24, 'grille de 24 pas');
  const len = t.$('#acid-len');
  len.value = 20; len.dispatchEvent(new Event('change'));
  t.eq(S.acid.patterns[0].length, 20, 'longueur ramenée à 20 pas');
  len.value = 24; len.dispatchEvent(new Event('change'));
  t.ok(same(S.acid.patterns[0].slice(0, 20), steps.slice(0, 20)) && !S.acid.patterns[0][23].gate, 'remise à 24 pas : des silences ajoutés');
  S.acid.patterns[0] = steps.map(s => ({ ...s }));
  A.renderAcid();
  t.$('#acid-to-tl').click();
  const clip = S.tl.tracks[0].clips.find(c => c.acid);
  t.ok(clip, 'bloc 303 posé sur la piste armée');
  t.eq([clip.start, clip.len, clip.acid.steps.length], [0, 18, 24], '4 mesures arrondies à un nombre entier de motifs (3 × 6 temps)');
  t.ok(same(clip.acid.params, S.acid.params) && clip.acid.params !== S.acid.params, 'son de la 303 copié dans le bloc');

  // Export : le bloc sonne, deux fois pareil ; la coupure automatisée change le son ; une piste vide reste muette.
  const [a1] = await A.renderSong(0);
  const [a2] = await A.renderSong(0);
  t.ok(rms(a1, 0, at(6)) > 0.01, 'le bloc sonne dans l’export', rms(a1, 0, at(6)));
  const gap = a1.reduce((m, x, i) => Math.max(m, Math.abs(x - a2[i])), 0);
  t.ok(gap === 0, 'deux rendus identiques', gap);
  t.ok(rms(a1, at(6), at(12)) > 0.01, 'le motif se répète sur la longueur du bloc');
  S.tl.tracks[0].auto = { 'a.cutoff': [{ b: 0, v: 0.05 }] };
  t.ok(same(A.cleanTrack(JSON.parse(JSON.stringify(S.tl.tracks[0]))).auto, S.tl.tracks[0].auto), 'ligne d’automation de la 303 enregistrée');
  const [dark] = await A.renderSong(0);
  const diff = rms(dark.map((x, i) => x - a1[i]), 0, at(6));
  t.ok(diff > rms(a1, 0, at(6)) * 0.2, 'coupure automatisée : le son change', diff);
  S.tl.tracks[0].auto = {};

  // Lecture en direct : sur la voie TB-303.
  const level = t.meter(A.sidechain.acid);
  TL.play(0);
  let peak = 0;
  for (let k = 0; k < 40; k++) { peak = Math.max(peak, level()); await t.wait(25); }
  TL.stop(true);
  t.ok(peak > 0.02, 'lecture : le bloc joue sur la voie TB-303', peak);

  // Rouvert dans la 303 (double-clic) : les changements vont dans le bloc, pas dans les motifs de la 303.
  let copy = A.cloneBlock(clip);
  S.tl.tracks[1].clips.push(copy);
  const before = JSON.stringify(S.acid.patterns[0]);
  A.tlTap(0, clip); A.tlTap(0, clip);
  t.eq(A.acidEdit, clip.id, 'double-clic : le bloc s’ouvre dans la 303');
  t.ok(!t.$('#acid-block').hidden, 'bandeau du bloc en cours');
  t.$$('#acid-grid .acid-cell')[(13 - 1 - 5) * 24 + 1].click();   // ré (5) au pas 2
  t.ok(clip.acid.steps[1].gate && clip.acid.steps[1].note === 5, 'case posée dans le bloc');
  t.ok(clip.seq.some(n => Math.abs(n.t - 0.25) < 1e-6 && n.note === 41 + 5), 'notes du bloc mises à jour');
  t.eq(JSON.stringify(S.acid.patterns[0]), before, 'motifs de la 303 intacts');
  t.ok(!copy.acid.steps[1].gate, 'la copie du bloc ne change pas');
  const sound = JSON.stringify(S.acid.params);
  A.turnKnob(1, { value: 0.123 }, 'acid');
  t.ok(Object.values(clip.acid.params).includes(0.123) && JSON.stringify(S.acid.params) === sound, 'potentiomètre de l’APC : réglage du bloc, pas de la 303');
  t.ok(!t.$('#acid-cancel').hidden && t.$('#acid-to-tl').hidden, '« Annuler » à la place de « Vers la timeline »');
  t.$('#acid-ok').click();
  t.ok(A.acidEdit === null && clip.acid.steps[1].gate, 'valider : retour aux motifs, le bloc garde les modifications');

  // Annuler : le bloc redevient tel qu'il était à l'ouverture, sans étape dans l'historique.
  const kept = JSON.stringify(clip.acid), past = A.tlHistory.past.length;
  A.openAcidBlock(clip);
  t.$$('#acid-grid .acid-cell')[(13 - 1 - 7) * 24 + 2].click();
  A.turnKnob(1, { value: 0.456 }, 'acid');
  t.ok(JSON.stringify(clip.acid) !== kept, 'bloc modifié');
  t.$('#acid-cancel').click();
  t.ok(A.acidEdit === null && JSON.stringify(clip.acid) === kept, 'annuler : le bloc comme à l’ouverture');
  t.eq(A.tlHistory.past.length, past, 'annuler : rien dans l’historique');

  // Valider : toute la modification (case et potentiomètre) = une seule étape pour « Annuler ».
  A.tlUndo();
  const undone = S.tl.tracks[0].clips.find(c => c.id === clip.id);
  t.ok(!undone.acid.steps[1].gate && !Object.values(undone.acid.params).includes(0.123), 'une étape : la case et le potentiomètre défaits ensemble');
  A.tlRedo();
  copy = S.tl.tracks[1].clips.find(c => c.id === copy.id);

  // Ouvrir un autre bloc valide le premier.
  A.openAcidBlock(S.tl.tracks[0].clips.find(c => c.id === clip.id));
  A.openAcidBlock(copy);
  t.eq(A.acidEdit, copy.id, 'un autre bloc ouvert : il remplace le premier');
  A.closeAcidBlock();

  // Coupe : la seconde moitié reprend le motif au pas de la coupe.
  const second = A.splitClip(1, copy, 1);
  t.ok(same(second.acid.steps[0], copy.acid.steps[4]) && second.acid.steps.length === 24, 'coupe au temps 1 : la suite part du 5e pas');

  // Bloc de notes -> bloc 303 -> bloc de notes : les mêmes notes ; un motif illisible redevient un bloc de notes.
  const plain = { id: 'plain', type: 'note', start: 0, len: 4, pat: 1, seq: [{ t: 0, len: 0.3, note: 41, vel: 0.9 }, { t: 0.5, len: 0.1, note: 48, vel: 0.6 }], name: 'n', color: 1, cat: 'lead' };
  S.tl.tracks[2].clips.push(plain);
  A.notesToAcid(plain);
  t.ok(plain.acid && plain.acid.steps.length === 4 && plain.acid.steps[0].slide && plain.acid.steps[0].acc && plain.acid.steps[2].note === 7, 'bloc de notes -> bloc 303', plain.acid?.steps);
  const notes1 = JSON.stringify(plain.seq);
  A.acidToNotes(plain);
  t.ok(!plain.acid && JSON.stringify(plain.seq) === notes1, 'bloc 303 -> bloc de notes : les mêmes notes');
  A.notesToAcid(plain);
  t.ok(same(plain.acid.steps, A.seqToSteps(JSON.parse(notes1), 1).steps), 'et retour : le même motif');
  const bad = A.cleanTrack({ clips: [{ id: 'b', type: 'note', start: 0, len: 4, seq: [], acid: { steps: [] } }, { id: 'o', type: 'note', start: 0, len: 4, seq: [{ t: 0, len: 1, note: 60, vel: 1 }], pat: 4 }] });
  t.ok(!('acid' in bad.clips[0]) && !('acid' in bad.clips[1]), 'motif illisible ou ancien bloc : un bloc de notes, comme avant');

  // Enregistrement en motif : les pas joués deviennent des blocs 303 (pas d'audio).
  for (const tk of S.tl.tracks) { tk.clips = []; tk.arm = false; }
  S.tl.tracks[3].arm = true;
  S.tl.tracks[3].src = 'acid';
  S.acid.recMode = 'audio';
  t.$('#acid-recmode').click();
  t.eq(S.acid.recMode, 'motif', 'bouton : enregistrement en motif');
  S.acid.link = false;
  t.$('#tl-rec').click();
  await t.until(() => A.acid.playing, 3000, 50);
  await t.wait(1500);
  t.$('#tl-rec').click();
  await t.until(() => S.tl.tracks[3].clips.length, 3000, 50);
  const recd = S.tl.tracks[3].clips;
  t.ok(recd.length >= 1 && recd.every(c => c.acid && !c.sampleId), 'prise en motif : des blocs 303, pas d’audio', recd.map(c => [c.start, c.len]));
  t.ok(same(recd[0].acid.steps.length, S.acid.patterns[0].length), 'le motif joué, en entier');
  S.acid.recMode = 'audio';
  S.acid.link = true;
}
