// Voix « Foule » : la prise reprise par jusqu'à 60 personnes (taille de l'homme au lutin, écarts dans le temps et
// l'espace, distance, saturation), et « faire tenir en n temps » ; rien ne change avec les réglages par défaut.
export default async function (t, A) {
  const S = A.state, sr = 24000;
  // Voix factice : une voyelle à 150 Hz (dents de scie), en syllabes.
  const vowel = sec => Float32Array.from({ length: Math.round(sr * sec) }, (_, i) => (((i * 150 / sr) % 1) * 2 - 1) * 0.4 * (0.6 + 0.4 * Math.sin(2 * Math.PI * 4 * i / sr)));
  const x = vowel(2);
  const f0 = y => { let c = 0; for (let i = sr * 0.5; i < sr * 1.5; i++) if (y[i - 1] < 0 && y[i] >= 0) c++; return c; };   // passages par zéro sur 1 s
  const up = A.shiftVoice(x, sr, 1.5), down = A.shiftVoice(x, sr, 0.75);
  t.ok(up.length === x.length && down.length === x.length, 'changement de hauteur : même durée (la voix reste sur ses notes)');
  t.ok(Math.abs(f0(up) / f0(x) - 1.5) < 0.03 && Math.abs(f0(down) / f0(x) - 0.75) < 0.03, 'hauteur × 1,5 et × 0,75', [f0(x), f0(up), f0(down)]);
  const st = A.wsola(x, sr, 2);
  t.ok(st.length === 2 * x.length && Math.abs(f0(st.subarray(sr)) / f0(x) - 1) < 0.03, 'étirement : deux fois plus long, même hauteur', f0(st.subarray(sr)));
  const fit = A.fitVoice([x, x], sr, 0.5, 0);
  t.ok(Math.abs(fit.channels[0].length / sr - 0.5) < 0.04 && fit.stretch < 0.3, 'faire tenir en 0,5 s', fit.channels[0].length / sr);

  const o = { people: 30, size: 0.3, late: 0.3, width: 0.8, distance: 0, drive: 0, seed: 7 };
  const a = A.crowdVoice([x, x], sr, o), b = A.crowdVoice([x, x], sr, o);
  t.ok(a.left.every((v, i) => v === b.left[i]), 'même graine : la même foule');
  t.ok(a.left.length > x.length && a.left.some((v, i) => Math.abs(v - a.right[i]) > 0.01), 'les voix arrivent en retard et se répartissent (stéréo)');
  const peak = d => d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  t.ok(peak(a.left) <= 0.9 && a.left.every(Number.isFinite), 'crêtes sous -1 dB');
  const bright = d => { let h = 0, e = 0; for (let i = 1; i < d.length; i++) { h += (d[i] - d[i - 1]) ** 2; e += d[i] * d[i]; } return h / e; };
  const imps = A.crowdVoice([x, x], sr, { ...o, size: 1 }), men = A.crowdVoice([x, x], sr, { ...o, size: 0 });
  t.ok(bright(imps.left) > bright(men.left) * 1.3, 'lutins : plus aigus que des hommes', [bright(men.left), bright(imps.left)].map(v => v.toFixed(3)));
  const far = A.crowdVoice([x, x], sr, { ...o, distance: 1 });
  t.ok(bright(far.left) < bright(a.left) * 0.6 && peak(far.left) < peak(a.left), 'au loin : moins d’aigus, moins fort');
  const dr = A.crowdVoice([x, x], sr, { ...o, drive: 1 });
  const crest = d => { let e = 0; for (const v of d) e += v * v; return peak(d) / Math.sqrt(e / d.length); };
  t.ok(crest(dr.left) < crest(a.left) * 0.8, 'saturation : plus dense', [crest(a.left), crest(dr.left)].map(v => v.toFixed(2)));
  const t0 = performance.now();
  A.crowdVoice([vowel(6), vowel(6)], 48000, { ...o, people: 60, size: 0.6 });
  t.ok(performance.now() - t0 < 2500, '60 personnes, 6 s : rendu rapide', Math.round(performance.now() - t0));

  // Réglages : un ancien projet n'a pas de foule ; valeurs ramenées dans les bornes.
  const old = A.mergeVoiceState({ text: 'hop' });
  t.ok(old.crowd === 1 && old.fit === 0, 'ancien projet : pas de foule, durée naturelle');
  const m = A.mergeVoiceState({ crowd: 60, crowdSize: 3, fit: 4 });
  t.ok(m.crowd === 60 && m.crowdSize === 1 && m.fit === 4 && A.mergeVoiceState({ crowd: 61, fit: 3 }).crowd === 1, 'réglages gardés, bornés');

  // Dans la fenêtre (moteur factice) : la foule et « faire tenir » changent la prise ; par défaut, la prise d'avant.
  A.setVoiceBackend({
    phonemize: async lines => lines.map(l => [...l.toLowerCase().replace(/[^a-z ]/g, '')].concat(' ')),
    synth: async (model, p, { length = 1 }) => ({ data: vowel(0.25 * length), sr }),
  });
  A.wm.toggle('voice', true);
  Object.assign(S.voice, A.defaultVoiceState(), { text: 'la mo ri ta', src: 'none', mode: 'whisper', pace: 'natural' });
  S.tl.playhead = 0;
  A.renderVoiceWin();
  t.ok(t.$$('#voice .voice-crowd').every(l => l.hidden), 'sans foule : ses réglages cachés');
  const plain = await A.voiceTake();
  const sel = t.$('#voice select[data-key="crowd"]');
  sel.value = '16'; sel.dispatchEvent(new Event('change'));
  t.ok(t.$$('#voice .voice-crowd').length === 5 && t.$$('#voice .voice-crowd').every(l => !l.hidden), 'avec une foule : taille, écarts, distance, saturation');
  const crowd = await A.voiceTake();
  t.ok(crowd, 'prise rendue', document.querySelector('#toast')?.textContent);
  t.ok(crowd.buffer.duration > plain.buffer.duration && crowd.buffer !== plain.buffer, 'la foule : une autre prise, un peu plus longue (les retards)');
  sel.value = '1'; sel.dispatchEvent(new Event('change'));
  const fitSel = t.$('#voice select[data-key="fit"]');
  fitSel.value = '2'; fitSel.dispatchEvent(new Event('change'));
  const two = await A.voiceTake(), bd = 60 / S.bpm;
  t.ok(Math.abs(two.buffer.duration - two.pre - 2 * bd) < 0.06, 'faire tenir en 2 temps', [two.buffer.duration - two.pre, 2 * bd]);
  fitSel.value = '0'; fitSel.dispatchEvent(new Event('change'));
  const again = await A.voiceTake();
  t.ok(again.buffer.length === plain.buffer.length && again.buffer.getChannelData(0).every((v, i) => v === plain.buffer.getChannelData(0)[i]), 'réglages par défaut : la prise d’avant, à l’échantillon près');
  // Scandé en débit naturel (la voix monte vers le cri) : rendu sans erreur.
  S.voice.mode = 'rap';
  const rap = await A.voiceTake();
  t.ok(rap && rap.buffer.duration > 0.5, 'scandé, débit naturel : rendu', document.querySelector('#toast')?.textContent);
  Object.assign(S.voice, A.defaultVoiceState());
  A.renderVoiceWin();
  A.setVoiceBackend(null);
}
