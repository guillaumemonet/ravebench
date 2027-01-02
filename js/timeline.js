// Timeline façon eJay : des pistes découpées en mesures, sur lesquelles on pose des blocs
// (un son de la bibliothèque, ou l'enregistrement d'un outil). Lecture calée sur le tempo global.
// Un bloc : { id, start, len (en temps), sampleId, name, cat, color, bpm, loop }.
// - bpm : tempo d'origine du son ; il est lu plus vite / plus lentement pour suivre le tempo global.
// - loop : le son se répète pour remplir toute la longueur du bloc.
// Blocs enregistrés en jouant : { type: 'pad', bank, pad } rejoue le pad avec ses réglages,
// { type: 'note', note, vel } rejoue une note du synthé (preset en cours) pendant `len` temps ;
// avec `notes` (accord) et `preset`, le bloc joue plusieurs notes avec son propre preset (générateur d'accords) ;
// avec `seq` et `pat`, c'est un motif du piano roll (voir js/notes.js).

import { TrackChain, cleanFx } from './trackfx.js';
import { clipEvents, monoLine, tunedNote } from './notes.js';
import { SampleSynth, sampleVoice } from './sampler.js';
import { DUCK_BUS, FX_AUTO, buildInsert, cleanInsert, insAutoValue } from './mixer.js';
import { hashSeed } from './rng.js';
import { ACID_AUTO, ACID_PARAMS, ACID_STEP, acidValue, cleanAcidBlock, playAcidPhrase } from './acid.js';
import { DRUM_STEP, cleanDrumBlock } from './drumblock.js';
import { seededNoise } from './drummachine.js';
import { cleanSeqBlock } from './stepseq.js';
import { TR808 } from './tr808.js';
import { TR909 } from './tr909.js';
import { rng } from './rng.js';
import { cleanTempo, tempoMap } from './tempo-map.js';

export const TL_TRACKS = 16;        // pistes au départ
export const MIN_TRACKS = 4;
export const MAX_TRACKS = 64;
export const BEATS_PER_BAR = 4;
const FROZEN_CLIP = { loop: false };   // son rendu d'une piste gelée : lu comme un bloc audio, sans fondu ni boucle
// Les notes et les sons ne sont créés qu'un peu avant de jouer (secondes) : tout créer d'avance
// (des milliers de nœuds audio pour un morceau entier) écroulerait le moteur audio.
// Page visible : 0,4 s suffit (le minuteur passe toutes les 30 ms) ; chaque voix créée d'avance coûte déjà du calcul
// (Chrome calcule les nœuds d'une note qui n'a pas encore commencé). Onglet en arrière-plan : le navigateur ne réveille
// plus le minuteur qu'une fois par seconde, il faut 1,5 s d'avance.
const LOOKAHEAD = 1.5, LOOKAHEAD_VISIBLE = 0.4;
const lookahead = () => (typeof document !== 'undefined' && !document.hidden ? LOOKAHEAD_VISIBLE : LOOKAHEAD);
// Réglages d'une piste (ses potentiomètres) : volume, panoramique, filtres passe-bas / passe-haut, envois delay et reverb.
// sc : part du sidechain des kicks reçue par la piste (1 = toute la profondeur réglée dans le sidechain, 0 = aucune).
export const TRACK_DEFAULTS = { vol: 1, pan: 0, lp: 20000, hp: 20, dly: 0, rev: 0, drive: 0, sc: 1 };
const num = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
// Instruments qu'une piste peut enregistrer (null = « Auto » : le choix « Enregistrer » de la barre de la timeline).
export const REC_SOURCES = ['pads', 'seq', 'synth', 'osc', 'tr', 'tr8', 'acid', 'decks', 'input'];
export const MAX_INSERTS = 4;
// Automation : réglages d'une piste qui suivent une courbe dessinée sur la durée du morceau.
// Points { b (temps de la timeline), v (0..1) } ; entre deux points, la valeur suit une ligne droite (en position 0..1).
export const AUTO_PARAMS = {
  vol: { min: 0, max: 1.5, def: 1 }, pan: { min: -1, max: 1, def: 0 },
  lp: { min: 200, max: 20000, def: 20000, exp: true }, hp: { min: 20, max: 2000, def: 20, exp: true },
  dly: { min: 0, max: 1, def: 0 }, rev: { min: 0, max: 1, def: 0 }, drive: { min: 0, max: 1, def: 0, steps: true },
};
// Saturation « tube » d'une piste (celle de la 909), faite uniquement de réglages audio pour pouvoir être automatisée :
// distCurve(a, 'tube') = (T(k·x) + 0,1·a·x²) / crête, k = 1 + 60·a². T est une courbe fixe lue à travers un gain
// d'entrée k / 61, le terme x² passe par une deuxième courbe fixe ; sous 2 %, fondu avec le son sec (0 = transparent).
const TUBE_K = 61;
const TUBE_CURVE = Float32Array.from({ length: 8193 }, (_, i) => { const y = i / 4096 - 1; return y >= 0 ? Math.tanh(TUBE_K * y) : Math.tanh(TUBE_K * 0.45 * y) * 0.8; });
const SQUARE_CURVE = Float32Array.from({ length: 1025 }, (_, i) => (i / 512 - 1) ** 2);
export function driveGains(a) {
  const k = 1 + 60 * a * a, w = Math.min(1, a / 0.02), trim = 1 - a * 0.35;   // trim : la saturation monte le niveau
  return { pre: k / TUBE_K, post: (w * trim) / (Math.tanh(k) + 0.1 * a), sq: 0.1 * a, dry: (1 - w) * trim };
}
// Courbe de la part du sidechain d'une piste (voir Timeline.wireScComp) : entrée δ (de -1 à 0), sortie c = (1 - f)·(-δ)/(1 + δ),
// bornée (δ proche de -1 : le bus est presque coupé, rien ne peut le rattraper). Impaire en longueur : 0 tombe sur un point.
const scCurves = new Map();
function scCompCurve(f) {
  const key = Math.round(f * 1000);
  if (!scCurves.has(key)) {
    const n = 4097, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = (i / (n - 1)) * 2 - 1; c[i] = x >= 0 ? 0 : Math.min(30, (1 - f) * (-x) / Math.max(1e-6, 1 + x)); }
    scCurves.set(key, c);
  }
  return scCurves.get(key);
}
export const autoValue = (id, v) => { const d = AUTO_PARAMS[id]; return d.exp ? d.min * Math.pow(d.max / d.min, v) : d.min + (d.max - d.min) * v; };
export const autoPos = (id, x) => { const d = AUTO_PARAMS[id]; return d.exp ? Math.log(x / d.min) / Math.log(d.max / d.min) : (x - d.min) / (d.max - d.min); };
// Position (0..1) d'une courbe au temps `b`.
export function autoAt(points, b) {
  if (!points?.length) return null;
  if (b <= points[0].b) return points[0].v;
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1], q = points[i];
    if (b <= q.b) return q.b - p.b < 1e-9 ? q.v : p.v + (q.v - p.v) * (b - p.b) / (q.b - p.b);
  }
  return points[points.length - 1].v;
}
// Réglage d'une ligne d'automation : un réglage de la piste ('vol'…), un réglage de l'un de ses inserts ('i<rang>.<clé>',
// courbe gardée dans l'insert : elle le suit s'il change de place), ou le volume de son bus ('bus.vol', courbe du bus).
// (« a.<réglage> » : réglage des blocs 303 de la piste, position 0..1 du potentiomètre, lu à chaque pas.)
export const ACID_AUTO_IDS = ACID_AUTO.map(k => `a.${k}`);
export const validAutoParam = id => typeof id === 'string' && (id in AUTO_PARAMS || id === 'bus.vol' || /^i[0-3]\.[a-z0-9]+$/.test(id) || ACID_AUTO_IDS.includes(id));
export const hasAuto = o => Object.keys(o?.auto ?? {}).length > 0 || (o?.inserts ?? []).some(f => Object.keys(f.auto ?? {}).length > 0);
function cleanAuto(auto) {
  const out = {};
  for (const id of [...Object.keys(AUTO_PARAMS), ...ACID_AUTO_IDS]) {
    const pts = Array.isArray(auto?.[id]) ? auto[id].filter(p => Number.isFinite(p?.b) && p.b >= 0 && Number.isFinite(p?.v)) : [];
    if (pts.length) out[id] = pts.map(p => ({ b: +p.b, v: Math.min(1, Math.max(0, p.v)) })).sort((a, b) => a.b - b.b).slice(0, 2000);
  }
  return out;
}
// Une piste neuve = une piste nettoyée sans réglages : mêmes champs, dans le même ordre (l'historique compare des instantanés JSON).
export const newTrack = () => cleanTrack(null);
// Bus : des pistes regroupées pour être traitées ensemble (effets d'insert, volume, pano, muet / solo).
// Le son d'un bus continue vers la même destination que celui de ses pistes (synthé, pads, sidechain…).
// 8 bus (A à H) ; les projets d'avant en avaient 4 : les bus E à H s'ouvrent vides.
export const BUS_COUNT = 8;
export const BUS_DEFAULTS = { vol: 1, pan: 0 };
export const newBus = () => ({ name: '', ...BUS_DEFAULTS, mute: false, solo: false, inserts: [] });
export function cleanBus(b) {
  return {
    name: typeof b?.name === 'string' ? b.name.slice(0, 24) : '',
    vol: num(b?.vol, 0, 1.5, 1), pan: num(b?.pan, -1, 1, 0),
    mute: !!b?.mute, solo: !!b?.solo,
    inserts: Array.isArray(b?.inserts) ? b.inserts.map(cleanInsert).filter(Boolean).slice(0, MAX_INSERTS) : [],
    ...(() => { const vol = cleanAuto({ vol: b?.auto?.vol }).vol; return vol ? { auto: { vol } } : {}; })(),   // courbe de volume du bus
  };
}
export const cleanBuses = list => Array.from({ length: BUS_COUNT }, (_, i) => cleanBus(Array.isArray(list) ? list[i] : null));
// Piste qu'on entend : ni elle ni son bus ne sont muets ; s'il y a des solos (pistes ou bus), elle ou son bus en fait partie.
export function trackAudible(tracks, i, buses = []) {
  const tr = tracks[i];
  if (!tr) return false;
  const bus = tr.bus !== null && tr.bus !== undefined ? buses[tr.bus] : null;
  if (tr.mute || bus?.mute) return false;
  const anySolo = tracks.some(t => t.solo) || buses.some(b => b?.solo);
  return !anySolo || !!tr.solo || !!bus?.solo;
}
export function cleanTrack(tr) {
  return {
    mute: !!tr?.mute,
    solo: !!tr?.solo,
    inserts: Array.isArray(tr?.inserts) ? tr.inserts.map(cleanInsert).filter(Boolean).slice(0, MAX_INSERTS) : [],
    clips: Array.isArray(tr?.clips) ? tr.clips.map(cleanAcidClip) : [],
    fx: Array.isArray(tr?.fx) ? tr.fx.map(cleanFx).filter(Boolean) : [],
    vol: num(tr?.vol, 0, 1.5, 1), pan: num(tr?.pan, -1, 1, 0), lp: num(tr?.lp, 200, 20000, 20000), hp: num(tr?.hp, 20, 2000, 20),
    dly: num(tr?.dly, 0, 1, 0), rev: num(tr?.rev, 0, 1, 0), drive: num(tr?.drive, 0, 1, 0), sc: num(tr?.sc, 0, 1, 1),
    name: typeof tr?.name === 'string' ? tr.name.slice(0, 24) : '',
    color: typeof tr?.color === 'string' && /^#[0-9a-f]{6}$/i.test(tr.color) ? tr.color : null,
    arm: !!tr?.arm,
    src: REC_SOURCES.includes(tr?.src) ? tr.src : null,
    bus: Number.isInteger(tr?.bus) && tr.bus >= 0 && tr.bus < BUS_COUNT ? tr.bus : null,
    auto: cleanAuto(tr?.auto),                                           // courbes d'automation : { vol: [{ b, v }], … }
    autoParam: validAutoParam(tr?.autoParam) ? tr.autoParam : 'vol',     // réglage affiché dans la ligne d'automation
    autoOpen: !!tr?.autoOpen,                                            // ligne d'automation ouverte
    frozen: !!tr?.frozen,                                                // piste gelée : jouée depuis son rendu audio (js/app/freeze.js)
    midi: cleanMidiOut(tr?.midi),                                        // instrument MIDI externe qui joue ses blocs de notes (js/midiout.js)
  };
}
// Sortie MIDI d'une piste : { port (nom de la sortie), ch (voie 0..15), prog (son 0..127, -1 : ne pas l'envoyer),
// bank (msb * 128 + lsb) }, ou null (les blocs jouent les sons de Ravebench).
export function cleanMidiOut(m) {
  if (!m || typeof m.port !== 'string' || !m.port || m.port.length > 120) return null;
  return { port: m.port, ch: Number.isInteger(m.ch) && m.ch >= 0 && m.ch < 16 ? m.ch : 0, prog: Number.isInteger(m.prog) && m.prog >= -1 && m.prog < 128 ? m.prog : -1,
    bank: Number.isInteger(m.bank) && m.bank >= 0 && m.bank < 16384 ? m.bank : 0 };
}

