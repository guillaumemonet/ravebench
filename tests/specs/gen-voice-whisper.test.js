// Voix chuchotée : même texte, plus de hauteur (souffle seulement), enveloppe des voyelles gardée, rendu reproductible.
export default async function (t, A) {
  // (A.VOICE_MODES est celui des synthés : osc.js porte le même nom)
  t.ok(A.t('voice.mode.whisper') === 'Chuchoté' || A.t('voice.mode.whisper') === 'Whispered', 'mode Chuchoté nommé');
  const sr = 22050;
  // Voyelle factice à 180 Hz, harmoniques renforcées vers 700 Hz (une « formante »).
  const vowel = (f, sec) => Float32Array.from({ length: Math.round(sr * sec) }, (_, i) => {
    let v = 0;
    for (let h = 1; h <= 20; h++) v += Math.sin(2 * Math.PI * f * h * i / sr) / h * (Math.abs(f * h - 700) < 200 ? 4 : 1);
    return 0.15 * v;
  });
  const voiced = vowel(180, 0.6);
  const w = A.whisper(voiced, sr, 3);
  t.eq(w.length, voiced.length, 'même durée');
  // Périodicité : pic d'autocorrélation normalisée entre 2 et 15 ms.
  const periodic = d => {
    const a = 2000, n = 6000;
    let e = 0; for (let i = a; i < a + n; i++) e += d[i] * d[i];
    let best = 0;
    for (let l = Math.round(sr * 0.002); l < Math.round(sr * 0.015); l++) { let s = 0; for (let i = a; i < a + n; i++) s += d[i] * d[i + l]; best = Math.max(best, s / e); }
    return best;
  };
  const pv = periodic(voiced), pw = periodic(w);
  t.ok(pv > 0.9 && pw < 0.35, 'plus de hauteur : la voix devient un souffle', { voisée: pv.toFixed(2), chuchotée: pw.toFixed(2) });
  // Enveloppe gardée : plus d'énergie près de la formante (700 Hz) que loin (2,5 kHz).
  const band = (d, f) => { let re = 0, im = 0, e = 0; const a = 2000, n = 8000;
    for (let k = -3; k <= 3; k++) { re = 0; im = 0; const ff = f + k * 20; for (let i = a; i < a + n; i++) { re += d[i] * Math.cos(2 * Math.PI * ff * i / sr); im += d[i] * Math.sin(2 * Math.PI * ff * i / sr); } e += re * re + im * im; }
    return e; };
  const ratio = band(w, 700) / band(w, 2500);
  t.ok(ratio > 4, 'les voyelles restent : la formante est gardée', ratio.toFixed(1));
  const peak = d => d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  t.ok(peak(w) > 0.3 * peak(voiced) && peak(w) <= peak(voiced), 'niveau proche de la voix', [peak(voiced), peak(w)].map(x => x.toFixed(2)));
  const w2 = A.whisper(voiced, sr, 3), w3 = A.whisper(voiced, sr, 4);
  t.ok(w.every((x, i) => x === w2[i]), 'même graine : identique');
  t.ok(w.some((x, i) => x !== w3[i]), 'autre graine : autre souffle');
  t.ok(A.whisper(new Float32Array(4000), sr, 1).every(x => x === 0), 'silence : silence');

  // Dans le générateur (moteur factice, pas de réseau) : le texte est dit, sans hauteur.
  A.setVoiceBackend({
    phonemize: async lines => lines.map(l => [...l.toLowerCase().replace(/[^a-z ]/g, '')].concat(' ')),
    synth: async (model, p, { length = 1 }) => ({ data: vowel(180, 0.22 * length), sr }),
  });
  const notes = [{ t: 0, len: 1, note: 62 }, { t: 1, len: 1, note: 65 }, { t: 2, len: 2, note: 69 }];
  const opts = { model: 'fr-siwis', speaker: 0, mode: 'whisper', octave: 'auto', choir: 1, phrase: false, seed: 5 };
  const a = await A.renderVoice('la mo ri', notes, 4, 120, opts), b = await A.renderVoice('la mo ri', notes, 4, 120, opts);
  t.eq(a.syllables.map(s => s.label), ['la', 'mo', 'ri'], 'même texte');
  t.ok(a.left.every((x, i) => x === b.left[i]), 'deux rendus identiques');
  const start = Math.round((a.pre + 0.05) * sr);
  const seg = a.left.subarray(start, start + 9000);
  t.ok(periodic(Float32Array.from(seg)) < 0.4 && seg.some(x => Math.abs(x) > 0.02), 'rendu chuchoté : du souffle, sans hauteur', periodic(Float32Array.from(seg)).toFixed(2));
  A.setVoiceBackend(null);
}
