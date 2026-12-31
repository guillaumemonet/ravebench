// Piste de tempo : tempo jusqu'à 400 BPM ; points de tempo (saut, rampe) ; les notes et les blocs audio rendus tombent aux
// instants de la carte ; sans point, les calculs d'avant (mêmes instants) ; lecture : le tempo du moment suit les points ;
// MIDI, insertion de mesures, annulation, rangée de la règle.
export default async function (t, A) {
  const S = A.state, bpm0 = S.bpm;
  // ---- Tempo maximal ----
  A.setBpm(300);
  t.eq(S.bpm, 300, '300 BPM accepté (speedcore)');
  A.setBpm(520);
  t.eq(S.bpm, 400, 'au-delà de 400 : ramené à 400');
  A.setBpm(120);

  // ---- Carte de tempo ----
  const pts = [{ b: 8, bpm: 300 }, { b: 32, bpm: 150, ramp: true }];
  t.eq(A.cleanTempo([{ b: 32, bpm: 150, ramp: 1 }, { b: 8, bpm: 999 }, { b: -2, bpm: 100 }, null]), [{ b: 8, bpm: 400 }, { b: 32, bpm: 150, ramp: true }], 'points nettoyés et triés');
  const T = A.tempoMap(120, pts);
  t.ok(Math.abs(T.sec(8) - 4) < 1e-9 && Math.abs(T.span(8, 16) - 8 * 0.2) > 0.1, 'avant le point : 120 BPM ; rampe depuis 300 jusqu’au temps 32');
  let num = 0;
  for (let i = 0; i < 20000; i++) num += (24 / 20000) * 60 / T.bpmAt(8 + 24 * (i + 0.5) / 20000);
  t.ok(Math.abs(T.span(8, 32) - num) < 1e-4, 'durée de la rampe = intégrale du tempo', [T.span(8, 32), num]);
  t.ok([0, 3.3, 8, 13.7, 31.9, 40].every(b => Math.abs(T.beat(T.sec(b)) - b) < 1e-9), 'temps <-> secondes : aller-retour exact');
  const C = A.timeline.cycleOf(1.5, 2);
  t.ok(S.tl.tempo.length || C.at(10) === 1.5 + (10 - 2) * (60 / S.bpm), 'sans point : les mêmes instants qu’avant (même formule)');

  // ---- Rendu : notes et bloc audio aux instants de la carte ----
  for (const tk of S.tl.tracks) { tk.clips = []; tk.inserts = []; tk.fx = []; tk.auto = {}; tk.bus = null; tk.mute = false; tk.solo = false; tk.rev = 0; tk.dly = 0; }
  const dSendWas = S.globals.dSend;
  S.globals.dSend = 0;
  const beats = Array.from({ length: 20 }, (_, k) => 2 * k);
  S.tl.tracks[0].clips.push({ id: 'tp-notes', type: 'note', preset: 'stab', cat: 'lead', color: 1, start: 0, len: 40, loop: false, name: 'n',
    seq: beats.map(b => ({ t: b, len: 0.25, note: 72, vel: 0.9 })), pat: 40 });
  S.tl.tempo = pts.map(p => ({ ...p }));
  const sr = A.engine.ctx.sampleRate;
  const onsets = (d, times) => times.map(te => {
    const a = Math.round((te - 0.025) * sr), b = Math.round((te + 0.03) * sr);
    let pk = 0; for (let i = a; i < b; i++) pk = Math.max(pk, Math.abs(d[i]));
    for (let i = a; i < b; i++) if (Math.abs(d[i]) > pk * 0.3) return (i / sr - te) * 1000;
    return null;
  });
  // Écarts (ms) par rapport au décalage commun (latence de la chaîne master, la même partout).
  const rel = list => { const ok = list.filter(x => x !== null).sort((x, y) => x - y), mid = ok[ok.length >> 1]; return list.map(x => (x === null ? null : +(x - mid).toFixed(1))); };
  const [mix] = await A.renderSong();
  const errs = rel(onsets(mix, beats.slice(1).map(b => T.sec(b))));
  t.ok(errs.every(e => e !== null && Math.abs(e) < 2), 'notes : chacune à l’instant de la carte (saut à 300, rampe vers 150), écarts en ms', errs);
  t.ok(mix.length / sr > T.sec(40) - 0.1, 'longueur du rendu : celle de la carte', [mix.length / sr, T.sec(40)]);

  // Bloc audio à 120 BPM (un clic par temps) qui traverse le saut et le début de la rampe : il suit le tempo.
  const clicks = new Float32Array(Math.round(sr * 8.2));
  for (let k = 0; k < 16; k++) for (let i = 0; i < 200; i++) clicks[Math.round(k * 0.5 * sr) + i] = Math.sin(i * 0.9) * (1 - i / 200) * 0.8;
  const buf = A.engine.ctx.createBuffer(1, clicks.length, sr);
  buf.copyToChannel(clicks, 0);
  A.bufferCache.set('rec:tp-clicks', buf);
  S.tl.tracks[0].clips = [{ id: 'tp-audio', start: 4, len: 16, sampleId: 'rec:tp-clicks', name: 'c', cat: 'drums', color: 1, bpm: 120, loop: false }];
  const [aud] = await A.renderSong();
  const cb = Array.from({ length: 15 }, (_, k) => 4 + k);
  const cerr = rel(onsets(aud, cb.map(b => T.sec(b))));
  t.ok(cerr.every(e => e !== null && Math.abs(e) < 2), 'bloc audio avec un BPM : étiré selon le tempo de l’endroit (clics aux temps de la carte, ms)', cerr);
  S.globals.dSend = dSendWas;

  // ---- Grille du moteur (métronome, sidechain « chaque temps », PCF) ----
  const e = A.engine;
  e.tempo = { map: T, t0: 10 };
  const g = e.mapGrid(10 + T.sec(8.3), 1);
  t.ok(Math.abs(g - (10 + T.sec(9))) < 1e-9 && Math.abs(e.beatAt(10 + T.sec(20)) - 20) < 1e-9, 'grille du moteur : les temps de la carte');
  e.tempo = null;

  // ---- Lecture : le tempo du moment suit les points ----
  S.tl.tracks[0].clips = [];
  A.timeline.play(7.5);
  await t.wait(600);
  const live = e.bpm, pos = A.timeline.position();
  A.timeline.stop();
  // (la rampe part du point d'avant : 300 au temps 8, vers 150 au temps 32 ; le tempo suit par quarts de temps)
  // (un changement est appliqué jusqu'à 100 ms d'avance : à 300 BPM, un demi-temps)
  t.ok(pos > 8.5 && live <= T.bpmAt(pos - 0.3) + 1e-9 && live >= T.bpmAt(pos + 0.75) - 1e-9, 'lecture : le tempo du moment suit la carte (saut, puis rampe)', { bpm: live, carte: T.bpmAt(pos), pos });
  t.ok(e.bpm === S.bpm && e.tempo === null, 'arrêt : retour au tempo du projet', e.bpm);

  // ---- MIDI : un changement de tempo par point ----
  const mid = A.writeMidi([{ name: 'x', notes: [{ t: 0, len: 1, note: 60 }] }], 120, [{ b: 8, bpm: 300 }, { b: 9, bpm: 280 }]);
  let metas = 0;
  for (let i = 0; i + 2 < mid.length; i++) if (mid[i] === 0xff && mid[i + 1] === 0x51 && mid[i + 2] === 3) metas++;
  t.eq(metas, 3, 'MIDI : tempo de départ + un changement par point');

  // ---- Règle, insertion de mesures, annulation, sauvegarde ----
  A.renderTl();
  t.eq([...document.querySelectorAll('#tl-ruler .tl-tempo')].map(x => x.textContent), ['300', '↗ 150'], 'règle : les points (saut, rampe)');
  t.ok(document.querySelector('#tl-ruler .tl-tempo-curve path'), 'la courbe du tempo est dessinée');
  t.ok(JSON.parse(A.tlSnapshot()).tempo.length === 2, 'pris dans « Annuler »');
  A.insertBars(5, 1);   // une mesure insérée au temps 20, au milieu de la rampe
  const after = S.tl.tempo.map(p => [p.b, Math.round(p.bpm), !!p.ramp]);
  t.ok(after.at(-1)[0] === 36 && after.some(p => p[0] === 20 && p[2]) && after.some(p => p[0] === 24 && !p[2]), 'mesure insérée : les points suivants décalés, palier dans la rampe', after);
  A.removeBars(5, 1);
  t.eq(S.tl.tempo.at(-1).b, 32, 'mesure retirée : les points reviennent');
  t.eq(A.mergeTlState({ tempo: [{ b: 4, bpm: 200 }] }).tempo, [{ b: 4, bpm: 200 }], 'enregistré puis rouvert');
  t.eq(A.mergeTlState({}).tempo, [], 'ancien projet : aucun point');
  const p = A.addTempoPoint(48, 177);
  t.ok(p && S.tl.tempo.some(q => q.b === 48 && q.bpm === 177), '« + Tempo » : un point ajouté');
  A.removeTempoPoint(p);
  S.tl.tempo = [];
  A.renderTl();
  A.setBpm(bpm0);
}
