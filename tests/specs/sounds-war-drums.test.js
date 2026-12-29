// Tambours de guerre : la banque est importée, chaque frappe a 3 forces × 2 variantes, la force change le timbre (pas
// seulement le volume), les variantes alternent d'un coup au suivant (rendu identique d'une fois à l'autre), les
// timbales sont accordées, et les tambours graves laissent le bas du spectre au kick.
const SR = 44100;

// Puissance d'une fréquence (Goertzel) sur [a, b[ échantillons.
function tone(d, f, sr, a, b) {
  const w = (2 * Math.PI * f) / sr, c = 2 * Math.cos(w);
  let s1 = 0, s2 = 0;
  for (let i = a; i < b; i++) { const s0 = d[i] + c * s1 - s2; s2 = s1; s1 = s0; }
  return s1 * s1 + s2 * s2 - c * s1 * s2;
}
// Brillance : énergie de la dérivée / énergie du signal (monte avec les aigus).
function bright(d, n) {
  let e = 0, de = 0;
  for (let i = 1; i < n; i++) { e += d[i] * d[i]; de += (d[i] - d[i - 1]) ** 2; }
  return de / e;
}
const peak = (d, n = d.length) => { let p = 0; for (let i = 0; i < n; i++) p = Math.max(p, Math.abs(d[i])); return p; };

