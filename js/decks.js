// Platines : deux decks A et B (lecteur à vitesse variable pour le scratch, voir deck-worklet.js),
// égaliseur 3 bandes et filtre DJ par deck, crossfader à puissance constante, synchro sur le tempo global.
import { t } from './i18n.js';

export const DECK_IDS = ['A', 'B'];
const WORKLET = 'js/deck-worklet.js?v=4';
const RPM = 100 / 3;   // 33 ⅓ tours par minute : un tour de vinyle = 1,8 s de son à vitesse normale

// Réglages d'un deck (positions 0..1, sauf pitch en fraction : ±0,08) ; `hot` : 4 hot cues (secondes du son, ou null) ;
// `pfl` : pré-écoute au casque. cueMix : casque, de la pré-écoute (0) au master (1) ; cueVol : volume du casque ;
// cueSink, cueSinkLabel, cuePair ('34' | '12') : sortie du casque ; masterSink, masterSinkLabel : sortie du master
// ('' : celle de Windows) (voir js/app/phones.js). padMode : ce que font les 4 pads du deck (hot cue, boucle, sampler,
// effets) ; samplerBank : la banque jouée par les pads en mode sampler (pads 1-4 sur A, 5-8 sur B).
export const HOT_CUES = 4;
export const PAD_MODES = ['hot', 'loop', 'sampler', 'fx'];
const deckDefaults = () => ({ sampleId: null, name: '', bpm: 0, cue: 0, loop: true, sync: true, pitch: 0, vol: 0.8, low: 0.5, mid: 0.5, high: 0.5, filter: 0.5, pfl: false, padMode: 'hot', hot: Array(HOT_CUES).fill(null) });
export const DECK_KNOBS = ['vol', 'low', 'mid', 'high', 'filter'];

// Jeu de lumières d'un contrôleur DJ (js/app/djctl.js) : tempo (un éclair par temps, une couleur par mesure), musique
// (lumière 1 = basses, 2 = médiums, 3 = aigus de la sortie générale) ou éteint.
export const LIGHT_MODES = ['tempo', 'music', 'off'];
export function defaultDecksState() {
  return { A: deckDefaults(), B: deckDefaults(), xfade: 0.5, cueMix: 0.5, cueVol: 0.8, cueSink: '', cueSinkLabel: '', cuePair: '34', masterSink: '', masterSinkLabel: '', samplerBank: 1, autoPreset: 'auto', lights: 'tempo' };
}

export function mergeDecksState(saved) {
  const base = defaultDecksState();
  if (!saved || typeof saved !== 'object') return base;
  for (const id of DECK_IDS) {
    const s = saved[id];
    if (!s || typeof s !== 'object') continue;
    const d = base[id];
    if (typeof s.sampleId === 'string') { d.sampleId = s.sampleId; d.name = String(s.name ?? ''); }
    if (Number.isFinite(s.bpm) && s.bpm > 0) d.bpm = s.bpm;
    if (Number.isFinite(s.cue) && s.cue >= 0) d.cue = s.cue;
    for (const k of ['loop', 'sync', 'pfl']) if (typeof s[k] === 'boolean') d[k] = s[k];
    if (Number.isFinite(s.pitch)) d.pitch = Math.max(-0.08, Math.min(0.08, s.pitch));
    for (const k of DECK_KNOBS) if (Number.isFinite(s[k])) d[k] = Math.min(1, Math.max(0, s[k]));
    if (PAD_MODES.includes(s.padMode)) d.padMode = s.padMode;
    if (Array.isArray(s.hot)) d.hot = d.hot.map((_, i) => (Number.isFinite(s.hot[i]) && s.hot[i] >= 0 ? s.hot[i] : null));
  }
  for (const k of ['xfade', 'cueMix', 'cueVol']) if (Number.isFinite(saved[k])) base[k] = Math.min(1, Math.max(0, saved[k]));
  for (const k of ['cueSink', 'masterSink']) if (typeof saved[k] === 'string' && saved[k].length < 300) base[k] = saved[k];
  for (const k of ['cueSinkLabel', 'masterSinkLabel']) if (typeof saved[k] === 'string') base[k] = saved[k].slice(0, 80);
  if (saved.cuePair === '12') base.cuePair = '12';
  if (typeof saved.autoPreset === 'string' && /^[a-z]{2,12}$/.test(saved.autoPreset)) base.autoPreset = saved.autoPreset;
  if (Number.isInteger(saved.samplerBank) && saved.samplerBank >= 0 && saved.samplerBank < 64) base.samplerBank = saved.samplerBank;
  if (LIGHT_MODES.includes(saved.lights)) base.lights = saved.lights;
  return base;
}

