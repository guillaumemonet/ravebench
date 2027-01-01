// Socle partagé : état de l'application (state), moteurs créés au démarrage, constantes et petits utilitaires.
import { defaultAcidState } from '../acid.js';
import { defaultMasterState } from '../audio.js';
import { PICKER_COLORS } from '../apc.js';
import { defaultDecksState } from '../decks.js';
import { translatePage } from '../i18n.js';
import { defaultKickState } from '../kickdesign.js';
import { defaultMetroState } from '../metronome.js';
import { MIX_FIELDS, defaultMixState } from '../mixer.js';
import { defaultOscState } from '../osc.js';
import { defaultPositions } from '../params.js';
import { defaultPatch } from '../patch.js';
import { defaultPlayState } from '../performer.js';
import { defaultScState } from '../sidechain.js';
import { defaultTlState } from '../timeline.js';
import { defaultSlicer } from '../slicer.js';
import { defaultSeqState } from '../stepseq.js';
import { defaultTr8State } from '../tr808.js';
import { defaultTrState } from '../tr909.js';
import { mergeWindows } from '../windows.js';

translatePage();

export const BANKS = 25;   // SCENE LAUNCH 1-5 = banques 1-5, Maj + SCENE LAUNCH = banques 6-10, puis 11-15, 16-20 et 21-25 à chaque nouvel appui
export const PAGE_ORDER = ['synth', 'fx', 'pad', 'eq'];   // boutons de piste 1 à 4 (EQ aussi via SUSTAIN)
export const UI_PAGES = [...PAGE_ORDER, 'tr', 'tr8', 'acid', 'decks', 'osc', 'viz', ...MIX_FIELDS.map(f => `mix_${f}`)];   // + TR-909 (Maj + PLAY) et mixeur (Maj + piste 1-4)
export const $ = sel => document.querySelector(sel);

// Moteurs créés au démarrage par js/main.js (provide), ou à la première ouverture de leur fenêtre.
/** @type {import('../audio.js').Engine} */ export let engine;
/** @type {import('../apc.js').APC} */ export let apc;
/** @type {{ name: string, color: number, buffer: AudioBuffer }[]} kit de départ (synthétisé) */ export let kit;
/** @type {import('../recorder.js').Recorder} */ export let recorder;
/** @type {import('../tr909.js').TR909} */ export let drum;
/** @type {import('../tr808.js').TR808} */ export let drum808;
/** @type {import('../stepseq.js').StepSeq} */ export let stepSeq;
/** @type {import('../mixer.js').Mixer} */ export let mixer;
/** @type {import('../windows.js').WindowManager} */ export let wm;
/** @type {import('../timeline.js').Timeline} */ export let timeline;
/** @type {import('../performer.js').Performer} */ export let performer;
/** @type {import('../sidechain.js').Sidechain} */ export let sidechain;
/** @type {import('../history.js').History} */ export let tlHistory;
/** @type {import('../acid.js').Acid303} */ export let acid;
/** @type {import('../decks.js').Decks} */ export let decks;
/** @type {import('../patch.js').Patch} */ export let patch;
/** @type {import('../osc.js').OscSynth} */ export let oscSynth;
/** @type {import('../kicksynth.js').KickSynth} */ export let kickSynth;
/** @type {import('../visualizer.js').Visualizer} */ export let viz;
/** @type {import('../metronome.js').Metronome} */ export let metro;
export let libAdded = [];   // banques de la bibliothèque ajoutées à ce démarrage
/**
 * Un pad d'une banque.
 * @typedef {object} Pad
 * @property {string} name
 * @property {number} color     couleur de la LED (palette de l'APC)
 * @property {string} sampleId  'lib:banque/fichier', 'user:…' (importé), 'rec:…' (enregistrement), 'kit:…'
 * @property {AudioBuffer|null} buffer
 * @property {number} bpm       tempo d'origine d'une boucle (0 = un coup)
 * @property {Object<string, number>} p  positions des potentiomètres de la page « Pad » (0..1)
 */

