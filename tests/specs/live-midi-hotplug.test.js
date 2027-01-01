// Branchement à chaud, commun à tous les appareils MIDI (accès MIDI simulé) : un contrôleur DJ branché alors que
// l'application tourne est reconnu, ses ports sont ouverts avant son initialisation et ses LED arrivent même si
// sa sortie apparaît après son entrée ; débranché, il disparaît avec un message, rebranché il revient.
export default async function (t, A) {
  const hub = A.midiHub;
  t.eq(A.portFamily('APC Key 25 mk2 Control'), 'apc', 'famille : APC');
  t.eq(A.portFamily('Party Mix MIDI'), 'midi', 'famille : autres appareils');

  // Accès simulé : un port s'ouvre après 60 ms, et refuse les envois tant qu'il n'est pas ouvert.
  const access = new EventTarget();
  access.inputs = new Map();
  access.outputs = new Map();
  const sent = [];
  const port = (id, name, type) => ({
    id, name, type, state: 'connected', connection: 'closed', onmidimessage: null,
    open() { return new Promise(r => setTimeout(() => { this.connection = 'open'; r(this); }, 60)); },
    close() { this.connection = 'closed'; return Promise.resolve(this); },
    send(m) { if (this.connection !== 'open') throw new Error('port pas ouvert'); sent.push([...m]); },
  });
  const plug = (map, p) => { map.set(p.id, p); access.dispatchEvent(Object.assign(new Event('statechange'), { port: p })); };
  const unplug = (map, id) => { const p = map.get(id); p.state = 'disconnected'; map.delete(id); access.dispatchEvent(Object.assign(new Event('statechange'), { port: p })); };
  await t.wait(3000);   // appareils présents au lancement : sans message pendant 3 s
  A.useMidiAccess(access);
  await hub.init();
  t.eq(hub.inputs.length, 0, 'aucun appareil au départ');

  // Branché pendant que l'application tourne : l'entrée d'abord, la sortie un peu après (comme sous Windows).
  A.wm.toggle('decks', true);
  plug(access.inputs, port('in1', 'Party Mix MIDI', 'input'));
  await t.wait(40);
  plug(access.outputs, port('out1', 'Party Mix MIDI', 'output'));
  await t.until(() => hub.outputs.length === 1 && sent.some(m => m[0] === 0x94 && m[1] === 0x00 && m[2] === 0x7f), 3000);
  t.ok(hub.inputs.length === 1 && hub.inputs[0].name === 'Party Mix MIDI', 'contrôleur branché à chaud : reconnu');
  t.ok(hub.inputs[0].connection === 'open', 'son entrée est ouverte');
  t.ok(sent.some(m => m[0] === 0x94 && m[1] === 0x00 && m[2] === 0x7f), 'ses LED arrivent une fois la sortie ouverte');
  // Un appareil qui démarre peut ignorer les premiers messages : l'état des LED est renvoyé peu après, sans appui.
  const first = sent.length;
  await t.until(() => sent.slice(first).some(m => m[0] === 0x94 && m[1] === 0x00 && m[2] === 0x7f), 4000);
  t.ok(sent.slice(first).some(m => m[0] === 0x94 && m[1] === 0x00 && m[2] === 0x7f), 'LED renvoyées peu après le branchement, sans appuyer sur une commande');
  t.ok(A.deviceList().some(d => d.kind === 'dj' && d.id === 'Party Mix MIDI'), 'liste des appareils : contrôleur DJ');

  // Ses commandes pilotent les platines.
  hub.inputs[0].onmidimessage({ data: new Uint8Array([0xbf, 0x08, 127]), timeStamp: performance.now() });
  t.near(A.state.decks.xfade, 1, 0.01, 'crossfader du contrôleur branché à chaud');
  hub.inputs[0].onmidimessage({ data: new Uint8Array([0xbf, 0x08, 64]), timeStamp: performance.now() });

  // Un clavier branché à chaud : appareil MIDI, message de branchement.
  plug(access.inputs, port('kb', 'Keystation 49', 'input'));
  await t.until(() => hub.inputs.length === 2, 3000);
  t.ok(A.deviceList().some(d => d.kind === 'midi' && d.id === 'Keystation 49'), 'clavier branché à chaud : appareil MIDI');
  t.ok(await t.until(() => /Keystation 49/.test(document.querySelector('#toast')?.textContent), 4000), 'message : appareil branché');

  // Débranchés : ils disparaissent ; rebranché, le contrôleur se réinitialise (LED renvoyées).
  unplug(access.inputs, 'kb');
  unplug(access.inputs, 'in1');
  unplug(access.outputs, 'out1');
  await t.until(() => hub.inputs.length === 0 && hub.outputs.length === 0, 3000);
  t.ok(!A.deviceList().some(d => d.id === 'Party Mix MIDI' || d.id === 'Keystation 49'), 'débranchés : retirés de la liste');
  t.ok(/débranché|disconnected/.test(document.querySelector('#toast')?.textContent), 'message : appareil débranché');
  sent.length = 0;
  plug(access.inputs, port('in2', 'Party Mix MIDI', 'input'));
  plug(access.outputs, port('out2', 'Party Mix MIDI', 'output'));
  await t.until(() => sent.some(m => m[0] === 0x94 && m[1] === 0x00 && m[2] === 0x7f), 3000);
  t.ok(hub.inputs.length === 1 && sent.length > 0, 'rebranché : le contrôleur se réinitialise');
  unplug(access.inputs, 'in2');
  unplug(access.outputs, 'out2');
  await t.until(() => hub.inputs.length === 0, 3000);

  // Firefox : aucun événement au branchement, seule une nouvelle demande d'accès voit l'appareil.
  const fresh = new EventTarget();
  fresh.inputs = new Map([['in3', port('in3', 'Party Mix MIDI', 'input')]]);
  fresh.outputs = new Map([['out3', port('out3', 'Party Mix MIDI', 'output')]]);
  const real = Object.getOwnPropertyDescriptor(navigator, 'requestMIDIAccess');
  let calls = 0;
  Object.defineProperty(navigator, 'requestMIDIAccess', { configurable: true, value: async () => { calls++; return calls === 1 ? Object.assign(new EventTarget(), { inputs: new Map(), outputs: new Map() }) : fresh; } });
  t.ok(!(await A.pollMidi()), 'liste inchangée : l\'accès en place est gardé');
  sent.length = 0;
  t.ok(await A.pollMidi(), 'liste changée : le nouvel accès remplace l\'ancien');
  await t.until(() => hub.inputs.length === 1 && sent.some(m => m[0] === 0x94 && m[1] === 0x00 && m[2] === 0x7f), 3000);
  t.ok(hub.inputs[0].id === 'in3' && hub.inputs[0].connection === 'open', 'contrôleur vu sans événement (Firefox) : reconnu et ouvert');
  t.ok(sent.length > 0, 'et initialisé (LED)');
  if (real) Object.defineProperty(navigator, 'requestMIDIAccess', real); else delete navigator.requestMIDIAccess;
  for (const m of [fresh.inputs, fresh.outputs]) for (const id of [...m.keys()]) { m.get(id).state = 'disconnected'; m.delete(id); }
  fresh.dispatchEvent(new Event('statechange'));
  await t.until(() => hub.inputs.length === 0, 3000);
}