// Page de potentiomètres (APC : Maj + REC, 2e appui) : volume, basses, filtre de chaque deck, crossfader.
export function deckKnobDefs() {
  const pct = v => `${Math.round(v * 100)}%`;
  const eq = v => (v < 0.02 ? 'kill' : `${v > 0.5 ? '+' : ''}${Math.round((v - 0.5) * 24)} dB`);
  const flt = v => (Math.abs(v - 0.5) < 0.02 ? '—' : v < 0.5 ? `LP ${Math.round((0.5 - v) * 200)}%` : `HP ${Math.round((v - 0.5) * 200)}%`);
  const d = (deck, id, fmt) => ({ id, deck, label: `${deck} · ${t(`deck.k.${id}`)}`, min: 0, max: 1, def: deckDefaults()[id], fmt });
  return [d('A', 'vol', pct), d('A', 'low', eq), d('A', 'filter', flt), d('B', 'vol', pct), d('B', 'low', eq), d('B', 'filter', flt),
    { id: 'xfade', deck: 'x', label: t('deck.xfade'), min: 0, max: 1, def: 0.5, fmt: v => (Math.abs(v - 0.5) < 0.02 ? 'A = B' : v < 0.5 ? `A ${Math.round((0.5 - v) * 200)}%` : `B ${Math.round((v - 0.5) * 200)}%`) }];
}

const eqDb = v => (v < 0.02 ? -40 : (v - 0.5) * 24);   // tout à gauche : bande coupée (« kill »)

class Deck {
  constructor(decks, id) {
    this.decks = decks;
    this.id = id;
    const ctx = this.ctx = decks.ctx;
    this.node = new AudioWorkletNode(ctx, 'deck', { numberOfInputs: 0, outputChannelCount: [2] });
    const biquad = (type, freq, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = freq; b.Q.value = q; return b; };
    this.low = biquad('lowshelf', 220);
    this.mid = biquad('peaking', 1100, 0.8);
    this.high = biquad('highshelf', 4500);
    this.lp = biquad('lowpass', 20000, 1.2);
    this.hp = biquad('highpass', 10, 1.2);
    this.vol = ctx.createGain();
    this.xf = ctx.createGain();
    this.node.connect(this.low).connect(this.mid).connect(this.high).connect(this.lp).connect(this.hp).connect(this.vol).connect(this.xf).connect(decks.out);
    // Pré-écoute : après l'égaliseur et le filtre, avant le volume et le crossfader (on entend le deck même fader fermé).
    this.pfl = ctx.createGain();
    this.pfl.gain.value = 0;
    this.hp.connect(this.pfl).connect(decks.cueIn);
    this.buffer = null;
    this.playing = false;
    this.pos = 0;              // position (secondes), renvoyée par le lecteur
    this.at = 0;               // instant (horloge audio) de cette position
    this.speed = 0;            // vitesse à cet instant (1 = normale)
    this.scratching = false;
    this.beatLoop = 0;         // boucle de N temps en cours (0 : aucune)
    this.nudgeTimer = 0;
    this.node.port.onmessage = e => {
      if (e.data.pos !== undefined) { this.pos = e.data.pos; this.at = e.data.at ?? this.ctx.currentTime; this.speed = e.data.speed ?? 0; decks.onPos(this.id); }
      if (e.data.ended) { this.playing = false; decks.onChange(this.id); }
    };
  }

  get st() { return this.decks.st[this.id]; }
  get duration() { return this.buffer?.duration ?? 0; }
  // Position estimée à l'instant `t` (horloge audio), entre deux rapports du lecteur.
  posAt(t = this.ctx.currentTime) {
    const d = this.duration;
    if (!d) return 0;
    let p = this.pos + Math.max(0, Math.min(0.1, t - this.at)) * this.speed;
    if (this.st.loop) p = ((p % d) + d) % d; else p = Math.max(0, Math.min(d, p));
    return p;
  }