/** État de l'application : tout ce qui est enregistré (navigateur et fichier projet). */
export const state = {
  bank: 0,
  page: 'synth',
  selected: 0,
  bpm: 190,         // tempo d'un nouveau projet : celui de la bibliothèque Anthem et des démos
  preset: 'init',   // preset du synthé (identifiant, voir js/presets.js)
  libBanks: [],     // noms des banques de la bibliothèque déjà importées
  model: null,      // dernier modèle d'APC vu ('mk1' | 'mk2')
  globals: { ...defaultPositions('synth'), ...defaultPositions('fx'), ...defaultPositions('eq') },
  /** @type {(Pad|null)[][]} */
  banks: [],        // banks[b][i] = pad, ou null pour un pad vide
  tr: defaultTrState(),   // TR-909 : réglages, patterns, instrument choisi
  tr8: defaultTr8State(), // TR-808 : pareil
  seq: defaultSeqState(), // séquenceur pas à pas : patterns (lignes de pads, pas), longueur, shuffle (js/stepseq.js)
  slicer: defaultSlicer(),   // découpeur de breaks : son, méthode, repères (js/slicer.js)
  mix: defaultMixState(), // table de mixage : voies, envois, effets d'insert
  windows: mergeWindows(null), // fenêtres des plugins : ouverte ou non, position, taille
  tl: defaultTlState(),        // timeline : pistes de clips (sons posés ou enregistrements d'outils)
  scenes: new Array(40).fill(null),   // 40 scènes (instantanés rappelés à la mesure suivante)
  play: defaultPlayState(),           // jeu du clavier : mode accords, arpégiateur
  gen: null,                          // générateur d'accords et de mélodie (voir js/app/gen.js)
  breizh: null,                       // Breizh generator (voir js/app/breizh-ui.js)
  voice: null,                        // générateur de voix (voir js/app/voice-ui.js)
  tune: null,                         // autotune : derniers réglages (voir js/app/tune-ui.js)
  sc: defaultScState(),               // sidechain : les kicks font respirer synthé, nappes et basses
  acid: defaultAcidState(),           // TB-303 : réglages et patterns
  kick: defaultKickState(),           // designer de kick
  decks: defaultDecksState(),         // platines : sons chargés et réglages des deux decks
  patch: defaultPatch(),              // câblage : boîtes à effets et câbles (tout sur le master par défaut)
  userSounds: [],                     // sons créés dans l'application (kicks du designer) : { sampleId, name, cat }
  userMotifs: [],
  recipes: {},                        // recettes des sons faits par un outil (js/app/recipes.js)                     // motifs enregistrés dans la bibliothèque (js/motifs.js)
  padQuant: 0,                        // départ des pads joués à la main : 0 = libre, sinon grille en temps (1, 2, 3, 4, 8, 16)
  curves: [],                         // tes courbes du designer d'effet (js/curves.js) : { id: 'u:…', name, target, beats, points… }
  roll: defaultRoll(),                // piano roll : bloc édité, grille, saisie pas à pas
  osc: defaultOscState(),             // synthé à oscillateurs : réglages, preset, presets perso
  synthUser: [],                      // presets perso du synthé en couches : { id, name, cat, base, values }
  synthPick: null,                    // preset perso en cours (sinon state.preset)
  synthDirty: false,                  // potentiomètres du synthé tournés depuis le preset
  keys: 'synth',                      // synthé joué au clavier : 'synth' ou 'osc' (celui de la fenêtre active)
  viz: null,                          // visualiseur : mode, réglages, mots (préparé au démarrage)
  metro: defaultMetroState(),         // métronome : allumé, quand, décompte, volume
  master: defaultMasterState(),       // chaîne master : compresseur, limiteur (js/audio.js)
  midiMap: [],                        // MIDI learn : [{ port, ch, kind, n, target }] (js/app/midi-ui.js)
  devices: {},                        // instrument associé à chaque appareil : { nom: { inst } } (js/app/devices.js)
  bankNames: [],                      // noms des 25 banques de pads ('' = automatique) (js/app/banks-ui.js)
  buildup: null,                      // designer de montée (js/buildup.js, js/app/buildup-ui.js)
  texture: null,                      // textures organiques (js/textures.js, js/app/texture-ui.js)
  grain: null,                        // nuage de grains : derniers réglages (js/granular.js, js/app/grain-ui.js)
  start: null,                        // fenêtre Nouveau morceau : style, plan, parties (js/songstart.js, js/app/start-ui.js)
  toolPresets: {},                    // presets des générateurs : { outil: [{ id, name, data }] } (js/app/tool-presets.js)
  midiClock: { out: '', in: '' },     // horloge MIDI : sortie qui la reçoit, entrée suivie (noms des ports)
  launcher: { slots: Array.from({ length: 5 }, () => new Array(8).fill(null)) },   // lanceur de clips (js/app/launcher.js)
  input: { device: '', level: 1, monitor: false, latency: null },                   // entrée audio (js/app/audio-input.js)
};
export const playing = new Map();   // clé voix (banque*40 + pad) -> mode
export let shiftHeld = false;

