// Fiche d'un son (clic droit › Informations…) : nature, rangement, origine, « Utilisé dans » (blocs, pads, lanceur,
// motifs) qui mène à l'usage ; un motif se duplique, ses blocs posés le citent ; retirer un son ou un motif qui sert
// demande confirmation, et le fichier d'un son qui sert encore n'est pas effacé.
export default async function (t, A) {
  const S = A.state;
  const okConfirm = window.confirm;
  let asked = '';
  window.confirm = msg => { asked = msg; return true; };

  // Un son d'usine posé sur un pad et sur la timeline.
  const items = A.libraryItems({ manifest: A.libManifest, kit: A.kit, banks: S.banks, tl: S.tl, userSounds: S.userSounds });
  const bank = S.banks.findIndex(b => b.some(p => p?.sampleId?.startsWith('lib:')));
  const pad0 = S.banks[bank].findIndex(p => p?.sampleId?.startsWith('lib:'));
  const item = items.find(i => i.sampleId === S.banks[bank][pad0].sampleId);
  const tr = S.tl.tracks.findIndex(x => !x.clips.length);
  await A.tlPlaceItem(item, tr, 4);
  const uses = A.soundUsage(item);
  t.ok(uses.some(u => u.kind === 'pad' && u.bank === bank && u.pad === pad0), 'usage : le pad');
  t.ok(uses.some(u => u.kind === 'clip' && u.track === tr), 'usage : le bloc de la timeline');
  t.ok(/usine|factory/i.test(A.soundOrigin(item)), 'origine : bibliothèque d\'usine', A.soundOrigin(item));

  // La fiche : champs, liste des usages ; un clic sur le bloc le sélectionne.
  A.openSoundInfo(item, 200, 200);
  const box = document.querySelector('.sound-info');
  t.ok(box && box.textContent.includes(`${item.family} › ${item.type}`), 'fiche : rangement famille › type');
  t.ok(box.querySelector('.info-origin')?.textContent.length > 0, 'fiche : origine');
  const useBtns = [...box.querySelectorAll('.info-use')];
  t.eq(useBtns.length, uses.length, 'fiche : un bouton par usage');
  useBtns.find(b => b.dataset.icon === 'tr').click();
  t.ok(!document.querySelector('.sound-info') && A.tlPicked.size === 1 && [...A.tlPicked][0].sampleId === item.sampleId, 'clic sur un usage : le bloc est sélectionné, la fiche se ferme');

  // Un motif : ses blocs posés le citent ; Dupliquer ; Retirer avec confirmation, les blocs restent.
  const notes = { type: 'note', len: 4, pat: 4, seq: [{ t: 0, len: 1, note: 60, vel: 0.8 }], preset: S.preset, name: 'Thème', cat: 'lead' };
  const m = A.addMotif(notes);
  const tr2 = S.tl.tracks.findIndex(x => !x.clips.length);
  const placed = await A.placeMotif(m.id, tr2, 0);
  t.eq(placed.motif, m.id, 'le bloc posé sait de quel motif il vient');
  const mItem = A.motifItems().find(i => i.motifId === m.id);
  t.eq(A.soundUsage(mItem).length, 1, 'usage du motif : le bloc posé');
  t.ok(/Ravebench/.test(A.soundOrigin(mItem)), 'origine du motif');
  const again = A.addMotif({ ...placed });
  t.ok(again && again.clip.motif === undefined, 'un bloc venu d\'un motif, enregistré à son tour : nouveau motif sans lien');
  const copy = A.duplicateMotif(m.id);
  t.ok(copy && copy.id !== m.id && copy.name.startsWith('Thème') && S.userMotifs.indexOf(copy) === S.userMotifs.indexOf(m) + 1, 'Dupliquer : une copie rangée juste après');
  asked = '';
  t.ok(A.removeOwnMotif(mItem), 'motif retiré');
  t.ok(asked.length > 0 && S.tl.tracks[tr2].clips.includes(placed), 'il servait : confirmation demandée, le bloc reste');

  // Un de vos sons qui sert encore : confirmation, et son fichier n'est pas effacé.
  const sid = `user:${crypto.randomUUID()}`;
  S.userSounds.push({ sampleId: sid, name: 'Mon kick', cat: 'kick', from: 'kick' });
  S.tl.tracks[tr].clips.push({ id: 'k1', start: 40, len: 1, sampleId: sid, name: 'Mon kick' });
  const own = { sampleId: sid, name: 'Mon kick', own: true, family: 'My Sounds', type: 'Kicks', tags: [] };
  t.ok(/designer/i.test(A.soundOrigin(own)), 'origine : designer de kick');
  asked = '';
  t.ok(A.removeOwnSound(own), 'son retiré de la bibliothèque');
  t.ok(asked.includes('1') && !S.userSounds.some(u => u.sampleId === sid), 'il servait : confirmation demandée, retiré de la liste');
  t.ok(A.sampleIdsOf(S).includes(sid), 'son fichier est gardé : le bloc l\'utilise encore');
  window.confirm = okConfirm;
}