  // Vitesse de lecture : synchro sur le tempo global (si le tempo du son est connu), sinon pitch.
  baseRate() {
    const s = this.st;
    if (s.sync && s.bpm) return this.decks.engine.bpm / s.bpm;
    return 1 + s.pitch;
  }

  setBuffer(buffer) {
    this.buffer = buffer;
    this.playing = false;
    this.beatLoop = 0;
    const chans = [0, Math.min(1, buffer.numberOfChannels - 1)].map(c => buffer.getChannelData(c).slice());
    this.node.port.postMessage({ buffer: chans, sampleRate: buffer.sampleRate, rate: 0, loop: this.st.loop, region: null });
    this.seek(this.st.cue);
  }

  seek(sec) {
    this.pos = Math.max(0, Math.min(this.duration, sec));
    this.at = this.ctx.currentTime;
    this.node.port.postMessage({ pos: this.pos, sampleRate: this.buffer?.sampleRate });
  }

  // Lecture : avec la synchro, le son part au début de la mesure suivante de la grille (s'il joue déjà quelque chose).
  play(at) {
    if (!this.buffer || this.playing) return;
    this.playing = true;
    let startAt = at;
    if (startAt === undefined && this.st.sync && this.st.bpm) {
      const e = this.decks.engine;
      const busy = e.seqRunning || this.decks.busy() || [...e.padVoices.values()].some(v => v.mode === 'loop');
      if (busy && e.origin !== null) startAt = e.nextBar();
    }
    this.node.port.postMessage({ rate: this.baseRate(), startAt });
    this.decks.onChange(this.id);
  }

  pause() {
    this.playing = false;
    this.node.port.postMessage({ rate: 0 });
    this.decks.onChange(this.id);
  }

  // Cue : en lecture, retour au point de cue et pause ; à l'arrêt, le point de cue devient la position actuelle.
  cue() {
    if (this.playing) { this.pause(); this.seek(this.st.cue); }
    else { this.st.cue = this.pos; }
    this.decks.onChange(this.id);
  }

  // Scratch : la main pose le disque, le fait tourner (de `sec` secondes de son, en avant ou en arrière), puis le relâche.
  scratchStart() { this.scratching = true; this.node.port.postMessage({ hold: true }); }
  scratchMove(sec) { if (this.scratching) this.node.port.postMessage({ scrub: sec }); }
  scratchEnd() {
    this.scratching = false;
    this.node.port.postMessage({ hold: false, rate: this.playing ? this.baseRate() : 0 });
  }

  // Jog en lecture (hors scratch) : le disque est poussé ou freiné un instant, pour caler deux morceaux à l'oreille.
  nudge(amount) {
    if (!this.playing || this.scratching) return;
    this.node.port.postMessage({ rate: this.baseRate() * (1 + Math.max(-0.5, Math.min(0.5, amount))) });
    clearTimeout(this.nudgeTimer);
    this.nudgeTimer = setTimeout(() => { if (this.playing && !this.scratching) this.node.port.postMessage({ rate: this.baseRate() }); }, 120);
  }

  // Frein : le moteur s'arrête lentement (effet « platine coupée »), puis le deck est en pause.
  brake(sec = 1.2) {
    if (!this.playing) return;
    this.playing = false;
    this.node.port.postMessage({ rate: 0, ramp: sec / 4 });
    this.decks.onChange(this.id);
  }

  // Durée d'un temps dans le son (secondes du son), si son tempo est connu.
  beatSec() { return this.st.bpm ? 60 / this.st.bpm : 0; }

  // Boucle de `beats` temps, à partir du temps en cours (grille du son : un temps entier depuis le début) ; 0 : sortie de boucle.
  setBeatLoop(beats) {
    const b = this.beatSec();
    if (!beats || !b || !this.buffer) {
      this.beatLoop = 0;
      this.loopStart = null;
      this.node.port.postMessage({ region: null });
    } else {
      const start = Math.floor(this.posAt() / b + 1e-6) * b;
      const end = Math.min(this.duration, start + beats * b);
      if (end - start < b / 2) return;
      this.beatLoop = beats;
      this.loopStart = start;
      this.node.port.postMessage({ region: [start, end], sampleRate: this.buffer.sampleRate });
    }
    this.decks.onChange(this.id);
  }

