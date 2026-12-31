// Outils pour l'horreur : huit textures de plus (os, terre, pierre, chaînes, vent, tonnerre, gorge) qui sonnent, toujours
// pareil pour une graine ; la banque « Tomb » (coups synthétisés) ; le piano désaccordé (écart propre à chaque touche,
// deuxième corde qui bat, rendu reproductible) ; le débit naturel des voix parlées (texte dit d'une traite, vitesse).
const SR = 48000;
function pitchOf(d, from, len, f0) {
  const P = SR / f0;
  const ac = l => { let s = 0, a = 0, b = 0; for (let i = from; i < from + len; i++) { s += d[i] * d[i + l]; a += d[i] * d[i]; b += d[i + l] * d[i + l]; } return s / Math.sqrt(a * b + 1e-12); };
  let best = -2, bl = 0;
  for (let l = Math.floor(P * 0.9); l <= Math.ceil(P * 1.1); l++) { const v = ac(l); if (v > best) { best = v; bl = l; } }
  const a = ac(bl - 1), b = ac(bl), c = ac(bl + 1);
  return SR / (bl + 0.5 * (a - c) / (a - 2 * b + c));
}
const rms = d => Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length);
const bright = d => { let e = 0, de = 0; for (let i = 1; i < d.length; i++) { e += d[i] * d[i]; de += (d[i] - d[i - 1]) ** 2; } return de / e; };

