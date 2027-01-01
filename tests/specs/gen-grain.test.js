// Nuage de grains (js/granular.js, js/app/grain-ui.js) : même graine, même nuage ; hauteur, sens ; fenêtre : source (bloc
// sélectionné ou pad), Générer (un bloc qui garde son son d'origine et ses réglages), Appliquer au bloc (recalculé).
export default async function (t, A) {
  const S = A.state, sr = 24000;
  // Source : sinus à 440 Hz d'une seconde.
  const sine = Float32Array.from({ length: sr }, (_, i) => 0.5 * Math.sin(2 * Math.PI * 440 * i / sr));
  const R = s => A.renderGrains([sine], sr, { size: 60, density: 40, ...s }, 2, sr);
  const a = R({ seed: 3 }), b = R({ seed: 3 }), c = R({ seed: 4 });
  t.ok(a.left.length === 2 * sr && a.left.every((v, i) => v === b.left[i]), 'même graine : le même nuage, à la bonne durée');
  t.ok(a.left.some((v, i) => v !== c.left[i]), 'autre graine : un autre nuage');
  const zc = d => { let n = 0; for (let i = 1; i < d.length; i++) if (d[i - 1] < 0 && d[i] >= 0) n++; return n / (d.length / sr); };
  const up = R({ seed: 3, pitch: 12, width: 0 });
  t.ok(Math.abs(zc(a.left) / 440 - 1) < 0.1 && Math.abs(zc(up.left) / 880 - 1) < 0.1, 'hauteur : +12 = une octave au-dessus (Hz)', [zc(a.left), zc(up.left)]);
  const peak = Math.max(...a.left.map(Math.abs));
  t.ok(Math.abs(peak - 0.8) < 0.01 || Math.max(...a.right.map(Math.abs)) > 0.79, 'crête à 0,8');
  t.eq(A.mergeGrainState(null).srcPad, -1, 'source par défaut : le bloc sélectionné');

  // Fenêtre : un bloc audio, sélectionné ; Générer.
  for (const tr of S.tl.tracks) tr.clips = [];
  const pad = A.libManifest.banks.flatMap(x => x.pads).find(p => p?.name === 'Church bell');
  const clip = { id: 'src1', start: 0, len: 8, sampleId: 'lib:' + pad.file, name: 'Cloche', cat: 'keys', color: 1, bpm: 0, loop: false };
  S.tl.tracks[0].clips.push(clip);
  S.tl.playhead = 16;
  A.openGrain(0, clip);
  await t.wait(30);
  Object.assign(S.grain, { seed: 9, bars: 2, pitch: -5, size: 120 });
  A.renderGrainWin();
  t.ok(/Cloche/.test(t.$('#grain .grain-target').textContent) && t.$('#grain-apply').hidden, 'la fenêtre suit le bloc sélectionné (pas encore en grains)');
  const made = await A.generateGrainClip();
  const g = made.clip;
  t.ok(g.start === 16 && g.len === 8 && g.grain.src === clip.sampleId && g.grain.seed === 9 && g.grain.pitch === -5, 'Générer : un bloc de 2 mesures qui garde le son d’origine et ses réglages');
  t.ok(A.songSampleIds().includes(clip.sampleId), 'le son d’origine reste dans le projet');
  // Appliquer au bloc en grains : recalculé avec d'autres réglages, toujours depuis le son d'origine.
  A.tlSelect(made.track, g);
  A.renderGrainWin();
  t.ok(!t.$('#grain-apply').hidden, 'bloc en grains sélectionné : Appliquer au bloc');
  const before = g.sampleId;
  S.grain.pitch = 7;
  await A.applyGrain();
  t.ok(g.sampleId !== before && g.grain.src === clip.sampleId && g.grain.pitch === 7, 'Appliquer : nouveau son, même origine');
  const buf = await A.ensureBuffer(g.sampleId), src = await A.ensureBuffer(clip.sampleId);
  const direct = A.renderGrains([0, 1].map(k => src.getChannelData(Math.min(k, src.numberOfChannels - 1))), src.sampleRate, g.grain, 8 * 60 / A.timeline.tempo.bpmAt(16), buf.sampleRate);
  t.ok(buf.getChannelData(0).every((v, i) => v === direct.left[i]), 'le bloc = le nuage de ses réglages (reproductible)');
  // Source : un pad de la banque jouée.
  const k = S.banks[S.bank].findIndex(Boolean);
  S.grain.srcPad = k;
  A.renderGrainWin();
  t.ok(t.$('#grain-src').value === String(k) && t.$('#grain-apply').hidden, 'source : un pad');
  const fromPad = await A.grainBuffer();
  t.ok(fromPad?.buffer.duration > 1, 'nuage tiré du pad');
  S.grain.srcPad = -1;
  A.wm.toggle('grain', false);
}
