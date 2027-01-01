// Motifs dans la bibliothèque : un motif de la TR-909, de la TB-303, du séquenceur ou un bloc de notes s'enregistre
// (bouton « Dans la bibliothèque » et sa boîte), se range dans l'arbre (famille › type) avec le filtre Motifs, s'écoute
// au clic, se pose sur une piste (copie indépendante) ou dans une case du lanceur, retrouve ses pads, se renomme, se
// retire ; gardé avec vos éléments (d'un projet à l'autre) ; un motif abîmé est refusé.
export default async function (t, A) {
  const S = A.state;
  S.userMotifs.length = 0;
  A.wm.toggle('tr', true);

  // TR-909 : le bouton ouvre la boîte, déjà remplie (Drums › Beats) ; Enregistrer range le motif.
  t.$('#tr-to-lib').click();
  const dlg = document.querySelector('.motif-dlg');
  t.ok(dlg, 'TR-909 : la boîte « Ranger dans la bibliothèque » s\'ouvre');
  t.eq(dlg.querySelector('.motif-family').value, 'Drums', 'famille proposée : Drums');
  t.eq(dlg.querySelector('.motif-type').value, 'Beats', 'type proposé : Beats');
  dlg.querySelector('.motif-name').value = 'Mon beat';
  dlg.querySelector('.motif-ok').click();
  t.eq(S.userMotifs.length, 1, 'motif enregistré');
  const beat = S.userMotifs[0];
  t.ok(beat.kind === 'drum' && beat.name === 'Mon beat' && beat.clip.drum.machine === 'tr', 'motif de TR-909, avec son nom');
  t.ok(beat.clip.drum.kit !== undefined && beat.clip.drum.params, 'il garde le son de la machine (kit et réglages)');
  t.ok(!document.querySelector('.motif-dlg'), 'la boîte se ferme');

  // Dans la bibliothèque : filtre Motifs, rangé dans Drums › Beats.
  t.$('#lib-kind [data-kind="motif"]').click();
  A.showLibrary('sounds', 'Drums');
  const row = () => t.$(`#lib-list .lib-item[data-id="motif:${beat.id}"]`);
  t.ok(row() && row().classList.contains('motif'), 'filtre Motifs : le motif est dans la liste, reconnaissable');
  t.ok([...document.querySelectorAll('#lib-list .lib-item')].every(r => r.classList.contains('motif')), 'filtre Motifs : rien que des motifs');
  t.$('#lib-kind [data-kind="loop"]').click();
  t.ok(!row(), 'filtre Boucles : pas de motif');
  t.$('#lib-kind [data-kind="all"]').click();
  t.ok(row(), 'Tout : le motif y est');

  // Écoute au clic : joué par son instrument, un second clic l'arrête.
  await A.previewMotif(beat.id);
  t.ok(A.motifPlaying(beat.id), 'écoute du motif');
  await t.wait(200);
  await A.previewMotif(beat.id);
  t.ok(!A.motifPlaying(beat.id), 'second clic : arrêt');

  // Posé sur une piste : une copie indépendante, même motif et même kit.
  const tr = S.tl.tracks.findIndex(x => !x.clips.length);
  const clip = await A.placeMotif(beat.id, tr, 8);
  t.ok(clip && S.tl.tracks[tr].clips.includes(clip) && clip.start === 8, 'posé sur la piste, au temps demandé');
  t.eq(JSON.stringify(clip.drum.pattern), JSON.stringify(beat.clip.drum.pattern), 'même motif');
  clip.drum.pattern.bd[1] = clip.drum.pattern.bd[1] ? 0 : 1;
  t.ok(clip.drum.pattern.bd[1] !== beat.clip.drum.pattern.bd[1], 'le bloc posé est une copie : le motif de la bibliothèque ne change pas');

  // TB-303 et bloc de notes (le menu d'un bloc, sans boîte ici).
  const acid = A.addMotif(A.acidMotifClip(), { name: 'Ligne acid' });
  t.ok(acid?.kind === 'acid' && acid.family === 'Leads' && acid.type === 'Acid' && acid.clip.acid.sound !== undefined, 'TB-303 : rangé dans Leads › Acid, avec son son');
  const notes = { id: 'n1', type: 'note', start: 0, len: 8, pat: 8, seq: [{ t: 0, len: 1, note: 60, vel: 0.8 }, { t: 2, len: 1, note: 63, vel: 0.8 }], preset: S.preset, name: 'Mélodie', cat: 'lead' };
  const mel = A.addMotif(notes);
  t.ok(mel?.kind === 'notes' && mel.family === 'Leads' && mel.type === 'Melodies' && mel.clip.preset === S.preset && mel.bars === 2, 'notes : Leads › Melodies, avec leur instrument, 2 mesures');
  t.ok(!A.addMotif({ type: 'note', len: 4, seq: [] }), 'un bloc vide ne s\'enregistre pas');

  // Séquenceur : il joue des pads ; dans un autre projet, il les retrouve (ou les remet sur un pad libre).
  const sampleId = S.banks[0].find(p => p?.sampleId)?.sampleId;
  const src = S.banks[0].findIndex(p => p?.sampleId === sampleId);
  const seqClip = { type: 'note', len: 4, name: 'Grille', cat: 'drums', seqp: { pattern: { len: 16, rows: [{ bank: 0, pad: src, steps: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], mute: false }] }, globals: { accent: 0.5, shuffle: 0 } } };
  const grid = A.addMotif(seqClip);
  t.ok(grid?.kind === 'seq' && grid.pads.length === 1 && grid.pads[0].snap.sampleId === sampleId && !('buffer' in grid.pads[0].snap), 'séquenceur : le son de son pad est noté (sans le son lui-même)');
  const saved = S.banks[0][src];
  S.banks[0][src] = null;   // dans un autre projet, ce pad est vide
  for (let b = 0; b < S.banks.length; b++) S.banks[b] = S.banks[b].map(p => (p?.sampleId === sampleId ? null : p));
  const tr2 = S.tl.tracks.findIndex(x => !x.clips.length);
  const placed = await A.placeMotif(grid.id, tr2, 0);
  const ref = placed.seqp.pattern.rows[0];
  t.eq(S.banks[ref.bank][ref.pad]?.sampleId, sampleId, 'posé ailleurs : le son est remis sur un pad, et le motif le joue');
  t.ok(S.banks[ref.bank][ref.pad].buffer, 'le son de ce pad est chargé');
  S.banks[0][src] = saved;

  // Case du lanceur.
  await A.motifToSlot(acid.id, 0, 1);
  t.ok(S.launcher.slots[0][1]?.acid, 'dans une case du lanceur');

  // Renommer et ranger, retirer.
  A.renameMotif(mel.id, 100, 100);
  const d2 = document.querySelector('.motif-dlg');
  d2.querySelector('.motif-name').value = 'Thème';
  const fam = d2.querySelector('.motif-family');
  fam.value = 'Keys';
  fam.dispatchEvent(new Event('change'));
  d2.querySelector('.motif-ok').click();
  t.ok(mel.name === 'Thème' && mel.family === 'Keys' && A.libManifest.catalog.tree.Keys.includes(mel.type), 'renommé et rangé ailleurs');
  A.removeOwnMotif(A.motifItems().find(i => i.motifId === grid.id));
  t.ok(!S.userMotifs.some(m => m.id === grid.id), 'retiré de la bibliothèque');

  // Gardés avec vos éléments ; un motif abîmé est refusé ; les sons de leurs pads sont gardés.
  t.ok(A.mySnapshot().motifs.length === S.userMotifs.length, 'les motifs sont gardés avec vos éléments (hors projet)');
  const copy = JSON.parse(JSON.stringify(S.userMotifs));
  S.userMotifs.length = 0;
  A.mergeMine({ motifs: [...copy, { id: 'u:m-x', clip: { type: 'audio', len: 4 } }, { id: 'pas-a-moi', clip: notes }, null] });
  t.eq(S.userMotifs.length, copy.length, 'ouverture : les motifs reviennent, les abîmés sont refusés');
  t.ok(A.sampleIdsOf({ userMotifs: [grid] }).includes(sampleId), 'les sons cités par un motif sont gardés');
  t.eq(A.cleanMotifs(undefined).length, 0, 'ancien projet sans motifs : liste vide');
}