export default async function (t, A) {
  // ---- Textures ----
  const NEW = ['bones', 'grind', 'dirt', 'stone', 'chains', 'wind', 'thunder', 'throat'];
  t.eq(A.TEXTURE_KINDS.slice(0, 7), ['mud', 'water', 'drops', 'breath', 'wood', 'cries', 'insects'], 'les sept textures d’avant gardent leur place (et leurs graines)');
  t.eq(A.TEXTURE_KINDS.slice(7, 15), NEW, 'huit textures d’horreur ajoutées après');
  const bad = [];
  for (const kind of NEW) for (const dur of [1, 7]) {
    const s = { kind, seed: 5, dur, density: 0.5, pitch: 0, distance: 0.2 };
    const a = A.renderTexture(s, SR), b = A.renderTexture(s, SR), c = A.renderTexture({ ...s, seed: 6 }, SR);
    let pk = 0, fin = true;
    for (let i = 0; i < a.left.length; i++) { pk = Math.max(pk, Math.abs(a.left[i]), Math.abs(a.right[i])); fin &&= Number.isFinite(a.left[i]) && Number.isFinite(a.right[i]); }
    const same = a.left.every((x, i) => x === b.left[i] && a.right[i] === b.right[i]);
    const other = a.left.some((x, i) => x !== c.left[i]);
    if (!(fin && a.left.length === dur * SR && rms(a.left) > 0.003 && pk <= 0.8 + 1e-6 && same && other)) bad.push({ kind, dur, rms: rms(a.left).toFixed(4), pk: pk.toFixed(2), fin, same, other });
  }
  t.eq(bad, [], 'chaque texture d’horreur (1 s et 7 s) : elle sonne, à la bonne durée, sans dépasser, même graine = même son, autre graine = autre son');
  const near = A.renderTexture({ kind: 'chains', seed: 3, dur: 4, distance: 0 }, SR), far = A.renderTexture({ kind: 'chains', seed: 3, dur: 4, distance: 1 }, SR);
  const pkOf = d => d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  t.ok(bright(far.left) < bright(near.left) * 0.6 && pkOf(far.left) < pkOf(near.left), 'distance : les chaînes au loin plus sourdes et moins fortes', { brillance: [bright(near.left), bright(far.left)].map(x => x.toFixed(3)), crête: [pkOf(near.left), pkOf(far.left)].map(x => x.toFixed(2)) });
  const lo = A.renderTexture({ kind: 'bones', seed: 3, dur: 3, pitch: -12, distance: 0 }, SR), hi = A.renderTexture({ kind: 'bones', seed: 3, dur: 3, pitch: 12, distance: 0 }, SR);
  t.ok(lo.left.some((x, i) => x !== hi.left[i]), 'la hauteur change le son');
  t.ok(document.querySelector('#tex-kind')?.options.length === A.TEXTURE_KINDS.length, 'fenêtre : les quinze textures au choix');

  // ---- Banque Tomb ----
  const bank = A.libManifest.banks.find(b => b.name === 'Tomb');
  const hits = bank?.pads.filter(Boolean) ?? [];
  t.ok(bank?.library && bank.pads.length === 40, 'banque « Tomb » dans la bibliothèque');
  t.eq(hits.map(p => p.file), ['coffin-nail', 'giant-step', 'stone-slab', 'chain', 'shovel', 'bone-1', 'bone-2', 'vertebra', 'bone-snap', 'heart-1', 'heart-2'].map(f => `tomb/${f}.flac`),
    'onze coups : clou, pas, dalle, chaîne, pelletée, os ×3, os brisé, cœur ×2');
  const ac = new OfflineAudioContext(1, 1, 44100);
  const decoded = await Promise.all(hits.map(async p => ac.decodeAudioData(await (await fetch(`sounds/${p.file}`)).arrayBuffer())));
  const info = decoded.map(b => { const d = b.getChannelData(0); let pk = 0; for (const x of d) pk = Math.max(pk, Math.abs(x)); return { dur: +b.duration.toFixed(2), pk: +pk.toFixed(2) }; });
  t.ok(info.every(x => x.dur > 0.1 && x.dur < 2 && x.pk > 0.8 && x.pk < 0.95), 'chaque fichier se lit : un coup bref, crête près de −1 dBFS', info);
  const cat = await (await fetch('sounds/library.json')).json();
  t.eq(cat.sounds.filter(s => s.file.startsWith('tomb/')).length, 11, 'rangés dans l’arbre de la bibliothèque');

  // ---- Piano désaccordé ----
  async function render(id, notes, dur, cfg) {
    const ctx = new OfflineAudioContext(2, Math.ceil(dur * SR), SR);
    const e = new A.Engine(ctx);
    const out = ctx.createGain();
    out.connect(ctx.destination);
    const patch = A.presetPatch(id);
    notes.forEach((n, i) => {
      e.noteOn(n.note, n.vel ?? 0.8, n.at, `k${i}`, { ...patch, cfg: { ...patch.cfg, ...cfg }, seed: n.seed ?? 7 + i }, out);
      e.noteOff(n.note, false, n.at + n.len, `k${i}`);
    });
    return (await ctx.startRendering()).getChannelData(0);
  }
  t.eq(A.presetById('broken_piano')?.family, 'keys', 'piano désaccordé dans les Claviers');
  t.ok(/Out-of-tune piano|Piano désaccordé/.test(A.t('preset.broken_piano')), 'nommé');
  // Écart de chaque touche (une seule corde, sans ondulation, pour le mesurer) : propre à la touche, le même d'une frappe à l'autre.
  const one = { second: null, wow: 0 };
  const offs = [], again = [];
  for (const note of [45, 48, 50, 53, 55, 57, 60, 62]) {
    const f = 440 * 2 ** ((note - 69) / 12);
    const cents = d => 1200 * Math.log2(pitchOf(d, Math.round(0.3 * SR), 6000, f) / f);
    offs.push(+cents(await render('broken_piano', [{ note, at: 0.02, len: 1, seed: 3 }], 1.1, one)).toFixed(1));
    again.push(+cents(await render('broken_piano', [{ note, at: 0.02, len: 1, seed: 99 }], 1.1, one)).toFixed(1));
  }
  t.ok(offs.every(c => Math.abs(c) < 17) && Math.max(...offs) - Math.min(...offs) > 8, 'chaque touche fausse à sa façon (au plus ±15 centièmes)', offs);
  t.ok(offs.every((c, i) => Math.abs(c - again[i]) < 1.5), 'toujours le même écart pour la même touche', { frappe1: offs, frappe2: again });
  // Deuxième corde : elle bat (le niveau fluctue plus qu'avec une seule corde).
  const flutter = d => { const w = Math.round(0.02 * SR), r = []; for (let i = Math.round(0.3 * SR); i + w < Math.round(2.3 * SR); i += w) r.push(rms(d.subarray(i, i + w))); const m = r.reduce((s, x) => s + x, 0) / r.length;
    let dev = 0; for (let k = 2; k < r.length - 2; k++) dev += Math.abs(r[k] - (r[k - 2] + r[k - 1] + r[k] + r[k + 1] + r[k + 2]) / 5); return dev / r.length / m; };
  const single = await render('broken_piano', [{ note: 50, at: 0.02, len: 2.5 }], 2.5, { wow: 0, second: null }), double = await render('broken_piano', [{ note: 50, at: 0.02, len: 2.5 }], 2.5, { wow: 0 });
  t.ok(flutter(double) > flutter(single) * 1.5, 'la deuxième corde bat contre la première', [flutter(single), flutter(double)].map(x => x.toFixed(4)));
  const r1 = await render('broken_piano', [{ note: 45, at: 0.02, len: 1 }, { note: 52, at: 0.4, len: 1 }], 1.6), r2 = await render('broken_piano', [{ note: 45, at: 0.02, len: 1 }, { note: 52, at: 0.4, len: 1 }], 1.6);
  t.ok(r1.every((x, i) => x === r2[i]) && r1.every(Number.isFinite), 'deux rendus identiques, sans NaN');

  // ---- Débit naturel ----
  const vsr = 22050;
  const tone = n => Float32Array.from({ length: n }, (_, i) => 0.3 * Math.sin(2 * Math.PI * 160 * i / vsr) * Math.min(1, i / 200, (n - i) / 200));
  let lastPh = null;
  A.setVoiceBackend({
    phonemize: async lines => lines.map(l => [...l.toLowerCase().replace(/[^a-z ,.]/g, '')].concat(' ')),
    synth: async (model, ph, { length = 1 }) => { lastPh = ph; return { data: tone(Math.round(vsr * 0.06 * ph.length * length)), sr: vsr }; },
  });
  const notes = [{ t: 2, len: 1, note: 60 }, { t: 3, len: 1, note: 62 }];
  const base = { model: 'fr-siwis', speaker: 0, mode: 'whisper', choir: 1, phrase: false, seed: 3 };
  const text = 'la terre, sur moi';
  const onNotes = await A.renderVoice(text, notes, 4, 120, base);
  const nat = await A.renderVoice(text, notes, 4, 120, { ...base, pace: 'natural', rate: 1 });
  const fast = await A.renderVoice(text, notes, 4, 120, { ...base, pace: 'natural', rate: 2 });
  t.ok(!onNotes.natural && onNotes.syllables[0].notes[0].t === 2 * 0.5, 'par défaut : une syllabe par note (comme avant)');
  t.ok(nat.natural && lastPh.join('').includes(','), 'débit naturel : le texte entier d’une traite, ponctuation comprise', lastPh?.join(''));
  const onset = r => { const d = r.left; let i = 0; while (i < d.length && Math.abs(d[i]) < 0.01) i++; return i / r.sr - r.pre; };
  t.ok(Math.abs(onset(nat)) < 0.02, 'dit dès le début du bloc (les notes ne placent que le départ)', onset(nat).toFixed(3));
  const len = r => { const d = r.left; let i = d.length - 1; while (i > 0 && Math.abs(d[i]) < 0.01) i--; return i / r.sr - r.pre; };
  t.ok(Math.abs(len(fast) / len(nat) - 0.5) < 0.08, 'vitesse 2 : deux fois plus court', [len(nat), len(fast)].map(x => x.toFixed(2)));
  const nat2 = await A.renderVoice(text, notes, 4, 120, { ...base, pace: 'natural', rate: 1 });
  t.ok(nat.left.every((x, i) => x === nat2.left[i]), 'deux rendus identiques');
  t.ok(!(await A.renderVoice(text, notes, 4, 120, { ...base, mode: 'sing', pace: 'natural' })).natural, 'chanté : toujours sur les notes');
  A.setVoiceBackend(null);
  t.eq([A.mergeVoiceState({}).pace, A.mergeVoiceState({}).rate], ['notes', 1], 'ancien projet : une syllabe par note');
  t.eq(A.mergeVoiceState({ pace: 'natural', rate: 9 }).rate, 2, 'vitesse ramenée entre 0,5 et 2');
  // Fenêtre : Diction en scandé et chuchoté, Vitesse avec le débit naturel.
  const S = A.state, keep = { ...S.voice };
  A.wm.toggle('voice', true);
  await t.wait(50);
  const vis = () => ['.voice-pace', '.voice-rate'].map(c => !document.querySelector(`#voice ${c}`).hidden);
  Object.assign(S.voice, { mode: 'sing', pace: 'natural' }); A.renderVoiceWin();
  const sing = vis();
  Object.assign(S.voice, { mode: 'whisper', pace: 'notes' }); A.renderVoiceWin();
  const wn = vis();
  Object.assign(S.voice, { mode: 'whisper', pace: 'natural' }); A.renderVoiceWin();
  const wnat = vis();
  t.eq({ sing, wn, wnat }, { sing: [false, false], wn: [true, false], wnat: [true, true] }, 'fenêtre : Diction en scandé / chuchoté, Vitesse avec le débit naturel');
  Object.assign(S.voice, keep); A.renderVoiceWin();
}