export default async function (t, A) {
  const S = A.state;
  const bank = A.libManifest.banks.find(b => b.name === 'War drums');
  t.ok(bank, 'banque « War drums » dans la bibliothèque');
  const hits = bank.pads.filter(Boolean);
  const ids = ['taiko-low', 'taiko-mid', 'taiko-rim', 'big-drum', 'timpani-d', 'timpani-f', 'timpani-a', 'timpani-c', 'march-snare', 'snare-roll', 'cymbals', 'impact'];
  t.eq(hits.map(p => p.file.split('/')[1].replace('-m-a.flac', '')), ids, '12 frappes (taikos, bord, grand tambour, 4 timbales, caisse claire, roulement, cymbales, impact)');
  t.ok(hits.every(p => p.layers.length === 3 && p.layers.every(r => r.length === 2)), 'chaque frappe : 3 forces × 2 variantes');
  t.ok(bank.library && !S.banks.some(b => b.some(p => p?.sampleId?.startsWith('lib:war-drums/'))), 'banque de la bibliothèque seulement : pas posée d’office (les 25 banques restent comme avant)');
  // Fenêtre Banques › Charger une banque de la bibliothèque.
  A.wm.toggle('banks', true);
  await t.wait(100);
  const sel = t.$('#bank-mgr .bm-lib');
  t.ok([...sel.options].some(o => o.value === 'War drums'), 'proposée dans la fenêtre Banques');
  const slot = 24;
  A.setBank?.(slot);
  sel.value = 'War drums';
  sel.dispatchEvent(new Event('change'));
  t.ok(S.banks[slot][0]?.sampleId === 'lib:war-drums/taiko-low-m-a.flac' && S.banks[slot].filter(Boolean).length === 12, 'chargée dans une banque de pads (12 pads)');
  const pad = i => S.banks[slot][i];
  await Promise.all(ids.map((_, i) => A.loadPad(pad(i))));
  t.ok(ids.every((_, i) => pad(i).layers?.length === 3 && pad(i).layersFor === pad(i).sampleId), 'couches décodées avec le son du pad');

  // La force change le timbre : plus brillant quand on frappe fort, plus fort aussi.
  const rows = [0, 3, 8].map(i => pad(i).layers.map(r => r[0].getChannelData(0)));
  const bri = rows.map(r => r.map(d => +bright(d, Math.round(0.25 * SR)).toFixed(4)));
  t.ok(bri.every(([p, m, f]) => p < m && m < f), 'taiko, grand tambour, caisse : plus brillant de piano à forte', bri);
  const lv = rows.map(r => r.map(d => +peak(d).toFixed(3)));
  t.ok(lv.every(([p, m, f]) => p < m && m < f && f <= 0.9), 'et plus fort, sans saturer', lv);
  // Variantes : deux frappes différentes.
  const [va, vb] = pad(0).layers[1].map(b => b.getChannelData(0));
  let dv = 0;
  for (let i = 0; i < Math.min(va.length, vb.length); i++) dv = Math.max(dv, Math.abs(va[i] - vb[i]));
  t.ok(dv > 0.05, 'les deux variantes diffèrent', dv);

  // Choix de la couche par le moteur : vélocité -> force, variante alternée au clavier.
  const e = A.engine;
  t.ok(e.padBuffer(999, pad(0), 0.3, 0) === pad(0).layers[0][0] && e.padBuffer(999, pad(0), 0.7, 1) === pad(0).layers[1][1] && e.padBuffer(999, pad(0), 1, 0) === pad(0).layers[2][0], 'vélocité -> force');
  const a1 = e.padBuffer(998, pad(0), 1), a2 = e.padBuffer(998, pad(0), 1), a3 = e.padBuffer(998, pad(0), 1);
  t.ok(a1 !== a2 && a1 === a3, 'joué à la main : les variantes alternent');

  // Timbales accordées : la note la plus forte autour de ré, fa, la, do.
  const notes = { 4: 73.42, 5: 87.31, 6: 110, 7: 130.81 };
  const errs = [];
  for (const [i, f0] of Object.entries(notes)) {
    const d = pad(+i).layers[1][0].getChannelData(0), sr = pad(+i).layers[1][0].sampleRate;
    let best = 0, bf = 0;
    for (let c = -60; c <= 60; c += 2) { const f = f0 * 2 ** (c / 1200), p = tone(d, f, sr, Math.round(0.1 * sr), Math.round(1.1 * sr)); if (p > best) { best = p; bf = c; } }
    errs.push(bf);
  }
  t.ok(errs.every(c => Math.abs(c) <= 20), 'timbales ré, fa, la, do justes (centièmes)', errs);

  // Place pour le kick : sous 45 Hz, le grand tambour et le taiko grave restent loin sous leur corps (80-130 Hz).
  const room = [0, 3].map(i => { const b = pad(i).layers[2][0], d = b.getChannelData(0), n = Math.round(0.6 * b.sampleRate);
    return +(10 * Math.log10(tone(d, 35, b.sampleRate, 0, n) / Math.max(tone(d, 80, b.sampleRate, 0, n), tone(d, 120, b.sampleRate, 0, n)))).toFixed(1); });
  t.ok(room.every(db => db < -15), 'grave laissé au kick : 35 Hz à plus de 15 dB sous le corps du tambour (dB)', room);

  // Timeline : un roulement de 8 doubles croches sur le même pad -> variantes alternées, deux rendus identiques.
  for (const tk of S.tl.tracks) tk.clips = [];
  for (let k = 0; k < 8; k++) S.tl.tracks[0].clips.push({ id: `wd${k}`, type: 'pad', bank: slot, pad: 8, sampleId: pad(8).sampleId, name: 'Snare', color: 5, cat: 'drums',
    start: k * 0.25, len: 0.25, loop: false, vel: k < 4 ? 0.6 : 1 });
  const seen = [];
  const orig = A.Engine.prototype.padBuffer;
  A.Engine.prototype.padBuffer = function (index, p, vel, variant) { seen.push([vel < 0.85 ? 'm' : 'f', variant]); return orig.call(this, index, p, vel, variant); };
  let r1, r2;
  try { [r1] = await A.renderSong(); [r2] = await A.renderSong(); } finally { A.Engine.prototype.padBuffer = orig; }
  const first = seen.slice(0, 8);
  t.eq(first.map(x => x[1] % 2), [0, 1, 0, 1, 0, 1, 0, 1], 'roulement : les variantes alternent d’un coup au suivant');
  t.eq(first.map(x => x[0]).join(''), 'mmmmffff', 'la vélocité des coups choisit la force');
  let diff = 0;
  for (let i = 0; i < r1.length; i++) diff = Math.max(diff, Math.abs(r1[i] - r2[i]));
  t.ok(peak(r1) > 0.01 && diff === 0, 'deux rendus identiques', { peak: peak(r1), diff });
  for (const tk of S.tl.tracks) tk.clips = [];
}
