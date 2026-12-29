// Contrôleur DJ reconnu (Numark Party Mix, simulé) : volume, égaliseur, gain -> filtre, crossfader, lecture, cue, sync,
// jog (recherche, nudge, scratch), hot cues (pads), boucles, sampler, effets tenus, BROWSE + LOAD, LED renvoyées ;
// une note du contrôleur ne joue jamais le synthé ; MIDI learn des commandes des platines (autre contrôleur, jog relatif).
const find = (A, name) => { for (const b of A.libManifest.banks) for (const p of b.pads) if (p && p.name === name && p.bpm) return p; };
const item = p => ({ sampleId: `lib:${p.file}`, name: p.name, loop: true, bpm: p.bpm, cat: p.cat });

export default async function (t, A) {
  const S = A.state, D = A.decks, E = A.engine, hub = A.midiHub;
  const dev = 'Party Mix MIDI';
  const sent = [];
  hub.inputs = [{ name: dev }];
  hub.outputs = [{ name: dev, send: m => sent.push([...m]) }];
  hub.emit('connection', { inputs: [dev], outputs: [dev] });
  const send = (...bytes) => hub.onMessage(dev, new Uint8Array(bytes));
  A.wm.toggle('decks', true);
  await t.wait(150);
  t.ok(sent.some(m => m[0] === 0x94 && m[1] === 0x00 && m[2] === 0x7f), 'connexion : LED du mode hot cue allumée');

  const beat = find(A, 'Mainstream beat');
  await A.loadDeck('A', item(beat));
  await A.loadDeck('B', item(beat));
  A.setBpm(190);
  const dA = D.decks.A, sA = S.decks.A;

  // Table de mixage.
  send(0xb0, 0x1c, 0);
  t.near(sA.vol, 0, 0.01, 'fader de volume du deck A');
  send(0xb0, 0x1c, 100);
  send(0xb1, 0x19, 0);
  t.near(S.decks.B.low, 0, 0.01, 'BASS du deck B : basses coupées');
  send(0xb1, 0x19, 64);
  send(0xb0, 0x18, 127);
  t.near(sA.high, 1, 0.01, 'TREBLE du deck A');
  send(0xb0, 0x18, 64);
  send(0xb0, 0x17, 20);
  t.ok(sA.filter < 0.2, 'GAIN du deck A : filtre passe-bas', sA.filter);
  send(0xb0, 0x17, 64);
  send(0xbf, 0x08, 127);
  t.near(S.decks.xfade, 1, 0.01, 'crossfader');
  send(0xbf, 0x08, 64);

  // Une note du contrôleur ne joue pas le synthé.
  E.allNotesOff();
  A.setKeys('synth');
  send(0x90, 0x02, 0x7f);
  send(0x80, 0x02, 0);
  t.eq(E.voices.size, 0, 'les boutons du contrôleur ne jouent pas de note');
  t.ok(!sA.sync, 'SYNC du deck A : synchro coupée');
  send(0xb0, 0x09, 127);
  t.near(sA.pitch, 0.08, 0.001, 'pitch du deck A : +8 %');
  send(0xb0, 0x09, 64);
  send(0x90, 0x02, 0x7f);
  t.ok(sA.sync, 'SYNC : synchro remise');

  // Jog à l'arrêt : recherche (le point de cue suit).
  dA.seek(1);
  send(0xb0, 0x06, 5);
  t.near(dA.pos, 1.2, 0.01, 'jog à l\'arrêt : avance dans le son');
  t.near(sA.cue, dA.pos, 0.001, 'le point de cue suit');

  // Lecture, LED de lecture.
  sent.length = 0;
  send(0x90, 0x00, 0x7f);
  await t.wait(200);
  t.ok(dA.playing, 'PLAY : le deck A joue');
  t.ok(sent.some(m => m[0] === 0x90 && m[1] === 0x00 && m[2] === 0x7f), 'LED de lecture allumée');

  // Hot cues : pad 1 posé, puis saut.
  send(0x94, 0x14, 0x7f);
  send(0x84, 0x14, 0);
  const h = sA.hot[0];
  t.ok(h !== null, 'pad 1 : hot cue posé', sA.hot);
  t.ok(t.$('.deck[data-deck="A"] .deck-pads button[data-pad="0"]').classList.contains('lit'), 'hot cue affiché sur le pad du deck');
  await t.wait(300);
  send(0x94, 0x14, 0x7f);
  await t.wait(60);
  t.ok(Math.abs(dA.posAt() - h) < 0.15, 'pad 1 : retour au hot cue', [dA.posAt(), h]);
  t.ok(sent.some(m => m[0] === 0x94 && m[1] === 0x14 && m[2] === 0x7f), 'LED du pad 1 allumée');

  // Jog en lecture (nudge) et en mode scratch.
  send(0xb0, 0x06, 3);
  t.ok(dA.nudgeTimer, 'jog en lecture : la vitesse est poussée');
  send(0x90, 0x07, 0x7f);
  send(0xb0, 0x06, 0x7c);
  t.ok(dA.scratching, 'mode scratch : le jog tient le disque');
  await t.wait(200);
  t.ok(!dA.scratching, 'sans cran : le disque est relâché');
  send(0x90, 0x07, 0x7f);

  // Mode boucle : pad 1 = 4 temps.
  send(0x94, 0x0b, 0x7f);
  t.eq(sA.padMode, 'loop', 'bouton de mode du contrôleur : le mode change aussi à l\'écran');
  t.ok(t.$('.deck[data-deck="A"] .deck-modes [data-mode="loop"]').classList.contains('active'), 'mode Boucle allumé à l\'écran');
  t.ok(sent.some(m => m[0] === 0x94 && m[1] === 0x0b && m[2] === 0x7f) && sent.some(m => m[0] === 0x94 && m[1] === 0x00 && m[2] === 0x01), 'LED : mode boucle allumé, hot cue tamisé');
  send(0x94, 0x14, 0x7f);
  t.eq(dA.beatLoop, 4, 'mode boucle : pad 1 = boucle de 4 temps');
  await t.wait(1500);
  const b = 60 / sA.bpm;
  t.ok(dA.posAt() >= dA.loopStart - 0.05 && dA.posAt() <= dA.loopStart + 4 * b + 0.05, 'la lecture reste dans la boucle', [dA.posAt(), dA.loopStart]);
  send(0x94, 0x14, 0x7f);
  t.eq(dA.beatLoop, 0, 'nouvel appui : sortie de boucle');

  // Mode effets : pad 1 tenu coupe les basses, relâché les remet.
  send(0x94, 0x18, 0x7f);
  send(0x94, 0x14, 0x7f);
  t.eq(sA.low, 0, 'effet 1 tenu : basses coupées');
  send(0x84, 0x14, 0);
  t.near(sA.low, 0.5, 0.01, 'relâché : basses remises');
  send(0x94, 0x17, 0x7f);
  t.ok(!dA.playing, 'effet 4 : frein, le deck s\'arrête');

  // Mode sampler : la banque du sampler des platines (la 2 par défaut, puis la 5 réglée), pas celle de l'écran ni de l'APC.
  const played = [], playPad = E.playPad;
  E.playPad = (key, ...rest) => { played.push(key); return playPad.call(E, key, ...rest); };
  const bank0 = S.bank, sel0 = S.selected;
  send(0x94, 0x0e, 0x7f);
  send(0x94, 0x14, 0x7f);
  await t.until(() => played.length, 5000);   // son pas encore décodé : il part dès qu'il l'est
  t.eq(played.at(-1), 1 * 40 + 0, 'mode sampler : le pad 1 du deck A joue le pad 1 de la banque 2');
  send(0x84, 0x14, 0);
  A.setSamplerBank(4);
  send(0x95, 0x0e, 0x7f);
  send(0x95, 0x14, 0x7f);
  await t.until(() => played.includes(4 * 40 + 4), 5000);
  t.eq(played.at(-1), 4 * 40 + 4, 'banque 5 réglée : le pad 1 du deck B joue le pad 5 de la banque 5');
  t.ok(S.bank === bank0 && S.selected === sel0, 'la banque et le pad à l\'écran ne changent pas');
  E.playPad = playPad;
  send(0x85, 0x14, 0);
  send(0x95, 0x00, 0x7f);
  send(0x84, 0x14, 0);
  send(0x94, 0x00, 0x7f);

  // Casque : bouton casque du deck A (et sa LED), CUE MIX et CUE GAIN ; sortie choisie dans la fenêtre.
  send(0x90, 0x1b, 0x7f);
  t.ok(S.decks.A.pfl, 'bouton casque : le deck A passe en pré-écoute');
  t.ok(sent.some(m => m[0] === 0x90 && m[1] === 0x1b && m[2] === 0x7f), 'LED du bouton casque allumée');
  t.ok(t.$('.dj-strip[data-deck="A"] .deck-pfl.active'), 'bouton Casque allumé à l\'écran');
  send(0x80, 0x1b, 0);
  t.ok(!S.decks.A.pfl, 'second appui (note éteinte) : pré-écoute coupée');
  t.ok(sent.some(m => m[0] === 0x80 && m[1] === 0x1b), 'LED du bouton casque éteinte');
  t.$('.dj-strip[data-deck="A"] .deck-pfl').click();
  t.ok(S.decks.A.pfl, 'bouton Casque à l\'écran : pré-écoute allumée');
  send(0x80, 0x1b, 0);
  t.ok(!S.decks.A.pfl, 'puis le bouton du contrôleur la coupe');
  send(0xbf, 0x0d, 127);
  send(0xbf, 0x0c, 0);
  t.ok(S.decks.cueMix === 1 && S.decks.cueVol === 0, 'CUE MIX et CUE GAIN', [S.decks.cueMix, S.decks.cueVol]);
  send(0xbf, 0x0d, 64);
  send(0xbf, 0x0c, 100);
  t.ok(t.$('#deck-cue-sink option[value="same"]'), 'choix de la sortie du casque');

  // BROWSE + LOAD B.
  A.renderLibrary();
  send(0xbf, 0x00, 0x01);
  send(0xbf, 0x00, 0x01);
  const pick = A.libSelected;
  t.ok(pick && t.$('#lib-list .lib-item.selected'), 'BROWSE : un son est choisi dans la bibliothèque');
  send(0x9f, 0x03, 0x7f);
  await t.until(() => S.decks.B.sampleId === pick.sampleId, 3000);
  t.eq(S.decks.B.sampleId, pick.sampleId, 'LOAD B : le son choisi est chargé sur le deck B');
  t.eq(S.decks.B.hot, [null, null, null, null], 'nouveau son : hot cues vides');

  // MIDI learn (autre contrôleur) : jog relatif et lecture du deck B.
  const other = 'Mini DJ';
  hub.inputs = [{ name: dev }, { name: other }];
  hub.emit('connection', { inputs: [dev, other] });
  const send2 = (...bytes) => hub.onMessage(other, new Uint8Array(bytes));
  A.wm.toggle('monitor', true);
  const row = id => t.$(`#midi-learn .learn-row[data-target="${id}"]`);
  t.ok(row('deck:B:jog') && row('deck:A:hot3') && row('deck:xfade'), 'commandes des platines dans le MIDI learn');
  row('deck:B:play').querySelector('.learn-btn').click();
  send2(0x90, 40, 100);
  row('deck:B:jog').querySelector('.learn-btn').click();
  send2(0xb0, 50, 1);
  t.eq(S.midiMap.filter(m => m.port === other).map(m => m.target), ['deck:B:play', 'deck:B:jog'], 'deux commandes apprises');
  D.decks.B.pause();
  D.decks.B.seek(0.3);
  send2(0xb0, 50, 0x41);
  t.near(D.decks.B.pos, 0.34, 0.01, 'jog relatif : +1 cran (codage décalé de 64)');
  send2(0xb0, 50, 0x7f);
  t.near(D.decks.B.pos, 0.3, 0.01, '−1 cran (complément à deux)');
  send2(0x90, 40, 100);
  t.ok(D.decks.B.playing, 'note apprise : lecture du deck B');
  D.stopAll();
  S.midiMap = [];
  t.eq(t.errors, [], 'aucune erreur');
}
