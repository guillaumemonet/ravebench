// 8 bus : une ancienne sauvegarde à 4 bus s'ouvre à l'identique (bus E à H vides et repliés), les réglages des 8 bus
// sont gardés (sauvegarde, fichier, annuler), les bus E à H s'affichent dès qu'ils servent, l'apprentissage MIDI les
// propose, et une piste envoyée vers le bus H passe par lui dans l'export.
export async function seed() {
  await new Promise((res, rej) => {
    const req = indexedDB.open('apc-studio', 1);
    req.onupgradeneeded = () => { req.result.createObjectStore('state'); req.result.createObjectStore('samples'); };
    req.onsuccess = () => {
      const tx = req.result.transaction('state', 'readwrite');
      const tracks = Array.from({ length: 16 }, (_, i) => ({ clips: [], bus: i === 2 ? 1 : i === 3 ? 3 : null }));
      const buses = [
        { name: 'Kicks', vol: 1.2, pan: 0, mute: false, solo: false, inserts: [{ type: 'clip', p: {} }] },
        { name: 'Synthés', vol: 0.8, pan: -0.3, mute: false, solo: false, inserts: [] },
        { name: '', vol: 1, pan: 0, mute: true, solo: false, inserts: [] },
        { name: 'Voix', vol: 0.5, pan: 0.4, mute: false, solo: false, inserts: [{ type: 'eq', p: { low: 3 } }] },
      ];
      tx.objectStore('state').put({ bank: 0, page: 'synth', bpm: 165, preset: 'init', globals: {}, banks: [],
        mix: { channels: { pads: {}, synth: {}, tr: {}, tl: {}, acid: {} } }, tl: { bars: 32, tracks, buses } }, 'main');
      tx.oncomplete = () => { req.result.close(); res(); };
      tx.onerror = rej;
    };
    req.onerror = rej;
  });
}

export default async function (t, A) {
  const S = A.state;
  t.eq(A.BUS_COUNT, 8, '8 bus');
  t.eq(S.tl.buses.length, 8, 'l’ancienne sauvegarde s’ouvre avec 8 bus');
  t.eq(S.tl.buses.slice(0, 4).map(b => [b.name, b.vol, b.pan, b.mute, b.inserts.map(f => f.type).join()]),
    [['Kicks', 1.2, 0, false, 'clip'], ['Synthés', 0.8, -0.3, false, ''], ['', 1, 0, true, ''], ['Voix', 0.5, 0.4, false, 'eq']], 'bus A à D à l’identique');
  t.eq(S.tl.buses[3].inserts[0].p.low, 3, 'réglages des effets des anciens bus gardés');
  t.ok(S.tl.buses.slice(4).every(b => !b.name && b.vol === 1 && b.pan === 0 && !b.mute && !b.solo && !b.inserts.length), 'bus E à H vides');
  t.eq([S.tl.tracks[2].bus, S.tl.tracks[3].bus], [1, 3], 'pistes toujours envoyées vers leurs bus');

  A.wm.toggle('buses', true);
  await t.wait(100);
  const strips = t.$$('#buses .bus-strip');
  t.eq(strips.length, 8, '8 tranches de bus');
  t.eq(strips.map(s => s.hidden), [false, false, false, false, true, true, true, true], 'bus E à H repliés tant qu’ils ne servent pas');
  const more = t.$('#buses-more');
  t.ok(!more.hidden && /4/.test(more.textContent), 'bouton pour afficher les autres bus', more.textContent);
  more.click();
  t.ok(t.$$('#buses .bus-strip').every(s => !s.hidden), 'dépliés : les 8 bus sont affichés');
  more.click();

  // Une piste vers le bus H : il s'affiche ; ses réglages sont gardés partout.
  S.tl.tracks[5].bus = 7;
  Object.assign(S.tl.buses[7], { name: 'Tambours', vol: 0.7, pan: 0.25, inserts: [A.newFx('amp')] });
  S.tl.buses[6].solo = false;
  S.tl.buses[5].vol = 1.3;
  A.renderBuses();
  t.eq(t.$$('#buses .bus-strip').map(s => s.hidden), [false, false, false, false, true, false, true, false], 'un bus qui sert s’affiche (F réglé, H avec une piste)');
  const snap = JSON.parse(JSON.stringify(A.stateSnapshot().tl));
  const back = A.mergeTlState(snap);
  t.eq([back.buses[7].name, back.buses[7].vol, back.buses[7].pan, back.buses[7].inserts[0].type, back.buses[5].vol, back.tracks[5].bus],
    ['Tambours', 0.7, 0.25, 'amp', 1.3, 7], 'sauvegarde : réglages des bus F et H et piste vers H gardés');
  t.eq(A.cleanBuses(snap.buses).length, 8, 'fichier de bus : 8 bus');
  t.eq(A.cleanTrack({ bus: 8 }).bus, null, 'un numéro de bus inconnu est ignoré');

  t.ok(A.LEARN_TARGETS.some(x => x.id === 'bus:7'), 'apprentissage MIDI : volume du bus H');

  // Export : une note sur une piste du bus H ; bus H muet -> silence ; bus H actif -> son.
  for (const tk of S.tl.tracks) tk.clips = [];
  S.tl.tracks[5].clips.push({ id: 'bus-h', type: 'note', preset: 'guitar_rhythm', cat: 'lead', color: 1, start: 0, len: 1, loop: false, name: 'Accord',
    seq: [38, 45, 50].map(n => ({ t: 0, len: 0.9, note: n, vel: 0.9 })), pat: 1 });
  const peak = ch => ch.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const [on] = await A.renderSong();
  S.tl.buses[7].mute = true;
  const [off] = await A.renderSong();
  t.ok(peak(on) > 0.01 && peak(off) < 1e-4, 'le bus H est bien sur le chemin de la piste (muet = silence)', { on: peak(on), off: peak(off) });
  S.tl.buses[7].mute = false;
  for (const tk of S.tl.tracks) tk.clips = [];
}
