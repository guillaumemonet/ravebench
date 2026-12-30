// Automation des réglages d'insert et du volume des bus : enregistrée avec l'insert / le bus (bornée, seuls les réglages
// automatisables), rendue dans l'export (coupure d'un filtre, taille de reverb longue puis courte, volume de bus), suivie
// en lecture puis rendue aux potentiomètres à l'arrêt ; insérer des mesures décale aussi ces courbes ; menu des lignes.
export default async function (t, A) {
  const S = A.state, TL = A.timeline;
  const sr = A.engine.ctx.sampleRate, bd = () => 60 / S.bpm, at = b => Math.round(b * bd() * sr);
  const rms = (d, a, b) => { let e = 0; for (let i = a; i < b; i++) e += d[i] * d[i]; return Math.sqrt(e / (b - a)); };
  const db = (x, y) => 20 * Math.log10(x / y);

  // Enregistrement.
  const ins = A.cleanInsert({ type: 'filter', p: { mode: 0, cutoff: 1, reso: 0.2 }, auto: { cutoff: [{ b: 4, v: 2 }, { b: 0, v: 1 }], mode: [{ b: 0, v: 1 }] } });
  t.eq(ins.auto, { cutoff: [{ b: 0, v: 1 }, { b: 4, v: 1 }] }, 'courbe triée et bornée ; un réglage non automatisable (mode) est ignoré');
  t.eq(A.cleanInsert({ type: 'eq', p: { low: 1 } }), { type: 'eq', p: { low: 1, mid: 0, high: 0 } }, 'sans courbe : même forme qu\'avant');
  t.eq(A.cleanBus({ vol: 1, auto: { vol: [{ b: 0, v: 0.5 }] } }).auto, { vol: [{ b: 0, v: 0.5 }] }, 'bus : courbe de volume enregistrée');
  t.ok(!('auto' in A.cleanBus({ vol: 1 })), 'bus sans courbe : même forme qu\'avant');
  const tr0 = A.cleanTrack(JSON.parse(JSON.stringify({ autoParam: 'i1.mix', inserts: [{ type: 'eq', p: {} }, { type: 'reverb', p: {}, auto: { mix: [{ b: 2, v: 0.5 }] } }] })));
  t.eq([tr0.autoParam, tr0.inserts[1].auto.mix[0].v], ['i1.mix', 0.5], 'enregistrer puis rouvrir : la ligne choisie et la courbe');

  for (const tk of S.tl.tracks) { tk.clips = []; tk.inserts = []; tk.fx = []; tk.auto = {}; tk.bus = null; tk.mute = false; tk.solo = false; }
  const note = (id, track, seq, preset = 'lead') => S.tl.tracks[track].clips.push({ id, type: 'note', preset, cat: 'lead', color: 1, start: 0, len: 16, loop: false, name: id, seq, pat: 2 });

  // Filtre : ouvert, puis fermé à partir du temps 8 (passe-bas presque fermé).
  note('ai-lead', 0, [{ t: 0, len: 16, note: 60, vel: 0.9 }], 'organ');
  S.tl.tracks[0].inserts = [{ type: 'filter', p: { mode: 0, cutoff: 1, reso: 0.1 } }];
  TL.rebuildInserts(0);
  const [flat] = await A.renderSong(0);
  S.tl.tracks[0].inserts[0].auto = { cutoff: [{ b: 7, v: 1 }, { b: 8, v: 0.05 }] };
  const [cut] = await A.renderSong(0);
  const e1 = db(rms(cut, at(2), at(6)), rms(flat, at(2), at(6))), e2 = db(rms(cut, at(9), at(14)), rms(flat, at(9), at(14)));
  t.ok(Math.abs(e1) < 0.5 && e2 < -10, 'coupure du filtre automatisée : entendue dans l\'export à partir du temps 8', [e1, e2].map(v => v.toFixed(1)));

  // Reverb : longue sur le premier accord, courte sur le second (le fondu passe par deux réponses).
  S.tl.tracks[0].clips = [];
  note('ai-stab', 0, [{ t: 0, len: 0.25, note: 60, vel: 1 }, { t: 12, len: 0.25, note: 60, vel: 1 }], 'organ');
  S.tl.tracks[0].inserts = [{ type: 'reverb', p: { size: 2, mix: 1 }, auto: { size: [{ b: 0, v: 1 }, { b: 6, v: 1 }, { b: 8, v: 0 }] } }];
  TL.rebuildInserts(0);
  const [rv] = await A.renderSong(0);
  const tail1 = rms(rv, at(0.25) + Math.round(0.9 * sr), at(0.25) + Math.round(1.4 * sr)), tail2 = rms(rv, at(12.25) + Math.round(0.9 * sr), at(12.25) + Math.round(1.4 * sr));
  t.ok(db(tail1, tail2) > 12, 'taille de reverb : longue sur le premier coup, courte sur le second', db(tail1, tail2).toFixed(1));

  // Volume du bus : de 100 % à 0 entre les temps 4 et 8 ; dans le stem de la piste aussi.
  S.tl.tracks[0].clips = [];
  S.tl.tracks[0].inserts = [];
  note('ai-pad', 0, [{ t: 0, len: 16, note: 60, vel: 0.9 }], 'organ');
  S.tl.tracks[0].bus = 1;
  S.tl.buses[1].auto = { vol: [{ b: 4, v: 1 / 1.5 }, { b: 8, v: 0 }] };
  TL.routeTrack(0);
  const [bv] = await A.renderSong(0);
  t.ok(db(rms(bv, at(9), at(14)), rms(bv, at(1), at(3))) < -40, 'volume du bus automatisé : la piste s\'éteint dans le stem', db(rms(bv, at(9), at(14)), rms(bv, at(1), at(3))).toFixed(1));

  // En lecture : le volume du bus suit la courbe, puis reprend la valeur du potentiomètre à l'arrêt.
  S.tl.buses[1].vol = 0.8;
  S.tl.buses[1].auto = { vol: [{ b: 0, v: 0.2 }] };   // 30 % tout le long
  TL.updateBus(1);
  TL.play(0);
  await t.wait(400);
  const chain = [...TL.busChains.get(1).values()][0];
  const live = chain.gain.gain.value;
  TL.stop();
  await t.wait(150);
  t.ok(Math.abs(live - 0.3) < 0.02 && Math.abs(chain.gain.gain.value - 0.8) < 0.02, 'lecture : 30 % (courbe) ; arrêt : 80 % (potentiomètre)', [live, chain.gain.gain.value].map(v => v.toFixed(3)));

  // Un insert automatisé en lecture, puis rendu à son réglage.
  S.tl.tracks[0].inserts = [{ type: 'eq', p: { low: 0, mid: 0, high: 0 }, auto: { mid: [{ b: 0, v: 1 }] } }];   // +12 dB
  TL.rebuildInserts(0);
  TL.play(0);
  await t.wait(400);
  const strip = [...TL.strips.get(0).values()].find(s => !s.bare);
  const midParam = strip.inserts[0].auto('mid')[0][0];
  const during = midParam.value;
  TL.stop();
  await t.wait(200);
  t.ok(Math.abs(during - 12) < 0.1 && Math.abs(midParam.value) < 0.5, 'insert : courbe en lecture (+12 dB), réglage à l\'arrêt (0 dB)', [during, midParam.value].map(v => v.toFixed(2)));

  // Insérer des mesures décale aussi les courbes d'insert et de bus.
  S.tl.tracks[0].inserts[0].auto = { mid: [{ b: 8, v: 0.25 }] };
  S.tl.buses[1].auto = { vol: [{ b: 8, v: 0.5 }] };
  A.insertBars(1, 1);
  t.eq([S.tl.tracks[0].inserts[0].auto.mid.at(-1).b, S.tl.buses[1].auto.vol.at(-1).b], [12, 12], 'mesure insérée avant : courbes décalées d\'une mesure');
  A.removeBars(1, 1);

  // Menu des lignes : la piste, chaque insert automatisable, le bus.
  S.tl.tracks[0].autoOpen = true;
  S.tl.tracks[0].autoParam = 'i0.mid';
  A.renderTl();
  const sel = t.$$('#tl-grid .tl-head')[0].querySelector('.tl-auto-ctl select');
  const groups = [...sel.querySelectorAll('optgroup')].map(g => g.label);
  t.ok(groups.length === 3 && sel.querySelector('option[value="i0.high"]') && sel.querySelector('option[value="bus.vol"]') && sel.value === 'i0.mid', 'menu : piste, 1. égaliseur, bus B', groups);
  S.tl.tracks[0].inserts = [];
  A.renderTl();
  t.eq(t.$$('#tl-grid .tl-head')[0].querySelector('.tl-auto-ctl select').value, 'vol', 'insert retiré : la ligne revient au volume');

  S.tl.tracks[0].autoOpen = false;
  S.tl.tracks[0].bus = null;
  delete S.tl.buses[1].auto;
  S.tl.buses[1].vol = 1;
  for (const tk of S.tl.tracks) { tk.clips = []; tk.inserts = []; }
  A.renderTl();
}
