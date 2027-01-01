// Basse acid façon TB-303 : oscillateur (scie ou carré) -> passe-bas 24 dB résonant piloté par une enveloppe
// -> VCA -> distorsion (formes de la 909) -> volume. Séquenceur de 1 à 64 pas (16 par défaut) : note, octave, accent, slide.
// Blocs 303 de la timeline : un bloc de notes qui porte aussi un motif et un son (clip.acid), joué par la même chaîne
// (playAcidPhrase) ; ses notes (clip.seq) sont tirées du motif, pour l'affichage, la sortie MIDI et l'export en notes.
// Horloge : la sienne (grille des mesures), ou celle de la 909 (« Suivre la 909 », shuffle compris).
import { t } from './i18n.js';
import { distCurve, SHAPES, shapeIndex } from './drummachine.js';

export const ACID_PATTERNS = 8;
export const ACID_BASE = 41;   // fa2 : première ligne de la grille (tonalité des banques)
export const ACID_ROWS = 13;   // de fa à fa (une octave)

// Potentiomètres : positions 0..1 ; valeur réelle calculée par `acidValue`.
const PARAMS = {
  tune: { def: 0.5, val: p => Math.round((p - 0.5) * 24), fmt: v => (v > 0 ? `+${v}` : `${v}`) },
  cutoff: { def: 0.35, val: p => 60 * Math.pow(7000 / 60, p), fmt: v => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : Math.round(v)) + 'Hz' },
  reso: { def: 0.65, val: p => p, fmt: v => `${Math.round(v * 100)}%` },
  env: { def: 0.6, val: p => p, fmt: v => `${Math.round(v * 100)}%` },
  decay: { def: 0.35, val: p => 0.06 * Math.pow(2 / 0.06, p), fmt: v => (v < 1 ? `${Math.round(v * 1000)}ms` : `${v.toFixed(2)}s`) },
  accent: { def: 0.6, val: p => p, fmt: v => `${Math.round(v * 100)}%` },
  slide: { def: 0.46, val: p => 0.015 * Math.pow(20, p), fmt: v => `${Math.round(v * 1000)}ms` },   // durée du glissé entre deux notes liées
  drive: { def: 0.35, val: p => p, fmt: v => `${Math.round(v * 100)}%` },
  shape: { def: 0.5, val: p => shapeIndex(p), fmt: v => t('tr.shapes')[v], steps: SHAPES.length },
  volume: { def: 0.75, val: p => p, fmt: v => `${Math.round(v * 100)}%` },
};
export const ACID_PARAMS = Object.keys(PARAMS);
export const ACID_KNOBS = ['cutoff', 'reso', 'env', 'decay', 'accent', 'drive', 'shape', 'volume'];   // page de potentiomètres (APC)
export const acidValue = (id, p) => PARAMS[id].val(p);
export const acidFmt = (id, p) => PARAMS[id].fmt(PARAMS[id].val(p));
export const acidSteps = id => PARAMS[id].steps;

