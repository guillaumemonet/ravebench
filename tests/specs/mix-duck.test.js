// Baisse commandée par une autre piste (insert « duck ») et part du sidechain des kicks propre à chaque piste :
// réduction mesurée (tout le son, une bande), aucune source = son intact ; dans l'export, le stem d'une piste baissée est
// sa part du mix (la source, muette, commande toujours la baisse), le gel aussi ; enregistré avec la piste ; part du
// sidechain : 0 % = la piste ne pompe plus, 50 % = moitié moins de baisse.
const SR = 48000;

export default async function (t, A) {
  const S = A.state;
  const base = A.newFx('duck').p;
  t.eq([base.src, base.depth, base.band], [-1, 6, 0], 'neuve : aucune source, 6 dB, tout le son');

  // Son = sinusoïdes (100 Hz et 1 kHz) ; source silencieuse la première moitié, forte la seconde.
  async function run(p, { src = 0.5 } = {}) {
    const ctx = new OfflineAudioContext(2, SR, SR);
    await A.loadDuckWorklet(ctx);
    const fx = A.buildInsert(ctx, { type: 'duck', p });
    fx.update(p);
    const sig = ctx.createGain();
    for (const f of [100, 1000]) { const o = ctx.createOscillator(); o.frequency.value = f; o.connect(sig); o.start(); }
    sig.gain.value = 0.25;
    sig.connect(fx.input);
    const key = ctx.createOscillator(), kg = ctx.createGain();
    key.frequency.value = 60;
    kg.gain.value = 0;
    kg.gain.setValueAtTime(src, 0.5);
    key.connect(kg).connect(fx.side);
    key.start();
    fx.output.connect(ctx.destination);
    return (await ctx.startRendering()).getChannelData(0);
  }
  // Amplitude de la composante à f (projection sur sinus et cosinus) dans [a, b) secondes.
  const amp = (d, f, a, b) => {
    let s = 0, c = 0;
    for (let i = a * SR; i < b * SR; i++) { s += d[i] * Math.sin(2 * Math.PI * f * i / SR); c += d[i] * Math.cos(2 * Math.PI * f * i / SR); }
    return 2 * Math.hypot(s, c) / ((b - a) * SR);
  };
  const db = (x, y) => 20 * Math.log10(x / y);

  const off = await run({ ...base, depth: 12 });
  t.ok(Math.abs(db(amp(off, 1000, 0.6, 1), amp(off, 1000, 0.1, 0.5))) < 0.05, 'aucune source choisie : son intact');
  const all = await run({ ...base, src: 0, depth: 12 });
  const r1 = db(amp(all, 1000, 0.6, 1), amp(all, 1000, 0.1, 0.5)), r0 = db(amp(all, 100, 0.6, 1), amp(all, 100, 0.1, 0.5));
  t.ok(Math.abs(r1 + 12) < 0.5 && Math.abs(r0 + 12) < 0.5, 'source forte : tout le son baissé de la profondeur (12 dB)', [r0, r1].map(v => v.toFixed(2)));
  t.ok(Math.abs(db(amp(all, 1000, 0.1, 0.5), 0.25)) < 0.1, 'source muette : rien n\'est baissé');
  const weak = await run({ ...base, src: 0, depth: 12 }, { src: 0.01 * Math.SQRT2 });   // ~ -37 dBFS : à peine
  const rw = db(amp(weak, 1000, 0.6, 1), amp(weak, 1000, 0.1, 0.5));
  t.ok(rw < -0.5 && rw > -3, 'source faible : baisse partielle', rw.toFixed(2));
  const band = await run({ ...base, src: 0, depth: 12, band: 1, lo: 400, hi: 2500 });
  const b1 = db(amp(band, 1000, 0.6, 1), amp(band, 1000, 0.1, 0.5)), b0 = db(amp(band, 100, 0.6, 1), amp(band, 100, 0.1, 0.5));
  t.ok(b1 < -8 && b0 > -1.2, 'une bande (400 Hz - 2,5 kHz) : le 1 kHz baisse, le 100 Hz reste', [b0, b1].map(v => v.toFixed(2)));

  // Enregistré avec la piste (bornes) ; la table de mixage ne le propose pas (pistes et bus de la timeline seulement).
  const saved = A.cleanTrack(JSON.parse(JSON.stringify({ sc: 0.4, inserts: [{ type: 'duck', p: { ...base, src: 3, depth: 40, band: 1, lo: 5 } }] })));
  t.eq([saved.sc, saved.inserts[0].p.src, saved.inserts[0].p.depth, saved.inserts[0].p.lo], [0.4, 3, 24, 20], 'enregistré avec la piste, valeurs bornées');
  t.eq(A.cleanTrack({}).sc, 1, 'anciens projets : toute la part du sidechain (comme avant)');
  t.ok(!A.fxOptions(A.TRACK_ONLY_FX).includes('"duck"') && A.fxOptions().includes('"duck"'), 'proposé sur les pistes, pas dans la table de mixage');

  // Dans l'export : piste 0 = basse forte (source), piste 1 = nappe tenue, baissée par la piste 0.
  for (const tk of S.tl.tracks) { tk.clips = []; tk.inserts = []; tk.fx = []; tk.mute = false; tk.solo = false; tk.bus = null; tk.sc = 1; }
  const scWas = { ...S.sc };
  S.sc.on = false;
  S.tl.tracks[0].clips.push({ id: 'duck-key', type: 'note', preset: 'bass', cat: 'bass', color: 1, start: 0, len: 4, loop: false, name: 'Clé',
    seq: [1, 1.5, 3, 3.5].map(x => ({ t: x, len: 0.4, note: 38, vel: 1 })), pat: 2 });
  S.tl.tracks[1].clips.push({ id: 'duck-pad', type: 'note', preset: 'organ', cat: 'chords', color: 2, start: 0, len: 4, loop: false, name: 'Nappe',
    seq: [{ t: 0, len: 4, note: 60, vel: 0.8 }], pat: 2 });
  const rms = (d, a = 0, b = d.length) => { let e = 0; for (let i = a; i < b; i++) e += d[i] * d[i]; return Math.sqrt(e / (b - a)); };
  const [plain] = await A.renderSong(1);
  S.tl.tracks[1].inserts = [{ type: 'duck', p: { ...base, src: 0, depth: 18, attack: 5, release: 80 } }];
  A.timeline.rebuildInserts(1);
  const [stem] = await A.renderSong(1);
  const bd = 60 / S.bpm, sr = A.engine.ctx.sampleRate, at = b => Math.round(b * bd * sr);   // l'export commence au temps 0
  const quiet = db(rms(stem, at(0.2), at(0.9)), rms(plain, at(0.2), at(0.9))), hit = db(rms(stem, at(1.05), at(1.3)), rms(plain, at(1.05), at(1.3)));
  t.ok(Math.abs(quiet) < 0.3 && hit < -8, 'stem : la nappe baisse quand la basse joue (source muette dans le stem)', [quiet, hit].map(v => v.toFixed(2)));
  // Le mix passe par la chaîne master (pas un stem) : coupée ici pour comparer.
  const masterWas = JSON.parse(JSON.stringify(S.master));
  for (const g of Object.values(S.master)) if (g && typeof g === 'object' && 'on' in g) g.on = false;
  S.tl.tracks[0].mute = true;
  const [mix] = await A.renderSong();
  S.tl.tracks[0].mute = false;
  let worst = 0;
  for (let i = 0; i < stem.length; i++) worst = Math.max(worst, Math.abs(stem[i] - mix[i]));
  t.ok(worst < 1e-6, 'stem = la piste dans le mix (source coupée, baisse identique)', worst);
  const [frz] = await A.renderSong(1, { freeze: true });
  const fh = db(rms(frz, at(1.05), at(1.3)), rms(frz, at(0.2), at(0.9)));
  t.ok(fh < -8, 'gel : la baisse est dans le son rendu', fh.toFixed(2));
  // Source = un bus : la piste 0 passe par le bus C.
  S.tl.tracks[0].bus = 2;
  S.tl.tracks[1].inserts[0].p.src = A.DUCK_BUS + 2;
  A.timeline.rebuildInserts(1);
  const [viaBus] = await A.renderSong(1);
  const vb = db(rms(viaBus, at(1.05), at(1.3)), rms(plain, at(1.05), at(1.3)));
  t.ok(vb < -8, 'source = un bus : même baisse', vb.toFixed(2));
  S.tl.tracks[0].bus = null;
  S.tl.tracks[1].inserts = [];
  A.timeline.rebuildInserts(1);

  // Part du sidechain des kicks : une boucle de batterie (piste 0) fait pomper une nappe (piste 1).
  const find = n => { for (const b of A.libManifest.banks) for (const p of b.pads) if (p && p.name === n) return p; };
  const beat = find('Mainstream beat'), pad = find('Breakdown pad');
  const mk = (p, len) => ({ id: crypto.randomUUID(), start: 0, len, sampleId: 'lib:' + p.file, name: p.name, cat: p.cat, color: 1, bpm: p.bpm || 0, loop: true });
  for (const tk of S.tl.tracks) tk.clips = [];
  S.tl.tracks[0].clips.push(mk(beat, 8));
  S.tl.tracks[1].clips.push(mk(pad, 8));
  await A.loadTlBuffers();
  Object.assign(S.sc, { on: true, samples: true, source: 'kicks' });
  A.sidechain.apply();
  const pump = async f => { S.tl.tracks[1].sc = f; return (await A.renderSong(1))[0]; };
  const full = await pump(1), half = await pump(0.5), none = await pump(0);
  // Stem de la nappe = la nappe dans le mix où la batterie a son volume à zéro (entendue, donc ses kicks comptent).
  S.tl.tracks[1].sc = 0.5;
  S.tl.tracks[0].vol = 0;
  const [mixHalf] = await A.renderSong();
  S.tl.tracks[0].vol = 1;
  let wd = 0;
  for (let i = 0; i < half.length; i++) wd = Math.max(wd, Math.abs(half[i] - mixHalf[i]));
  t.ok(wd < 1e-6, 'stem pompé par les kicks des autres pistes = la piste dans le mix', wd);
  S.sc.on = false;
  const ref = (await A.renderSong(1))[0];
  // Baisse moyenne (dB) par rapport au rendu sans sidechain, sur 4 mesures.
  const drop = d => db(rms(d, at(0.5), at(16)), rms(ref, at(0.5), at(16)));
  let diff = 0;
  for (let i = at(0.5); i < at(16); i++) diff = Math.max(diff, Math.abs(none[i] - ref[i]));
  t.ok(drop(full) < -1 && drop(half) > drop(full) * 0.75 && drop(half) < drop(full) * 0.25, '50 % : environ moitié moins de baisse', [drop(full), drop(half)].map(v => v.toFixed(2)));
  t.ok(diff < 2e-3, '0 % : la piste ne pompe plus (comme sans sidechain)', diff);

  // Interface : la source se choisit dans un menu (les autres pistes, les bus) ; De / À seulement avec une bande.
  const box = document.createElement('div'), add = document.createElement('select');
  document.body.appendChild(box);
  S.tl.tracks[1].inserts = [{ type: 'duck', p: { ...base } }];
  const o = { max: 4, rebuild: () => {}, update: () => {}, owner: { track: 1 } };
  A.renderInsertRack(box, add, () => S.tl.tracks[1].inserts, o);
  const opts = [...box.querySelectorAll('select')].find(x => x.querySelector('option[value="-1"]'));
  t.ok(opts && !opts.querySelector('option[value="1"]') && opts.querySelector('option[value="0"]') && opts.querySelector(`option[value="${A.DUCK_BUS + 7}"]`), 'menu source : les autres pistes et les 8 bus');
  const n0 = box.querySelectorAll('.fx-param').length;
  S.tl.tracks[1].inserts[0].p.band = 1;
  A.renderInsertRack(box, add, () => S.tl.tracks[1].inserts, o);
  t.eq(box.querySelectorAll('.fx-param').length, n0 + 2, 'une bande : réglages De et À en plus');
  box.remove();

  Object.assign(S.sc, scWas);
  Object.assign(S.master, masterWas);
  for (const tk of S.tl.tracks) { tk.clips = []; tk.inserts = []; tk.sc = 1; }
}
