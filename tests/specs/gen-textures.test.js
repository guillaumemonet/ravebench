// Textures organiques : chaque texture sonne, sans dépasser ; même graine = même son, autre graine = autre son ; la
// densité ajoute des évènements, la hauteur déplace le spectre, la distance assourdit ; Générer pose un bloc audio à la
// tête de lecture ; une ancienne sauvegarde (sans réglages de textures) s'ouvre avec les réglages par défaut.
export default async function (t, A) {
  const sr = 48000;
  const rms = d => Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length);
  const bright = d => { let e = 0, de = 0; for (let i = 1; i < d.length; i++) { e += d[i] * d[i]; de += (d[i] - d[i - 1]) ** 2; } return de / e; };
  const ok = [];
  for (const kind of A.TEXTURE_KINDS) {
    const { left, right } = A.renderTexture({ kind, seed: 4, dur: 6, density: 0.5, pitch: 0, distance: 0.2 }, sr);
    let pk = 0; for (let i = 0; i < left.length; i++) pk = Math.max(pk, Math.abs(left[i]), Math.abs(right[i]));
    ok.push([kind, left.length === 6 * sr && rms(left) > 0.005 && pk <= 0.8 + 1e-6 && !left.some(Number.isNaN)]);
  }
  t.ok(ok.every(([, v]) => v), 'toutes les textures : elles sonnent, à la bonne durée, sans dépasser', ok);

  const a = A.renderTexture({ kind: 'mud', seed: 9, dur: 3 }, sr), b = A.renderTexture({ kind: 'mud', seed: 9, dur: 3 }, sr), c = A.renderTexture({ kind: 'mud', seed: 10, dur: 3 }, sr);
  t.ok(a.left.every((x, i) => x === b.left[i] && a.right[i] === b.right[i]), 'même graine : identique');
  t.ok(a.left.some((x, i) => x !== c.left[i]), 'autre graine : autre son');

  // Densité : plus de gouttes = plus d'énergie avant normalisation (on compare des fenêtres actives).
  const active = d => { let n = 0; const w = 480; for (let i = 0; i + w <= d.length; i += w) { let e = 0; for (let j = i; j < i + w; j++) e += d[j] * d[j]; if (Math.sqrt(e / w) > 0.01) n++; } return n; };
  const sparse = A.renderTexture({ kind: 'drops', seed: 2, dur: 8, density: 0.05, distance: 0 }, sr), dense = A.renderTexture({ kind: 'drops', seed: 2, dur: 8, density: 1, distance: 0 }, sr);
  t.ok(active(dense.left) > active(sparse.left) * 2, 'densité : plus d’évènements', [active(sparse.left), active(dense.left)]);
  const lo = A.renderTexture({ kind: 'insects', seed: 2, dur: 4, pitch: -12, distance: 0 }, sr), hi = A.renderTexture({ kind: 'insects', seed: 2, dur: 4, pitch: 12, distance: 0 }, sr);
  t.ok(bright(hi.left) > bright(lo.left) * 1.5, 'hauteur : le spectre monte', [bright(lo.left), bright(hi.left)].map(x => x.toFixed(3)));
  const near = A.renderTexture({ kind: 'water', seed: 2, dur: 4, distance: 0 }, sr), far = A.renderTexture({ kind: 'water', seed: 2, dur: 4, distance: 1 }, sr);
  t.ok(bright(far.left) < bright(near.left) * 0.5 && rms(far.left) < rms(near.left), 'distance : plus sourd et moins fort', { brillance: [bright(near.left), bright(far.left)].map(x => x.toFixed(3)), niveau: [rms(near.left), rms(far.left)].map(x => x.toFixed(3)) });

  t.eq(A.mergeTexture(undefined), A.textureDefaults(), 'ancienne sauvegarde : réglages par défaut');
  t.eq(A.mergeTexture({ kind: 'nope', dur: 500, density: -3, seed: 2.6 }), { ...A.textureDefaults(), dur: 60, density: 0, seed: 3 }, 'réglages hors limites ramenés');

  // Générer : bloc audio à la tête de lecture, sur une piste libre.
  const S = A.state;
  S.texture = { ...A.textureDefaults(), kind: 'breath', seed: 7, dur: 4 };
  S.tl.playhead = 8;
  const res = A.generateTextureClip();
  t.ok(res && res.clip.start === 8 && res.clip.sampleId.startsWith('rec:'), 'Générer : un bloc audio à la tête de lecture', res?.clip);
  t.eq(res.clip.len, Math.ceil(4 / (60 / S.bpm) - 1e-3), 'longueur du bloc : la durée de la texture');
  t.ok(A.bufferCache.get(res.clip.sampleId)?.duration > 3.99, 'le son du bloc est prêt');
  t.ok(document.querySelector('#tex-kind')?.options.length === A.TEXTURE_KINDS.length, 'fenêtre : toutes les textures au choix');
}
