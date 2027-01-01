// Recettes : un son fait par un outil (texture, designer de kick, montée) garde ses réglages. Modifier rouvre l'outil
// avec eux (bandeau « En modification »), Appliquer recalcule le son (partout, ou seulement ici : un nouveau son),
// Annuler rend à l'outil ses réglages d'avant. Les recettes de vos sons sont gardées avec vos éléments.
export default async function (t, A) {
  const S = A.state;

  // Texture posée : sa recette est notée.
  S.texture.seed = 11;
  S.tl.playhead = 0;
  const made = A.generateTextureClip();
  const clip = made.clip, first = clip.sampleId;
  t.eq(A.recipeOf(first)?.tool, 'texture', 'texture : recette notée');
  t.eq(A.recipeOf(first).data.seed, 11, 'avec ses réglages');

  // L'outil a d'autres réglages ; Modifier les remplace par la recette, avec le bandeau.
  S.texture.seed = 99;
  t.ok(A.editRecipe(first, clip.name, clip.id), 'Modifier : l\'outil s\'ouvre');
  t.eq(S.texture.seed, 11, 'l\'outil reprend les réglages du son');
  const band = () => document.querySelector('section[data-win="texture"] .recipe-band');
  t.ok(band() && band().textContent.includes(clip.name), 'bandeau « En modification » dans la fenêtre');

  // Annuler : l'outil retrouve ses réglages d'avant, le son ne change pas.
  S.texture.seed = 12;
  A.cancelRecipe();
  t.ok(S.texture.seed === 99 && clip.sampleId === first && !band(), 'Annuler : réglages d\'avant, son inchangé, plus de bandeau');

  // Appliquer (le son ne sert qu'ici) : un nouveau son, la recette suit ; l'outil retrouve ses réglages.
  A.editRecipe(first, clip.name, clip.id);
  S.texture.seed = 12;
  const res = await A.applyRecipe();
  t.ok(res && clip.sampleId === res.sampleId && res.sampleId !== first, 'Appliquer : le bloc joue le son recalculé');
  t.eq(A.recipeOf(clip.sampleId).data.seed, 12, 'la recette du nouveau son a les nouveaux réglages');
  t.ok(A.bufferCache.get(clip.sampleId)?.length > 0, 'le nouveau son est calculé');
  t.eq(S.texture.seed, 99, 'l\'outil retrouve ses réglages de travail');
  A.tlUndo();
  t.eq(S.tl.tracks[made.track].clips.find(c => c.id === clip.id)?.sampleId, first, 'Ctrl+Z : le bloc retrouve son ancien son');
  S.texture.seed = 99;

  // Kick vers la bibliothèque, posé deux fois : « Seulement ici » puis « Modifier partout ».
  const kicks = S.userSounds.length;
  await A.kickToLibrary();
  const ks = S.userSounds[kicks];
  t.eq(A.recipeOf(ks.sampleId)?.tool, 'kick', 'kick vers la bibliothèque : recette notée');
  const tr = S.tl.tracks.findIndex(x => !x.clips.length);
  const item = { sampleId: ks.sampleId, name: ks.name, cat: 'kick', bpm: 0, loop: false };
  await A.tlPlaceItem(item, tr, 0);
  await A.tlPlaceItem(item, tr, 8);
  const [c1, c2] = S.tl.tracks[tr].clips;
  const tune = S.kick.params.tune;
  A.editRecipe(ks.sampleId, ks.name, c1.id);
  S.kick.params.tune = tune === 0.2 ? 0.3 : 0.2;
  // Il sert à deux endroits : Ravebench demande.
  const asked = A.applyRecipe();
  await t.until(() => document.querySelector('.recipe-scope'), 2000);
  t.ok(document.querySelector('.recipe-scope'), 'il sert à 2 endroits : « Modifier partout / Seulement ici »');
  document.querySelector('.recipe-scope .recipe-here').click();
  const here = await asked;
  t.ok(here.scope === 'here' && c1.sampleId === here.sampleId && c2.sampleId === ks.sampleId, 'Seulement ici : ce bloc seul a le nouveau son');
  t.ok(S.userSounds.some(u => u.sampleId === here.sampleId) && S.userSounds.some(u => u.sampleId === ks.sampleId), 'une variante rejoint vos sons, l\'original reste');
  t.eq(S.kick.params.tune, tune, 'le designer retrouve ses réglages');

  c1.sampleId = ks.sampleId;   // les deux blocs rejouent l'original
  A.editRecipe(ks.sampleId, ks.name, c1.id);
  S.kick.params.tune = 0.5;
  const oldId = ks.sampleId;
  const all = await A.applyRecipe('all');
  t.ok(c1.sampleId === all.sampleId && c2.sampleId === all.sampleId, 'Modifier partout : les deux blocs ont le nouveau son');
  t.ok(ks.sampleId === all.sampleId && !S.userSounds.some(u => u.sampleId === oldId), 'dans vos sons, le son est remplacé (même nom)');
  t.eq(A.recipeOf(all.sampleId).data.params.tune, 0.5, 'sa recette a le nouveau réglage');

  // Montée : chaque élément a sa recette ; un seul élément est recalculé.
  S.tl.playhead = 16 * 4;
  const bu = await A.generateBuildup();
  const parts = S.tl.tracks.flatMap(x => x.clips).filter(c => A.recipeOf(c.sampleId)?.tool === 'buildup');
  t.ok(bu && parts.length >= 2, 'montée : une recette par élément', parts.length);
  const p0 = parts[0], p1 = parts[1], p1id = p1.sampleId, p0old = p0.sampleId;
  A.editRecipe(p0.sampleId, p0.name, p0.id);
  t.ok(document.querySelector('section[data-win="buildup"] .recipe-band'), 'bandeau dans la fenêtre Montée');
  await A.applyRecipe();
  const p0id = p0.sampleId;
  t.ok(p0id !== p0old, 'l\'élément modifié a un nouveau son');
  t.ok(p1.sampleId === p1id && A.recipeOf(p0id)?.data.part !== A.recipeOf(p1id).data.part, 'un seul élément recalculé, les autres ne changent pas');

  // Gardées avec vos éléments (vos sons seulement) ; une recette abîmée est refusée.
  const mine = A.mySnapshot().recipes;
  t.ok(Object.keys(mine).length > 0 && Object.keys(mine).every(id => id.startsWith('user:')), 'recettes de vos sons gardées avec vos éléments');
  const clean = A.cleanRecipes({ 'user:x': { tool: 'kick', data: {} }, 'lib:y': { tool: 'kick', data: {} }, 'user:z': { tool: 'bombe', data: {} }, 'rec:w': { tool: 'texture' } });
  t.eq(Object.keys(clean).join(), 'user:x', 'recettes abîmées refusées');
}
