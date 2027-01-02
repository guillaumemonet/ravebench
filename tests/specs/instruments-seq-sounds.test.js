// Séquenceur par sons : une ligne prend le son et les réglages de son pad et les garde (le pad peut changer ensuite) ;
// une ligne peut venir de la bibliothèque ; les lignes d'avant prennent le son de leur pad à l'ouverture.
export default async function (t, A) {
  const S = A.state;
  const E = A.engine;
  // Un pad avec un son, dans une banque libre.
  const b = S.banks.findIndex(bank => bank.every(p => !p));
  const lib = A.libraryItems({ manifest: A.libManifest, kit: A.kit, banks: S.banks, tl: S.tl, userSounds: S.userSounds }).filter(i => i.sampleId.startsWith('lib:') && !i.loop);
  const [s1, s2] = [lib[0], lib[1]];
  const mkPad = s => A.newPad(s.name, 5, s.sampleId, null, 0);
  S.banks[b][0] = mkPad(s1);
  S.banks[b][0].p.pitch = 0.6;
  S.seq.pattern = 7;
  const pat = A.seqPat();
  pat.rows = [];
  A.addSeqRow(b, 0);
  const row = pat.rows[0];
  t.eq(row.snd?.sampleId, s1.sampleId, 'nouvelle ligne : elle garde le son du pad');
  t.eq(row.snd.p.pitch, 0.6, 'et ses réglages');

  // Le pad change : la ligne garde son son, signalé « ≠ ».
  S.banks[b][0] = mkPad(s2);
  A.renderSeq();
  t.eq(A.seqPad(row).sampleId, s1.sampleId, 'le pad change : la ligne joue toujours son son');
  t.ok(document.querySelector('#seq-grid .seq-name, .seq-grid .seq-name')?.classList.contains('changed'), 'la ligne signale que son pad a changé (≠)');
  // Un coup du séquenceur joue le son de la ligne.
  await A.loadPad(A.seqPad(row));
  const play = E.playPad;
  let played = null;
  E.playPad = (key, pad, opts) => { played = pad.sampleId; return null; };
  A.seqHit(row, E.ctx.currentTime + 0.05, 1);
  E.playPad = play;
  t.eq(played, s1.sampleId, 'un coup joue le son de la ligne, pas celui du pad');

  // Vers la timeline : un bloc audio du son de la ligne (le pad n'a plus ce son).
  row.steps[0] = 1;
  S.tl.playhead = 0;
  const lanes = A.seqToTimeline(1, pat, 0, 64 * 4);
  const made = S.tl.tracks[lanes[0]].clips.at(-1);
  t.ok(made.sampleId === s1.sampleId && made.type !== 'pad', 'vers la timeline : bloc audio du son de la ligne', made.type);
  S.tl.tracks[lanes[0]].clips = [];

  // Choisir à nouveau le pad : la ligne reprend son son et ses réglages.
  A.setSeqRow(0, b, 0);
  t.eq(row.snd.sampleId, s2.sampleId, 'choisir à nouveau le pad : la ligne reprend son nouveau son');
  A.renderSeq();
  t.ok(!document.querySelector('.seq-grid .seq-name')?.classList.contains('changed'), 'plus de ≠');
  const lanes2 = A.seqToTimeline(1, pat, 0, 64 * 4);
  t.eq(S.tl.tracks[lanes2[0]].clips.at(-1).type, 'pad', 'même son que le pad : coup de pad, comme avant');
  S.tl.tracks[lanes2[0]].clips = [];

  // Une ligne venue de la bibliothèque.
  const r2 = A.addSeqRowSound(s1);
  const lr = pat.rows[r2];
  t.ok(lr.bank === -1 && lr.pad === -1 && lr.snd.sampleId === s1.sampleId, 'bibliothèque › Séquenceur : une ligne avec ce son, sans pad');
  t.ok(A.rowKey(lr) >= 50000 && A.rowKey(lr) !== A.rowKey(row), 'elle a sa propre voix');
  lr.steps[4] = 2;
  const kept = A.mergeSeqState(JSON.parse(JSON.stringify(S.seq))).patterns[7].rows;
  t.ok(kept.length === 2 && kept[1].snd?.sampleId === s1.sampleId && kept[1].bank === -1, 'gardée à l\'enregistrement');
  t.eq(A.seqBlockNotes({ pattern: pat, globals: { accent: 0 } }).seq.find(n => n.t === 1)?.note, 77, 'sa note (MIDI) : 76 + son rang');

  // Le son d'une ligne compte pour le projet (gardé au ménage du démarrage, embarqué dans un fichier).
  // (s1 n'est plus sur aucun pad de la banque de test : seule la ligne de la bibliothèque le joue)
  t.ok(A.sampleIdsOf(S).includes(s1.sampleId), 'le son d\'une ligne compte dans les sons du projet');

  // Lignes d'avant (sans son) : le son de leur pad à l'ouverture.
  const old = A.mergeSeqState({ patterns: [{ len: 16, rows: [{ bank: b, pad: 0, steps: [1] }] }] });
  t.ok(!old.patterns[0].rows[0].snd, 'une ancienne ligne n\'a pas de son à elle');
  const saved = S.seq;
  S.seq = old;
  const n = A.freezeSeqRows();
  t.ok(n >= 1 && S.seq.patterns[0].rows[0].snd?.sampleId === s2.sampleId, 'à l\'ouverture : elle prend le son de son pad');
  S.seq = saved;

  // Un son de ligne abîmé est refusé.
  t.eq(A.cleanSnd({ sampleId: 'http://x', p: {} }), null, 'son de ligne en adresse réseau refusé');
  t.eq(A.cleanSnd({ sampleId: 'lib:a.wav', p: { pitch: 'x', gain: 0.5 } })?.p.pitch, undefined, 'réglage non numérique écarté');
  t.eq(A.mergeSeqState({ patterns: [{ len: 16, rows: [{ bank: -1, pad: -1, steps: [] }] }] }).patterns[0].rows.length, 0, 'ligne sans pad ni son refusée');

  pat.rows = [];
  S.banks[b][0] = null;
  S.seq.pattern = 0;
}
