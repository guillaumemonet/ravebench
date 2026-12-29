// Presets de la transition auto : menu, choix enregistré, longueurs (fondu long, rapide), coupure nette sur la phrase,
// frein du deck qui part. Nom du projet (en-tête) : enregistré, nettoyé, préfixe des fichiers exportés.
const find = (A, name) => { for (const b of A.libManifest.banks) for (const p of b.pads) if (p && p.name === name && p.bpm) return p; };
const item = p => ({ sampleId: `lib:${p.file}`, name: p.name, loop: true, bpm: p.bpm, cat: p.cat });

export default async function (t, A) {
  const S = A.state, D = A.decks;
  A.wm.toggle('decks', true);
  A.setBpm(190);
  await A.loadDeck('A', item(find(A, 'Mainstream beat')));
  await A.loadDeck('B', item(find(A, 'String pads')));
  await t.wait(300);
  const dA = D.decks.A, dB = D.decks.B;

  const menu = t.$('#deck-auto-preset');
  t.eq([...menu.options].map(o => o.value), ['auto', 'long', 'quick', 'filter', 'cut', 'brake'], '6 presets de transition');
  const pick = k => { menu.value = k; menu.dispatchEvent(new Event('change')); };
  pick('long');
  t.eq(S.decks.autoPreset, 'long', 'preset enregistré');
  t.ok(menu.title.length > 20, 'le preset choisi est expliqué', menu.title);

  // Longueurs : les deux sons bouclent, rien ne raccourcit la transition.
  dA.play(A.engine.ctx.currentTime);
  await t.wait(300);
  t.eq(A.planTransition('A', 'B', 'long').bars, 32, 'fondu long : 32 mesures');
  t.eq(A.planTransition('A', 'B', 'quick').bars, 4, 'rapide : 4 mesures');
  t.eq(A.planTransition('A', 'B', 'filter').bars, 8, 'filtre : 8 mesures');

  // Coupure nette : sur la phrase, le crossfader bascule d'un coup et A s'arrête.
  S.decks.xfade = 0; D.update();
  pick('cut');
  A.autoTransition();
  const x = A.autoX;
  t.ok(x && x.style === 'cut' && x.wait > 0 && x.wait < 12, 'coupure programmée sur la prochaine phrase', x?.wait);
  t.ok(/Coupure nette|Clean cut/.test(t.$('#toast')?.textContent ?? ''), 'le preset est annoncé', t.$('#toast')?.textContent);
  t.ok(menu.disabled, 'menu grisé pendant la transition');
  await t.wait((x.wait + 0.6) * 1000);
  t.ok(!A.autoX && dB.playing && !dA.playing, 'coupure faite : B joue seul');
  t.eq(S.decks.xfade, 1, 'crossfader basculé côté B');

  // Frein : sur la phrase, B freine jusqu'à l'arrêt pendant que A démarre.
  pick('brake');
  A.autoTransition();
  const y = A.autoX;
  t.ok(y && y.style === 'brake', 'frein programmé');
  await t.wait((y.wait + 0.3) * 1000);
  t.ok(dA.playing, 'A démarre sur la phrase');
  t.ok(!dB.playing, 'B freine (moteur coupé)');
  await t.until(() => !A.autoX, 5000);
  t.eq(S.decks.xfade, 0, 'crossfader côté A à la fin');
  D.stopAll();
  pick('auto');

  // Nom du projet.
  const input = t.$('#project-name');
  t.ok(input, 'champ du nom du projet en haut');
  input.value = '  Mon projet: nuit/blanche  ';
  input.dispatchEvent(new Event('input'));
  t.eq(S.projectName, 'Mon projet nuitblanche', 'caractères interdits retirés');
  t.eq(A.stateSnapshot().projectName, 'Mon projet nuitblanche', 'enregistré avec le projet');
  t.ok(/^Mon-projet-nuitblanche\.\d{8}-\d{6}\.ravebench$/.test(A.exportName('.ravebench')), 'fichier de projet : nom.date-heure.ravebench', A.exportName('.ravebench'));
  t.ok(/^Mon-projet-nuitblanche\.morceau\.\d{8}-\d{6}\.ravebench$/.test(A.exportName('.ravebench', 'morceau')), 'autre fichier : nom.type.date-heure', A.exportName('.ravebench', 'morceau'));
  input.value = 'v1.2 final'; input.dispatchEvent(new Event('input'));
  t.ok(/^v12-final\.\d{8}-\d{6}\.wav$/.test(A.exportName('.wav')), 'un point du nom ne coupe pas le nom du fichier', A.exportName('.wav'));
  t.eq(A.nameFromFile('Soirée.20261229-153012.ravebench'), 'Soirée', 'projet ouvert sans nom : le nom vient du fichier');
  t.eq(A.nameFromFile('ravebench-projet-20261229-153012.ravebench'), '', 'ancien nom par défaut : pas de nom');
  input.value = ''; input.dispatchEvent(new Event('input'));
  t.ok(/^ravebench\.\d{8}-\d{6}\.ravebench$/.test(A.exportName('.ravebench')), 'sans nom : ravebench.date-heure', A.exportName('.ravebench'));
}
