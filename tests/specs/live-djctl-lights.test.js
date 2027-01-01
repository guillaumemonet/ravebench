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

  // Un son grave, puis un son aigu, dans la sortie générale.
  const tone = async hz => {
    const o = E.ctx.createOscillator(), g = E.ctx.createGain();
    o.frequency.value = hz;
    g.gain.value = 0.5;
    o.connect(g).connect(E.master);
    o.start();
    await t.wait(500);
    const v = [light(0x40), light(0x42), light(0x43)];
    o.stop();
    o.disconnect();
    await t.wait(700);
    return v;
  };
  const low = await tone(70);
  t.ok(low[0] > 24 && low[0] > low[2], 'un son grave allume la lumière 1 (basses)', low);
  const high = await tone(6000);
  t.ok(high[2] > 24 && high[2] > high[0], 'un son aigu allume la lumière 3 (aigus)', high);
  const mid = await tone(800);
  t.ok(mid[1] > 24 && mid[1] >= mid[0] && mid[1] >= mid[2], 'un son médium allume la lumière 2 (médiums)', mid);
  t.ok(light(0x40) <= 16 && light(0x43) <= 16, 'silence : les lumières retombent', [light(0x40), light(0x42), light(0x43)]);

  // Éteintes, et gardé.
  S.decks.lights = 'off';
  await tone(70);
  t.ok(light(0x40) === 0 && light(0x42) === 0 && light(0x43) === 0, 'Éteintes : tout à 0');
  t.eq(A.mergeDecksState({ lights: 'music' }).lights, 'music', 'le réglage est relu à l\'ouverture');
  t.eq(A.mergeDecksState({ lights: 'disco' }).lights, 'tempo', 'valeur inconnue : au tempo');
  S.decks.lights = 'tempo';
  hub.inputs = []; hub.outputs = [];
  hub.emit('connection', { inputs: [], outputs: [] });
}