export const padKey = (bank, i) => bank * 40 + i;
// L'écran montre toujours la couleur choisie ; un mk1 (3 couleurs) l'approche seulement sur ses LED (js/apc.js).
export const uiColor = c => c;
export const pickerColors = () => PICKER_COLORS;
export const currentPad = () => state.banks[state.bank][state.selected];
export const newPad = (name, color, sampleId, buffer, bpm = 0) => ({ name, color, sampleId, buffer, bpm, p: defaultPositions('pad') });

export function defaultRoll() { return { clip: null, grid: 0.25, step: false }; }

// Moteurs et fenêtres créés au démarrage (ou plus tard) : provide({ engine: new Engine() }).
// Fenêtre de la TB-303 : ses motifs (state.acid), ou un bloc 303 de la timeline ouvert dedans (id du bloc, js/app/acid-ui.js).
// acidSt() : l'état que la fenêtre et la 303 jouent : state.acid, ou une vue du bloc (son motif, son onde, ses réglages,
// son preset ; les presets perso et « Suivre la 909 » restent ceux de la 303).
export let acidEdit = null;
export const setAcidEdit = id => { acidEdit = id; };
export function acidBlock() {
  if (!acidEdit) return null;
  for (const tr of state.tl.tracks) { const c = tr.clips.find(x => x.id === acidEdit && x.acid); if (c) return c; }
  return null;
}
const acidViews = new WeakMap();
export function acidSt() {
  const c = acidBlock();
  if (!c) return state.acid;
  let v = acidViews.get(c);
  if (!v) {
    const pats = new Proxy([], {
      get: (o, k) => (k === '0' ? c.acid.steps : k === 'length' ? 1 : Reflect.get([c.acid.steps], k)),
      set: (o, k, x) => { if (k === '0') c.acid.steps = x; return true; },
    });
    v = {
      get params() { return c.acid.params; }, set params(x) { c.acid.params = x; },
      get wave() { return c.acid.wave; }, set wave(x) { c.acid.wave = x; },
      get sound() { return c.acid.sound; }, set sound(x) { c.acid.sound = x; },
      patterns: pats, get pattern() { return 0; }, set pattern(x) { /* un seul motif */ },
      get user() { return state.acid.user; }, set user(x) { state.acid.user = x; },
      get link() { return state.acid.link; }, set link(x) { state.acid.link = x; },
      block: c,
    };
    acidViews.set(c, v);
  }
  return v;
}

