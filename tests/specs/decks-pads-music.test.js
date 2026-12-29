// Platines à l'écran : les 4 pads de chaque deck et leurs modes (hot cue, boucle, sampler, effets), l'aide du mode ;
// bibliothèque de musiques au milieu : dossier ouvert (sous-dossiers), recherche, molette (pas à pas), chargement sur
// un deck (morceau entier : pas de boucle), glisser sur un deck, et la molette BROWSE du contrôleur DJ sur cette liste.
const find = (A, name) => { for (const b of A.libManifest.banks) for (const p of b.pads) if (p && p.name === name && p.bpm) return p; };
const item = p => ({ sampleId: `lib:${p.file}`, name: p.name, loop: true, bpm: p.bpm, cat: p.cat });

export default async function (t, A) {
  const S = A.state, D = A.decks, E = A.engine;
  A.wm.toggle('decks', true);
  await t.wait(100);
  await A.loadDeck('A', item(find(A, 'Mainstream beat')));
  A.setBpm(190);
  const dA = D.decks.A, sA = S.decks.A;
  const deckA = t.$('.deck[data-deck="A"]');
  const pad = i => deckA.querySelector(`.deck-pads [data-pad="${i}"]`);
  const press = (el, on) => el.dispatchEvent(new PointerEvent(on ? 'pointerdown' : 'pointerup', { button: 0, pointerId: 7, bubbles: true }));
  const mode = m => deckA.querySelector(`.deck-modes [data-mode="${m}"]`).click();

  t.eq(deckA.querySelectorAll('.deck-modes button').length, 4, '4 modes de pads');
  t.eq(deckA.querySelectorAll('.deck-pads button').length, 4, '4 pads par deck');
  t.eq(sA.padMode, 'hot', 'mode de départ : hot cue');
  t.ok(/Hot cue/.test(deckA.querySelector('.deck-mode-help').textContent), 'l\'aide explique le mode', deckA.querySelector('.deck-mode-help').textContent);

  // Hot cue : un pad vide mémorise l'endroit.
  press(pad(1), true); press(pad(1), false);
  t.ok(sA.hot[1] !== null && pad(1).classList.contains('lit'), 'hot cue 2 posé, pad allumé');
  pad(1).dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  t.eq(sA.hot[1], null, 'clic droit : hot cue effacé');

  // Boucle : pad 2 = 2 mesures (8 temps).
  mode('loop');
  t.eq(sA.padMode, 'loop', 'mode boucle choisi à l\'écran');
  t.ok(/2/.test(pad(1).textContent), 'les pads affichent les mesures', pad(1).textContent);
  dA.play(E.ctx.currentTime);
  press(pad(1), true); press(pad(1), false);
  t.eq(dA.beatLoop, 8, 'pad 2 : boucle de 2 mesures');
  press(pad(1), true); press(pad(1), false);
  t.eq(dA.beatLoop, 0, 'nouvel appui : sortie de boucle');

  // Effets tenus : pad 1 coupe les basses tant qu'il est tenu ; changer de mode remet tout.
  mode('fx');
  press(pad(0), true);
  t.eq(sA.low, 0, 'effet 1 tenu : basses coupées');
  press(pad(0), false);
  t.near(sA.low, 0.5, 0.01, 'relâché : basses remises');
  press(pad(2), true);
  t.ok(sA.filter < 0.3, 'effet 3 tenu : passe-bas');
  mode('hot');
  t.near(sA.filter, 0.5, 0.01, 'changement de mode : l\'effet tenu est rendu');

  // Sampler : pads 1-4 du deck A, 5-8 du deck B, dans la banque du sampler (choisie sous les pads).
  const played = [], playPad = E.playPad;
  E.playPad = (key, ...rest) => { played.push(key); return playPad.call(E, key, ...rest); };
  mode('sampler');
  t.ok(!deckA.querySelector('.deck-sbank').hidden, 'mode sampler : choix de la banque visible');
  const sel = deckA.querySelector('.deck-sbank select');
  sel.value = '3'; sel.dispatchEvent(new Event('change'));
  t.eq(S.decks.samplerBank, 3, 'banque 4 choisie');
  press(pad(2), true);
  await t.until(() => played.includes(3 * 40 + 2), 5000);
  t.eq(played.at(-1), 3 * 40 + 2, 'pad 3 du deck A : pad 3 de la banque 4');
  press(pad(2), false);
  E.playPad = playPad;
  mode('hot');
  dA.pause();

  // Bibliothèque de musiques : un dossier (avec un sous-dossier) ouvert comme sous Firefox.
  const sr = 44100;
  const wav = (sec, f) => { const n = Math.round(sec * sr), c = new Float32Array(n); for (let i = 0; i < n; i++) c[i] = 0.3 * Math.sin(2 * Math.PI * f * i / sr); return A.encodeWav([c, c], sr); };
  const file = (rel, sec, f) => { const x = new File([wav(sec, f)], rel.split('/').pop(), { type: 'audio/wav' }); Object.defineProperty(x, 'webkitRelativePath', { value: rel }); return x; };
  A.fromInput([file('Set/House/Alpha.wav', 12, 220), file('Set/Beta.wav', 10, 330), file('Set/notes.txt', 1, 100), file('Set/House/Gamma.wav', 9, 440)]);
  await t.until(() => t.$$('#music-list .music-row').length === 3, 3000);
  t.eq(t.$$('#music-list .music-row').length, 3, '3 morceaux (le fichier texte est ignoré)');
  t.eq(t.$('#music-folder').textContent, 'Set', 'nom du dossier affiché');
  t.ok(t.$('#music-list .music-row[data-path="House/Alpha.wav"] .music-dir').textContent === 'House', 'sous-dossier affiché');
  t.ok(A.musicReady(), 'morceaux prêts');

  // Molette : pas à pas dans la liste, puis chargement sur le deck B.
  t.eq(A.musicStep(1).path, 'Beta.wav', 'premier cran : premier morceau');
  t.eq(A.musicStep(1).path, 'House/Alpha.wav', 'cran suivant');
  t.$('#music-load-B').click();
  await t.until(() => S.decks.B.sampleId === 'music:House/Alpha.wav' && D.decks.B.buffer, 5000);
  t.eq(S.decks.B.name, 'Alpha', 'morceau chargé sur le deck B');
  t.eq(S.decks.B.loop, false, 'un morceau entier ne boucle pas');
  t.near(D.decks.B.duration, 12, 0.05, 'durée du morceau');
  await t.until(() => t.$('#music-list .music-row[data-deck="B"]'), 2000);
  t.ok(t.$('#music-list .music-row[data-deck="B"]')?.dataset.path === 'House/Alpha.wav', 'la liste montre le morceau sur le deck B');

  // Recherche, puis glisser un morceau sur le deck A.
  const q = t.$('#music-search');
  q.value = 'gam'; q.dispatchEvent(new Event('input'));
  t.eq(t.$$('#music-list .music-row').length, 1, 'recherche : 1 morceau');
  const dt = new DataTransfer();
  dt.setData('application/x-ravebench-music', 'House/Gamma.wav');
  deckA.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  await t.until(() => S.decks.A.sampleId === 'music:House/Gamma.wav' && D.decks.A.buffer, 5000);
  t.eq(S.decks.A.name, 'Gamma', 'morceau glissé sur le deck A');
  q.value = ''; q.dispatchEvent(new Event('input'));

  // Contrôleur DJ : BROWSE parcourt cette liste, LOAD B charge.
  const dev = 'Party Mix MIDI', hub = A.midiHub;
  hub.inputs = [{ name: dev }];
  hub.outputs = [{ name: dev, send: () => {} }];
  hub.emit('connection', { inputs: [dev], outputs: [dev] });
  await t.wait(100);
  const send = (...bytes) => hub.onMessage(dev, new Uint8Array(bytes));
  send(0xbf, 0x00, 0x01);
  t.eq(A.musicSelected, 'House/Gamma.wav', 'BROWSE : la molette parcourt la bibliothèque de musiques');
  send(0x9f, 0x03, 0x7f);
  await t.until(() => S.decks.B.sampleId === 'music:House/Gamma.wav' && D.decks.B.buffer, 5000);
  t.eq(S.decks.B.sampleId, 'music:House/Gamma.wav', 'LOAD B : le morceau choisi');
  t.ok(!A.bufferCache.has('music:House/Alpha.wav'), 'un morceau qui n\'est plus sur un deck est libéré de la mémoire');
  hub.inputs = []; hub.outputs = [];
  hub.emit('connection', { inputs: [], outputs: [] });
}