export function defaultTlState() {
  return {
    bars: 32,
    zoom: 64,           // largeur d'une mesure (px)
    loop: true,
    playhead: 0,        // en temps (noires)
    source: 'pads',     // outil enregistré : pads, synth (blocs posés en jouant), tr (audio)
    armed: 0,           // piste qui reçoit l'enregistrement
    tracks: Array.from({ length: TL_TRACKS }, (_, i) => ({ ...newTrack(), arm: i === 0 })),
    buses: cleanBuses(null),   // bus A à H
    tempo: [],                 // points de tempo : { b (temps), bpm, ramp } (js/tempo-map.js) ; vide = le tempo du projet partout
    markers: [],               // repères nommés : { id, beat, name } (js/app/markers.js)   // fx : blocs d'effet (js/trackfx.js), potentiomètres, nom, couleur, armement, instrument
  };
}

// Bloc 303 : son motif et son son vérifiés (un motif illisible : le bloc reste un bloc de notes, ses notes jouées par le synthé).
function cleanAcidClip(c) {
  if (c?.acid) { const a = cleanAcidBlock(c.acid); if (a) c.acid = a; else delete c.acid; }
  if (c?.drum) { const d = cleanDrumBlock(c.drum); if (d) c.drum = d; else delete c.drum; }   // (bloc TR : de même)
  if (c?.seqp) { const d = cleanSeqBlock(c.seqp); if (d) c.seqp = d; else delete c.seqp; }   // (bloc séquenceur)
  return c;
}

export function mergeTlState(saved) {
  const base = defaultTlState();
  if (!saved) return base;
  for (const k of ['bars', 'zoom', 'loop', 'playhead', 'source', 'armed']) if (saved[k] !== undefined) base[k] = saved[k];
  base.bars = Math.max(base.bars, 16);
  if (!REC_SOURCES.includes(base.source)) base.source = 'pads';
  if (Array.isArray(saved.tracks)) {
    // Autant de pistes que dans la sauvegarde (de 4 à 64 ; les anciennes en avaient 16).
    const n = Math.min(MAX_TRACKS, Math.max(MIN_TRACKS, saved.tracks.length));
    base.tracks = Array.from({ length: n }, (_, i) => cleanTrack(saved.tracks[i]));
  }
  base.buses = cleanBuses(saved.buses);
  base.tempo = cleanTempo(saved.tempo);
  base.markers = (Array.isArray(saved.markers) ? saved.markers : []).filter(m => Number.isFinite(m?.beat) && m.beat >= 0).slice(0, 64)
    .map(m => ({ id: typeof m.id === 'string' ? m.id : crypto.randomUUID(), beat: +m.beat, name: String(m.name ?? '').slice(0, 32) })).sort((a, b) => a.beat - b.beat);
  base.armed = Math.min(base.tracks.length - 1, Math.max(0, base.armed | 0));
  // Anciennes sauvegardes : une seule piste armée (armed) ; maintenant chaque piste a son bouton.
  if (!base.tracks.some(tr => tr.arm)) base.tracks[base.armed].arm = true;
  return base;
}

export class Timeline {
  // bufferOf(sampleId) -> AudioBuffer | null ; output : nœud de sortie (voie « Timeline » du mixeur).
  constructor(engine, getState, bufferOf, output) {
    this.engine = engine;
    this.ctx = engine.ctx;
    this.getState = getState;
    this.bufferOf = bufferOf;
    this.output = output;
    this.playing = false;
    this.recording = false;   // pendant un enregistrement : lecture linéaire, sans boucle
    this.sources = [];
    this.cycles = [];         // débuts de lecture programmés : { time, beat }
    this.timer = null;
    this.onStop = () => {};
    this.onTransport = () => {};   // (lecture ?, temps, instant audio) : départ / arrêt (horloge MIDI) ; branché par l'application
    this.getPad = () => null;   // (banque, pad) -> pad ; branché par l'application
    this.midiOutFor = null;     // (piste) -> sortie vers son instrument MIDI externe, ou null ; branché par l'application (js/app/midi-out-ui.js)
    this.loadPad = () => {};    // décode le son d'un pad (chargement à la demande) ; branché par l'application
    this.padKey = null;
    // Sidechain (branché par l'application) : kicks d'un bloc en temps depuis son début (null si aucun),
    // pad qui est un kick, instant d'un kick, sortie des sons mélodiques baissés par le sidechain.
    this.kicksOf = () => null;
    this.isKickPad = () => false;
    this.onKick = () => {};
    this.onHalt = () => {};
    this.duckOutput = null;
    this.isDucked = () => false;
    this.getPatch = () => undefined;   // preset d'un bloc -> { cfg, values } ; branché par l'application
    this.getOsc = () => null;          // bloc du synthé à oscillateurs -> { synth, values } ; branché par l'application
    this.getKick = () => null;         // bloc de mélodie de kick -> { synth, values } ; branché par l'application
    this.warpOf = () => null;          // (bloc, son, vitesse) -> son étiré / transposé prêt, ou null ; branché par l'application
    // Piste gelée (branché par l'application) : null = jouée en direct ; { buf } = son rendu de la piste, lu depuis le temps 0
    // à la place de ses blocs ; { buf: null } = rien ne sonne (rendu hors temps réel d'une autre piste). Dans les deux cas,
    // les kicks de ses blocs pompent toujours le sidechain.
    this.frozenOf = () => null;
    this.frozenDest = engine.master ?? null;   // sortie d'une piste gelée : l'entrée du master (son rendu après la table de mixage)
    this.offs = [];             // fins de notes programmées : { note, key, time }
    this.tempoJobs = [];        // changements de tempo à venir (points de tempo) : { time, run }
    this.ons = [];              // départs à créer, au fil de la lecture : { time, run }
    this.synths = new Set();    // synthés qui ont reçu des notes (coupés net à l'arrêt)
    this.phrases = new Set();   // phrases des blocs 303 en cours (coupées à l'arrêt)
    this.getAcidOut = () => null;   // entrée de la voie TB-303 (blocs 303) : fournie par l'application
    this.getDrumOut = () => null;   // ('tr' | 'tr8') -> entrée de la voie TR-909 / TR-808 (blocs TR) : fournie par l'application
    this.drumMachines = new Map();  // bloc TR + piste -> sa machine (créée à sa première lecture)
    this.keyPrefix = 'tl:';     // préfixe des voix de synthé (une écoute de bloc a le sien : elle ne coupe pas le morceau)
    this.padHits = new Set();   // voix de pads programmées (toutes coupées à l'arrêt)
    this.chains = new Map();    // piste -> Map(destination -> TrackChain) : effets de piste
    this.strips = new Map();    // piste -> Map(destination -> tranche : filtres, volume, pano, envois)
    this.busChains = new Map(); // bus -> Map(destination -> chaîne du bus : inserts, volume, pano)
    this.cycleChains = new Set();
    // Sources des baisses (insert « duck ») : piste n ou bus DUCK_BUS + n -> { sum, out } ; le son de chaque piste est pris
    // après son volume, avant son muet (une source muette, ou coupée pour un stem, commande toujours la baisse) ; un bus :
    // la somme de ses pistes. Un retard d'un bloc (128 échantillons) permet à deux pistes de se baisser l'une l'autre.
    this.taps = new Map();
    this.hush = () => false;       // (piste) -> muette mais jouée (source d'une baisse pendant le gel d'une autre piste)
    this.sidechain = null;         // sidechain des kicks (part reçue par chaque piste) ; branché par l'application
    this.cycle = null;          // cycle en cours de programmation : { time, beat, len, bd }
  }

