// Contrôleurs DJ : les platines pilotées par un appareil MIDI.
// - Commandes des platines pour le MIDI learn (n'importe quel contrôleur) : lecture, cue, sync, chargement, mode scratch,
//   hot cues, volume, égaliseur, filtre, pitch, jog (crans relatifs), crossfader, défilement de la bibliothèque.
// - Profils intégrés, reconnus au nom de l'appareil, sans aucun réglage : Numark Party Mix, avec ses LED et son jeu de
//   lumières qui suit le tempo. Une commande assignée par le MIDI learn garde la priorité sur le profil.
import { DECK_IDS, HOT_CUES, secFromTurns } from '../decks.js';
import { t } from '../i18n.js';
import { everyFrame } from '../ticker.js';
import { releasePad, triggerPad } from './actions.js';
import { decks, engine, padKey, state } from './core.js';
import { BEAT_LOOPS, cancelAuto, loadDeck, onDecksRender, renderDecks } from './decks-ui.js';
import { renderKnobs, renderPages } from './knobs.js';
import { libSelected, libStep } from './library-ui.js';
import { deviceBank } from './devices.js';
import { toast } from './misc.js';
import { phonesDj } from './phones.js';
import { save, saveSettings } from './save.js';

const JOG_TICKS = 340;        // crans par tour de jog wheel (scratch : un tour de jog = un tour de vinyle)
const JOG_RELEASE = 90;       // ms sans cran : la main a lâché le disque (jog sans capteur tactile)
const NUDGE = 0.025;          // jog en lecture : écart de vitesse par cran
const SEARCH = 0.04;          // jog à l'arrêt : secondes de son par cran
const PITCH_RANGE = 0.08;     // ±8 %

// Crans d'un encodeur relatif : complément à deux (1 = +1, 127 = −1) ou décalé de 64 (65 = +1, 63 = −1).
export const relTicks = v => (v >= 0x38 && v <= 0x48 ? v - 64 : v < 64 ? v : v - 128);

// ---------- Commandes (communes au MIDI learn et aux profils) ----------

const jogs = Object.fromEntries(DECK_IDS.map(id => [id, { scratch: false, timer: 0 }]));
let saveTimer = 0;
const saveSoon = () => { clearTimeout(saveTimer); saveTimer = setTimeout(saveSettings, 400); };

function setKnob(id, k, x) {
  cancelAuto(true);
  if (id === 'x') state.decks[k] = x;   // crossfader, casque (cueMix, cueVol)
  else state.decks[id][k] = x;
  decks.update();
  renderDecks();
  if (state.page === 'decks') renderKnobs();
  saveSoon();
}

function setPitch(id, x) {
  const s = state.decks[id];
  if (s.sync && s.bpm) return;   // synchro : la vitesse suit le tempo global (le pitch est grisé à l'écran)
  s.pitch = Math.round((x - 0.5) * 2 * PITCH_RANGE * 1000) / 1000;
  decks.decks[id].update();
  renderDecks();
  saveSoon();
}

// Jog : scratch (mode scratch), nudge (en lecture), recherche (à l'arrêt).
function jogTurn(id, ticks) {
  const deck = decks.decks[id];
  if (!deck.buffer || !ticks) return;
  const j = jogs[id];
  if (j.scratch) {
    cancelAuto(true);
    if (!deck.scratching) deck.scratchStart();
    deck.scratchMove(secFromTurns(ticks / JOG_TICKS));
    clearTimeout(j.timer);
    j.timer = setTimeout(() => deck.scratchEnd(), JOG_RELEASE);
  } else if (deck.playing) deck.nudge(ticks * NUDGE);
  else {
    deck.seek(deck.posAt() + ticks * SEARCH);
    state.decks[id].cue = deck.pos;
    renderDecks();
  }
}

function pressDeck(id, k) {
  const deck = decks.decks[id];
  const s = state.decks[id];
  if (k === 'play') { cancelAuto(true); if (deck.playing) deck.pause(); else deck.play(); }
  else if (k === 'cue') { cancelAuto(true); deck.cue(); save(); }
  else if (k === 'sync') { s.sync = !s.sync; deck.update(); renderDecks(); save(); }
  else if (k === 'pfl') { s.pfl = !s.pfl; deck.updateTone(); renderDecks(); save(); }
  else if (k === 'load') { if (libSelected && libSelected.kind !== 'fx') loadDeck(id, libSelected); else toast(t('deck.pickFirst'), 3000); }
  else if (k === 'scratch') { jogs[id].scratch = !jogs[id].scratch; toast(t(jogs[id].scratch ? 'dj.scratchOn' : 'dj.scratchOff', { deck: id }), 1500); renderDecks(); }
  else if (k.startsWith('hot')) { cancelAuto(true); deck.hotCue(+k.slice(3)); save(); }
}