// Presets de son (réglages des potentiomètres + onde), rangés par catégorie. Positions 0..1 des potentiomètres ;
// ce qui n'est pas donné garde la valeur par défaut. Les tiens s'y ajoutent (state.acid.user).
export const ACID_CATS = ['acid', 'bass', 'lead', 'fx'];
const S = (id, cat, wave, v) => ({ id, cat, wave, v });
export const ACID_SOUNDS = [
  S('classic', 'acid', 'sawtooth', {}),
  S('squelch', 'acid', 'sawtooth', { cutoff: 0.25, reso: 0.85, env: 0.8, decay: 0.3, accent: 0.75, drive: 0.3, slide: 0.5 }),
  S('screamer', 'acid', 'sawtooth', { cutoff: 0.45, reso: 0.95, env: 0.9, decay: 0.22, accent: 0.9, drive: 0.75, shape: 0.25, slide: 0.4 }),
  S('rotterdam', 'acid', 'sawtooth', { cutoff: 0.3, reso: 0.7, env: 0.7, decay: 0.28, accent: 0.8, drive: 0.9, shape: 0.5, volume: 0.7 }),
  S('early', 'acid', 'sawtooth', { cutoff: 0.28, reso: 0.8, env: 0.75, decay: 0.35, accent: 0.85, drive: 0.85, shape: 0.25, slide: 0.45, volume: 0.7 }),
  S('hoover', 'acid', 'square', { cutoff: 0.4, reso: 0.6, env: 0.5, decay: 0.6, accent: 0.5, drive: 0.55, shape: 0.75, slide: 0.8 }),
  S('rubber', 'bass', 'square', { cutoff: 0.2, reso: 0.35, env: 0.35, decay: 0.5, accent: 0.4, drive: 0.15, shape: 0, slide: 0.4 }),
  S('sub', 'bass', 'square', { cutoff: 0.1, reso: 0.15, env: 0.15, decay: 0.7, accent: 0.3, drive: 0.1, shape: 0, volume: 0.85 }),
  S('dark', 'bass', 'sawtooth', { cutoff: 0.18, reso: 0.55, env: 0.45, decay: 0.3, accent: 0.55, drive: 0.4, shape: 0.5 }),
  S('doef', 'bass', 'square', { cutoff: 0.15, reso: 0.4, env: 0.5, decay: 0.25, accent: 0.6, drive: 0.9, shape: 0.5, volume: 0.7 }),
  S('sawlead', 'lead', 'sawtooth', { tune: 1, cutoff: 0.55, reso: 0.55, env: 0.5, decay: 0.55, accent: 0.6, drive: 0.45, slide: 0.55 }),
  S('squeal', 'lead', 'sawtooth', { tune: 1, cutoff: 0.5, reso: 0.95, env: 0.85, decay: 0.4, accent: 0.8, drive: 0.5, shape: 0.25 }),
  S('gabberlead', 'lead', 'square', { tune: 1, cutoff: 0.5, reso: 0.7, env: 0.6, decay: 0.35, accent: 0.7, drive: 0.95, shape: 0.25 }),
  S('alarm', 'lead', 'square', { tune: 1, cutoff: 0.6, reso: 0.5, env: 0.3, decay: 0.8, accent: 0.5, drive: 0.85, shape: 0.25, slide: 0.9 }),
  S('laser', 'fx', 'sawtooth', { tune: 1, cutoff: 0.3, reso: 0.95, env: 1, decay: 0, accent: 1, drive: 0.6, slide: 0.3 }),
  S('siren', 'fx', 'square', { tune: 0.75, cutoff: 0.5, reso: 0.85, env: 0.3, decay: 1, accent: 0.5, drive: 0.4, slide: 1 }),
  S('crush', 'fx', 'sawtooth', { cutoff: 0.4, reso: 0.7, env: 0.7, decay: 0.3, accent: 0.7, drive: 0.8, shape: 1 }),
  S('zap', 'fx', 'sawtooth', { tune: 0.25, cutoff: 0.15, reso: 1, env: 1, decay: 0.1, accent: 1, drive: 0.6, shape: 0.75 }),
];
export const soundParams = v => ({ ...Object.fromEntries(ACID_PARAMS.map(id => [id, PARAMS[id].def])), ...v });

export function acidKnobDefs() {
  return ACID_KNOBS.map(id => ({ id, acid: true, label: t(`acid.p.${id}`), min: 0, max: 1, def: PARAMS[id].def, steps: PARAMS[id].steps ? PARAMS[id].steps : undefined, fmt: v => acidFmt(id, v) }));
}