  get st() { return this.getState(); }
  // Peigne qui suit la note (insert comb, « Suit la note ») : la hauteur de la note qui part sur la piste `ti`.
  followNote(ti, note, when) {
    for (const s of this.strips.get(ti)?.values() ?? []) for (const n of s.inserts ?? []) n.note?.(note, when);
  }

  sampleSynth() { return (this.sampler ??= new SampleSynth(this.ctx, this.engine.padBus)); }   // instrument échantillon
  get beatDur() { return 60 / this.engine.songBpm; }   // au tempo du projet (le tempo du moment suit les points de tempo)
  // Carte de tempo du morceau (constante sans point de tempo : les calculs d'avant, mêmes arrondis).
  get tempo() { return tempoMap(this.engine.songBpm, this.st.tempo); }
  // Conversions d'un cycle qui commence au temps `beat`, joué à l'instant `time` : at(b) -> instant du temps b ;
  // dur(b, n) -> secondes de n temps à partir du temps b ; beatAt(t) -> temps joué à l'instant t ; bdAt(b) -> durée d'un
  // temps au temps b. Tempo fixe : exactement les formules d'avant (time + (b - beat) × bd).
  cycleOf(time, beat) {
    const T = this.tempo, bd = this.beatDur;
    if (T.constant) return { time, beat, bd, T, at: b => time + (b - beat) * bd, dur: (b, n) => n * bd, beatAt: t => beat + (t - time) / bd, bdAt: () => bd };
    const s0 = T.sec(beat);
    return { time, beat, bd, T, at: b => time + T.sec(b) - s0, dur: (b, n) => T.span(b, b + n), beatAt: t => T.beat(s0 + t - time), bdAt: b => 60 / T.bpmAt(b) };
  }
  get length() { return this.st.bars * BEATS_PER_BAR; }
  // Durée naturelle du son, en temps (au tempo d'origine du son s'il en a un).
  naturalBeats(clip) {
    const buf = this.bufferOf(clip.sampleId);
    if (!buf) return BEATS_PER_BAR;
    return clip.bpm ? buf.duration * clip.bpm / 60 : buf.duration / this.beatDur;
  }
  clipBeats(clip) { return clip.len ?? Math.max(1, Math.ceil(this.naturalBeats(clip))); }

  // Démarre la lecture au temps `beat`, maintenant ou à l'instant audio `at` (lanceur de clips : à la mesure suivante) ;
  // renvoie l'instant (horloge audio) où ce temps sonne.
  play(beat = this.st.playhead, at = null) {
    this.stop(true);
    this.updateAllTracks();
    const start = Math.max(this.ctx.currentTime + 0.03, at ?? this.ctx.currentTime + 0.08);
    // Boucles des pads et 909 calées sur les mesures de la timeline. Avec des points de tempo, la grille du moteur suit la
    // carte (métronome, sidechain « chaque temps », PCF) et le tempo du moment change à chaque point (delays, LFO).
    const T = this.tempo;
    if (T.constant) this.engine.origin = start - beat * this.beatDur;
    else {
      this.engine.tempo = { map: T, t0: start - T.sec(beat) };
      this.engine.followTempo(T.bpmAt(beat), start, beat);
    }
    // Instruments MIDI externes : leur son (banque, programme) avant les premières notes.
    for (const tr of this.st.tracks) if (tr.midi && tr.midi.prog >= 0) this.midiOutFor?.(tr)?.program(tr.midi.prog, tr.midi.bank);
    this.playing = true;
    this.cycles = [];
    this.scheduleCycle(start, beat);
    this.ticker = setInterval(() => this.flush(this.ctx.currentTime + 0.1), 30);
    // L'onglet passe en arrière-plan : l'avance longue est créée tout de suite (le minuteur va ralentir).
    if (!this.onHidden && typeof document !== 'undefined') {
      this.onHidden = () => { if (document.hidden && this.playing) this.flush(this.ctx.currentTime + 0.1); };
      document.addEventListener('visibilitychange', this.onHidden);
    }
    try { this.onTransport(true, beat, start); } catch (err) { console.warn('Timeline', err); }
    return start;
  }