function setPfl(id, on) {
  const s = state.decks[id];
  if (s.pfl === on) return;
  s.pfl = on;
  decks.decks[id].updateTone();
  renderDecks();
  save();
}

function browse(ticks) {
  const item = ticks && libStep(Math.sign(ticks));
  if (item) toast(item.name, 1200);
}

// Cibles du MIDI learn pour les platines (ajoutées à celles de js/app/midi-ui.js).
const POTS = ['vol', 'low', 'mid', 'high', 'filter'];
const deckLabel = (id, what) => () => `${t('learn.deck', { deck: id })} · ${what()}`;
export const DECK_TARGETS = [
  ...DECK_IDS.flatMap(id => [
    ...['play', 'cue', 'sync', 'load', 'scratch', 'pfl'].map(k => ({ id: `deck:${id}:${k}`, button: true, label: deckLabel(id, () => t(`learn.deck.${k}`)) })),
    ...Array.from({ length: HOT_CUES }, (_, i) => ({ id: `deck:${id}:hot${i}`, button: true, label: deckLabel(id, () => t('learn.deck.hot', { n: i + 1 })) })),
    ...POTS.map(k => ({ id: `deck:${id}:${k}`, label: deckLabel(id, () => t(`deck.k.${k}`)) })),
    { id: `deck:${id}:pitch`, label: deckLabel(id, () => t('deck.pitch')) },
    { id: `deck:${id}:jog`, label: deckLabel(id, () => t('learn.deck.jog')) },
  ]),
  { id: 'deck:xfade', label: () => t('deck.xfade') },
  { id: 'deck:cueMix', label: () => t('deck.cueMix') },
  { id: 'deck:cueVol', label: () => t('deck.cueVol') },
  { id: 'deck:browse', label: () => t('learn.browse') },
];

/** Une commande assignée par le MIDI learn : `value` 0..127 ; `on` pour les boutons (appel à l'appui seulement). */
export function deckTarget(target, value) {
  const [, a, b] = target.split(':');
  if (a === 'xfade' || a === 'cueMix' || a === 'cueVol') return setKnob('x', a, value / 127);
  if (a === 'browse') return browse(relTicks(value));
  if (b === 'jog') return jogTurn(a, relTicks(value));
  if (b === 'pitch') return setPitch(a, value / 127);
  if (POTS.includes(b)) return setKnob(a, b, value / 127);
  pressDeck(a, b);
}

// ---------- Profil : Numark Party Mix ----------
// Canaux 1 et 2 : les decks (notes : 0 lecture, 1 cue, 2 sync, 7 scratch, 27 casque ; CC : 6 jog, 9 pitch, 23 gain,
// 24 aigus, 25 basses, 28 volume). Canaux 5 et 6 : les pads (notes 20-23) et leurs modes (0 hot cue, 11 boucle,
// 14 sampler, 24 effets). Canal 16 : BROWSE (CC 0, note 0), LOAD (notes 2 et 3), crossfader (CC 8), MASTER GAIN (CC 10),
// CUE GAIN (CC 12), CUE MIX (CC 13). Casque : sorties 3-4 de sa carte son (js/cue-out.js).
// LED : la note de la commande, 127 allumée, 1 tamisée. Jeu de lumières : CC 64, 66 et 67 du canal 1 (0..96).
// Le GAIN de chaque voie pilote le filtre du deck (passe-bas à gauche, passe-haut à droite), plus utile en mix.

const PM_MODES = { 0x00: 'hot', 0x0b: 'loop', 0x0e: 'sampler', 0x18: 'fx' };
// Mode sampler : pads 1-4 (deck A) et 5-8 (deck B) de la banque propre au contrôleur (réglée dans la liste des appareils,
// indépendante de celle de l'APC et de l'écran).
const samplerPad = (id, i) => i + (id === 'B' ? 4 : 0);
const ON = 0x7f, DIM = 0x01;

class PartyMix {
  constructor(hooks, name) {
    this.name = name;
    this.hooks = hooks;
    this.out = null;
    this.mode = { A: 'hot', B: 'hot' };
    this.fxHeld = { A: {}, B: {} };   // effets tenus : réglages à remettre au relâchement
    this.leds = new Map();
    this.light = [-1, -1, -1];
  }