const rest = () => ({ note: 0, gate: false, acc: false, slide: false, oct: 0 });
const emptyPattern = () => Array.from({ length: 16 }, rest);
export const ACID_STEP = 0.25;        // un pas = une double croche (en temps)
export const ACID_MAX_STEPS = 64;
export const acidRest = rest;
// Réglages automatisables sur la timeline (lignes « a.<réglage> » des pistes) : positions 0..1 des potentiomètres.
export const ACID_AUTO = ['cutoff', 'reso', 'env', 'decay', 'drive'];
const cleanStep = s => ({
  note: Number.isInteger(s?.note) ? Math.min(ACID_ROWS - 1, Math.max(0, s.note)) : 0,
  gate: !!s?.gate, acc: !!s?.acc, slide: !!s?.slide, oct: [-1, 0, 1].includes(s?.oct) ? s.oct : 0,
});
// Motif valide (1 à 64 pas), ou null.
export const cleanSteps = list => (Array.isArray(list) && list.length ? list.slice(0, ACID_MAX_STEPS).map(cleanStep) : null);
const cleanParams = v => soundParams(Object.fromEntries(ACID_PARAMS.filter(id => Number.isFinite(v?.[id])).map(id => [id, Math.min(1, Math.max(0, v[id]))])));
// Contenu d'un bloc 303 : { steps, wave, params, sound }.
export function cleanAcidBlock(a) {
  const steps = cleanSteps(a?.steps);
  if (!steps) return null;
  return { steps, wave: a.wave === 'square' ? 'square' : 'sawtooth', params: cleanParams(a.params), sound: typeof a.sound === 'string' ? a.sound : null };
}
export const stepNote = s => ACID_BASE + s.note + 12 * s.oct;

// Notes d'un motif (temps en noires) : une note par pas joué, l'accent en vélocité forte ; une note glissée dure tout son
// pas, jusqu'au début du suivant (notes liées ou qui se chevauchent = glissé ; sans chevauchement, une même note répétée
// reste deux notes dans un fichier MIDI), les autres la moitié d'un pas.
export function acidSeq(steps) {
  const seq = [];
  steps.forEach((s, k) => {
    if (!s.gate) return;
    seq.push({ t: +(k * ACID_STEP).toFixed(4), len: s.slide ? ACID_STEP : ACID_STEP / 2, note: stepNote(s), vel: s.acc ? 1 : 0.7 });
  });
  return { seq, pat: steps.length * ACID_STEP };
}

// Motif tiré de notes (bloc du piano roll, générateur, fichier MIDI) : calé à la double croche, une seule note par pas
// (la plus forte, puis la plus aiguë), glissé = la note dure jusqu'au pas suivant ou au-delà, accent = vélocité forte
// (> 0,85). Les notes hors de portée (fa1 à fa4) sont ramenées d'une ou plusieurs octaves. `pat` : longueur (temps).
// -> { steps, lost (notes perdues : même pas, au-delà de 64 pas), moved (notes ramenées d'octave) }
export function seqToSteps(notes, pat) {
  const n = Math.min(ACID_MAX_STEPS, Math.max(1, Math.round(pat / ACID_STEP)));
  const steps = Array.from({ length: n }, rest);
  const by = new Map();
  let lost = 0, moved = 0;
  for (const x of notes) {
    const k = Math.round(x.t / ACID_STEP);
    if (k < 0 || k >= n) { lost++; continue; }
    const cur = by.get(k);
    if (!cur) { by.set(k, x); continue; }
    lost++;
    if ((x.vel ?? 0.85) > (cur.vel ?? 0.85) || ((x.vel ?? 0.85) === (cur.vel ?? 0.85) && x.note > cur.note)) by.set(k, x);
  }
  for (const [k, x] of by) {
    let i = Math.round(x.note) - ACID_BASE;
    if (i > 24 || i < -12) moved++;
    while (i > 24) i -= 12;
    while (i < -12) i += 12;
    const oct = i > 12 ? 1 : i < 0 ? -1 : 0;
    steps[k] = { note: i - 12 * oct, gate: true, acc: (x.vel ?? 0.85) > 0.85, slide: x.t + x.len >= (k + 1) * ACID_STEP - 1e-3, oct };
  }
  return { steps, lost, moved };
}