  scheduleCycle(time, beat) {
    const st = this.st;
    const len = this.length;
    const cyc = this.cycleOf(time, beat);
    this.cycles.push(cyc);
    if (this.cycles.length > 3) this.cycles.shift();
    const bd = this.beatDur;
    const endTime = cyc.at(len);
    this.cycle = Object.assign(cyc, { len, until: st.loop && !this.recording ? len : Infinity });
    const T = cyc.T;
    for (const [ti, m] of this.strips) for (const s of m.values()) this.automate(s, ti, this.cycle, beat, Math.max(time, this.ctx.currentTime), this.cycle.until);
    for (const [b, m] of this.busChains) for (const ch of m.values()) this.automateBus(ch, b, this.cycle, beat, Math.max(time, this.ctx.currentTime), this.cycle.until);
    this.cycleChains.clear();
    // Les coups de pad déjà joués (d'un cycle précédent) sont oubliés.
    for (const h of this.padHits) if (h.v.startAt < this.ctx.currentTime - 10) this.padHits.delete(h);
    const jobs = [];
    // Points de tempo : le tempo du moment change à chaque point (et par quarts de temps dans une rampe).
    if (!T.constant) {
      if (this.engine.tempo) this.engine.tempo = { map: T, t0: time - T.sec(beat) };
      // (file à part, vidée au plus près de l'instant : l'avance des notes peut atteindre plusieurs secondes)
      for (const b of T.changes(beat, Math.min(len, this.cycle.until), 0.25)) {
        const when = cyc.at(b), bpm = T.bpmAt(b);
        this.tempoJobs.push({ time: when, run: () => this.engine.followTempo(bpm, when, b) });
      }
      this.tempoJobs.sort((a, b) => a.time - b.time);
    }
    st.tracks.forEach((track, ti) => {
      // Une piste muette est programmée quand même (son volume est à zéro) : on peut la rallumer en pleine lecture.
      // Ses kicks ne déclenchent pas le sidechain, sauf `stemKicks` (piste coupée pour le stem d'une autre, mais entendue
      // dans le mix : ses kicks font pomper le stem comme le mix).
      const live = this.audible(ti) || !!track.stemKicks;
      const frozen = this.frozenOf(ti);
      if (frozen) {
        if (live) this.ghostKicks(track, ti, time, beat, len, this.cycle.until);
        if (frozen.buf) {
          // Son rendu de la piste : il commence au temps 0 du morceau ; en boucle, il s'arrête à la fin de la boucle.
          const into = T.sec(beat);
          if (into < frozen.buf.duration) {
            let stopAt = time + frozen.buf.duration - into;
            if (st.loop && !this.recording) stopAt = Math.min(stopAt, endTime);
            const out = this.strip(ti, this.frozenDest);
            jobs.push({ time, run: () => this.startClip(FROZEN_CLIP, frozen.buf, 1, into, time, stopAt, out, null, true) });
          }
        }
        return;
      }
      // Piste reliée à un instrument MIDI externe : ses blocs de notes partent vers lui (rien s'il est débranché ou muet).
      const ext = track.midi ? this.midiOutFor?.(track) ?? null : null;
      // Coups de pads : la variante du son (sons en couches) alterne d'un coup au suivant du même pad sur la piste, dans
      // l'ordre du morceau : un roulement ne répète jamais deux fois la même frappe, et le choix est le même à chaque
      // lecture et dans chaque rendu.
      let turns = null;
      const turnOf = clip => {
        if (!turns) {
          turns = new Map();
          const count = new Map();
          for (const c of track.clips.filter(x => x.type === 'pad').sort((a, b) => a.start - b.start)) {
            const k = `${c.bank}:${c.pad}`, n = count.get(k) ?? 0;
            count.set(k, n + 1);
            turns.set(c, n);
          }
        }
        return turns.get(clip) ?? 0;
      };
      for (const clip of track.clips) {
        // Bloc 303 : joué par la chaîne de la 303 (ses notes partent vers l'instrument externe d'une piste reliée en MIDI).
        if (clip.type === 'note' && clip.acid && !track.midi) { this.scheduleAcid(clip, ti, track, beat, len, cyc, jobs); continue; }
        if (clip.type === 'note' && clip.drum && !track.midi) { this.scheduleDrum(clip, ti, beat, len, cyc, jobs, live); continue; }   // bloc TR
        if (clip.type === 'note' && clip.seqp && !track.midi) { this.scheduleSeqBlock(clip, ti, beat, len, cyc, jobs, live); continue; }   // bloc séquenceur
        if (clip.type === 'note') {
          if (track.midi && (!ext || !live)) continue;
          // Chaque note du bloc (motif répété) ; une note déjà commencée (lecture partie du milieu d'un bourdon,
          // d'une note tenue) part tout de suite pour le temps qui lui reste.
          // Kick du designer (clip.kick : mélodie de kick), synthé à oscillateurs (clip.osc), instrument échantillon
          // (clip.smps : pads joués en notes, n.s = lequel) ou synthé du clavier (preset du bloc, sinon celui en cours).
          const kick = !ext && clip.kick ? this.getKick(clip) : null;
          const osc = !ext && !kick && clip.osc ? this.getOsc(clip) : null;
          const smp = !ext && !kick && !osc && clip.smps ? this.sampleSynth() : null;
          const syn = ext ?? kick?.synth ?? osc?.synth ?? smp ?? this.engine;
          const patch = ext ? undefined : kick ? kick.values : osc ? osc.values : clip.preset && !smp ? this.getPatch(clip.preset) : undefined;
          // Preset du bloc : après la saturation et le chorus du clavier (le preset a les siens, Engine.colorBus).
          const dest = kick ? kick.synth.out : osc ? osc.synth.out : smp ? this.engine.padBus : patch ? this.engine.synthPost : this.engine.synthIn;
          const follow = !ext && track.inserts?.some(f => f.type === 'comb' && f.p.follow);   // peigne qui suit la note
          const events = (osc && osc.synth.isMono(osc.values)) || (patch?.cfg?.legato && !kick && !osc) ? monoLine(clipEvents(clip)) : clipEvents(clip);
          for (const n of events) {
            const at0 = clip.start + n.t;
            if (at0 >= len || (at0 < beat - 1e-6 && at0 + n.len <= beat + 0.05)) continue;
            const at = Math.max(at0, beat), left = n.len - (at - at0);
            const when = cyc.at(at);
            if (kick && live && at0 >= beat - 1e-6) this.onKick(when, ti);   // chaque kick de la mélodie pompe le sidechain
            // Preset du bloc : chaque note a sa graine (id du bloc, rang de la note) : ses variations (humanisation, prise
            // de guitare, sonneurs décalés) sont les mêmes à chaque lecture et dans chaque rendu, stems compris.
            // hold : durée de la note (s), jusqu'où poser la dérive lente de hauteur des sonneurs (Engine.drift).
            let V = patch && !kick && !osc ? { ...patch, seed: hashSeed(clip.id, n.i), hold: cyc.dur(at, left) } : patch, ev;
            if (smp) {
              const ref = clip.smps[n.s ?? 0], pad = ref && this.getPad(ref.bank, ref.pad);
              V = sampleVoice(pad, n.vel, n.i);
              if (!V) { if (pad) this.loadPad(pad); continue; }   // pas encore décodé : prêt pour le prochain passage
              ev = { pv: n.pv, pp: n.pp, ofs: n.ofs, pan: n.pan, bd: cyc.bdAt(at), skip: cyc.dur(at0, at - at0) };
            }
            const key = `${this.keyPrefix}${clip.id}:${n.i}`;
            const out = ext ? null : this.trackIn(ti, dest);
            const note = clip.tune ? tunedNote(n.note, clip.tune) : n.note;   // justesse propre de l'instrument (cornemuse)
            jobs.push({ time: when, run: () => {
              this.synths.add(syn);
              if (follow) this.followNote(ti, note, when);
              syn.noteOn(note, Math.min(1, n.vel * (clip.gain ?? 1)), when, key, V, out, n.from, ev);
              // « Jouer le son jusqu'au bout » (clip.full, sons de pads non bouclés) : pas de fin de note, le son s'éteint seul.
              if (smp && clip.full && !V.loop) return;
              this.offs.push({ note, key, time: when + cyc.dur(at, left) - 0.005, syn });
              this.offsDirty = true;
            } });
          }
          continue;
        }
        if (clip.type === 'pad') {
          // Un coup à moitié passé n'est pas rejoué.
          if (clip.start < beat - 1e-6 || clip.start >= len) continue;
          const when = cyc.at(clip.start);
          const pad = this.getPad(clip.bank, clip.pad);
          const key = this.padKey(clip.bank, clip.pad);
          if (pad?.buffer) {
            const out = this.trackIn(ti, this.engine.padOut(pad) ?? this.engine.padBus);
            jobs.push({ time: when, run: () => {
              const v = this.engine.playPad(key, pad, { when, oneShot: true, vel: (clip.vel ?? 1) * (clip.gain ?? 1), out, variant: turnOf(clip) });
              if (v) this.padHits.add({ key, v });
            } });
            if (live && this.isKickPad(pad)) this.onKick(when, ti);
          } else if (pad) this.loadPad(pad);   // pas encore décodé : prêt pour le prochain passage
          continue;
        }
        const buf = this.bufferOf(clip.sampleId);
        if (!buf) continue;
        const end = clip.start + this.clipBeats(clip);
        if (end <= beat || clip.start >= len) continue;
        // « Garder la hauteur » / transposition : le son recalculé (s'il est prêt) se joue à sa vitesse normale ;
        // sinon le son d'origine, accéléré ou ralenti au tempo (la hauteur suit).
        // Points de tempo : la vitesse est celle du tempo à l'endroit où le bloc commence à jouer, puis elle suit le tempo
        // (rateCurve) ; un son « Garder la hauteur » est calculé pour le tempo de son début.
        const b0 = Math.max(clip.start, beat);
        const rate0 = clip.bpm ? (T.constant ? this.engine.songBpm : T.bpmAt(b0)) / clip.bpm : 1;
        const warped = this.warpOf(clip, clip.reverse ? this.reversed(buf) : buf, rate0);
        const pbuf = warped ?? buf, rate = warped ? 1 : rate0;
        // Secondes déjà écoulées dans le son (un bloc coupé commence `offset` temps plus loin dans son son).
        const gone = Math.max(0, beat - clip.start) + (clip.offset ?? 0);
        const into = T.constant ? gone * bd * rate : clip.bpm ? gone * 60 / clip.bpm / (warped ? rate0 : 1) : cyc.dur(b0 - gone, gone);
        if (!clip.loop && into >= pbuf.duration) continue;
        const when = cyc.at(b0);
        let stopAt = cyc.at(end);
        let rateCurve = null;
        if (!T.constant && clip.bpm && !warped) {
          // Entre deux repères (points, quarts de temps d'une rampe), la vitesse fixe qui fait avancer le son d'autant de
          // temps qu'en joue la timeline : le son est exactement au bon endroit à chaque repère.
          const stop = Math.min(end, this.cycle.until), marks = T.changes(b0, stop, 0.25).filter(b => b > b0 + 1e-9);
          if (marks.length) {
            const rateOver = (x, y) => (y - x) * 60 / clip.bpm / T.span(x, y);
            marks.push(stop);
            rateCurve = [];
            let prev = b0;
            for (const b of marks) { rateCurve.push([cyc.at(prev), rateOver(prev, b)]); prev = b; }
          }
        }
        if (st.loop && !this.recording) stopAt = Math.min(stopAt, endTime);
        const out = this.trackIn(ti, this.duckOutput && this.isDucked(clip) ? this.duckOutput : this.output);
        if (live) this.scheduleKicks(clip, time, beat, Math.min(end, st.loop && !this.recording ? len : Infinity), ti);
        // Début et fin du bloc sur l'horloge audio (fondus d'entrée et de sortie).
        const span = { t0: cyc.at(clip.start), t1: cyc.at(end), bd: cyc.bdAt(clip.start) };
        jobs.push({ time: when, run: () => this.startClip(clip, pbuf, rate, into, when, stopAt, out, span, !!warped, rateCurve) });
      }
    });
    this.ons = this.ons.concat(jobs).sort((a, b) => a.time - b.time);
    this.flush(this.ctx.currentTime + 0.1);
    clearTimeout(this.timer);
    if (this.recording) return;   // l'enregistrement continue au-delà de la fin
    const lead = (endTime - this.ctx.currentTime - 0.25) * 1000;
    if (st.loop) this.timer = setTimeout(() => { if (this.playing) this.scheduleCycle(endTime, 0); }, Math.max(0, lead));
    else this.timer = setTimeout(() => this.stop(), Math.max(0, (endTime - this.ctx.currentTime) * 1000));
  }

  // Bloc 303 : ses pas entre `beat` et la fin du bloc (motif répété), groupés en phrases (notes liées par des glissés),
  // chacune jouée sur sa chaîne au moment où elle commence. Réglages du bloc, ou leur ligne d'automation sur la piste
  // (lue à chaque pas ; la saturation, au début de chaque phrase). Points de tempo : chaque pas a la durée du tempo du moment.
  scheduleAcid(clip, ti, track, beat, len, cyc, jobs) {
    const a = clip.acid, steps = a?.steps, n = steps?.length;
    if (!n) return;
    const dest = this.getAcidOut();
    if (!dest) return;
    const end = Math.min(clip.start + clip.len, len, this.cycle.until);
    let k = Math.max(0, Math.ceil((beat - clip.start) / ACID_STEP - 1e-6));
    if (clip.start + k * ACID_STEP >= end - 1e-6) return;
    const out = this.trackIn(ti, dest);
    const curves = Object.fromEntries(ACID_AUTO.map(id => [id, track.auto?.[`a.${id}`]]).filter(([, pts]) => pts?.length));
    const level = clip.gain ?? 1;
    let phrase = null;
    const flush = () => {
      if (!phrase) return;
      const ph = phrase;
      phrase = null;
      jobs.push({ time: ph[0].time, run: () => {
        const p = playAcidPhrase(this.ctx, out, a.wave, ph, level);
        this.phrases.add(p);
        setTimeout(() => this.phrases.delete(p), Math.max(0, (ph.at(-1).time - this.ctx.currentTime + 1) * 1000));
      } });
    };
    for (; clip.start + k * ACID_STEP < end - 1e-6; k++) {
      const b = clip.start + k * ACID_STEP, st = steps[k % n], prev = steps[(k + n - 1) % n];
      if (!st.gate) { flush(); continue; }
      const tied = !!phrase && prev.gate && prev.slide;
      if (!tied) flush();
      const p = {};
      for (const id of ACID_PARAMS) p[id] = acidValue(id, curves[id] ? autoAt(curves[id], b) : a.params[id]);
      (phrase ??= []).push({ time: cyc.at(b), dur: cyc.dur(b, Math.min(ACID_STEP, end - b)), s: st, tied, p });
    }
    flush();
  }