  attach(out) {
    if (out === this.out) return;
    this.out = out;
    this.leds.clear();
    this.light = [-1, -1, -1];
    if (!out) return;
    out.open?.().catch(() => {});
    for (const ch of [0x94, 0x95]) this.send(ch, 0x00, ON);   // mode hot cue allumé (mode de départ)
    this.refresh();
  }

  send(st, n, v) { try { this.out?.send([st, n, v]); } catch { /* appareil débranché */ } }
  // offNote : éteinte par une note-off (bouton casque, qui bascule de lui-même), sinon tamisée.
  led(st, n, on, offNote = false) {
    const v = on ? ON : offNote ? 0 : DIM, key = st * 128 + n;
    if (this.leds.get(key) === v) return;
    this.leds.set(key, v);
    this.send(on || !offNote ? st : st - 0x10, n, v);
  }

  input(data) {
    const [st, n, v] = data;
    const type = st & 0xf0, ch = st & 0x0f;
    const isNote = type === 0x90 || type === 0x80;
    const on = type === 0x90 && v > 0;
    if (isNote) {
      if (ch <= 1) {
        const id = DECK_IDS[ch];
        // Bouton casque : il bascule de lui-même (note allumée au premier appui, éteinte au suivant), l'état suit.
        if (n === 0x1b) { setPfl(id, on); return; }
        if (!on) return;
        const k = { 0x00: 'play', 0x01: 'cue', 0x02: 'sync', 0x07: 'scratch' }[n];
        if (k) pressDeck(id, k);
      } else if (ch === 4 || ch === 5) {
        const id = DECK_IDS[ch - 4];
        if (PM_MODES[n] && on) { this.mode[id] = PM_MODES[n]; this.endFx(id); toast(t('dj.padMode', { deck: id, mode: t(`dj.mode.${PM_MODES[n]}`) }), 1500); this.refresh(); }
        else if (n >= 0x14 && n <= 0x17) this.pad(id, n - 0x14, on);
      } else if (ch === 15 && on) {
        if (n === 0x02) pressDeck('A', 'load');
        else if (n === 0x03) pressDeck('B', 'load');
      }
      return;
    }
    if (type !== 0xb0) return;
    if (ch <= 1) {
      const id = DECK_IDS[ch];
      if (n === 0x06) jogTurn(id, relTicks(v));
      else if (n === 0x09) setPitch(id, v / 127);
      else if (n === 0x17) setKnob(id, 'filter', v / 127);
      else if (n === 0x18) setKnob(id, 'high', v / 127);
      else if (n === 0x19) setKnob(id, 'low', v / 127);
      else if (n === 0x1c) setKnob(id, 'vol', v / 127);
    } else if (ch === 15) {
      if (n === 0x08) setKnob('x', 'xfade', v / 127);
      else if (n === 0x0a) this.hooks.master(v);
      else if (n === 0x0d) setKnob('x', 'cueMix', v / 127);
      else if (n === 0x0c) setKnob('x', 'cueVol', v / 127);
      else if (n === 0x00) browse(relTicks(v));   // vers la droite : vers le bas de la liste
    }
  }

  // Pads : selon le mode du deck.
  pad(id, i, on) {
    const deck = decks.decks[id];
    const mode = this.mode[id];
    if (mode === 'hot') { if (on) { cancelAuto(true); deck.hotCue(i); save(); } }
    else if (mode === 'loop') { if (on) deck.setBeatLoop(deck.beatLoop === BEAT_LOOPS[i] ? 0 : BEAT_LOOPS[i]); }
    else if (mode === 'sampler') { const p = samplerPad(id, i); const b = deviceBank(this.name); if (on) triggerPad(p, b); else releasePad(p, b); }
    else if (mode === 'fx') this.fx(id, i, on);
    this.refresh();
  }

  // Effets, tant que le pad est tenu : 1 coupe les basses, 2 filtre passe-haut, 3 filtre passe-bas ; 4 frein (à l'appui).
  fx(id, i, on) {
    const s = state.decks[id], held = this.fxHeld[id];
    if (i === 3) { if (on) decks.decks[id].brake(); return; }
    const key = i === 0 ? 'low' : 'filter';
    if (on) {
      if (!(key in held)) held[key] = s[key];
      held[i] = true;
      s[key] = i === 0 ? 0 : i === 1 ? 0.85 : 0.15;
    } else {
      delete held[i];
      if (key === 'filter' && (held[1] || held[2])) return;
      if (key in held) { s[key] = held[key]; delete held[key]; }
    }
    decks.decks[id].updateTone();
    renderDecks();
  }

