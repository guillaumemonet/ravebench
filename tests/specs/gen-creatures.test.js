// Petites créatures : textures « ricanements » et « petits pas » (graine, densité, hauteur, distance) ; les pas tombent sur
// les croches du tempo ; les textures d'avant gardent leur place.
export default async function (t, A) {
  const sr = 48000;
  t.eq(A.TEXTURE_KINDS.slice(-3, -1), ['laugh', 'steps'], 'deux textures ajoutées à la fin, avant le ressac (les graines des autres ne bougent pas)');
  const rms = d => Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length);
  const bad = [];
  for (const kind of ['laugh', 'steps']) {
    const s = { kind, seed: 4, dur: 6, density: 0.5, pitch: 0, distance: 0.2, bpm: 200 };
    const a = A.renderTexture(s, sr), b = A.renderTexture(s, sr), c = A.renderTexture({ ...s, seed: 5 }, sr);
    let pk = 0; for (const x of a.left) pk = Math.max(pk, Math.abs(x));
    if (!(a.left.length === 6 * sr && rms(a.left) > 0.005 && pk <= 0.8 + 1e-6 && a.left.every(Number.isFinite) && a.left.every((x, i) => x === b.left[i]) && a.left.some((x, i) => x !== c.left[i]))) bad.push(kind);
  }
  t.eq(bad, [], 'elles sonnent, sans dépasser ; même graine = même son, autre graine = autre son');

  // Petits pas : l'énergie revient toutes les croches (période = 30 / bpm).
  const period = (d, bpm) => {
    const w = Math.round(sr * 0.005), env = [];
    for (let i = 0; i + w < d.length; i += w) { let e = 0; for (let j = i; j < i + w; j++) e += d[j] * d[j]; env.push(e); }
    const m = env.reduce((s, x) => s + x, 0) / env.length, z = env.map(x => x - m);
    const ac = lag => { let s = 0; for (let i = 0; i + lag < z.length; i++) s += z[i] * z[i + lag]; return s; };
    const want = Math.round(30 / bpm / 0.005);
    return ac(want) / ac(0) - ac(Math.round(want * 1.5)) / ac(0);
  };
  const st150 = A.renderTexture({ kind: 'steps', seed: 2, dur: 8, density: 0.3, distance: 0, bpm: 150 }, sr);
  const st300 = A.renderTexture({ kind: 'steps', seed: 2, dur: 8, density: 0.3, distance: 0, bpm: 300 }, sr);
  t.ok(period(st150.left, 150) > 0.1 && period(st300.left, 300) > 0.1, 'petits pas : sur les croches du tempo (150 et 300 BPM)', [period(st150.left, 150), period(st300.left, 300)].map(x => x.toFixed(2)));
  const bright = d => { let e = 0, de = 0; for (let i = 1; i < d.length; i++) { e += d[i] * d[i]; de += (d[i] - d[i - 1]) ** 2; } return de / e; };
  const lo = A.renderTexture({ kind: 'laugh', seed: 2, dur: 5, pitch: -7, distance: 0 }, sr), hi = A.renderTexture({ kind: 'laugh', seed: 2, dur: 5, pitch: 7, distance: 0 }, sr);
  const f0 = d => A.medianF0(A.pitchTrack(d, sr));
  t.ok(f0(hi.left) > f0(lo.left) * 1.8, 'ricanements : plus haut = voix plus aiguë (créature plus petite)', [f0(lo.left), f0(hi.left)].map(x => x.toFixed(0)));
  t.eq(A.mergeTexture({ kind: 'steps', bpm: 999 }).bpm, undefined, 'tempo hors limites ignoré');
  t.ok(document.querySelector('#tex-kind')?.options.length === A.TEXTURE_KINDS.length, 'au choix dans la fenêtre');
}