  // Machine d'un bloc TR sur la piste `ti` : la même que la fenêtre (TR909 / TR808), qui lit le kit et le motif du bloc ;
  // tous ses instruments vers la tranche de la piste, puis la voie TR-909 / TR-808. Bruit tiré de l'id du bloc.
  drumMachine(clip, ti) {
    const key = `${clip.id}:${ti}`, d = clip.drum;
    const dest = this.getDrumOut(d.machine);
    if (!dest) return null;
    let m = this.drumMachines.get(key);
    if (m && m.kind === d.machine) {
      const out = this.trackIn(ti, dest);   // (tranche de la piste refaite : effets, bus)
      if (m.out !== out) { m.buses.all.disconnect(); m.buses.all.connect(out); m.out = out; }
      return m;
    }
    const view = { get params() { return clip.drum.params; }, get globals() { return clip.drum.globals; }, get mutes() { return clip.drum.mutes; } };
    this.drumNoise ??= seededNoise(this.ctx);   // (un seul bruit pour tous les blocs ; chaque coup y part d'un endroit tiré du bloc et du pas)
    m = new (d.machine === 'tr8' ? TR808 : TR909)(this.engine, () => view, this.drumNoise);
    m.kind = d.machine;
    const bus = m.gain(m.volume);
    m.out = this.trackIn(ti, dest);
    bus.connect(m.out);
    m.buses = { all: bus };
    m.bus = () => bus;
    m.vol = null;
    this.drumMachines.set(key, m);
    return m;
  }

  // Bloc TR : un départ par pas (le motif et le kit sont lus à ce moment : une case changée pendant la lecture s'entend
  // au passage suivant). Shuffle du bloc sur les pas impairs, comme la machine ; la grosse caisse pompe le sidechain.
  scheduleDrum(clip, ti, beat, len, cyc, jobs, live) {
    const end = Math.min(clip.start + clip.len, len, this.cycle.until);
    let k = Math.max(0, Math.ceil((beat - clip.start) / DRUM_STEP - 1e-6));
    for (; clip.start + k * DRUM_STEP < end - 1e-6; k++) {
      const b = clip.start + k * DRUM_STEP, step = k % 16;
      const d = clip.drum, swing = step % 2 ? d.globals.shuffle * 0.5 * cyc.dur(b, DRUM_STEP) : 0;
      const time = cyc.at(b) + swing, at = k;
      if (live && d.pattern.bd?.[step] && !d.mutes.bd) this.onKick(time, ti);
      jobs.push({ time, run: () => {
        const m = this.drumMachine(clip, ti), dd = clip.drum;
        if (!m || !dd) return;
        if (m.vol !== dd.globals.volume) { m.setVolume(dd.globals.volume); m.vol = dd.globals.volume; }
        m.onKick = () => {};   // (le sidechain est déjà programmé avec le bloc)
        const accent = dd.globals.accent;
        for (const { id } of m.instruments) {
          const v = dd.pattern[id]?.[step];
          if (!v || dd.mutes[id]) continue;
          m.noiseAt = rng(hashSeed(clip.id, at, id))() * 1.5;
          m.trigger(id, time, v === 2 ? 1 : 1 - accent * 0.45);
        }
      } });
    }
  }

  // Ligne du séquenceur : son propre son (rowPad, fourni par l'application), sinon le pad d'où elle vient.
  rowPadOf(row) { return this.rowPad ? this.rowPad(row) : this.getPad(row.bank, row.pad); }
  rowKeyOf(row) { return this.rowKey ? this.rowKey(row) : this.padKey(row.bank, row.pad); }

  // Bloc séquenceur : un départ par pas ; chaque ligne joue son pad (ses réglages, sa sortie) dans la tranche de la piste.
  // Le motif est lu à ce moment (une case changée s'entend au passage suivant) ; shuffle sur les pas impairs ; un pad de
  // kick pompe le sidechain.
  scheduleSeqBlock(clip, ti, beat, len, cyc, jobs, live) {
    const end = Math.min(clip.start + clip.len, len, this.cycle.until);
    let k = Math.max(0, Math.ceil((beat - clip.start) / 0.25 - 1e-6));
    for (; clip.start + k * 0.25 < end - 1e-6; k++) {
      const b = clip.start + k * 0.25, d = clip.seqp, n = d.pattern.len, step = k % n;
      const time = cyc.at(b) + (step % 2 ? d.globals.shuffle * 0.5 * cyc.dur(b, 0.25) : 0);
      for (const row of d.pattern.rows) {
        const pad = row.steps[step] && !row.mute ? this.rowPadOf(row) : null;
        if (!pad) continue;
        if (!pad.buffer) this.loadPad(pad);   // pas encore décodé : prêt pour le prochain passage
        else if (live && this.isKickPad(pad)) this.onKick(time, ti);
      }
      jobs.push({ time, run: () => {
        const dd = clip.seqp;
        if (!dd) return;
        const accent = dd.globals.accent, st = k % dd.pattern.len;
        for (const row of dd.pattern.rows) {
          const v = row.steps[st];
          const pad = v && !row.mute ? this.rowPadOf(row) : null;
          if (!pad?.buffer) continue;
          const key = this.rowKeyOf(row), out = this.trackIn(ti, this.engine.padOut(pad) ?? this.engine.padBus);
          const hit = this.engine.playPad(key, pad, { when: time, oneShot: true, vel: (v === 2 ? 1 : 1 - accent * 0.45) * (clip.gain ?? 1), out });
          if (hit) this.padHits.add({ key, v: hit });
        }
      } });
    }
  }

  // Piste gelée : ses blocs ne jouent plus, mais leurs kicks pompent toujours le sidechain (mêmes instants qu'en direct).
  ghostKicks(track, ti, time, beat, len, until) {
    const at = this.cycleOf(time, beat).at;
    for (const clip of track.clips) {
      if (clip.type === 'note' && clip.seqp) {   // bloc séquenceur : ses pads de kick
        const d = clip.seqp;
        for (let b = clip.start, k = 0; b < Math.min(clip.start + clip.len, len) - 1e-6; b += 0.25, k++) {
          if (b < beat - 1e-6) continue;
          if (d.pattern.rows.some(r => r.steps[k % d.pattern.len] && !r.mute && (p => p && this.isKickPad(p))(this.rowPadOf(r)))) this.onKick(at(b), ti);
        }
      } else if (clip.type === 'note' && clip.drum) {   // bloc TR : sa grosse caisse
        for (let b = clip.start, k = 0; b < Math.min(clip.start + clip.len, len) - 1e-6; b += DRUM_STEP, k++) {
          if (b >= beat - 1e-6 && clip.drum.pattern.bd?.[k % 16] && !clip.drum.mutes.bd) this.onKick(at(b), ti);
        }
      } else if (clip.type === 'note') {
        if (!clip.kick) continue;
        for (const n of clipEvents(clip)) { const at0 = clip.start + n.t; if (at0 >= beat - 1e-6 && at0 < len) this.onKick(at(at0), ti); }
      } else if (clip.type === 'pad') {
        const pad = this.getPad(clip.bank, clip.pad);
        if (pad && clip.start >= beat - 1e-6 && clip.start < len && this.isKickPad(pad)) this.onKick(at(clip.start), ti);
      } else if (this.bufferOf(clip.sampleId)) {
        const end = clip.start + this.clipBeats(clip);
        if (end > beat && clip.start < len) this.scheduleKicks(clip, time, beat, Math.min(end, until), ti);
      }
    }
  }

  // Crée la source d'un bloc audio (juste avant qu'il joue).
  startClip(clip, buf, rate, into, when, stopAt, out, span = null, ready = false, rateCurve = null) {
    const src = this.ctx.createBufferSource();
    src.buffer = ready || !clip.reverse ? buf : this.reversed(buf);   // un son recalculé est déjà à l'envers s'il le faut
    src.playbackRate.value = rate;
    if (rateCurve) for (const [t, r] of rateCurve) src.playbackRate.setValueAtTime(r, t);   // points de tempo : la vitesse suit le tempo
    if (clip.loop) { src.loop = true; src.loopStart = 0; src.loopEnd = buf.duration; }
    const gain = this.ctx.createGain();
    const level = clip.gain ?? 1;
    src.connect(gain);
    // Un son mono est centré ici (même loi que le panoramique du mixeur) : son niveau ne change pas
    // quand un effet de piste stéréo (3D, auto-pan…) fait passer la chaîne de la piste en stéréo.
    let node = gain;
    if (buf.numberOfChannels === 1) { node = this.ctx.createStereoPanner(); gain.connect(node); }
    node.connect(out);
    // Fondus du bloc (en temps) : g(t) = niveau × montée depuis le début du bloc × descente vers sa fin.
    const fi = span && clip.fadeIn > 0 ? clip.fadeIn * span.bd : 0;
    const fo = span && clip.fadeOut > 0 ? clip.fadeOut * span.bd : 0;
    const g = t => level * (fi ? Math.min(1, Math.max(0, (t - span.t0) / fi)) : 1) * (fo ? Math.min(1, Math.max(0, (span.t1 - t) / fo)) : 1);
    gain.gain.setValueAtTime(g(when), when);
    if (fi && span.t0 + fi > when) gain.gain.linearRampToValueAtTime(g(span.t0 + fi), span.t0 + fi);
    if (fo) {
      const from = Math.max(when, span.t1 - fo);
      if (from < stopAt) { gain.gain.setValueAtTime(g(from), from); gain.gain.linearRampToValueAtTime(g(Math.min(stopAt, span.t1)), Math.min(stopAt, span.t1)); }
    }
    const end = Math.max(when, stopAt - 0.006);
    gain.gain.setValueAtTime(g(end), end);
    gain.gain.linearRampToValueAtTime(0, stopAt);   // fin du bloc sans clic
    src.start(when, clip.loop ? into % buf.duration : into);
    src.stop(stopAt + 0.01);
    src.onended = () => { this.sources = this.sources.filter(s => s.src !== src); };
    this.sources.push({ src, gain });
  }