// Fenêtres des boîtes à rythmes : leurs motifs (state.tr, state.tr8), ou un bloc TR de la timeline ouvert dedans.
// drumSt(id) : l'état que la fenêtre et la machine jouent (vue du bloc : son motif, son kit, ses réglages ; l'instrument
// choisi, les kits perso et le mode d'enregistrement restent ceux de la machine).
export const drumEdit = { tr: null, tr8: null };
export function drumBlock(id) {
  const e = drumEdit[id];
  if (!e) return null;
  for (const tr of state.tl.tracks) { const c = tr.clips.find(x => x.id === e && x.drum?.machine === id); if (c) return c; }
  return null;
}
const drumViews = new WeakMap();
export function drumSt(id) {
  const c = drumBlock(id);
  if (!c) return state[id];
  let v = drumViews.get(c);
  if (!v) {
    const d = () => c.drum, m = () => state[id];
    const pats = new Proxy([], {
      get: (o, k) => (k === '0' ? d().pattern : k === 'length' ? 1 : Reflect.get([d().pattern], k)),
      set: (o, k, x) => { if (k === '0') d().pattern = x; return true; },
    });
    v = {
      get params() { return d().params; }, set params(x) { d().params = x; },
      get globals() { return d().globals; }, set globals(x) { d().globals = x; },
      get mutes() { return d().mutes; }, set mutes(x) { d().mutes = x; },
      get kit() { return d().kit; }, set kit(x) { d().kit = x; },
      patterns: pats, get pattern() { return 0; }, set pattern(x) { /* un seul motif */ },
      get sel() { return m().sel; }, set sel(x) { m().sel = x; },
      get userKits() { return m().userKits; }, set userKits(x) { m().userKits = x; },
      block: c,
    };
    drumViews.set(c, v);
  }
  return v;
}

// Fenêtre du séquenceur pas à pas : ses motifs (state.seq), ou un bloc séquenceur de la timeline ouvert dedans.
// seqSt() : l'état que la fenêtre et le séquenceur jouent (vue du bloc : son motif, son accent et son shuffle ; la page
// affichée et les répétitions restent celles du séquenceur).
export let seqEdit = null;
export const setSeqEdit = id => { seqEdit = id; };
export function seqBlock() {
  if (!seqEdit) return null;
  for (const tr of state.tl.tracks) { const c = tr.clips.find(x => x.id === seqEdit && x.seqp); if (c) return c; }
  return null;
}
const seqViews = new WeakMap();
export function seqSt() {
  const c = seqBlock();
  if (!c) return state.seq;
  let v = seqViews.get(c);
  if (!v) {
    const pats = new Proxy([], {
      get: (o, k) => (k === '0' ? c.seqp.pattern : k === 'length' ? 1 : Reflect.get([c.seqp.pattern], k)),
      set: (o, k, x) => { if (k === '0') c.seqp.pattern = x; return true; },
    });
    v = {
      get globals() { return c.seqp.globals; }, set globals(x) { c.seqp.globals = x; },
      patterns: pats, get pattern() { return 0; }, set pattern(x) { /* un seul motif */ },
      get page() { return state.seq.page; }, set page(x) { state.seq.page = x; },
      get times() { return state.seq.times; }, set times(x) { state.seq.times = x; },
      block: c,
    };
    seqViews.set(c, v);
  }
  return v;
}

export function provide(services) {
  if ('engine' in services) engine = services.engine;
  if ('apc' in services) apc = services.apc;
  if ('kit' in services) kit = services.kit;
  if ('recorder' in services) recorder = services.recorder;
  if ('drum' in services) drum = services.drum;
  if ('drum808' in services) drum808 = services.drum808;
  if ('stepSeq' in services) stepSeq = services.stepSeq;
  if ('mixer' in services) mixer = services.mixer;
  if ('wm' in services) wm = services.wm;
  if ('timeline' in services) timeline = services.timeline;
  if ('performer' in services) performer = services.performer;
  if ('sidechain' in services) sidechain = services.sidechain;
  if ('tlHistory' in services) tlHistory = services.tlHistory;
  if ('acid' in services) acid = services.acid;
  if ('decks' in services) decks = services.decks;
  if ('patch' in services) patch = services.patch;
  if ('oscSynth' in services) oscSynth = services.oscSynth;
  if ('kickSynth' in services) kickSynth = services.kickSynth;
  if ('viz' in services) viz = services.viz;
  if ('metro' in services) metro = services.metro;
}

// Variables modifiées depuis d'autres modules.
export function setLibAdded(v) { return (libAdded = v); }
export function setShiftHeld(v) { return (shiftHeld = v); }
