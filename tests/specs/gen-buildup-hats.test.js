// Designer de montée : charleys qui se resserrent (de la noire à la triple croche, crescendo, ouverture et volume) et
// cymbale à l'envers calée sur le drop ; éteints par défaut (montées d'avant inchangées) ; même son à chaque fois.
export default async function (t, A) {
  const sr = A.engine.ctx.sampleRate, bpm = 180, bd = 60 / bpm;
  const d0 = A.defaultBuildup(), old = A.mergeBuildup({ bars: 8, noise: true });
  t.ok(!d0.hats && !d0.revcym && !old.hats && !old.revcym, 'éteints par défaut et dans les anciens réglages');
  const m = A.mergeBuildup({ hats: true, hatsOpen: 3, hatsLevel: 0.5, revcym: true, revLen: 8 });
  t.eq([m.hats, m.hatsOpen, m.hatsLevel, m.revcym, m.revLen], [true, 1, 0.5, true, 8], 'réglages gardés (bornés)');

  const opts = { ...d0, bars: 4, gap: 1, noise: false, tone: false, snare: false, sub: false, impact: false, hats: true, hatsOpen: 0, revcym: true, revLen: 2 };
  const parts = await A.buildupParts(opts, bpm, sr);
  t.eq(parts.map(p => [p.id, p.start]), [['hats', -16], ['revcym', -2]], 'charleys sur la montée, cymbale 2 temps avant le drop');
  // Charleys : coups comptés dans le premier et le dernier quart (noires puis triples croches).
  const h = parts[0].buffer.getChannelData(0), q = 15 * bd / 4;
  const env = (a, b) => { const w = Math.round(0.001 * sr), out = []; for (let i = Math.round(a * sr); i < Math.round(b * sr); i += w) { let s = 0; for (let k = 0; k < w; k++) s = Math.max(s, Math.abs(h[i + k] ?? 0)); out.push(s); } return out; };
  const onsets = (a, b) => { const e = env(a, b), top = Math.max(...e); let n = 0, up = false; for (const v of e) { if (!up && v > top * 0.5) { n++; up = true; } else if (up && v < top * 0.15) up = false; } return n; };
  const first = onsets(0, q), last = onsets(3 * q, 4 * q);
  t.ok(first >= 3 && first <= 5 && last >= 6 * first, 'de la noire à la triple croche', [first, last]);
  const peak = (a, b) => Math.max(...env(a, b));
  t.ok(peak(3 * q, 4 * q) > 1.5 * peak(0, q), 'crescendo');
  // Ouverture : entre deux noires, un charley ouvert sonne encore.
  const openP = await A.buildupParts({ ...opts, revcym: false, hatsOpen: 1 }, bpm, sr);
  const o = openP[0].buffer.getChannelData(0), rms = (d, a, b) => { let s = 0; for (let i = Math.round(a * sr); i < Math.round(b * sr); i++) s += d[i] * d[i]; return Math.sqrt(s / Math.round((b - a) * sr)); };
  t.ok(rms(o, 0.15, 0.3) > 4 * rms(h, 0.15, 0.3), 'ouverts : ils sonnent plus longtemps', [rms(o, 0.15, 0.3), rms(h, 0.15, 0.3)]);
  // Cymbale à l'envers : 2 temps, elle monte et finit au drop.
  const c = parts[1].buffer, cd = c.getChannelData(0), len = c.duration;
  t.near(len, 2 * bd, 0.002, 'durée : 2 temps');
  t.ok(rms(cd, len * 0.88, len * 0.98) > 5 * rms(cd, 0, len * 0.1), 'elle monte jusqu’au drop');
  const again = await A.buildupParts(opts, bpm, sr);
  t.ok(again[0].buffer.getChannelData(0).every((v, i) => v === h[i]) && again[1].buffer.getChannelData(0).every((v, i) => v === cd[i]), 'même son à chaque fois');
}
