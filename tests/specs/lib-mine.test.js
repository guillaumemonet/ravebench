// Un seul arbre : vos sons (kick du designer, son importé, prise, motif) sont rangés avec les autres, marqués d'une ★ ;
// le filtre « ★ À moi » les montre seuls ; « Renommer et ranger… » change leur nom et leur place, gardés avec vos sons.
export default async function (t, A) {
  const S = A.state;
  const { showLibrary } = await import('/js/app/library-ui.js');
  const click = kind => document.querySelector(`#lib-kind [data-kind="${kind}"]`).click();
  const families = () => [...document.querySelectorAll('#lib-cats .lib-cat')].map(b => b.childNodes[1].textContent);
  const rows = () => [...document.querySelectorAll('#lib-list .lib-item')];

  // Plus de familles à part.
  click('all');
  t.ok(!families().includes('My Sounds') && !families().includes('Recordings'), 'plus de familles « My Sounds » ni « Recordings »');

  // Un kick du designer : avec les kicks, marqué ★.
  await A.kickToLibrary();
  const kick = S.userSounds.at(-1);
  const row = () => rows().find(r => r.dataset.id === kick.sampleId);
  t.ok(row(), 'kick envoyé : la bibliothèque montre Drums › Kicks, avec lui');
  t.ok(document.querySelector('#lib-cats .lib-cat.active')?.textContent.startsWith('Drums') && document.querySelector('#lib-types .lib-type.active')?.textContent.startsWith('Kicks'), 'famille Drums, type Kicks choisis');
  t.ok(row()?.querySelector('.lib-star')?.textContent === '★' && row().classList.contains('mine'), 'marqué ★');
  const factory = rows().find(r => r.dataset.id.startsWith('lib:'));
  t.ok(factory && !factory.querySelector('.lib-star'), 'les sons d\'usine n\'ont pas d\'étoile');

  // Un son importé sans catégorie : rangé d'après son nom ; un ancien son sans place : d'après sa catégorie.
  S.userSounds.push({ sampleId: 'user:t-snare', name: 'My snare 2', cat: 'mine' }, { sampleId: 'user:t-bass', name: 'Vieux son', cat: 'bass' });
  const items = A.libraryItems({ manifest: A.libManifest, kit: A.kit, banks: S.banks, tl: S.tl, userSounds: S.userSounds });
  const at = id => { const i = items.find(x => x.sampleId === id); return i && `${i.family} › ${i.type}`; };
  t.eq(at('user:t-bass'), 'Bass › Synth Bass', 'ancien son de basse : Bass › Synth Bass');
  t.ok(items.filter(i => i.mine).every(i => i.family !== 'My Sounds' && i.family !== 'Recordings'), 'aucun de vos sons dans une famille à part');

  // Filtre ★ À moi : seulement vos sons ; familles vides cachées.
  click('mine');
  t.ok(rows().length > 0 && rows().every(r => r.classList.contains('mine')), '★ À moi : seulement vos sons');
  t.ok(!families().includes('Guitars'), '★ À moi : les familles sans vos sons sont cachées');
  showLibrary('sounds', 'Guitars');
  t.ok(rows().length > 0 && document.querySelector('#lib-cats .lib-cat.active'), '★ À moi : une famille vide choisie passe à une famille qui a vos sons');
  click('all');

  // Renommer et ranger : nouveau nom, nouvelle place, gardés.
  const item = A.libraryItems({ manifest: A.libManifest, kit: A.kit, banks: S.banks, tl: S.tl, userSounds: S.userSounds }).find(i => i.sampleId === kick.sampleId);
  A.renameSound(item, 100, 100);
  const dlg = document.querySelector('.motif-dlg');
  t.ok(dlg && dlg.querySelector('.motif-family').value === 'Drums' && dlg.querySelector('.motif-type').value === 'Kicks', 'Renommer et ranger : la boîte montre sa place');
  dlg.querySelector('.motif-name').value = 'Kick du soir';
  const fam = dlg.querySelector('.motif-family');
  fam.value = 'FX';
  fam.dispatchEvent(new Event('change'));
  dlg.querySelector('.motif-type').value = 'Impacts';
  dlg.querySelector('.motif-ok').click();
  t.ok(kick.name === 'Kick du soir' && kick.family === 'FX' && kick.type === 'Impacts', 'nom et place gardés avec le son');
  showLibrary('sounds', 'FX', '', 'Impacts');
  t.ok(row()?.textContent.includes('Kick du soir'), 'il est maintenant dans FX › Impacts');
  t.ok(A.mySnapshot().sounds.some(s => s.sampleId === kick.sampleId && s.type === 'Impacts'), 'gardé avec vos éléments');

  // Une prise de la timeline, sans catégorie : FX › Takes, ★.
  const tr = S.tl.tracks.findIndex(x => !x.clips.length);
  S.tl.tracks[tr].clips.push({ id: 'c-take', start: 0, len: 4, sampleId: 'rec:t-take', name: 'Prise', cat: 'rec', bpm: 0, loop: false });
  const take = A.libraryItems({ manifest: A.libManifest, kit: A.kit, banks: S.banks, tl: S.tl, userSounds: S.userSounds }).find(i => i.sampleId === 'rec:t-take');
  t.ok(take?.mine && take.family === 'FX' && take.type === 'Takes', 'une prise : FX › Takes, ★');
  S.tl.tracks[tr].clips = [];
  S.userSounds = S.userSounds.filter(s => !s.sampleId.startsWith('user:t-'));
}
