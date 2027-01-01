// Textures : ressac (vagues sur une côte : période, force, galets, distance) et vent avec feuillage. Le vent sans
// feuillage est celui d'avant ; les autres sortes gardent leur graine (le ressac s'ajoute à la fin) ; même son à chaque fois.
export default async function (t, A) {
  const sr = 24000;
  t.eq(A.TEXTURE_KINDS.at(-1), 'surf', 'ressac ajouté à la fin (les graines des autres sortes ne bougent pas)');
  const d = A.mergeTexture({ kind: 'wind', seed: 3 });
  t.eq([d.foliage, d.period, d.force, d.pebbles], [0, 9, 0.6, 0.4], 'anciens réglages : pas de feuillage');
  const R = s => A.renderTexture({ seed: 5, dur: 6, distance: 0, ...s }, sr).left;
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
  const wind = R({ kind: 'wind' });
  t.ok(same(wind, R({ kind: 'wind', foliage: 0 })), 'vent sans feuillage : le même qu’avant');
  // Aigus : énergie de la différence d'un échantillon à l'autre rapportée à l'énergie.
  const hf = x => { let a = 0, b = 0; for (let i = 1; i < x.length; i++) { a += (x[i] - x[i - 1]) ** 2; b += x[i] ** 2; } return a / b; };
  const leaves = R({ kind: 'wind', foliage: 0.9 });
  t.ok(hf(leaves) > 3 * hf(wind), 'feuillage : le bruissement des feuilles (aigus)', [hf(wind), hf(leaves)]);

  // Ressac : vagues toutes les 6 s environ sur 30 s.
  const surf = A.renderTexture({ kind: 'surf', seed: 2, dur: 30, period: 6, force: 0.7, pebbles: 0.5, distance: 0 }, sr).left;
  const win = Math.round(0.25 * sr), env = [];
  for (let i = 0; i + win <= surf.length; i += win) { let s = 0; for (let k = 0; k < win; k++) s += surf[i + k] ** 2; env.push(Math.sqrt(s / win)); }
  const smooth = env.map((_, i) => env.slice(Math.max(0, i - 3), i + 4).reduce((a, b) => a + b, 0) / 7);
  const top = Math.max(...smooth);
  let peaks = 0;
  for (let i = 1; i < smooth.length - 1; i++) if (smooth[i] > 0.55 * top && smooth[i] >= smooth[i - 1] && smooth[i] > smooth[i + 1] && !smooth.slice(Math.max(0, i - 8), i).some(v => v > smooth[i])) peaks++;
  t.ok(peaks >= 3 && peaks <= 7, 'une vague toutes les 6 s environ (30 s)', peaks);
  t.ok(same(surf, A.renderTexture({ kind: 'surf', seed: 2, dur: 30, period: 6, force: 0.7, pebbles: 0.5, distance: 0 }, sr).left), 'même son à chaque fois');
  const S = s => A.renderTexture({ kind: 'surf', seed: 4, dur: 12, period: 6, distance: 0, ...s }, sr).left;
  t.ok(hf(S({ force: 1, pebbles: 0 })) > 1.3 * hf(S({ force: 0.1, pebbles: 0 })), 'force : la vague se brise plus clair');
  t.ok(hf(S({ force: 0.5, pebbles: 1 })) > 1.15 * hf(S({ force: 0.5, pebbles: 0 })), 'galets : les petits chocs du retrait');
  const far = A.renderTexture({ kind: 'surf', seed: 4, dur: 12, period: 6, force: 0.5, distance: 1 }, sr).left;
  t.ok(hf(far) < 0.6 * hf(S({ force: 0.5 })), 'au loin : plus sourd');
  // Fenêtre : les réglages du ressac seulement pour le ressac.
  A.wm.toggle('texture', true);
  await t.wait(30);
  A.state.texture.kind = 'surf'; A.renderTextureWin();
  const shown = k => !t.$(`#texture input[data-key="${k}"]`).parentElement.hidden;
  t.ok(shown('period') && shown('pebbles') && !shown('foliage') && !shown('density'), 'ressac : période, force, galets');
  A.state.texture.kind = 'wind'; A.renderTextureWin();
  t.ok(shown('foliage') && !shown('period'), 'vent : feuillage');
  A.state.texture.kind = 'mud'; A.renderTextureWin();
}
