// Lumières du contrôleur DJ (Party Mix simulée) : réglage Lumières de la liste des appareils. Musique : la lumière 1
// suit les basses, la 2 les médiums, la 3 les aigus de la sortie générale ; Éteintes : tout à 0 ; gardé dans les réglages.
export default async function (t, A) {
  const S = A.state, E = A.engine, hub = A.midiHub;
  const dev = 'Party Mix MIDI';
  const sent = [];
  hub.inputs = [{ name: dev }];
  hub.outputs = [{ name: dev, send: m => sent.push([...m]) }];
  hub.emit('connection', { inputs: [dev], outputs: [dev] });
  await t.wait(150);
  const light = cc => { for (let i = sent.length - 1; i >= 0; i--) if (sent[i][0] === 0xb0 && sent[i][1] === cc) return sent[i][2]; return 0; };
  t.eq(S.decks.lights, 'tempo', 'par défaut : au tempo (comme avant)');

  // Le choix dans la liste des appareils.
  A.toggleDevices();
  const sel = document.querySelector('.dev-lights');
  t.ok(sel && [...sel.options].map(o => o.value).join() === 'tempo,music,off', 'liste des appareils : Lumières (Tempo, Musique, Éteintes)');
  sel.value = 'music';
  sel.dispatchEvent(new Event('change'));
  t.eq(S.decks.lights, 'music', 'mode Musique choisi');

  // Des coups (comme un kick ou un charley) dans la sortie générale : la lumière de leur bande bat avec eux.
  const maxOf = (from, cc) => Math.max(0, ...sent.slice(from).filter(m => m[0] === 0xb0 && m[1] === cc).map(m => m[2]));
  const hits = async hz => {
    const o = E.ctx.createOscillator(), g = E.ctx.createGain();
    o.frequency.value = hz;
    g.gain.value = 0;
    const t0 = E.ctx.currentTime + 0.05;
    for (let i = 0; i < 6; i++) { g.gain.setTargetAtTime(0.5, t0 + i * 0.25, 0.004); g.gain.setTargetAtTime(0, t0 + i * 0.25 + 0.08, 0.01); }   // attaques douces : pas de clic dans les autres bandes
    o.connect(g).connect(E.master);
    const from = sent.length;
    o.start();
    await t.wait(1600);
    o.stop();
    o.disconnect();
    await t.wait(600);
    return [maxOf(from, 0x40), maxOf(from, 0x42), maxOf(from, 0x43)];
  };
  const low = await hits(70);
  t.ok(low[0] > 24 && low[0] > low[2], 'des coups graves font battre la lumière 1 (basses)', low);
  const high = await hits(6000);
  t.ok(high[2] > 24 && high[2] > high[0], 'des coups aigus font battre la lumière 3 (aigus)', high);
  const mid = await hits(800);
  t.ok(mid[1] > 24 && mid[1] >= mid[0] && mid[1] >= mid[2], 'des coups médiums font battre la lumière 2 (médiums)', mid);
  // Un son fort et continu : la lumière s'allume à son arrivée, puis retombe (elle ne reste pas allumée).
  const o = E.ctx.createOscillator();
  o.frequency.value = 70;
  o.connect(E.master);
  o.start();
  await t.wait(2500);
  t.ok(light(0x40) <= 16, 'son continu : la lumière 1 retombe', light(0x40));
  o.stop();
  o.disconnect();
  await t.wait(400);

  // Tempo : sans platine qui joue, les lumières battent sur les temps du projet quand la timeline joue.
  S.decks.lights = 'tempo';
  const from = sent.length;
  A.tlToggle();
  await t.wait(1200);
  A.tlToggle();
  t.ok([0x40, 0x42, 0x43].some(cc => maxOf(from, cc) > 24), 'Tempo : la timeline qui joue fait clignoter les lumières');
  await t.wait(300);

  // Éteintes, et gardé.
  S.decks.lights = 'off';
  await hits(70);
  t.ok(light(0x40) === 0 && light(0x42) === 0 && light(0x43) === 0, 'Éteintes : tout à 0');
  t.eq(A.mergeDecksState({ lights: 'music' }).lights, 'music', 'le réglage est relu à l\'ouverture');
  t.eq(A.mergeDecksState({ lights: 'disco' }).lights, 'tempo', 'valeur inconnue : au tempo');
  S.decks.lights = 'tempo';
  hub.inputs = []; hub.outputs = [];
  hub.emit('connection', { inputs: [], outputs: [] });
}