  // Son à l'envers (bloc inversé), calculé une fois par son.
  reversed(buf) {
    this.revCache ??= new WeakMap();
    let r = this.revCache.get(buf);
    if (!r) {
      r = this.ctx.createBuffer(buf.numberOfChannels, buf.length, buf.sampleRate);
      for (let c = 0; c < buf.numberOfChannels; c++) r.getChannelData(c).set(buf.getChannelData(c).slice().reverse());
      this.revCache.set(buf, r);
    }
    return r;
  }

  // Entrée de la piste `ti` vers la destination `dest` : sa chaîne d'effets si elle en a, sinon la destination.
  // Une chaîne vue pour la première fois dans le cycle reçoit la programmation de ses blocs d'effet.
  trackIn(ti, dest) {
    if (!dest) return dest;
    dest = this.strip(ti, dest);
    const blocks = this.st.tracks[ti]?.fx;
    if (!blocks?.length) return dest;
    if (!this.chains.has(ti)) this.chains.set(ti, new Map());
    const m = this.chains.get(ti);
    let chain = m.get(dest);
    if (!chain) { chain = new TrackChain(this.ctx, this.engine, dest); m.set(dest, chain); }
    if (!this.cycleChains.has(chain)) {
      this.cycleChains.add(chain);
      chain.sync(blocks);
      const { at, bdAt, beat, until } = this.cycle;
      for (const b of blocks) {
        const s = Math.max(b.start, beat);
        const e = Math.min(b.start + b.len, until);
        if (e <= s) continue;
        chain.play(b, at(s), at(e), bdAt(s), s - b.start);   // (points de tempo : un bloc d'effet garde le tempo de son début)
      }
    }
    return chain.input;
  }

  // Blocs d'effet retouchés pendant la lecture (une courbe du designer) : reprogrammés à partir de maintenant.
  refreshFx(match) {
    if (!this.playing) return;
    const now = this.ctx.currentTime + 0.05;
    const c = [...this.cycles].reverse().find(x => x.time <= now) ?? this.cycles[0];
    if (!c) return;
    const until = this.st.loop && !this.recording ? this.length : Infinity;
    const pos = c.beatAt(now);
    for (const [ti, m] of this.chains) {
      const all = this.st.tracks[ti]?.fx ?? [];
      const blocks = all.filter(match);
      if (!blocks.length) continue;
      for (const chain of m.values()) {
        chain.sync(all);
        for (const b of blocks) {
          const s = Math.max(b.start, pos), e = Math.min(b.start + b.len, until);
          if (e > s) chain.play(b, c.at(s), c.at(e), c.bdAt(s), s - b.start);
        }
      }
    }
  }

  audible(ti) { return trackAudible(this.st.tracks, ti, this.st.buses ?? []); }

  // Réglages audio d'une tranche pilotés par l'automation `id` : [paramètre, valeur du réglage -> valeur du paramètre].
  autoNodes(s, id) {
    if (id === 'drive') return ['pre', 'post', 'sq', 'dry'].map(k => [s.drive[k].gain, a => driveGains(a)[k]]);
    return [[{ vol: s.gain.gain, pan: s.pan.pan, lp: s.lp.frequency, hp: s.hp.frequency, dly: s.dly.gain, rev: s.rev.gain }[id], v => v]];
  }
  // Courbes de la piste `ti` programmées sur la tranche `s`, du temps `from` (joué à l'instant `at`) jusqu'à `until`
  // (cycle `c` : { time, beat, bd }). Les réglages fins (filtres) sont échantillonnés au quart de temps.
  automate(s, ti, c, from, at, until) {
    const tr = this.st.tracks[ti];
    this.syncLfo(s.inserts, c, from, at);
    if (!tr?.auto) return;
    for (const [id, pts] of Object.entries(tr.auto)) {
      if (!pts.length || !(id in AUTO_PARAMS)) continue;   // (lignes des blocs 303 : lues à chaque pas, scheduleAcid)
      if (id === 'drive') this.wireDrive(s, true);
      this.scheduleCurve(this.autoNodes(s, id), pts, v => autoValue(id, v), c, from, at, until, AUTO_PARAMS[id].exp || AUTO_PARAMS[id].steps);
    }
    if (!s.bare) this.automateInserts(s, tr.inserts, c, from, at, until);
    s.automated = true;
  }
  // Une courbe `pts` sur des paramètres audio ([paramètre, valeur -> valeur du paramètre]), `real` : position -> valeur.
  // fine : échantillonnée au quart de temps (échelles non linéaires) ; après le dernier point, plus rien ne bouge.
  scheduleCurve(pairs, pts, real, c, from, at, until, fine) {
    const time = c.at;
    const marks = new Set(pts.map(p => p.b).filter(b => b > from && b < until));
    if (fine) for (let b = Math.ceil(from * 4) / 4, end = Math.min(until, pts.at(-1).b); b < end; b += 0.25) if (b > from) marks.add(b);
    const beats = [...marks].sort((x, y) => x - y);
    if (Number.isFinite(until)) beats.push(until);
    for (const [param, map] of pairs) {
      const value = b => map(real(autoAt(pts, b)));
      param.cancelScheduledValues(at);
      param.setValueAtTime(value(from), at);
      for (const b of beats) param.linearRampToValueAtTime(value(b), time(b));
    }
  }
  // LFO des inserts (notch, formants) calés sur les mesures du morceau : instant du temps 0 et durée d'un temps au temps
  // `from` (joué à l'instant `at`) ; la phase au temps b est la même en direct, en boucle et à l'export.
  syncLfo(nodes, c, from, at) {
    if (!nodes?.some(n => n?.sync)) return;
    const spb = c.bdAt(from), origin = c.at(from) - from * spb;
    for (const n of nodes) n?.sync?.(origin, spb, at);
  }
  // Courbes des réglages d'insert (d'une piste ou d'un bus). Un réglage qui n'est plus automatisé reprend sa valeur.
  automateInserts(s, list, c, from, at, until) {
    (list ?? []).forEach((fx, k) => {
      const node = s.inserts[k];
      if (!node?.auto) return;
      const keys = Object.keys(fx.auto ?? {}).filter(key => fx.auto[key]?.length && FX_AUTO[fx.type]?.includes(key));
      const before = node.autoKeys ?? [];
      if (!keys.length && !before.length) return;
      if (before.some(key => !keys.includes(key))) this.releaseInsert(node, fx, keys);
      if (!keys.length) return;
      if (node.held) { node.held = new Set(keys); node.update(fx.p); }   // égaliseur paramétrique : étages automatisés branchés
      if (node.sizeRange) {
        const sizes = fx.auto.size?.map(q => insAutoValue(fx.type, 'size', q.v));
        node.sizeRange(sizes ? Math.min(...sizes) : null, sizes ? Math.max(...sizes) : null);
      }
      for (const key of keys) {
        const pairs = node.auto(key);
        if (pairs) this.scheduleCurve(pairs, fx.auto[key], v => insAutoValue(fx.type, key, v), c, from, at, until, true);
      }
      node.autoKeys = keys;
    });
  }
  // Fin d'automation d'un insert (ou de certains réglages : on garde `keep`) : les autres reprennent leur réglage.
  releaseInsert(node, fx, keep = []) {
    for (const key of node.autoKeys ?? []) if (!keep.includes(key)) for (const [param] of node.auto(key) ?? []) param.cancelScheduledValues(0);
    if (node.held) node.held = new Set(keep);
    if (node.sizeRange && !keep.includes('size')) node.sizeRange(null, null);
    node.autoKeys = keep;
    node.update(fx.p);
  }
  // Bus : courbe de volume et réglages d'insert.
  automateBus(c, b, cyc, from, at, until) {
    const bus = this.buses[b];
    if (!bus) return;
    this.syncLfo(c.inserts, cyc, from, at);
    const pts = bus.auto?.vol;
    if (pts?.length) this.scheduleCurve([[c.gain.gain, v => v]], pts, v => autoValue('vol', v), cyc, from, at, until, false);
    else if (c.volAuto) { c.gain.gain.cancelScheduledValues(0); this.applyBus(c, bus, true); }
    c.volAuto = !!pts?.length;
    this.automateInserts(c, bus.inserts, cyc, from, at, until);
    c.automated = true;
  }
  refreshBusAutomation(b) {
    if (!this.playing) return;
    const now = this.ctx.currentTime + 0.03;
    const c = [...this.cycles].reverse().find(x => x.time <= now) ?? this.cycles[0];
    if (!c) return;
    const until = this.st.loop && !this.recording ? this.length : Infinity;
    const pos = c.beatAt(now);
    for (const ch of this.busChains.get(b)?.values() ?? []) this.automateBus(ch, b, c, pos, now, Math.min(until, c.beat + (c.len ?? until)));
  }
  resetBusAutomation(c, b) {
    if (!c.automated) return;
    c.automated = false;
    c.gain.gain.cancelScheduledValues(0);
    c.volAuto = false;
    (this.buses[b]?.inserts ?? []).forEach((fx, k) => { if (c.inserts[k]?.autoKeys?.length) this.releaseInsert(c.inserts[k], fx); });
    this.applyBus(c, this.buses[b], true);
  }
  // Courbes modifiées pendant la lecture : reprogrammées à partir de maintenant.
  refreshAutomation(ti) {
    if (!this.playing) return;
    const now = this.ctx.currentTime + 0.03;
    const c = [...this.cycles].reverse().find(x => x.time <= now) ?? this.cycles[0];
    if (!c) return;
    const until = this.st.loop && !this.recording ? this.length : Infinity;
    const pos = c.beatAt(now);
    for (const s of this.strips.get(ti)?.values() ?? []) {
      if (!hasAuto(this.st.tracks[ti]) && s.automated) { this.resetAutomation(s, ti); continue; }
      this.automate(s, ti, c, pos, now, Math.min(until, c.beat + (c.len ?? until)));
    }
  }
  // Fin de lecture : les réglages reprennent la valeur des potentiomètres de la piste.
  resetAutomation(s, ti) {
    if (!s.automated) return;
    for (const id of Object.keys(AUTO_PARAMS)) for (const [param] of this.autoNodes(s, id)) param.cancelScheduledValues(0);
    s.automated = false;
    (this.st.tracks[ti]?.inserts ?? []).forEach((fx, k) => { if (s.inserts[k]?.autoKeys?.length) this.releaseInsert(s.inserts[k], fx); });
    this.applyStrip(s, this.st.tracks[ti], true);
  }
  get buses() { return this.st.buses ?? []; }