// Lignes de départ en fa mineur. Chaque pas : [note (0 = fa … 12 = fa aigu), drapeaux « a » accent, « s » slide, « + » / « - » octave], ou null = silence.
const PRESETS = [
  // 1 : acid gabber
  [[0, 'a'], [0], [12], [0], [3, 'a'], [0, 's'], [3], [0], [0, 'a'], [7], [12, 's'], [10], [3, 'a'], [0], [10, 's'], [12]],
  // 2 : roulement en doubles-croches, accents à contretemps
  [[0], [0], [0, 'a'], [0, '+'], [0], [0], [0, 'a'], [0], [0], [0], [0, 'a'], [0, '+'], [0], [3], [0, 'a'], [5]],
  // 3 : glissés « squelch »
  [[0, 'as'], [3, 's'], [7], null, [12, 'a'], [10, 's'], [7, 's'], [3], [0, 'a'], null, [3, 's'], [5, 's'], [7, 'a'], null, [8, 's'], [7]],
  // 4 : hardcore minimal, à contretemps
  [null, null, [0, 'a'], null, null, null, [0, 'a+'], null, null, null, [0, 'a'], null, null, [3], [0, 'a+'], [12]],
];

function presetPattern(list) {
  return list.map(s => {
    if (!s) return rest();
    const [note, flags = ''] = s;
    return { note, gate: true, acc: flags.includes('a'), slide: flags.includes('s'), oct: flags.includes('+') ? 1 : flags.includes('-') ? -1 : 0 };
  });
}

export function defaultAcidState() {
  return {
    params: Object.fromEntries(ACID_PARAMS.map(id => [id, PARAMS[id].def])),
    wave: 'sawtooth',
    sound: 'classic',  // preset de son en cours (null = réglage perso)
    user: [],          // presets perso : { id: 'u:…', name, cat, wave, params }
    link: true,        // suit l'horloge de la 909
    recMode: 'audio',  // enregistrement sur la timeline : 'audio' (une prise) ou 'motif' (des blocs 303)
    pattern: 0,
    patterns: Array.from({ length: ACID_PATTERNS }, (_, k) => (PRESETS[k] ? presetPattern(PRESETS[k]) : emptyPattern())),
  };
}

export function mergeAcidState(saved) {
  const base = defaultAcidState();
  if (!saved || typeof saved !== 'object') return base;
  for (const id of ACID_PARAMS) if (Number.isFinite(saved.params?.[id])) base.params[id] = Math.min(1, Math.max(0, saved.params[id]));
  if (saved.wave === 'square' || saved.wave === 'sawtooth') base.wave = saved.wave;
  if (typeof saved.sound === 'string' || saved.sound === null) base.sound = saved.sound;
  else if (saved.params) base.sound = null;   // ancienne sauvegarde : ses réglages sont gardés tels quels
  if (Array.isArray(saved.user)) {
    base.user = saved.user.filter(u => typeof u?.id === 'string' && u.id.startsWith('u:') && typeof u.name === 'string' && u.params).map(u => ({
      id: u.id, name: u.name.slice(0, 24), cat: ACID_CATS.includes(u.cat) ? u.cat : 'acid', wave: u.wave === 'square' ? 'square' : 'sawtooth',
      params: soundParams(Object.fromEntries(ACID_PARAMS.filter(id => Number.isFinite(u.params[id])).map(id => [id, Math.min(1, Math.max(0, u.params[id]))]))),
    }));
  }
  if (typeof saved.link === 'boolean') base.link = saved.link;
  if (saved.recMode === 'motif') base.recMode = 'motif';
  if (Number.isInteger(saved.pattern) && saved.pattern >= 0 && saved.pattern < ACID_PATTERNS) base.pattern = saved.pattern;
  if (Array.isArray(saved.patterns)) {
    base.patterns = base.patterns.map((pat, k) => {
      const sp = saved.patterns[k];
      return cleanSteps(sp) ?? pat;   // de 1 à 64 pas
    });
  }
  return base;
}

