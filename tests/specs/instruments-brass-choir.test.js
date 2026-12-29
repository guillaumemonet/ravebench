// Cuivres et chœur d'hommes : justes, tenus sans coupure, le timbre s'ouvre avec la vélocité et pendant la tenue, la
// corne de guerre monte vers sa note, les chanteurs du chœur sont décalés, deux rendus sont identiques.
const SR = 48000;

function pitchOf(d, from, len, f0) {
  const P = SR / f0;
  const ac = l => { let s = 0, a = 0, b = 0; for (let i = from; i < from + len; i++) { s += d[i] * d[i + l]; a += d[i] * d[i]; b += d[i + l] * d[i + l]; } return s / Math.sqrt(a * b + 1e-12); };
  let best = -2, bl = 0;
  for (let l = Math.floor(P * 0.85); l <= Math.ceil(P * 1.15); l++) { const v = ac(l); if (v > best) { best = v; bl = l; } }
  const a = ac(bl - 1), b = ac(bl), c = ac(bl + 1);
  return SR / (bl + 0.5 * (a - c) / (a - 2 * b + c));
}
const cents = (f, note) => 1200 * Math.log2(f / (440 * 2 ** ((note - 69) / 12)));
const rms = (d, t0, t1) => { let s = 0; const a = Math.round(t0 * SR), b = Math.round(t1 * SR); for (let i = a; i < b; i++) s += d[i] * d[i]; return Math.sqrt(s / (b - a)); };
// Brillance : énergie de la dérivée / énergie du signal, sur [t0, t1[.
function bright(d, t0, t1) {
  let e = 0, de = 0;
  for (let i = Math.round(t0 * SR) + 1; i < Math.round(t1 * SR); i++) { e += d[i] * d[i]; de += (d[i] - d[i - 1]) ** 2; }
  return de / e;
}

export default async function (t, A) {
  async function render(id, notes, dur) {
    const ctx = new OfflineAudioContext(2, Math.ceil(dur * SR), SR);
    const e = new A.Engine(ctx);
    const out = ctx.createGain();
    out.connect(ctx.destination);
    notes.forEach((n, i) => {
      e.noteOn(n.note, n.vel ?? 0.85, n.at, `k${i}`, { ...A.presetPatch(id), seed: n.seed ?? 21 + i }, out);
      e.noteOff(n.note, false, n.at + n.len, `k${i}`);
    });
    return (await ctx.startRendering()).getChannelData(0);
  }
  const ids = ['brass_section', 'french_horns', 'war_horn', 'male_choir'];
  t.ok(ids.every(id => A.presetById(id).id === id), 'quatre presets');
  t.eq(ids.map(id => A.presetById(id).family), ['brass', 'brass', 'brass', 'choirs'], 'cuivres dans la famille Cuivres, le chœur dans Chœurs');

  // Justesse (la corne de guerre joue une octave plus bas que la touche) et tenue de 4 s.
  const plays = { brass_section: [50, 57, 62], french_horns: [50, 57], war_horn: [50, 57], male_choir: [38, 50, 62] };
  for (const [id, notes] of Object.entries(plays)) {
    const errs = [], holds = [];
    for (const note of notes) {
      const d = await render(id, [{ note, at: 0.02, len: 4 }], 4.6);
      const sounding = note + (A.presetById(id).voice.octave ?? 0);
      errs.push(+cents(pitchOf(d, Math.round(2 * SR), 6000, 440 * 2 ** ((sounding - 69) / 12)), sounding).toFixed(1));
      holds.push(+(rms(d, 3.6, 4.0) / rms(d, 0.8, 1.2)).toFixed(2));
    }
    t.ok(errs.every(c => Math.abs(c) < 15), `${id} : juste (centièmes)`, errs);
    t.ok(holds.every(r => r > 0.6), `${id} : la tenue de 4 s ne se coupe pas (fin / début)`, holds);
  }

  // Le timbre s'ouvre avec la vélocité et pendant la tenue (crescendo).
  for (const id of ['brass_section', 'french_horns']) {
    const soft = await render(id, [{ note: 57, at: 0.02, len: 3, vel: 0.35 }], 3.2);
    const hard = await render(id, [{ note: 57, at: 0.02, len: 3, vel: 1 }], 3.2);
    const v = [bright(soft, 0.7, 1.0), bright(hard, 0.7, 1.0)];
    t.ok(v[1] > v[0] * 1.3, `${id} : plus brillant quand on attaque fort`, v.map(x => x.toFixed(4)));
    const h = [bright(hard, 0.7, 1.0), bright(hard, 2.4, 2.9)];
    t.ok(h[1] > h[0] * 1.2 && rms(hard, 2.4, 2.9) > rms(hard, 0.7, 1.0), `${id} : le son s’ouvre et monte pendant la tenue`, { brillance: h.map(x => x.toFixed(4)), niveau: [rms(hard, 0.7, 1.0), rms(hard, 2.4, 2.9)].map(x => x.toFixed(3)) });
  }

  // Corne de guerre : elle part sous sa note et y monte.
  {
    const d = await render('war_horn', [{ note: 50, at: 0.02, len: 3 }], 3.2);
    const f0 = 440 * 2 ** ((38 - 69) / 12);
    const early = cents(pitchOf(d, Math.round(0.12 * SR), 3000, f0 * 0.86), 38), late = cents(pitchOf(d, Math.round(1.5 * SR), 6000, f0), 38);
    t.ok(early < -80 && Math.abs(late) < 15, 'corne de guerre : monte vers sa note', { départ: early.toFixed(0), arrivée: late.toFixed(1) });
  }

  // Chœur : les chanteurs n'attaquent pas ensemble (pas de front unique), et deux rendus de la même graine sont identiques.
  {
    const a = await render('male_choir', [{ note: 45, at: 0.02, len: 1.5, seed: 9 }], 1.8), b = await render('male_choir', [{ note: 45, at: 0.02, len: 1.5, seed: 9 }], 1.8);
    let diff = 0;
    for (let i = 0; i < a.length; i++) diff = Math.max(diff, Math.abs(a[i] - b[i]));
    t.eq(diff, 0, 'chœur : deux rendus de la même graine sont identiques');
    const c = await render('male_choir', [{ note: 45, at: 0.02, len: 1.5, seed: 10 }], 1.8);
    let d2 = 0;
    for (let i = 0; i < a.length; i++) d2 = Math.max(d2, Math.abs(a[i] - c[i]));
    t.ok(d2 > 0.005, 'chœur : une autre graine, d’autres décalages de chanteurs', d2);
    const steps = [0.05, 0.1, 0.15, 0.2, 0.3].map(x => rms(a, x, x + 0.04));
    t.ok(steps.every((v, i) => i === 0 || v >= steps[i - 1] * 0.9), 'chœur : les voix entrent peu à peu (attaque étalée)', steps.map(x => x.toFixed(3)));
    const brass = await render('brass_section', [50, 53, 57].map(note => ({ note, at: 0.02, len: 1.5, seed: note })), 1.8);
    const brass2 = await render('brass_section', [50, 53, 57].map(note => ({ note, at: 0.02, len: 1.5, seed: note })), 1.8);
    let d3 = 0;
    for (let i = 0; i < brass.length; i++) d3 = Math.max(d3, Math.abs(brass[i] - brass2[i]));
    t.eq(d3, 0, 'accord de cuivres : deux rendus identiques');
  }
}
