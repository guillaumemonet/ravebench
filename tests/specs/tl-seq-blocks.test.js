// Blocs séquenceur de la timeline : « Poser sur la timeline » donne un bloc unique, joué par les pads (export : il sonne,
// deux fois pareil), rouvert dans la fenêtre (double-clic) et modifié, copie indépendante, coupe, changé en blocs de pads,
// anciens projets inchangés.
export default async function (t, A) {
  const S = A.state;
  const sr = A.engine.ctx.sampleRate, bd = () => 60 / S.bpm, at = b => Math.round(b * bd() * sr);
  const rms = (d, a, b) => { let e = 0; for (let i = a; i < b; i++) e += d[i] * d[i]; return Math.sqrt(e / Math.max(1, b - a)); };
  for (const tk of S.tl.tracks) { tk.clips = []; tk.inserts = []; tk.fx = []; tk.auto = {}; tk.bus = null; tk.mute = false; tk.solo = false; tk.arm = false; tk.midi = null; }
  S.tl.tracks[0].arm = true;
  S.tl.playhead = 0;
  A.wm.toggle('seq', true);
  A.closeSeqBlock();
  S.seq.pattern = 0;
  S.seq.times = 2;
  await A.loadSeqPads();
  const pat = JSON.parse(JSON.stringify(S.seq.patterns[0]));
  A.renderSeq();
  t.$('#seq-to-tl').click();
  const clips = S.tl.tracks.flatMap(tr => tr.clips);
  const clip = clips[0];
  t.ok(clips.length === 1 && clip.seqp && clip.len === pat.len * 0.25 * 2, 'un seul bloc séquenceur, répété ×2', clips.map(c => [c.type, c.len]));
  t.ok(JSON.stringify(clip.seqp.pattern) === JSON.stringify(pat) && clip.seq.length > 0, 'motif copié, notes tirées du motif');

  const [a1] = await A.renderSong(0);
  const [a2] = await A.renderSong(0);
  t.ok(rms(a1, 0, at(4)) > 0.005, 'le bloc sonne dans l’export', rms(a1, 0, at(4)));
  t.ok(a1.every((x, i) => x === a2[i]), 'deux rendus identiques');

  // Double-clic : modifié dans la fenêtre, les motifs du séquenceur restent.
  const copy = A.cloneBlock(clip);
  S.tl.tracks[1].clips.push(copy);
  const before = JSON.stringify(S.seq.patterns[0]);
  A.tlTap(0, clip); A.tlTap(0, clip);
  t.ok(A.seqEdit === clip.id && !t.$('#seq-block').hidden, 'double-clic : le bloc s’ouvre dans le séquenceur');
  const cell = t.$$('#seq-grid .tr-cell').find(c => c.dataset.r === '1' && c.dataset.s === '1');
  const was = clip.seqp.pattern.rows[1].steps[1];
  cell.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  window.dispatchEvent(new PointerEvent('pointerup'));
  t.eq(clip.seqp.pattern.rows[1].steps[1], (was + 1) % 3, 'case changée dans le bloc');
  t.eq(JSON.stringify(S.seq.patterns[0]), before, 'motifs du séquenceur intacts');
  t.eq(copy.seqp.pattern.rows[1].steps[1], was, 'la copie ne change pas');
  t.ok(clip.seq.length !== copy.seq.length || JSON.stringify(clip.seq) !== JSON.stringify(copy.seq), 'notes du bloc mises à jour');
  t.ok(!t.$('#seq-cancel').hidden && t.$('#seq-to-tl').hidden, '« Annuler » à la place de « Poser sur la timeline »');
  t.$('#seq-ok').click();
  t.ok(A.seqEdit === null && clip.seqp.pattern.rows[1].steps[1] === (was + 1) % 3, 'valider : retour aux motifs, le bloc garde la case');
  const kept = JSON.stringify(clip.seqp);
  A.openSeqBlock(clip);
  const cell2 = t.$$('#seq-grid .tr-cell').find(c => c.dataset.r === '0' && c.dataset.s === '3');
  cell2.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
  window.dispatchEvent(new PointerEvent('pointerup'));
  t.ok(JSON.stringify(clip.seqp) !== kept, 'bloc modifié');
  t.$('#seq-cancel').click();
  t.ok(A.seqEdit === null && JSON.stringify(clip.seqp) === kept, 'annuler : le bloc comme à l’ouverture');

  // Coupe : la suite part du pas de la coupe.
  const second = A.splitClip(1, copy, 1);
  t.ok(second.seqp.pattern.rows.every((r, i) => r.steps[0] === copy.seqp.pattern.rows[i].steps[4]), 'coupe au temps 1 : la suite part du 5e pas');

  // En blocs de pads : comme avant.
  const n = copy.seqp.pattern.rows.filter(r => !r.mute && r.steps.some(Boolean)).length;
  t.ok(A.seqBlockToPads(1, copy), 'changé en blocs de pads');
  const pads = S.tl.tracks.flatMap(tr => tr.clips).filter(c => c.type === 'pad');
  t.ok(pads.length > n && !S.tl.tracks[1].clips.includes(copy), 'un bloc de pad par coup, le bloc séquenceur retiré', pads.length);
  t.ok(!('seqp' in A.cleanTrack({ clips: [{ id: 'b', type: 'note', start: 0, len: 4, seq: [], seqp: { pattern: 3 } }] }).clips[0]), 'bloc illisible : un bloc de notes');
  S.seq.times = 1;
}
