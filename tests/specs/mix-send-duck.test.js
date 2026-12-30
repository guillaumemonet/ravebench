// Retours delay / reverb qui s'effacent pendant le jeu : désactivés par défaut (anciens projets : comme avant), enregistrés
// avec la table de mixage, rendus dans l'export (le retour baisse pendant les notes, la traîne revient après), bouton.
export default async function (t, A) {
  const S = A.state;
  t.eq(A.mergeMixState({ channels: {} }).sendDuck, { dly: false, rev: false }, 'anciens projets : retours intacts');
  t.eq(A.mergeMixState(JSON.parse(JSON.stringify({ sendDuck: { rev: true } }))).sendDuck, { dly: false, rev: true }, 'enregistré puis rouvert');

  for (const tk of S.tl.tracks) { tk.clips = []; tk.inserts = []; tk.fx = []; tk.auto = {}; tk.bus = null; tk.mute = false; tk.solo = false; tk.rev = 0; tk.dly = 0; }
  S.tl.tracks[0].rev = 1;
  S.tl.tracks[0].clips.push({ id: 'sd-stab', type: 'note', preset: 'stab', cat: 'lead', color: 1, start: 0, len: 4, loop: false, name: 'stab',
    seq: [0, 1, 2, 3].map(b => ({ t: b, len: 0.75, note: 60, vel: 0.9 })), pat: 2 });
  const was = { ...S.mix.sendDuck };
  const dSendWas = S.globals.dSend;
  S.globals.dSend = 0;   // sans écho du delay global (il remplirait les silences)
  S.mix.sendDuck = { dly: false, rev: false };
  const [off] = await A.renderSong();
  S.mix.sendDuck = { dly: false, rev: true };
  const [on] = await A.renderSong();
  const sr = A.engine.ctx.sampleRate, bd = 60 / S.bpm, at = b => Math.round(b * bd * sr);
  const rms = (d, a, b) => { let e = 0; for (let i = a; i < b; i++) e += d[i] * d[i]; return Math.sqrt(e / (b - a)); };
  const diff = (a, b) => { let e = 0; for (let i = a; i < b; i++) e += (on[i] - off[i]) ** 2; return Math.sqrt(e / (b - a)); };
  const during = diff(at(1.1), at(1.6)) / rms(off, at(1.1), at(1.6));
  const endNotes = at(3.75), tailA = endNotes + Math.round(1.2 * sr), tailB = tailA + Math.round(0.5 * sr);
  const tail = 20 * Math.log10(rms(on, tailA, tailB) / rms(off, tailA, tailB));
  t.ok(during > 0.1, 'pendant les notes : le retour de la reverb baisse', during.toFixed(3));
  t.ok(Math.abs(tail) < 1, 'après les notes : la traîne revient entière', tail.toFixed(2));

  // Bouton de la table de mixage.
  S.mix.sendDuck = { dly: false, rev: false };
  A.mixer.update();
  A.renderMixer();
  t.$('#duck-dly').click();
  t.ok(S.mix.sendDuck.dly && A.engine.sendDucks.dly && t.$('#duck-dly').classList.contains('active'), 'bouton : le delay s\'efface (branché en direct)');
  t.$('#duck-dly').click();
  t.ok(!S.mix.sendDuck.dly && !A.engine.sendDucks.dly, 'second clic : retour intact');

  S.mix.sendDuck = was;
  if (dSendWas === undefined) delete S.globals.dSend; else S.globals.dSend = dSendWas;
  A.mixer.update();
  S.tl.tracks[0].rev = 0;
  for (const tk of S.tl.tracks) tk.clips = [];
}