  // Tranche de la piste `ti` vers `dest` : effets d'insert -> passe-haut -> passe-bas -> volume -> muet -> pano -> dest,
  // avec envois delay / reverb (après le muet, avant le pano).
  strip(ti, dest) {
    if (!this.strips.has(ti)) this.strips.set(ti, new Map());
    const m = this.strips.get(ti);
    let s = m.get(dest);
    if (!s) {
      const c = this.ctx;
      s = { input: c.createGain(), hp: c.createBiquadFilter(), lp: c.createBiquadFilter(),
        gain: c.createGain(), mute: c.createGain(), pan: c.createStereoPanner(), dly: c.createGain(), rev: c.createGain(), inserts: [],
        comp: c.createGain(), tapped: new Set() };
      s.hp.type = 'highpass';
      s.lp.type = 'lowpass';
      s.hp.Q.value = s.lp.Q.value = 0.707;
      // Saturation : sec -> volume, et (branché seulement si elle sert) gain d'entrée -> courbe -> gain de sortie.
      s.drive = { dry: c.createGain(), pre: c.createGain(), shaper: c.createWaveShaper(), sqShaper: c.createWaveShaper(), sq: c.createGain(), post: c.createGain(), on: false };
      s.drive.shaper.curve = TUBE_CURVE;
      s.drive.shaper.oversample = '2x';
      s.drive.sqShaper.curve = SQUARE_CURVE;
      s.drive.pre.connect(s.drive.shaper).connect(s.drive.post).connect(s.gain);
      s.drive.sqShaper.connect(s.drive.sq).connect(s.drive.post);
      s.hp.connect(s.lp).connect(s.drive.dry).connect(s.gain).connect(s.mute).connect(s.pan);
      s.dest = dest;
      // Tranche d'une piste gelée : ses effets, filtres et saturation sont déjà dans le son rendu ; restent le volume,
      // le muet, le pano, les envois et le bus.
      s.bare = dest === this.frozenDest;
      if (s.bare) s.after = s.gain;
      s.pan.connect(s.comp).connect(this.trackOut(ti, dest));   // comp : part du sidechain des kicks propre à la piste
      // Envois pris avant le panoramique : la reverb et le delay restent larges même pour une piste calée d'un côté.
      s.mute.connect(s.dly).connect(this.engine.delayIn);
      s.mute.connect(s.rev).connect(this.engine.reverbIn);
      m.set(dest, s);
      this.wireInserts(s, this.st.tracks[ti]);
      this.applyStrip(s, this.st.tracks[ti], true);
      s.mute.gain.value = this.audible(ti) && !this.hush(ti) ? 1 : 0;
      this.linkTaps(s, ti);
      if (this.playing && this.cycle) this.automate(s, ti, this.cycle, this.cycle.beat, Math.max(this.cycle.time, this.ctx.currentTime), this.cycle.until);
    }
    return s.input;
  }

  // Effets d'insert (d'une piste ou d'un bus), en série entre l'entrée de la chaîne et `s.after`.
  wireInserts(s, owner) {
    s.input.disconnect();
    for (const f of s.inserts) f.output.disconnect();
    const list = s.bare ? [] : owner?.inserts ?? [];
    s.inserts = list.map(fx => { const node = buildInsert(this.ctx, fx); node.update(fx.p); return node; });
    s.insSig = list.map(f => f.type).join();
    let prev = s.input;
    for (const f of s.inserts) { prev.connect(f.input); prev = f.output; }
    prev.connect(s.after ?? s.hp);
    s.inserts.forEach((n, k) => this.syncSide(n, list[k].p));
  }

  // ---------- Baisses commandées par une autre piste (insert « duck ») ----------
  // Source `src` (piste, ou DUCK_BUS + bus) -> nœud qui porte son son (créé à la première demande).
  tap(src) {
    let t = this.taps.get(src);
    if (!t) {
      const c = this.ctx;
      t = { sum: c.createGain(), out: c.createDelay(0.01) };
      t.out.delayTime.value = 128 / c.sampleRate;
      t.sum.connect(t.out);
      this.taps.set(src, t);
      for (const [ti, m] of this.strips) for (const s of m.values()) this.linkTaps(s, ti);
    }
    return t.out;
  }
  // Tranche `s` de la piste `ti` branchée sur les sources qui la contiennent (la piste, son bus).
  linkTaps(s, ti) {
    const bus = this.st.tracks[ti]?.bus;
    const want = new Set([ti, bus !== null && bus !== undefined ? DUCK_BUS + bus : null].filter(k => k !== null && this.taps.has(k)));
    for (const k of s.tapped) if (!want.has(k)) { try { s.gain.disconnect(this.taps.get(k).sum); } catch { /* déjà */ } s.tapped.delete(k); }
    for (const k of want) if (!s.tapped.has(k)) { s.gain.connect(this.taps.get(k).sum); s.tapped.add(k); }
  }
  // Un insert « duck » écoute sa source (changée : rebranché).
  syncSide(node, p) {
    if (!node?.side || node.sideSrc === p.src) return;
    if (node.sideSrc >= 0) { try { this.taps.get(node.sideSrc)?.out.disconnect(node.side); } catch { /* déjà */ } }
    node.sideSrc = p.src;
    if (p.src >= 0) this.tap(p.src).connect(node.side);
  }
  // Part du sidechain des kicks propre à la piste (sc < 1) : le bus est baissé de δ = -profondeur × enveloppe ; la piste
  // reçoit en plus un gain 1 + (1 - sc)·(-δ)/(1 + δ), si bien que (1 + δ)(1 + c) = 1 + sc·δ : elle n'est baissée que de sc·δ.
  wireScComp(s, f) {
    if (s.bare) return;
    const amt = f < 0.9995 ? this.sidechain?.amountFor(s.dest) ?? null : null;
    if (s.scAmt && (s.scAmt !== amt || !amt)) { try { s.scAmt.disconnect(s.scShaper); } catch { /* déjà */ } s.scAmt = null; }
    if (!amt) return;
    if (!s.scShaper) { s.scShaper = this.ctx.createWaveShaper(); s.scShaper.connect(s.comp.gain); }
    if (s.scF !== f) { s.scF = f; s.scShaper.curve = scCompCurve(f); }
    if (!s.scAmt) { amt.connect(s.scShaper); s.scAmt = amt; }
  }