  // Hot cue `i` : posé à la position actuelle s'il est vide, sinon le deck y saute (et repart s'il était à l'arrêt).
  hotCue(i) {
    if (!this.buffer) return;
    const s = this.st;
    if (s.hot[i] === null) { s.hot[i] = Math.round(this.posAt() * 1000) / 1000; this.decks.onChange(this.id); return; }
    if (this.beatLoop) this.setBeatLoop(0);
    this.seek(s.hot[i]);
    if (!this.playing) this.play(this.ctx.currentTime);
    this.decks.onChange(this.id);
  }

  clearHotCue(i) { this.st.hot[i] = null; this.decks.onChange(this.id); }

  // Réglages : égaliseur, filtre DJ (gauche = passe-bas, droite = passe-haut), volume, vitesse.
  update() {
    this.updateTone();
    this.node.port.postMessage({ loop: this.st.loop });
    if (this.playing && !this.scratching) this.node.port.postMessage({ rate: this.baseRate() });
  }

  // Égaliseur, filtre et volume seulement (sans toucher à la vitesse : un départ programmé reste à son instant).
  updateTone() {
    const s = this.st;
    const now = this.ctx.currentTime;
    this.low.gain.setTargetAtTime(eqDb(s.low), now, 0.01);
    this.mid.gain.setTargetAtTime(eqDb(s.mid), now, 0.01);
    this.high.gain.setTargetAtTime(eqDb(s.high), now, 0.01);
    this.pfl.gain.setTargetAtTime(s.pfl ? 1 : 0, now, 0.01);
    const f = s.filter;
    this.lp.frequency.setTargetAtTime(f < 0.48 ? 200 * Math.pow(100, f / 0.48) : 20000, now, 0.02);
    this.hp.frequency.setTargetAtTime(f > 0.52 ? 10 * Math.pow(400, (f - 0.52) / 0.48) : 10, now, 0.02);
    this.vol.gain.setTargetAtTime(s.vol * s.vol * 1.2, now, 0.01);
  }
}

export class Decks {
  static async load(ctx) {
    await ctx.audioWorklet.addModule(WORKLET);
  }

  constructor(engine, getState) {
    this.engine = engine;
    this.ctx = engine.ctx;
    this.getState = getState;
    this.out = this.ctx.createGain();   // sortie : voie « Platines » de la table de mixage
    this.cueIn = this.ctx.createGain(); // pré-écoute des decks (voir js/cue-out.js)
    this.decks = Object.fromEntries(DECK_IDS.map(id => [id, new Deck(this, id)]));
    this.busy = () => false;            // la timeline joue (branché par l'application)
    this.onPos = () => {};
    this.onChange = () => {};
    this.update();
  }

  get st() { return this.getState(); }
  get playing() { return DECK_IDS.some(id => this.decks[id].playing); }

  update() {
    this.updateXfade();
    for (const d of Object.values(this.decks)) d.update();
  }

  // Crossfader à puissance constante.
  updateXfade() {
    const x = this.st.xfade;
    const now = this.ctx.currentTime;
    this.decks.A.xf.gain.setTargetAtTime(Math.cos(x * Math.PI / 2), now, 0.01);
    this.decks.B.xf.gain.setTargetAtTime(Math.sin(x * Math.PI / 2), now, 0.01);
    this.cueOut?.set(this.st.cueMix, this.st.cueVol);   // casque (créé par l'application)
  }

  stopAll() { for (const d of Object.values(this.decks)) if (d.playing) d.pause(); }
}

// Tempo d'un son : connu (boucle de la bibliothèque), sinon deviné en supposant un nombre entier de mesures.
export function guessBpm(duration, knownBpm, globalBpm) {
  if (knownBpm) return knownBpm;
  if (!(duration > 0.5)) return 0;
  const bars = Math.max(1, Math.round(duration * globalBpm / 240));
  const bpm = bars * 240 / duration;
  return bpm >= 60 && bpm <= 260 ? Math.round(bpm * 100) / 100 : 0;
}

export const vinylTurns = sec => (sec * RPM) / 60;   // tours du disque pour une durée de son
export const rateFromSpin = turnsPerSecond => (turnsPerSecond * 60) / RPM;
export const secFromTurns = turns => (turns * 60) / RPM;   // secondes de son pour des tours de disque
