// Espaces de travail Production et Live : barre filtrée par mode, « Autres fenêtres », disposition mémorisée par mode
// (fenêtres ouvertes, place), le son continue au changement, mode et dispositions enregistrés.
export default async function (t, A) {
  const { state, wm } = A;
  const btn = id => t.$(`#plugins button[data-plugin="${id}"]`);
  const mode = m => t.$(`#mode-switch button[data-mode="${m}"]`);
  A.setMode('prod');
  for (const id of Object.keys(state.windows)) wm.toggle(id, false);
  A.renderPluginBar();

  t.ok(mode('prod').classList.contains('active') && !mode('live').classList.contains('active'), 'mode Production actif');
  t.ok(!btn('roll').hidden && !btn('slicer').hidden && btn('decks').hidden && btn('launcher').hidden, 'Production : piano roll et découpeur, pas de platines ni de lanceur');

  // Disposition de Production : piano roll et mixeur ouverts, mixeur déplacé.
  wm.toggle('roll', true);
  wm.toggle('mix', true);
  state.windows.mix.x = 111;
  wm.apply('mix');

  // Le son continue : la TR-909 joue pendant le changement.
  A.drum.start();
  mode('live').click();
  t.eq(state.workspace.mode, 'live', 'passage en Live');
  t.ok(!btn('decks').hidden && !btn('launcher').hidden && btn('slicer').hidden, 'Live : platines et lanceur, pas de découpeur');
  t.ok(!wm.isOpen('roll') && wm.isOpen('mix'), 'première fois en Live : le mixeur reste ouvert, le piano roll se ferme');
  t.ok(A.drum.running, 'le son continue au changement de mode');
  const rgb = c => c.match(/\d+/g).slice(0, 3).map(Number);
  const light = c => rgb(c).reduce((a, b) => a + b, 0) > 600;
  const liveBg = getComputedStyle(document.body).backgroundColor;
  t.ok(document.body.dataset.mode === 'live' && !light(liveBg) && rgb(liveBg)[2] > rgb(liveBg)[0] + 8, 'Live : thème sombre bleu nuit');
  A.drum.stop();

  // Disposition de Live : lanceur ouvert, mixeur ailleurs.
  wm.toggle('launcher', true);
  state.windows.mix.x = 222;
  btn('launcher').click();
  btn('launcher').click();
  t.ok(wm.isOpen('launcher'), 'lanceur ouvert en Live');

  // « Autres fenêtres » : celles de Production apparaissent ; une fenêtre ouverte garde son bouton.
  t.$('#plugins-more').click();
  t.ok(!btn('slicer').hidden, 'Autres fenêtres : le découpeur apparaît');
  btn('slicer').click();
  t.$('#plugins-more').click();
  t.ok(!btn('slicer').hidden && wm.isOpen('slicer'), 'fenêtre de l’autre mode ouverte : son bouton reste');
  wm.toggle('slicer', false);
  t.ok(btn('slicer').hidden, 'fermée : son bouton se cache');

  // Retour en Production : sa disposition revient ; en Live de nouveau, la sienne.
  mode('prod').click();
  const prodBg = getComputedStyle(document.body).backgroundColor;
  t.ok(!light(prodBg) && prodBg !== liveBg, 'Production : thème sombre, différent du Live');
  t.ok(wm.isOpen('roll') && wm.isOpen('mix') && !wm.isOpen('launcher'), 'Production : ses fenêtres reviennent');
  t.eq(state.windows.mix.x, 111, 'Production : le mixeur à sa place');
  mode('live').click();
  t.ok(wm.isOpen('launcher') && !wm.isOpen('roll'), 'Live : ses fenêtres reviennent');
  t.eq(state.windows.mix.x, 222, 'Live : le mixeur à sa place');

  // Enregistré : le mode et la disposition de l'autre mode.
  const saved = JSON.parse(JSON.stringify(A.stateSnapshot()));
  t.ok(saved.workspace.mode === 'live' && saved.workspace.layouts.prod.mix.x === 111, 'mode et disposition de Production enregistrés');
  t.eq(A.mergeWorkspace(null), { mode: 'prod', layouts: { prod: null, live: null } }, 'ancienne sauvegarde : mode Production');

  A.setMode('prod');
  for (const id of Object.keys(state.windows)) wm.toggle(id, false);
}