  // Sortie d'une piste vers `dest` : directement, ou par son bus.
  trackOut(ti, dest) {
    const b = this.st.tracks[ti]?.bus;
    return b !== null && b !== undefined && this.buses[b] ? this.busIn(b, dest) : dest;
  }
  // Piste changée de bus : ses tranches sont rebranchées.
  routeTrack(ti) {
    for (const s of this.strips.get(ti)?.values() ?? []) { s.comp.disconnect(); s.comp.connect(this.trackOut(ti, s.dest)); this.linkTaps(s, ti); }
  }
  // Chaîne du bus `b` vers `dest` : inserts -> volume -> pano -> dest (un vumètre écoute la sortie).
  busIn(b, dest) {
    if (!this.busChains.has(b)) this.busChains.set(b, new Map());
    const m = this.busChains.get(b);
    let c = m.get(dest);
    if (!c) {
      const x = this.ctx;
      c = { input: x.createGain(), gain: x.createGain(), pan: x.createStereoPanner(), meter: x.createAnalyser(), inserts: [] };
      c.after = c.gain;
      c.meter.fftSize = 256;
      c.gain.connect(c.pan).connect(dest);
      c.pan.connect(c.meter);
      m.set(dest, c);
      this.wireInserts(c, this.buses[b]);
      this.applyBus(c, this.buses[b], true);
      if (this.playing && this.cycle) this.automateBus(c, b, this.cycle, this.cycle.beat, Math.max(this.cycle.time, this.ctx.currentTime), this.cycle.until);
    }
    return c.input;
  }
  applyBus(c, bus, now = false) {
    if (!bus) return;
    const t = this.ctx.currentTime;
    const set = (p, v) => (now ? p.setValueAtTime(v, t) : p.setTargetAtTime(v, t, 0.02));
    if (!(c.volAuto && this.playing)) set(c.gain.gain, bus.vol);   // volume suivi par sa courbe pendant la lecture
    set(c.pan.pan, bus.pan);
  }
  // Réglages d'un bus (volume, pano), inserts ajoutés / retirés / réglés.
  updateBus(b) { for (const c of this.busChains.get(b)?.values() ?? []) this.applyBus(c, this.buses[b]); }
  rebuildBusInserts(b) {
    const list = this.buses[b]?.inserts ?? [];
    const sig = list.map(f => f.type).join();
    for (const c of this.busChains.get(b)?.values() ?? []) {
      if (c.insSig === sig) c.inserts.forEach((n, k) => { n.update(list[k].p); this.syncSide(n, list[k].p); });
      else this.wireInserts(c, this.buses[b]);
    }
    if (hasAuto(this.buses[b]) || list.length) this.refreshBusAutomation(b);
  }
  updateBusInsert(b, k) {
    const fx = this.buses[b]?.inserts[k];
    if (fx) for (const c of this.busChains.get(b)?.values() ?? []) { c.inserts[k]?.update(fx.p); this.syncSide(c.inserts[k], fx.p); }
    if (fx?.auto) this.refreshBusAutomation(b);   // un réglage automatisé reste sur sa courbe
  }
  // Niveau crête d'un bus (toutes ses destinations).
  busLevel(b) {
    let peak = 0;
    for (const c of this.busChains.get(b)?.values() ?? []) {
      const d = c.data ??= new Float32Array(c.meter.fftSize);
      c.meter.getFloatTimeDomainData(d);
      for (const v of d) peak = Math.max(peak, Math.abs(v));
    }
    return peak;
  }
  // Insert ajouté ou retiré : la chaîne de la piste est refaite ; réglage d'un insert : il suit tout de suite.
  // (mêmes types d'effets qu'avant : seuls les réglages sont repris, sans reconstruire la chaîne).
  rebuildInserts(ti) {
    const list = this.st.tracks[ti]?.inserts ?? [];
    const sig = list.map(f => f.type).join();
    for (const s of this.strips.get(ti)?.values() ?? []) {
      if (s.bare) continue;
      if (s.insSig === sig) s.inserts.forEach((n, k) => { n.update(list[k].p); this.syncSide(n, list[k].p); });
      else this.wireInserts(s, this.st.tracks[ti]);
    }
    if (hasAuto(this.st.tracks[ti])) this.refreshAutomation(ti);
  }
  updateInsert(ti, k) {
    const fx = this.st.tracks[ti]?.inserts[k];
    if (fx) for (const s of this.strips.get(ti)?.values() ?? []) { s.inserts[k]?.update(fx.p); this.syncSide(s.inserts[k], fx.p); }
    if (fx?.auto) this.refreshAutomation(ti);   // un réglage automatisé reste sur sa courbe
  }
  // Muet / solo : toutes les pistes suivent tout de suite (le solo d'une piste coupe les autres).
  updateMutes() {
    const t = this.ctx.currentTime;
    for (const [ti, m] of this.strips) for (const s of m.values()) s.mute.gain.setTargetAtTime(this.audible(ti) && !this.hush(ti) ? 1 : 0, t, 0.008);
  }

  applyStrip(s, tr, now = false) {
    if (!tr) return;
    const t = this.ctx.currentTime;
    const auto = s.automated && this.playing ? tr.auto ?? {} : {};
    const driven = new Set(Object.keys(auto).flatMap(id => this.autoNodes(s, id).map(([p]) => p)));
    const set = (p, v) => { if (driven.has(p)) return; if (now) p.setValueAtTime(v, t); else p.setTargetAtTime(v, t, 0.02); };
    this.wireDrive(s, (tr.drive ?? 0) > 0 || !!auto.drive?.length);
    set(s.hp.frequency, tr.hp ?? 20);
    set(s.lp.frequency, tr.lp ?? 20000);
    set(s.gain.gain, tr.vol ?? 1);
    set(s.pan.pan, tr.pan ?? 0);
    set(s.dly.gain, tr.dly ?? 0);
    set(s.rev.gain, tr.rev ?? 0);
    this.wireScComp(s, tr.sc ?? 1);
    // Saturation « tube » : transparente à 0, niveau compensé quand elle monte.
    const g = driveGains(tr.drive ?? 0);
    for (const k of ['pre', 'post', 'sq', 'dry']) set(s.drive[k].gain, g[k]);
  }
  // Côté saturé branché seulement quand la saturation sert (potentiomètre ou automation) : il coûte du calcul.
  wireDrive(s, on) {
    const d = s.drive;
    if (d.on === on) return;
    d.on = on;
    if (on) { s.lp.connect(d.pre); s.lp.connect(d.sqShaper); }
    else { try { s.lp.disconnect(d.pre); s.lp.disconnect(d.sqShaper); } catch { /* déjà débranché */ } }
  }

  // Potentiomètres d'une piste tournés (ou « Annuler ») : le son suit tout de suite.
  updateTrack(ti) {
    for (const s of this.strips.get(ti)?.values() ?? []) this.applyStrip(s, this.st.tracks[ti]);
  }
  // Tout l'état des pistes réappliqué (« Annuler », morceau chargé, début de lecture) : réglages, inserts, muet / solo.
  updateAllTracks() {
    for (const ti of this.strips.keys()) { this.updateTrack(ti); this.rebuildInserts(ti); this.routeTrack(ti); }
    for (let b = 0; b < BUS_COUNT; b++) { this.updateBus(b); this.rebuildBusInserts(b); }
    this.updateMutes();
  }

  // Kicks d'un bloc audio entre le temps `beat` (joué à l'instant `time`) et `until` (en temps de la timeline).
  scheduleKicks(clip, time, beat, until, ti = null) {
    const kicks = this.kicksOf(clip);
    if (!kicks?.length) return;
    const at = this.cycleOf(time, beat).at;
    const period = clip.loop ? this.naturalBeats(clip) : Infinity;   // une boucle recommence après sa durée naturelle
    if (!(period > 0.25)) return;
    const last = clip.start + this.clipBeats(clip);
    // Bloc coupé : le son commence `offset` temps plus loin (ses kicks arrivent d'autant plus tôt).
    const off = clip.offset ?? 0;
    const first = clip.start - (period === Infinity ? off : off % period);
    for (let rep = first; rep < Math.min(until, last); rep += period) {
      for (const k of kicks) {
        const b = rep + k;
        if (b >= clip.start - 1e-6 && b >= beat - 1e-6 && b < until && b < last) this.onKick(at(b), ti);
      }
      if (period === Infinity) break;
    }
  }

  // Crée les départs jusqu'à `horizon` + LOOKAHEAD et envoie les fins de notes jusqu'à `horizon`, dans l'ordre du temps
  // (une note finie libère sa voix avant qu'une suivante n'en demande une).
  flush(horizon) {
    while (this.tempoJobs.length && this.tempoJobs[0].time < horizon) {
      try { this.tempoJobs.shift().run(); } catch (err) { console.warn('Timeline', err); }
    }
    const until = horizon + lookahead();
    for (;;) {
      if (this.offsDirty) { this.offs.sort((a, b) => a.time - b.time); this.offsDirty = false; }
      const on = this.ons[0]?.time < until ? this.ons[0] : null;
      const off = this.offs[0]?.time < horizon ? this.offs[0] : null;
      if (off && (!on || off.time <= on.time)) {
        this.offs.shift();
        (off.syn ?? this.engine).noteOff(off.note, false, off.time, off.key);
      } else if (on) {
        this.ons.shift();
        try { on.run(); } catch (err) { console.warn('Timeline', err); }
      } else break;
    }
  }

  // Position actuelle (en temps) de la tête de lecture.
  position() {
    if (!this.playing) return this.st.playhead;
    const now = this.ctx.currentTime;
    const cycle = [...this.cycles].reverse().find(c => c.time <= now) ?? this.cycles[0];
    if (!cycle) return this.st.playhead;
    return cycle.beatAt ? cycle.beatAt(Math.max(now, cycle.time)) : cycle.beat + Math.max(0, now - cycle.time) / this.beatDur;
  }

  // L'arrêt passe d'abord la timeline à l'arrêt, puis coupe chaque son à part : une erreur pendant le nettoyage
  // (un effet qui refuse sa remise à zéro…) ne doit jamais laisser la lecture « en cours » à l'écran.
  stop(silent = false) {
    const was = this.playing;
    this.playing = false;
    clearTimeout(this.timer);
    if (this.engine.tempo) {   // fin des points de tempo : retour au tempo du projet
      this.engine.tempo = null;
      this.engine.followTempo(this.engine.songBpm, this.ctx.currentTime, this.position?.() ?? 0);
    }
    clearInterval(this.ticker);
    this.ons = [];
    this.tempoJobs = [];
    const safe = fn => { try { fn(); } catch (err) { console.warn('Timeline stop', err); } };
    for (const o of this.offs) safe(() => (o.syn ?? this.engine).noteOff(o.note, true, undefined, o.key));
    this.offs = [];
    for (const syn of this.synths) safe(() => syn.cut?.(this.keyPrefix));
    this.synths.clear();
    for (const p of this.phrases) safe(() => p.stop(this.ctx.currentTime));
    this.phrases.clear();
    for (const m of this.drumMachines.values()) safe(() => { const g = m.buses.all; g.gain.setTargetAtTime(0, this.ctx.currentTime, 0.01); setTimeout(() => g.disconnect(), 150); });   // blocs TR : coupés net
    this.drumMachines.clear();
    for (const { key, v } of this.padHits) {
      safe(() => {
        this.engine.stopVoice(v);
        if (this.engine.padVoices.get(key) === v) this.engine.stopPad(key, 0.01);   // voyant du pad
      });
    }
    this.padHits.clear();
    const t = this.ctx.currentTime;
    for (const { src, gain } of this.sources) safe(() => { gain.gain.setTargetAtTime(0, t, 0.01); src.stop(t + 0.05); });
    this.sources = [];
    for (const m of this.chains.values()) for (const c of m.values()) safe(() => c.reset());
    for (const [ti, m] of this.strips) for (const s of m.values()) safe(() => this.resetAutomation(s, ti));
    for (const [b, m] of this.busChains) for (const c of m.values()) safe(() => this.resetBusAutomation(c, b));
    safe(() => this.onHalt());
    if (was) safe(() => this.onTransport(false));
    if (was && !silent) this.onStop();
  }
}
