// Bloc d'effet « glitch » : chaque tranche fait l'action tirée de la graine (passer, rejouer, envers, octave haut ou bas,
// sauter), la même quand la lecture part du milieu du bloc ; transparent hors du bloc ; rendu identique deux fois.
import * as F from '../../js/trackfx.js';

export default async function (t) {
  const A = F;
  const sr = 48000, bd = 0.5, div = 16, sb = 4 / div, sl = bd * sb;   // tranche : 1/16 = 0,125 s
  t.eq(A.FX_TYPES.glitch.family, 'time', 'type glitch (famille temps)');
  t.ok(A.FX_BANK.some(b => b.fx === 'glitch'), 'dans la banque d\'effets');

  // Entrée : une rampe (valeur = temps en s) ; la pente de la sortie dit l'action : 1 passer ou rejouer (valeurs d'avant),
  // -1 envers, 2 octave haut, 0,5 octave bas, 0 sauter.
  const render = async (seed, prob, t0, t1, off) => {
    const ctx = new OfflineAudioContext(2, sr * 4, sr);
    await A.loadGlitchWorklet(ctx);
    const buf = ctx.createBuffer(1, sr * 4, sr), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = i / sr;
    const src = ctx.createBufferSource(); src.buffer = buf;
    const chain = new A.TrackChain(ctx, { reverbIn: ctx.createGain(), delayIn: ctx.createGain() }, ctx.destination);
    const block = A.cleanFx({ fx: 'glitch', start: 0, len: 8, p: { div, prob, seed } });
    chain.sync([block]);
    src.connect(chain.input); src.start(0);
    chain.play(block, t0, t1, bd, off);
    return (await ctx.startRendering()).getChannelData(0);
  };
  const t0 = 0.5, t1 = 3.5;
  const out = await render(7, 0.8, t0, t1, 0);
  // (octave haut : la tranche est lue deux fois, saut à mi-tranche : mesuré avant)
  const slope = (o, a, act) => { const [u, v] = act === 3 ? [0.1, 0.4] : [0.3, 0.7], i = Math.round((a + sl * u) * sr), j = Math.round((a + sl * v) * sr); return (o[j] - o[i]) / ((j - i) / sr); };
  const lvl = (o, a) => o[Math.round((a + sl * 0.5) * sr)];
  const want = { 0: 1, 1: 1, 2: -1, 3: 2, 4: 0.5, 5: 0 }, bad = [], seen = new Set();
  for (let k = 0; t0 + (k + 1) * sl <= t1; k++) {
    const a = t0 + k * sl, act = A.glitchAction(7, k, 0.8), s = slope(out, a, act), mid = a + sl * 0.5;
    seen.add(act);
    let ok = Math.abs(s - want[act]) < 0.05;
    if (act === 0) ok = ok && Math.abs(lvl(out, a) - mid) < 0.01;            // passer : le son du moment
    if (act === 1) ok = ok && Math.abs(lvl(out, a) - (mid - sl)) < 0.01;     // rejouer : la tranche d'avant
    if (act === 5) ok = ok && Math.abs(lvl(out, a)) < 1e-4;
    if (!ok) bad.push([k, act, +s.toFixed(3)]);
  }
  t.eq(bad, [], 'chaque tranche fait son action (pente / niveau de la rampe)');
  t.ok(seen.size >= 5, 'toutes sortes d\'actions avec une probabilité de 0,8', [...seen]);
  t.ok(Math.abs(out[Math.round(0.3 * sr)] - 0.3) < 1e-6 && Math.abs(out[Math.round(3.7 * sr)] - 3.7) < 1e-3, 'hors du bloc : le son passe tel quel');

  // Lecture partie au milieu : 6 tranches déjà passées, les suivantes font les mêmes actions qu'au début.
  const mid = await render(7, 0.8, 1, 3.5, 6 * sb), bad2 = [];
  for (let k = 7; k < 18; k++) {
    const a = 1 + (k - 6) * sl, act = A.glitchAction(7, k, 0.8);
    if (Math.abs(slope(mid, a, act) - want[act]) > 0.05) bad2.push(k);
  }
  t.eq(bad2, [], 'lecture partie du milieu du bloc : mêmes actions aux mêmes tranches');
  const again = await render(7, 0.8, t0, t1, 0);
  t.ok(out.every((x, i) => x === again[i]), 'rendu identique d\'une fois sur l\'autre');
  const none = Array.from({ length: 200 }, (_, k) => A.glitchAction(3, k, 0.05)).filter(Boolean).length;
  const lots = Array.from({ length: 200 }, (_, k) => A.glitchAction(3, k, 1)).filter(Boolean).length;
  t.ok(none < 25 && lots === 200, 'probabilité : rare à 0,05, toujours à 1', [none, lots]);
}