const midiToFreq = n => 440 * Math.pow(2, (n - 69) / 12);

export class Acid303 {
  constructor(engine, getState) {
    this.engine = engine;
    this.ctx = engine.ctx;
    this.getState = getState;
    const ctx = this.ctx;
    this.osc = ctx.createOscillator();
    this.f1 = ctx.createBiquadFilter();
    this.f2 = ctx.createBiquadFilter();
    this.f1.type = this.f2.type = 'lowpass';
    this.vca = ctx.createGain();
    this.vca.gain.value = 0;
    this.shaper = ctx.createWaveShaper();
    this.shaper.oversample = '2x';
    this.hp = ctx.createBiquadFilter();
    this.hp.type = 'highpass';
    this.hp.frequency.value = 30;
    this.out = ctx.createGain();   // sortie : branchée à la voie « TB-303 » de la table de mixage
    this.osc.connect(this.f1).connect(this.f2).connect(this.vca).connect(this.shaper).connect(this.hp).connect(this.out);
    this.osc.start();
    this.running = false;       // horloge propre en marche
    this.linked = false;        // joue sur l'horloge de la 909
    this.idx = 0;
    this.open = false;          // VCA ouvert (note tenue ou glissée)
    this.onStep = () => {};     // (pas 0-15, ou -1 à l'arrêt) : tête de lecture à l'écran
    this.onPattern = () => {};
    this.queued = null;         // pattern qui démarrera à la mesure suivante
    this.update();
  }

  get st() { return this.getState(); }
  p(id) { return acidValue(id, this.st.params[id]); }
  get pattern() { return this.st.patterns[this.st.pattern]; }
  get playing() { return this.running || this.linked; }

  // Réglages continus (coupure, résonance, distorsion, volume, onde).
  update() {
    const now = this.ctx.currentTime;
    this.osc.type = this.st.wave;
    this.osc.detune.setTargetAtTime(this.p('tune') * 100, now, 0.01);
    if (!this.envActive(now)) this.f1.frequency.setTargetAtTime(this.p('cutoff'), now, 0.02);
    this.f2.frequency.setTargetAtTime(this.p('cutoff') * 1.4, now, 0.02);
    this.f1.Q.setTargetAtTime(0.7 + this.p('reso') ** 1.5 * 22, now, 0.02);
    this.f2.Q.value = 0.5;
    const drive = this.p('drive');
    this.shaper.curve = drive > 0.01 ? distCurve(drive, SHAPES[this.p('shape')]) : null;
    this.out.gain.setTargetAtTime(this.p('volume') ** 2 * 0.9 * (1 - drive * 0.3), now, 0.02);
  }

  envActive(now) { return this.envUntil && now < this.envUntil; }

  stepDur() { return 60 / this.engine.bpm / 4; }

  // Horloge propre : démarre sur la mesure suivante si quelque chose joue déjà, sinon tout de suite.
  start(busy = false) {
    if (this.running || this.linked) return;
    const e = this.engine;
    const now = this.ctx.currentTime;
    let startAt;
    if ((busy || e.seqRunning || [...e.padVoices.values()].some(v => v.mode === 'loop')) && e.origin !== null) {
      const bar = this.stepDur() * 16;
      startAt = e.origin + Math.max(0, Math.ceil((now + 0.02 - e.origin) / bar)) * bar;
    } else {
      e.origin = now + 0.05;
      startAt = e.origin;
    }
    this.idx = Math.round((startAt - e.origin) / this.stepDur());
    this.running = true;
    e.seqs.add(this);
    this.timer = setInterval(() => this.tick(), 25);
    this.tick();
  }

  stop() {
    if (!this.running && !this.linked) return;
    this.running = false;
    this.linked = false;
    this.engine.seqs.delete(this);
    clearInterval(this.timer);
    this.gateOff(this.ctx.currentTime);
    this.onStep(-1);
  }

