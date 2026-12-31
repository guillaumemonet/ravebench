// Percussions de bagad : banque « Bagad » (caisse seule et pupitre, ténors, grosse caisse, synthétisés) et percussions
// du Breizh generator (marche, an dro, gavotte ; frisés et flas qui tombent sur le temps, roulement en fin de partie).
export default async function (t, A) {
  const S = A.state;
  for (const tr of S.tl.tracks) tr.clips = [];
  S.tl.playhead = 0;
  const bank = A.libManifest.banks.find(b => b.name === 'Bagad');
  const names = bank?.pads.filter(Boolean).map(p => p.name) ?? [];
  t.eq(names.length, 14, 'banque Bagad : 14 sons', names);
  const all = [...Object.values(A.BZ_DRUM_PADS.solo), ...Object.values(A.BZ_DRUM_PADS.section), ...Object.values(A.BZ_DRUM_PADS.skins)];
  t.eq(all.filter(n => !names.includes(n)), [], 'chaque son des percussions est dans la banque');
  const buf = await A.ensureBuffer(`lib:${bank.pads.find(p => p?.name === 'Snare section roll').file}`);
  t.ok(buf && buf.duration > 2 && buf.numberOfChannels === 2, 'le roulement du pupitre : 2 s, stéréo (les caisses réparties)', buf?.duration);

  // Ancien projet : pas de percussions.
  t.eq(A.mergeBreizh({ dance: 'march' }).drums, 'none', 'ancien projet : pas de percussions');
  t.eq(A.bzDrums({ dance: 'march', drums: 'none' }), [], 'aucune : rien');
  t.eq(A.bzDrums({ dance: 'gwerz', drums: 'section' }), [], 'gwerz (complainte) : pas de percussions');
  const o = { dance: 'andro', drums: 'section', bars: 4, form: 'AB', seed: 3, bpm: 150 }, bd = 60 / 150;
  const h = A.bzDrums(o);
  t.eq(JSON.stringify(A.bzDrums(o)), JSON.stringify(h), 'même graine : les mêmes coups');
  t.ok(h.every(x => x.t >= 0 && x.t < 64), 'sur le passage (A A B B de 4 mesures = 64 temps)');
  const bass = h.filter(x => x.part === 'bass').map(x => x.t);
  t.eq(bass.slice(0, 6), [0, 1, 2, 4, 5, 6], 'an dro : grosse caisse sur 1, 2, 3, puis un silence');
  const onBeat = x => { const land = x.t + (A.BZ_DRUM_LEAD[x.sound] ?? 0) / bd; return Math.abs(land - Math.round(land * 4) / 4) < 1e-3; };
  const frise = h.filter(x => x.sound === 'frise'), flam = h.filter(x => x.sound === 'flam');
  t.ok(frise.length > 2 && frise.every(onBeat) && frise.every(x => x.t % 1 !== 0), 'frisés posés en avance, leur coup sur le temps', frise.map(x => x.t));
  t.ok(flam.length >= 3 && flam.every(onBeat), 'fla au début des parties (sauf tout au début)', flam.map(x => x.t));
  const rolls = h.filter(x => x.sound === 'roll');
  t.ok(rolls.length === 4 && rolls.every(x => (x.t + x.len) % 16 === 0 && [1, 2].includes(x.len)), 'un roulement à la fin de chaque partie, qui mène à la suivante', rolls.map(x => [x.t, x.len]));
  t.ok(!h.some(x => x.part === 'snare' && x.sound !== 'roll' && x.sound !== 'flam' && rolls.some(r => x.t > r.t - 1e-6 && x.t < r.t + r.len)), 'rien d’autre à la caisse pendant le roulement');
  for (const dance of ['march', 'gavotte']) {
    const d = A.bzDrums({ ...o, dance });
    t.ok(d.length > 100 && ['snare', 'skins', 'bass'].every(p => d.some(x => x.part === p)), `${dance} : caisses, ténors, grosse caisse`, d.length);
  }
  t.eq(A.bzDrums({ ...o, dance: 'march' }).filter(x => x.part === 'bass').slice(0, 2).map(x => x.t), [0, 2], 'marche : grosse caisse sur 1 et 3');

  // Générer : mélodie, voix, bourdon + trois pistes de pads (caisses du pupitre, ténors, grosse caisse).
  A.wm.toggle('breizh', true);
  Object.assign(S.breizh, { instrument: 'couple', dance: 'march', bars: 4, form: 'A', repeat: 2, drone: 'tonic', drums: 'section', seed: 9, draft: null });
  A.renderBreizh();
  t.ok(/6/.test(t.$('#breizh .breizh-info').textContent), 'six pistes annoncées', t.$('#breizh .breizh-info').textContent);
  await A.generateBreizhClips();
  const lanes = S.tl.tracks.filter(tr => tr.clips.length);
  t.eq(lanes.length, 6, 'six pistes');
  const pads = S.tl.tracks.flatMap(tr => tr.clips).filter(c => c.type === 'pad');
  t.ok(pads.length > 60 && pads.every(c => c.sampleId.startsWith('lib:bagad/') && c.start >= 0 && c.start + c.len <= 32 + 1e-6), 'blocs de pads de la banque Bagad, sur le passage ×2', pads.length);
  t.ok(pads.some(c => c.name === 'Snare section frise') && !pads.some(c => c.name === 'Pipe snare'), 'le pupitre (pas la caisse seule)');
  const sameLane = lanes.every(tr => tr.clips.every((c, i, a) => i === 0 || a[i - 1].start + a[i - 1].len <= c.start + 1e-6));
  t.ok(sameLane, 'sur chaque piste, un coup s’arrête au suivant (pas de chevauchement)');
  for (const tr of S.tl.tracks) tr.clips = [];
  Object.assign(S.breizh, { drums: 'none', draft: null });
  A.renderBreizh();
}
