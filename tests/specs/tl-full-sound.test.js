// Bloc de notes qui joue des sons de pads (smps) : par défaut chaque son s'arrête à la fin de sa note ; avec « Jouer le son
// jusqu'au bout » (clip.full), une note courte laisse sonner tout le son (export, comme en lecture). Case du menu du bloc.
export default async function (t, A) {
  const S = A.state;
  for (const tk of S.tl.tracks) { tk.clips = []; tk.inserts = []; tk.fx = []; tk.auto = {}; tk.bus = null; tk.mute = false; tk.solo = false; tk.arm = false; tk.midi = null; }
  // Le pad de la banque 1 au son le plus long (au moins 0,4 s).
  await Promise.all(S.banks[0].filter(Boolean).map(p => A.loadPad(p)));
  const k = S.banks[0].reduce((best, p, i) => (p?.buffer && p.buffer.duration > (S.banks[0][best]?.buffer?.duration ?? 0) ? i : best), 0);
  const pad = S.banks[0][k];
  t.ok(pad?.buffer?.duration > 0.4, 'un pad au son long', pad?.buffer?.duration);
  const bd = 60 / S.bpm, sr = A.engine.ctx.sampleRate;
  const clip = { id: 'full-test', type: 'note', start: 0, len: 4, pat: 4, seq: [{ t: 0, len: 0.0625, note: 60, vel: 1 }], smps: [{ bank: 0, pad: k }], name: 'Perc', color: 1, cat: 'drums' };
  S.tl.tracks[0].clips.push(clip);
  const rms = (d, a, b) => { let e = 0; for (let i = a; i < b; i++) e += d[i] * d[i]; return Math.sqrt(e / Math.max(1, b - a)); };
  // Après la fin de la note (+ 60 ms de relâche) jusqu'à la fin du son.
  const a = Math.round((0.0625 * bd + 0.06) * sr), b = Math.round(Math.min(pad.buffer.duration * 0.9, 4 * bd) * sr);
  const [cut] = await A.renderSong(0);
  clip.full = true;
  const [full] = await A.renderSong(0);
  t.ok(rms(full, a, b) > 0.001, 'jusqu’au bout : le son continue après la note', rms(full, a, b));
  t.ok(rms(cut, a, b) < rms(full, a, b) * 0.1, 'par défaut : le son s’arrête avec la note (comme avant)', { cut: rms(cut, a, b), full: rms(full, a, b) });

  // Menu du bloc : la case (seulement pour les blocs de sons de pads).
  A.renderTl();
  A.openClipMenu(0, clip, 100, 100);
  const box = [...document.querySelectorAll('.cm-row')].find(r => r.textContent.includes(A.t('cm.fullSound')))?.querySelector('input');
  t.ok(box?.checked, 'menu du bloc : case « Jouer le son jusqu’au bout » cochée');
  box.click();
  t.ok(!clip.full, 'décochée : l’option est retirée du bloc');
  A.closeClipMenu();
  S.tl.tracks[0].clips = [];
}