  tick() {
    const now = this.ctx.currentTime;
    const e = this.engine;
    if (e.origin + this.idx * this.stepDur() < now - 0.1) this.idx = Math.ceil((now - e.origin) / this.stepDur());
    while (e.origin + this.idx * this.stepDur() < now + 0.12) {
      const n = this.pattern.length;
      this.playStep(((this.idx % n) + n) % n, e.origin + this.idx * this.stepDur(), this.stepDur());
      this.idx++;
    }
  }

  // Horloge de la 909 (écouteur de son séquenceur) : un pas à l'instant `time`.
  onClock(step, time, dur) {
    if (!this.st.link || this.running) return;
    // Compte des pas à part (motif de 1 à 64 pas, calé sur le premier pas de la 909 entendu).
    if (!this.linked) { this.linked = true; this.engine.seqs.add(this); this.lidx = step; } else this.lidx++;
    const n = this.pattern.length;
    this.playStep(this.lidx % n, time, dur);
  }

  // La 909 s'est arrêtée : la 303 qui la suivait s'arrête aussi.
  clockStopped() { if (this.linked) this.stop(); }

  playStep(step, time, dur) {
    if (step === 0 && this.queued !== null) {
      this.st.pattern = this.queued;
      this.queued = null;
      this.onPattern();
    }
    const pat = this.pattern;
    const s = pat[step % pat.length];
    const prev = pat[(step + pat.length - 1) % pat.length];
    const tied = prev.gate && prev.slide && this.open;
    this.onPlayed?.(step % pat.length, time, this.st.pattern);   // (enregistrement en motifs sur la timeline)
    if (!s.gate) {
      if (this.open) this.gateOff(time);
    } else {
      this.note(s, time, dur, tied);
    }
    const delay = Math.max(0, (time - this.ctx.currentTime) * 1000);
    setTimeout(() => { if (this.playing) this.onStep(step); }, delay);
  }

  // Joue une note à l'instant `time` ; tied = glissé depuis la note précédente (sans redéclencher l'enveloppe).
  note(s, time, dur, tied = false) {
    const freq = midiToFreq(ACID_BASE + s.note + 12 * s.oct);
    const f = this.osc.frequency;
    const acc = s.acc ? this.p('accent') : 0;
    if (tied) {
      f.setTargetAtTime(freq, time, this.p('slide') / 3);   // glissé (potentiomètre Slide)
    } else {
      f.setValueAtTime(freq, time);
      // Enveloppe du filtre : pic au-dessus de la coupure, puis retour (plus court et plus haut avec l'accent).
      const cut = this.p('cutoff');
      const peak = Math.min(16000, cut * (1 + this.p('env') * 9 * (1 + acc * 0.8)));
      const decay = acc ? Math.min(this.p('decay'), 0.2) : this.p('decay');
      const fq = this.f1.frequency;
      fq.cancelScheduledValues(time);
      fq.setValueAtTime(peak, time);
      fq.setTargetAtTime(cut, time + 0.004, decay / 3);
      this.envUntil = time + decay * 2;
      const g = this.vca.gain;
      g.cancelScheduledValues(time);
      g.setValueAtTime(this.open ? g.value : 0, time);
      g.linearRampToValueAtTime(0.55 + acc * 0.45, time + 0.003);
    }
    this.open = true;
    // Fin de la note : à la moitié du pas, sauf si elle glisse vers la suivante.
    if (!s.slide) this.gateOff(time + dur * 0.55);
  }

  gateOff(time) {
    const g = this.vca.gain;
    g.cancelScheduledValues(time);
    g.setTargetAtTime(0, time, 0.008);
    this.open = false;
  }

  // Joue une note tout de suite (saisie au clavier, clic dans la grille).
  preview(s) {
    const now = this.ctx.currentTime + 0.005;
    this.note({ ...s, slide: false }, now, 0.25);
  }

  selectPattern(k) {
    if (!this.playing) { this.st.pattern = k; this.queued = null; this.onPattern(); return; }
    this.queued = k === this.st.pattern ? null : k;
    this.onPattern();
  }
}