  endFx(id) {
    const s = state.decks[id], held = this.fxHeld[id];
    for (const k of ['low', 'filter']) if (k in held) s[k] = held[k];
    this.fxHeld[id] = {};
    decks.decks[id].updateTone();
  }

  // LED : état des decks et des pads (envoyées seulement quand elles changent).
  refresh() {
    if (!this.out) return;
    DECK_IDS.forEach((id, ch) => {
      const deck = decks.decks[id], s = state.decks[id];
      this.led(0x90 + ch, 0x00, deck.playing);
      this.led(0x90 + ch, 0x01, !!deck.buffer && !deck.playing);
      this.led(0x90 + ch, 0x02, s.sync && !!s.bpm);
      this.led(0x90 + ch, 0x07, jogs[id].scratch);
      this.led(0x90 + ch, 0x1b, s.pfl, true);
      const mode = this.mode[id];
      for (let i = 0; i < 4; i++) {
        let lit = false;
        if (mode === 'hot') lit = s.hot[i] !== null;
        else if (mode === 'loop') lit = deck.beatLoop === BEAT_LOOPS[i];
        else if (mode === 'sampler') lit = engine.padVoices.has(padKey(deviceBank(this.name), samplerPad(id, i)));
        else if (mode === 'fx') lit = !!this.fxHeld[id][i];
        this.led(0x94 + ch, 0x14 + i, lit);
      }
    });
  }

  // Jeu de lumières : un éclair sur chaque temps du deck qu'on entend, une couleur par mesure.
  lights() {
    if (!this.out) return;
    const x = state.decks.xfade;
    const order = x <= 0.5 ? ['A', 'B'] : ['B', 'A'];
    const id = order.find(d => decks.decks[d].playing && state.decks[d].bpm);
    const vals = [0, 0, 0];
    if (id) {
      const beats = decks.decks[id].posAt() * state.decks[id].bpm / 60;
      const phase = beats - Math.floor(beats);
      vals[Math.floor(beats / 4) % 3] = Math.round(((1 - phase) ** 2 * 0x60) / 8) * 8;
    }
    [0x40, 0x42, 0x43].forEach((cc, k) => { if (this.light[k] !== vals[k]) { this.light[k] = vals[k]; this.send(0xb0, cc, vals[k]); } });
  }
}

// ---------- Branchement ----------

const PROFILES = [{ re: /party\s*mix/i, make: (hooks, name) => new PartyMix(hooks, name) }];
const active = new Map();   // nom du port d'entrée -> profil
const profileFor = name => PROFILES.find(p => p.re.test(name));

/** Le port est-il un contrôleur DJ reconnu ? (ses notes sont des commandes, elles ne jouent pas le synthé) */
export const isDjPort = name => !!profileFor(name);

/** Noms des contrôleurs DJ branchés, pour l'étiquette des platines (« Party Mix MIDI » -> « Party Mix »). */
export const djNames = () => [...active.keys()].map(n => n.replace(/\s*midi\s*$/i, ''));

/**
 * hub : le MidiHub ; hooks : { mapped(src) -> la commande a une assignation du MIDI learn, learning() -> apprentissage en
 * cours, master(v 0..127) -> volume général }.
 */
export function initDjCtl(hub, hooks) {
  const link = () => {
    const before = djNames().join();
    for (const name of new Set(hub.inputs.map(p => p.name))) {
      const prof = profileFor(name);
      if (!prof) continue;
      if (!active.has(name)) { active.set(name, prof.make(hooks, name)); toast(t('dj.connected', { name }), 3000); }
      active.get(name).attach(hub.outputs.find(o => prof.re.test(o.name)) ?? null);
    }
    for (const [name, c] of active) if (!hub.inputs.some(p => p.name === name)) { c.attach(null); active.delete(name); }
    if (djNames().join() !== before) { renderPages(); phonesDj(active.size > 0); }
  };
  hub.addEventListener('connection', link);
  hub.addEventListener('raw', ({ detail: d }) => {
    const c = active.get(d.port);
    if (!c || hooks.learning()) return;
    const [st, n] = d.data;
    const type = st & 0xf0;
    if (type !== 0x80 && type !== 0x90 && type !== 0xb0) return;
    if (hooks.mapped({ port: d.port, ch: st & 0x0f, kind: type === 0xb0 ? 'cc' : 'note', n })) return;
    c.input(d.data);
  });
  onDecksRender(() => { for (const c of active.values()) c.refresh(); });
  setInterval(() => { for (const c of active.values()) c.refresh(); }, 120);   // pads du sampler, fins de son
  everyFrame(() => { for (const c of active.values()) c.lights(); }, () => active.size > 0);
  link();
}
