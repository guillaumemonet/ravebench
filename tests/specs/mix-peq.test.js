// Égaliseur paramétrique (insert « peq ») : réponse en fréquence mesurée (sinusoïdes) égale à la courbe affichée, neutre
// par défaut (rien de branché), pentes 12 / 24 dB par octave, enregistré avec la piste, rendu dans l'export ; l'ancien
// égaliseur à 3 bandes ne change pas.
const SR = 48000;

export default async function (t, A) {
  // Gain (dB) d'une sinusoïde de fréquence f passée par l'égaliseur, en régime établi.
  async function gainAt(p, f) {
    const ctx = new OfflineAudioContext(1, SR * 0.4, SR);
    const osc = ctx.createOscillator();
    osc.frequency.value = f;
    const fx = A.buildInsert(ctx, { type: 'peq', p });
    fx.update(p);
    osc.connect(fx.input);
    fx.output.connect(ctx.destination);
    osc.start();
    const d = (await ctx.startRendering()).getChannelData(0);
    let e = 0;
    for (let i = SR * 0.2; i < SR * 0.4; i++) e += d[i] * d[i];
    return 10 * Math.log10(e / (SR * 0.2) / 0.5);
  }
  const base = A.newFx('peq').p;
  t.eq(Object.keys(base).length, 20, 'coupe-bas, coupe-haut, 4 bandes (fréquence, gain, largeur, forme)');

  // Neutre par défaut : la sortie est l'entrée, échantillon pour échantillon.
  {
    const ctx = new OfflineAudioContext(1, SR * 0.2, SR);
    const src = ctx.createBufferSource();
    const buf = ctx.createBuffer(1, SR * 0.2, SR), x = buf.getChannelData(0);
    const r = A.rng(7);
    for (let i = 0; i < x.length; i++) x[i] = r() * 2 - 1;
    src.buffer = buf;
    const fx = A.buildInsert(ctx, { type: 'peq', p: base });
    fx.update(base);
    src.connect(fx.input);
    fx.output.connect(ctx.destination);
    src.start();
    const y = (await ctx.startRendering()).getChannelData(0);
    let worst = 0, at = -1;
    for (let i = 0; i < y.length; i++) if (Math.abs(y[i] - x[i]) > worst) { worst = Math.abs(y[i] - x[i]); at = i; }
    t.ok(worst === 0, 'égaliseur neuf : rien ne change (aucun filtre branché)', { worst, at });
    t.eq(A.peqStages(base), { hp: 0, lp: 0, bands: [] }, 'aucun étage actif par défaut');
  }

  // Une cloche : +9 dB à 300 Hz (Q 2) ; mesure = courbe affichée, et 3 kHz inchangé.
  const bell = { ...base, f2: 300, g2: 9, q2: 2 };
  const freqs = Float32Array.from([300, 3000]);
  const shown = A.peqResponse(A.engine.ctx, bell, freqs);
  const got = [await gainAt(bell, 300), await gainAt(bell, 3000)];
  t.ok(Math.abs(got[0] - 9) < 0.5 && Math.abs(got[1]) < 0.5 && Math.abs(got[0] - shown[0]) < 0.3 && Math.abs(got[1] - shown[1]) < 0.3, 'cloche +9 dB à 300 Hz : mesure = courbe affichée', { got: got.map(v => v.toFixed(2)), shown: [...shown].map(v => v.toFixed(2)) });
  // Creux étroit : -12 dB à 300 Hz dans une basse, 600 Hz presque intact.
  const notch = { ...base, f2: 300, g2: -12, q2: 4 };
  const n300 = await gainAt(notch, 300), n600 = await gainAt(notch, 600);
  t.ok(n300 < -11 && n600 > -1.5, 'creux de -12 dB à 300 Hz sans toucher 600 Hz', [n300.toFixed(1), n600.toFixed(1)]);
  // Plateaux : grave +6 dB à 50 Hz, aigu -6 dB à 15 kHz.
  const shelves = { ...base, f1: 150, g1: 6, t1: 1, f4: 6000, g4: -6, t4: 2 };
  const s50 = await gainAt(shelves, 50), s15k = await gainAt(shelves, 15000), s1k = await gainAt(shelves, 1000);
  t.ok(Math.abs(s50 - 6) < 0.8 && Math.abs(s15k + 6) < 0.8 && Math.abs(s1k) < 1, 'plateaux grave et aigu', [s50, s1k, s15k].map(v => v.toFixed(1)));

  // Coupe-bas à 200 Hz : deux octaves plus bas, -24 dB (12 dB/oct) ou -48 dB (24 dB/oct) environ.
  const h12 = await gainAt({ ...base, hpf: 200, hps: 12 }, 50), h24 = await gainAt({ ...base, hpf: 200, hps: 24 }, 50);
  const h12pass = await gainAt({ ...base, hpf: 200, hps: 12 }, 2000);
  t.ok(h12 < -21 && h12 > -27 && h24 < -44 && h24 > -52 && Math.abs(h12pass) < 0.3, 'coupe-bas : pentes 12 et 24 dB par octave', [h12, h24, h12pass].map(v => v.toFixed(1)));
  const l24 = await gainAt({ ...base, lpf: 2000, lps: 24 }, 8000), l24show = A.peqResponse(A.engine.ctx, { ...base, lpf: 2000, lps: 24 }, Float32Array.from([8000]))[0];
  t.ok(l24 < -44 && Math.abs(l24 - l24show) < 1, 'coupe-haut 24 dB/oct : mesure = courbe affichée', [l24.toFixed(1), l24show.toFixed(1)]);

  // Réglages enregistrés avec la piste (et bornés) ; l'ancien égaliseur garde ses réglages.
  const saved = A.cleanTrack(JSON.parse(JSON.stringify({ inserts: [{ type: 'peq', p: { ...bell, g3: 40, f4: 5 } }, { type: 'eq', p: { low: 3, mid: -2, high: 1 } }] })));
  t.eq([saved.inserts[0].p.f2, saved.inserts[0].p.g2, saved.inserts[0].p.g3, saved.inserts[0].p.f4], [300, 9, 15, 20], 'enregistré avec la piste, valeurs hors bornes ramenées');
  t.eq(saved.inserts[1], { type: 'eq', p: { low: 3, mid: -2, high: 1 } }, 'ancien égaliseur 3 bandes inchangé');

  // Sur une piste, dans l'export : un creux à 300 Hz baisse le niveau d'une basse en ré (fondamentale et harmoniques).
  const S = A.state;
  for (const tk of S.tl.tracks) { tk.clips = []; tk.inserts = []; }
  S.tl.tracks[0].clips.push({ id: 'peq-bass', type: 'note', preset: 'bass', cat: 'bass', color: 1, start: 0, len: 2, loop: false, name: 'Basse',
    seq: [0, 0.5, 1, 1.5].map(x => ({ t: x, len: 0.4, note: 38, vel: 0.9 })), pat: 2 });
  const [dry] = await A.renderSong();
  S.tl.tracks[0].inserts = [{ type: 'peq', p: { ...base, f2: 80, g2: -15, q2: 0.7 } }];
  A.timeline.rebuildInserts(0);
  const [wet] = await A.renderSong();
  const rms = d => Math.sqrt(d.reduce((a, v) => a + v * v, 0) / d.length);
  t.ok(rms(wet) < rms(dry) * 0.8, 'creux sur la basse : entendu dans l’export', [rms(dry).toFixed(4), rms(wet).toFixed(4)]);

  // Interface : le rack affiche la courbe et les réglages de l'étage choisi.
  const box = document.createElement('div'), add = document.createElement('select');
  document.body.appendChild(box);
  A.renderInsertRack(box, add, () => S.tl.tracks[0].inserts, { max: 4, rebuild: () => {}, update: () => {} });
  const stages = box.querySelectorAll('.peq-stages button');
  stages[2].click();
  t.ok(box.querySelector('canvas.peq-graph') && stages.length === 6 && box.querySelectorAll('.peq-ctl .fx-param').length === 4, 'rack : courbe, 6 étages, 4 réglages pour une bande');
  stages[0].click();
  t.eq(box.querySelectorAll('.peq-ctl .fx-param').length, 2, 'coupe-bas : fréquence et pente');
  box.remove();
  S.tl.tracks[0].inserts = [];
  for (const tk of S.tl.tracks) tk.clips = [];
}
