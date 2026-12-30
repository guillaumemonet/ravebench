// Masquage : niveaux par bande (même calcul que l'outil de mesure du fouillis : FFT 8192, Hann, une trame sur deux),
// groupes de pistes à moins de 6 dB de la plus forte, rendu d'un passage seul (= le même passage du stem complet),
// analyse piste par piste et tableau de la fenêtre.
export default async function (t, A) {
  const S = A.state, sr = 48000;
  // Sinusoïde d'amplitude 0,5 à 60 Hz : puissance moyenne A²/2, soit -9,03 dB dans le sub, rien ailleurs.
  const n = sr * 2, L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = 0.5 * Math.sin(2 * Math.PI * 60 * i / sr);
  const lv = A.bandLevels(L, L, sr);
  t.ok(Math.abs(lv[0] + 9.03) < 0.1 && lv.slice(1).every(v => v < -50), 'sinusoïde 60 Hz : -9 dB dans le sub, rien ailleurs', lv.map(v => v.toFixed(1)));
  t.eq(A.bandLevels(L.subarray(0, 8192 * 2), null, sr), null, 'passage trop court : pas de mesure');

  const g = A.maskGroups([[-10, -20, -60, -60, -60, -60], [-14, -30, -60, -60, -60, -60], [-17, -21, -60, -60, -60, -60], [-60, -60, -60, -60, -60, -49]]);
  t.eq(g.bands[0], [0, 1], 'sub : la plus forte et celle à 4 dB (pas celle à 7 dB)');
  t.eq(g.bands[1], [0, 2], 'grave : à 1 dB, ensemble');
  t.eq(g.bands[5], [], 'sous -48 dB : ne compte pas');
  t.eq(g.active, [true, true, true, true], 'active : au-dessus de -50 dB dans une bande');

  // Trois pistes : deux basses dans le même registre, un lead aigu.
  for (const tk of S.tl.tracks) { tk.clips = []; tk.inserts = []; tk.mute = false; tk.solo = false; tk.bus = null; }
  const notes = (id, preset, note, track) => S.tl.tracks[track].clips.push({ id, type: 'note', preset, cat: 'bass', color: 1, start: 0, len: 16, loop: false, name: id,
    seq: Array.from({ length: 32 }, (_, k) => ({ t: k * 0.5, len: 0.45, note, vel: 0.9 })), pat: 2 });
  notes('mk-b1', 'bass', 36, 0);
  notes('mk-b2', 'bass', 38, 1);
  notes('mk-ld', 'lead', 84, 2);
  const from = 8, to = 16;
  const part = await A.maskLevels(0, from, to);
  const [Lf, Rf] = await A.renderSong(0);
  const bd = 60 / S.bpm, rs = A.engine.ctx.sampleRate;
  const whole = A.bandLevels(Lf.subarray(Math.round(from * bd * rs), Math.round(to * bd * rs)), Rf.subarray(Math.round(from * bd * rs), Math.round(to * bd * rs)), rs);
  t.ok(part.every((v, k) => Math.abs(v - whole[k]) < 0.5 || (v < -60 && whole[k] < -60)), 'rendu du passage seul = le même passage du stem complet', [part, whole].map(a => a.map(v => v.toFixed(1)).join(' ')));
  t.eq(A.maskTracks(from, to), [0, 1, 2], 'pistes qui jouent sur le passage');
  const steps = [];
  const rows = await A.analyseMasking(from, to, (k, total) => steps.push(`${k}/${total}`));
  t.eq(steps, ['1/3', '2/3', '3/3'], 'une piste après l\'autre');
  const mg = A.maskGroups(rows.map(r => r.levels));
  const low = mg.bands[1];
  t.ok(low.includes(0) && low.includes(1) && !low.includes(2), 'grave : les deux basses se masquent, pas le lead', rows.map(r => r.levels.map(v => v.toFixed(0)).join(' ')));

  // Fenêtre : passage, analyse, tableau coloré.
  A.wm.toggle('mask', true);
  t.$('#mask-from').value = 3;
  t.$('#mask-to').value = 4;
  t.$('#mask-run').click();
  for (let k = 0; k < 200 && !/[0-9] s/.test(t.$('#mask-status').textContent); k++) await t.wait(100);
  const grid = t.$('#mask-table table');
  t.ok(grid && grid.querySelectorAll('tbody tr').length === 3 && grid.querySelectorAll('td.mask-warm, td.mask-hot').length >= 2, 'tableau : 3 pistes, cases colorées', t.$('#mask-status').textContent);
  A.wm.toggle('mask', false);
  for (const tk of S.tl.tracks) tk.clips = [];
}