// Une phrase de bloc 303 (une note, ou des notes liées par des glissés) sur sa propre chaîne, la même que la fenêtre :
// créée au début de la phrase, arrêtée après sa dernière note (rien ne calcule entre deux phrases). notes : [{ time,
// dur (durée du pas, s), s (le pas), tied, p (valeurs des réglages à ce pas : acidValue) }] ; `level` : gain du bloc.
// Renvoie { stop(when) } (arrêt de la lecture).
export function playAcidPhrase(ctx, out, wave, notes, level = 1) {
  const osc = ctx.createOscillator(), f1 = ctx.createBiquadFilter(), f2 = ctx.createBiquadFilter(), vca = ctx.createGain();
  const shaper = ctx.createWaveShaper(), hp = ctx.createBiquadFilter(), vol = ctx.createGain();
  f1.type = f2.type = 'lowpass';
  f2.Q.value = 0.5;
  hp.type = 'highpass';
  hp.frequency.value = 30;
  shaper.oversample = '2x';
  vca.gain.value = 0;
  osc.type = wave;
  const p0 = notes[0].p, t0 = notes[0].time;
  osc.detune.value = p0.tune * 100;
  const drive = p0.drive;   // (la courbe de saturation est posée pour toute la phrase)
  shaper.curve = drive > 0.01 ? distCurve(drive, SHAPES[p0.shape]) : null;
  vol.gain.value = p0.volume ** 2 * 0.9 * (1 - drive * 0.3) * level;
  f1.frequency.setValueAtTime(p0.cutoff, t0);
  osc.connect(f1).connect(f2).connect(vca).connect(shaper).connect(hp).connect(vol).connect(out);
  for (const { time, dur, s, tied, p } of notes) {
    const freq = midiToFreq(stepNote(s)), acc = s.acc ? p.accent : 0, fq = f1.frequency, g = vca.gain;
    f1.Q.setValueAtTime(0.7 + p.reso ** 1.5 * 22, time);
    f2.frequency.setTargetAtTime(p.cutoff * 1.4, time, 0.02);
    if (tied) {
      osc.frequency.setTargetAtTime(freq, time, p.slide / 3);
      fq.setTargetAtTime(p.cutoff, time, 0.02);   // la coupure suit son automation sans relancer l'enveloppe
    } else {
      osc.frequency.setValueAtTime(freq, time);
      const peak = Math.min(16000, p.cutoff * (1 + p.env * 9 * (1 + acc * 0.8)));
      const decay = acc ? Math.min(p.decay, 0.2) : p.decay;
      fq.cancelScheduledValues(time);
      fq.setValueAtTime(peak, time);
      fq.setTargetAtTime(p.cutoff, time + 0.004, decay / 3);
      g.cancelScheduledValues(time);
      g.setValueAtTime(0, time);   // (seule la première note d'une phrase n'est pas liée)
      g.linearRampToValueAtTime(0.55 + acc * 0.45, time + 0.003);
    }
  }
  // Fin : à la moitié du dernier pas, ou à sa fin s'il glisse (vers un silence ou la fin du bloc).
  const last = notes[notes.length - 1], off = last.time + last.dur * (last.s.slide ? 1 : 0.55);
  vca.gain.setTargetAtTime(0, off, 0.008);
  osc.start(t0);
  osc.stop(off + 0.08);
  // (en direct : la chaîne se débranche à la fin ; hors temps réel, jamais pendant le rendu, qui resterait sinon différent d'un rendu à l'autre)
  if (!(ctx instanceof OfflineAudioContext)) osc.onended = () => vol.disconnect();
  return {
    stop(when) {
      if (when >= off) return;
      vca.gain.cancelScheduledValues(when);
      vca.gain.setTargetAtTime(0, when, 0.008);
      try { osc.stop(when + 0.06); } catch { /* déjà arrêté */ }
    },
  };
}
