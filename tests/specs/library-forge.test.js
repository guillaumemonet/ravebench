// Banque « Forge » (métal synthétisé) : ses 12 sons, rangés dans la bibliothèque ; enclumes en trois forces (de plus en
// plus fortes) ; cloches qui gardent leur note (sol, do) pour les blocs de notes ; sons stéréo qui s'éteignent d'eux-mêmes.
export default async function (t, A) {
  const bank = A.libManifest.banks.find(b => b.name === 'Forge');
  const pads = bank?.pads.filter(Boolean) ?? [];
  t.eq(pads.map(p => p.name), ['Anvil light', 'Anvil', 'Anvil heavy', 'Sheet metal hit', 'Thunder sheet', 'Iron door', 'Rail', 'Metal pipe', 'Falling chain', 'Metal rimshot', 'Church bell', 'Death knell'], 'banque Forge : 12 sons');
  const cat = await (await fetch('sounds/library.json')).json();
  const entry = f => cat.sounds.find(s => s.file === f);
  t.ok(pads.every(p => entry(p.file)?.tags?.includes('metal')), 'chaque son est dans le catalogue (étiquette metal)');
  t.eq(['church-bell', 'knell'].map(f => [entry(`forge/${f}.flac`).type, entry(`forge/${f}.flac`).note]), [['Bells', 'G'], ['Bells', 'C']], 'cloches : Keys › Bells, avec leur note');

  const buf = async name => A.ensureBuffer(`lib:${pads.find(p => p.name === name).file}`);
  const peak = b => { let m = 0; for (let c = 0; c < b.numberOfChannels; c++) for (const v of b.getChannelData(c)) m = Math.max(m, Math.abs(v)); return m; };
  const anv = await Promise.all(['Anvil light', 'Anvil', 'Anvil heavy'].map(buf));
  t.ok(peak(anv[0]) < peak(anv[1]) && peak(anv[1]) < peak(anv[2]), 'enclume : trois forces de plus en plus fortes', anv.map(peak));
  const bell = await buf('Church bell'), knell = await buf('Death knell');
  t.ok(bell.numberOfChannels === 2 && bell.duration > 6 && knell.duration > bell.duration, 'cloches stéréo, le glas plus long', [bell.duration, knell.duration]);
  t.eq([A.guessRoot(bell, 7) % 12, A.guessRoot(knell, 0) % 12], [7, 0], 'cloches jouées en notes : sol et do comme note de base');
  // Chaque son finit dans le silence (fondu final, pas de coupure).
  const ends = [];
  for (const p of pads) {
    const b = await A.ensureBuffer(`lib:${p.file}`), d = b.getChannelData(0), n = Math.round(b.sampleRate * 0.01);
    let e = 0; for (let i = d.length - n; i < d.length; i++) e = Math.max(e, Math.abs(d[i]));
    ends.push(e);
  }
  t.ok(ends.every(e => e < 0.01), 'chaque son s’éteint sans être coupé', ends.map(e => +e.toFixed(4)));
  t.eq(A.soundName('Death knell'), document.documentElement.lang === 'fr' ? 'Glas' : 'Death knell', 'noms traduits');
}
