// Sons gardés au démarrage (issue 1) : le ménage des enregistrements n'efface ni ceux du lanceur, ni celui du découpeur,
// ni ceux d'une sauvegarde mise de côté ; le fichier projet emporte les sons du lanceur ; une sauvegarde mise de côté
// peut être reprise (la courante prend sa place), exportée avec ses sons ou supprimée.
export default async function (t, A) {
  const S = A.state, store = A.store;
  window.confirm = () => true;
  const wav = { name: 'Test', data: new ArrayBuffer(8) };
  const ids = ['rec:kept-launcher', 'rec:kept-slicer', 'rec:kept-aside', 'rec:kept-orphan', 'rec:kept-tune'];
  for (const id of ids) await store.saveSample(id, wav);
  const slot0 = S.launcher.slots[0][0], slicer0 = S.slicer.sampleId;
  S.launcher.slots[0][0] = { id: 'ln-test', len: 4, sampleId: 'rec:kept-launcher', name: 'Test', tune: { src: 'rec:kept-tune' } };
  S.slicer.sampleId = 'rec:kept-slicer';
  const key = 'broken:2026-01-02T03:04:05.000Z';
  const aside = { tl: { tracks: [{ clips: [{ sampleId: 'rec:kept-aside' }] }] }, banks: [] };
  await store.saveKey(key, aside);

  // Fichier projet : les sons du lanceur (et du bloc d'origine d'un clip passé à l'autotune) et du découpeur.
  const pid = A.projectSampleIds();
  for (const id of ['rec:kept-launcher', 'rec:kept-tune', 'rec:kept-slicer']) t.ok(pid.includes(id), `fichier projet : ${id}`);
  t.eq(A.sampleIdsOf(aside), ['rec:kept-aside'], 'sons d’une sauvegarde mise de côté');
  t.eq(A.sampleIdsOf(null), [], 'état vide : aucun son');

  // Ménage du démarrage.
  await A.cleanRecordings();
  await t.wait(150);
  for (const id of ['rec:kept-launcher', 'rec:kept-tune', 'rec:kept-slicer', 'rec:kept-aside']) t.ok(await store.loadSample(id), `gardé : ${id}`);
  t.ok(!(await store.loadSample('rec:kept-orphan')), 'un enregistrement qui ne sert nulle part est effacé');

  // Écran de démarrage : la sauvegarde mise de côté est signalée, avec ses trois boutons.
  const listed = await store.listAside();
  t.eq(listed[0]?.key, key, 'sauvegarde mise de côté listée');
  await A.showAside();
  t.eq(t.$$('#start-aside button').length, 3, 'reprendre, exporter, supprimer');
  t.$('#start-aside').remove();

  // Reprendre : elle devient la sauvegarde courante, la courante est mise de côté à sa place ; puis retour.
  A.save();
  await A.saveNow?.();
  await t.wait(600);
  const main0 = JSON.stringify(await store.loadState());
  await store.restoreAside(key);
  t.eq(JSON.stringify(await store.loadState()), JSON.stringify(aside), 'reprise : elle est la sauvegarde courante');
  const after = await store.listAside();
  t.ok(!after.some(a => a.key === key), 'elle n’est plus mise de côté');
  t.eq(after.length, listed.length, 'la courante a pris sa place');
  t.eq(JSON.stringify(after[0].state), main0, 'la courante est gardée telle quelle');
  await store.restoreAside(after[0].key);
  t.eq(JSON.stringify(await store.loadState()), main0, 'retour à la sauvegarde d’origine');
  for (const a of await store.listAside()) if (a.state?.tl?.tracks?.[0]?.clips?.[0]?.sampleId === 'rec:kept-aside') await store.deleteAside(a.key);
  t.ok(!(await store.listAside()).some(a => a.key === key || a.state?.banks?.length === 0), 'supprimée');

  S.launcher.slots[0][0] = slot0;
  S.slicer.sampleId = slicer0;
  A.save();
  for (const id of ids) await store.deleteSample(id);
}
