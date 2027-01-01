// Réverbe à lieux : Salle (celle d'avant, inchangée), Dolmen (courte, réflexions nettes), Grotte (sombre), Nef (pré-délai,
// longue), Plaque (claire, sans pré-délai) ; réponse chargée (WAV de l'utilisateur) ramenée à la fréquence du contexte ;
// coupée net avec un lieu ; même réponse à chaque fois.
export default async function (t, A) {
  const SR = 48000, ctx = new OfflineAudioContext(2, SR, SR);
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const ch = b => b.getChannelData(0);
  t.eq(A.cleanInsert({ type: 'reverb', p: { size: 2, mix: 0.3 } }).p.room, 0, 'ancien projet : la salle');
  t.ok(same(ch(A.impulse(ctx, 2)), ch(A.impulse(ctx, 2, null, 0))), 'salle : la réponse d’avant');
  const R = k => A.impulse(ctx, 2, null, k);
  const [hall, dolmen, cave, nave, plate] = [0, 1, 2, 3, 4].map(R);
  t.ok(same(ch(R(1)), ch(dolmen)) && same(ch(R(2)), ch(cave)), 'même réponse à chaque fois');
  t.ok(dolmen.duration < 0.5 * hall.duration && nave.duration > hall.duration, 'dolmen court, nef longue (s)', [dolmen.duration, hall.duration, nave.duration]);
  // Réflexion nette du dolmen à 3,1 ms après le pré-délai de 2 ms ; la queue entre deux réflexions plus faible.
  const d = ch(dolmen), near = Math.max(...Array.from(d.subarray(Math.round(0.0048 * SR), Math.round(0.0054 * SR)), Math.abs));
  const tail = Math.max(...Array.from(d.subarray(Math.round(0.0056 * SR), Math.round(0.007 * SR)), Math.abs));
  t.ok(near > 1.5 * tail, 'dolmen : réflexions nettes au-dessus de la queue', [near, tail]);
  // Nef : rien pendant le pré-délai.
  const nv = ch(nave), pre = Math.max(...Array.from(nv.subarray(0, Math.round(0.03 * SR)), Math.abs));
  t.ok(pre === 0, 'nef : pré-délai (silence au début)');
  // Grotte plus sombre que la plaque : différence d'un échantillon à l'autre (aigus) rapportée au niveau.
  const bright = b => { const x = ch(b); let hf = 0, e = 0; for (let i = 1; i < Math.min(x.length, SR / 2); i++) { hf += (x[i] - x[i - 1]) ** 2; e += x[i] ** 2; } return hf / e; };
  t.ok(bright(cave) < 0.4 * bright(plate), 'grotte sombre, plaque claire', [bright(cave), bright(plate)]);
  // Coupée net avec un lieu : hold + close.
  const g = A.impulse(ctx, 2, { hold: 0.2, close: 0.05 }, 4);
  t.ok(Math.abs(g.duration - 0.25) < 0.002, 'plaque coupée net : 250 ms', g.duration);
  // Réponse chargée : un WAV à 44,1 kHz, mono, ramené à 48 kHz en stéréo ; sans fichier : la salle.
  const src = new OfflineAudioContext(1, 44100, 44100).createBuffer(1, 22050, 44100);
  src.getChannelData(0)[0] = 1; src.getChannelData(0)[4410] = 0.5;
  A.setInsertIr(id => (id === 'user:test-ir' ? src : null), () => null);
  const ir = A.impulse(ctx, 2, null, A.ROOMS.length, 'user:test-ir');
  t.ok(ir.numberOfChannels === 2 && Math.abs(ir.duration - 0.5) < 0.001 && Math.abs(ch(ir)[4800] - 0.5) < 0.01, 'réponse chargée : rééchantillonnée, stéréo', [ir.duration, ch(ir)[4800]]);
  t.ok(same(ch(A.impulse(ctx, 2, null, A.ROOMS.length, 'user:absent')), ch(hall)), 'réponse introuvable : la salle');
  t.eq(A.cleanInsert({ type: 'reverb', p: { room: 5, ir: 'user:test-ir', irName: 'Église' } }).p.ir, 'user:test-ir', 'la réponse est gardée dans le projet');
  // Dans l'insert : le lieu s'entend (son différent de la salle).
  const render = async room => {
    const c = new OfflineAudioContext(1, SR, SR), f = { type: 'reverb', p: { ...A.newFx('reverb').p, room, mix: 1 } };
    const node = A.buildInsert(c, f); node.update(f.p);
    const b = c.createBuffer(1, SR, SR); b.getChannelData(0)[100] = 1;
    const s = c.createBufferSource(); s.buffer = b; s.start(); s.connect(node.input); node.output.connect(c.destination);
    return (await c.startRendering()).getChannelData(0);
  };
  const a = await render(0), b = await render(1);
  t.ok(!same(a, b) && b.some(v => Math.abs(v) > 1e-3), 'dans l’insert : le dolmen remplace la salle');
  A.setInsertIr(id => A.bufferCache.get(id) ?? null, A.loadSound);   // celui de l'application
}
