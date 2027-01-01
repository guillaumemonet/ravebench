// Fenêtre des platines : chargement, scratch, pads et leurs modes, transition automatique.
import { DECK_IDS, HOT_CUES, PAD_MODES, guessBpm, secFromTurns, vinylTurns } from '../decks.js';
import { PALETTE } from '../apc.js';
import { t } from '../i18n.js';
import { guessCat } from '../library.js';
import * as store from '../storage.js';
import { everyFrame } from '../ticker.js';
import { $, BANKS, decks, engine, padKey, state, timeline, uiColor, wm } from './core.js';
import { releasePad, triggerPad } from './actions.js';
import { bankName } from './banks-ui.js';
import { arcPath, renderKnobs } from './knobs.js';
import { renderLibrary } from './library-ui.js';
import { MUSIC_PREFIX, buildMusic, deckAwaitsFolder, loadMusic, renderMusic } from './music-lib.js';
import { toast } from './misc.js';
import { save, saveSettings } from './save.js';
import { bufferCache } from './sounds.js';
import { ensureBuffer } from './tl.js';
import { buildPhones, renderPhones } from './phones.js';
import { decodeAudio } from '../decode.js';

// ---------- Platines ----------

export const HOT_COLORS = ['#ff4d4d', '#ffb02e', '#3ddc84', '#4da3ff'];
export const BEAT_LOOPS = [4, 8, 16, 32];   // boucles en temps (1, 2, 4 et 8 mesures)
let onDecksRendered = () => {};   // contrôleur DJ : ses LED suivent l'état des platines (js/app/djctl.js)
export function onDecksRender(fn) { onDecksRendered = fn; }

export const deckEls = {};

// Charge un son (élément de la bibliothèque) sur un deck.
export async function loadDeck(id, item) {
  const buffer = await ensureBuffer(item.sampleId);
  if (!buffer) { toast(t('lib.loadFail'), 3000); return; }
  const s = state.decks[id];
  const deck = decks.decks[id];
  if (deck.playing) deck.pause();
  // Un morceau entier (bibliothèque de musiques) ne boucle pas ; un son court de la bibliothèque, si.
  Object.assign(s, { sampleId: item.sampleId, name: item.name, bpm: guessBpm(buffer.duration, item.loop ? item.bpm : 0, state.bpm), cue: 0, loop: item.song ? false : !!item.loop || buffer.duration > 8, hot: Array(HOT_CUES).fill(null) });
  deck.setBuffer(buffer);
  deck.update();
  drawDeckWave(id);
  renderDecks();
  save();
  toast(t('deck.loaded', { name: item.name, deck: id }));
}

// Fichier audio glissé sur un deck : gardé comme son de l'utilisateur (il rejoint aussi la bibliothèque).
export async function loadDeckFile(id, file) {
  if (!file || !file.type.startsWith('audio/') && !/\.(wav|mp3|ogg|flac|aiff?|m4a)$/i.test(file.name)) return;
  const data = await file.arrayBuffer();
  let buffer;
  try { buffer = await decodeAudio(engine.ctx, data); } catch { alert(t('editor.unreadable', { name: file.name })); return; }
  const sampleId = `user:${crypto.randomUUID()}`;
  const name = file.name.replace(/\.[^.]+$/, '').slice(0, 32);
  await store.saveSample(sampleId, { name, data });
  bufferCache.set(sampleId, buffer);
  state.userSounds.push({ sampleId, name, cat: guessCat(name), from: 'import' });
  renderLibrary();
  await loadDeck(id, { sampleId, name, loop: buffer.duration > 8, bpm: 0 });
}

// ---------- Pads des platines : 4 par deck, leur mode choisi à l'écran ou sur le contrôleur DJ ----------
// hot : hot cues · loop : boucles de 1, 2, 4, 8 mesures · sampler : pads 1-4 (A) et 5-8 (B) de la banque du sampler ·
// fx : effets tenus (coupe des basses, passe-haut, passe-bas) et frein.
const fxHeld = { A: {}, B: {} };   // effets tenus : réglages à remettre au relâchement
export const samplerBank = () => { const b = state.decks.samplerBank; return Number.isInteger(b) && b >= 0 && b < BANKS ? b : 1; };
export const samplerPad = (id, i) => i + (id === 'B' ? 4 : 0);

export function setSamplerBank(b) {
  if (!Number.isInteger(b) || b < 0 || b >= BANKS) return;
  state.decks.samplerBank = b;
  renderDecks();
  save();
}

export function setPadMode(id, mode) {
  if (!PAD_MODES.includes(mode)) return;
  endFx(id);
  state.decks[id].padMode = mode;
  renderDecks();
  saveSettings();
}

/** Pad `i` (0-3) du deck appuyé (`on`) ou relâché, selon le mode du deck. */
export function padPress(id, i, on) {
  const deck = decks.decks[id];
  const mode = state.decks[id].padMode;
  if (mode === 'hot') { if (on) { cancelAuto(true); deck.hotCue(i); save(); } }
  else if (mode === 'loop') { if (on) deck.setBeatLoop(deck.beatLoop === BEAT_LOOPS[i] ? 0 : BEAT_LOOPS[i]); }
  else if (mode === 'sampler') { const p = samplerPad(id, i), b = samplerBank(); if (on) triggerPad(p, b); else releasePad(p, b); }
  else if (mode === 'fx') deckFx(id, i, on);
  renderDecks();
}

/** Le pad est-il allumé ? (hot cue placé, boucle en cours, son du sampler qui joue, effet tenu) */
export function padLit(id, i) {
  const s = state.decks[id], deck = decks.decks[id];
  switch (s.padMode) {
    case 'hot': return s.hot[i] !== null;
    case 'loop': return deck.beatLoop === BEAT_LOOPS[i];
    case 'sampler': return engine.padVoices.has(padKey(samplerBank(), samplerPad(id, i)));
    case 'fx': return !!fxHeld[id][i];
    default: return false;
  }
}

// Effets, tant que le pad est tenu : 1 coupe les basses, 2 filtre passe-haut, 3 filtre passe-bas ; 4 frein (à l'appui).
function deckFx(id, i, on) {
  const s = state.decks[id], held = fxHeld[id];
  if (i === 3) { if (on) decks.decks[id].brake(); return; }
  const key = i === 0 ? 'low' : 'filter';
  if (on) {
    if (held[i]) return;
    if (!(key in held)) held[key] = s[key];
    held[i] = true;
    s[key] = i === 0 ? 0 : i === 1 ? 0.85 : 0.15;
  } else {
    if (!held[i]) return;
    delete held[i];
    if (key === 'filter' && (held[1] || held[2])) return;
    if (key in held) { s[key] = held[key]; delete held[key]; }
  }
  decks.decks[id].updateTone();
}

function endFx(id) {
  const s = state.decks[id], held = fxHeld[id];
  for (const k of ['low', 'filter']) if (k in held) s[k] = held[k];
  fxHeld[id] = {};
  decks.decks[id].updateTone();
}

// Texte d'un pad selon le mode.
function padLabel(id, i) {
  const s = state.decks[id];
  if (s.padMode === 'hot') return { text: String(i + 1), title: t('deck.pad.hot', { n: i + 1 }) };
  if (s.padMode === 'loop') {
    const n = BEAT_LOOPS[i] / 4;
    return { text: n === 1 ? t('deck.pad.bar') : t('deck.pad.bars', { n }), title: n === 1 ? t('deck.pad.loop1') : t('deck.pad.loop', { n, b: BEAT_LOOPS[i] }) };
  }
  if (s.padMode === 'fx') return { text: t(`deck.pad.fx${i}`), title: t(`deck.pad.fx${i}.title`) };
  const b = samplerBank(), p = samplerPad(id, i), pad = state.banks[b]?.[p];
  return { text: pad?.name || `${p + 1}`, title: t('deck.pad.sampler', { pad: p + 1, bank: b + 1, name: pad?.name || t('deck.pad.empty') }), color: pad ? PALETTE[uiColor(pad.color)] : null, empty: !pad };
}

// Glisser sur un deck : un morceau de la bibliothèque de musiques, ou un fichier audio.
function deckDrop(id, e) {
  const path = e.dataTransfer.getData('application/x-ravebench-music');
  if (path) loadMusic(id, path);
  else loadDeckFile(id, e.dataTransfer.files[0]);
}

function makeKnob(id, k, parent, els) {
  const s = () => state.decks[id];
  const deck = decks.decks[id];
  const knob = document.createElement('div');
  knob.className = 'knob';
  knob.innerHTML = `
    <svg viewBox="0 0 80 80">
      <path class="track" d="${arcPath(1)}" fill="none" stroke-width="8" stroke-linecap="round"/>
      <path class="arc" fill="none" stroke-width="8" stroke-linecap="round"/>
    </svg>
    <div class="value"></div><div class="label">${t(`deck.k.${k}`)}</div>`;
  const turn = pos => { cancelAuto(true); s()[k] = Math.min(1, Math.max(0, pos)); deck.update(); renderDecks(); if (state.page === 'decks') renderKnobs(); saveSettings(); };
  let y = null;
  knob.addEventListener('pointerdown', e => { y = e.clientY; try { knob.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ } });
  knob.addEventListener('pointermove', e => { if (y === null || Math.abs(y - e.clientY) < 2) return; turn(s()[k] + (y - e.clientY) * 0.005 * (e.shiftKey ? 0.25 : 1)); y = e.clientY; });
  knob.addEventListener('pointerup', () => { y = null; });
  knob.addEventListener('wheel', e => { e.preventDefault(); turn(s()[k] + (e.deltaY < 0 ? 0.02 : -0.02)); }, { passive: false });
  knob.addEventListener('dblclick', () => turn(0.5));
  parent.appendChild(knob);
  els.knobs.push([k, knob]);
}

// Disposition calquée sur un contrôleur DJ : un deck de chaque côté (forme d'onde, platine, pitch, transport, 4 pads et
// leurs modes), au milieu la bibliothèque de musiques (molette, LOAD A / LOAD B) et la table de mixage.
export function buildDecks() {
  decks.busy = () => timeline.playing;
  decks.onChange = () => renderDecks();
  for (const id of DECK_IDS) {
    const el = document.querySelector(`.deck[data-deck="${id}"]`);
    el.innerHTML = `
      <div class="deck-head"><b class="deck-id">${id}</b><span class="deck-name"></span><span class="deck-bpm hint"></span>
        <button class="deck-loop" data-icon="loop" title="${t('deck.loop.title')}">${t('deck.loop')}</button></div>
      <canvas class="deck-zoom" title="${t('deck.zoomTitle')}"></canvas>
      <canvas class="deck-wave" title="${t('deck.waveTitle')}"></canvas>
      <div class="deck-body">
        <label class="deck-pitch" title="${t('deck.pitch.title')}"><span>${t('deck.pitch')}</span><input type="range" class="vertical" min="-0.08" max="0.08" step="0.001"><em></em></label>
        <canvas class="deck-vinyl" title="${t('deck.vinylTitle')}"></canvas>
      </div>
      <div class="deck-controls">
        <div class="deck-transport">
          <button class="deck-sync" data-icon="link" title="${t('deck.syncTitle')}">Sync</button>
          <button class="deck-cue" title="${t('deck.cueTitle')}">Cue</button>
          <button class="deck-play primary"></button>
        </div>
        <div class="deck-padbox">
          <div class="deck-modes">${PAD_MODES.map(m => `<button data-mode="${m}" title="${t(`deck.mode.${m}.help`)}">${t(`deck.mode.${m}`)}</button>`).join('')}</div>
          <div class="deck-pads">${Array.from({ length: 4 }, (_, i) => `<button data-pad="${i}"><span></span></button>`).join('')}</div>
          <div class="deck-mode-help hint"><span></span><label class="deck-sbank">${t('deck.samplerBank')} <select></select></label></div>
        </div>
      </div>`;
    const strip = document.querySelector(`.dj-strip[data-deck="${id}"]`);
    strip.innerHTML = `
      <b class="deck-id">${id}</b>
      <div class="mini-knobs deck-knobs"></div>
      <button class="deck-pfl" data-icon="phones" title="${t('deck.pfl.title')}">${t('deck.pfl')}</button>
      <label class="deck-vol" title="${t('deck.k.vol')}"><input type="range" class="vertical" min="0" max="1" step="0.005"><em></em></label>`;
    const els = deckEls[id] = {
      el, strip, name: el.querySelector('.deck-name'), bpm: el.querySelector('.deck-bpm'), wave: el.querySelector('.deck-wave'), zoom: el.querySelector('.deck-zoom'), vinyl: el.querySelector('.deck-vinyl'),
      play: el.querySelector('.deck-play'), cue: el.querySelector('.deck-cue'), sync: el.querySelector('.deck-sync'), loop: el.querySelector('.deck-loop'),
      pfl: strip.querySelector('.deck-pfl'), vol: strip.querySelector('.deck-vol input'), volLabel: strip.querySelector('.deck-vol em'),
      pitch: el.querySelector('.deck-pitch input'), pitchLabel: el.querySelector('.deck-pitch em'),
      modes: [...el.querySelectorAll('.deck-modes button')], pads: [...el.querySelectorAll('.deck-pads button')],
      help: el.querySelector('.deck-mode-help span'), sbank: el.querySelector('.deck-sbank'), knobs: [], angle: 0,
    };
    const deck = decks.decks[id];
    const s = () => state.decks[id];
    els.play.addEventListener('click', () => { cancelAuto(true); if (deck.playing) deck.pause(); else deck.play(); });
    els.cue.addEventListener('click', () => { cancelAuto(true); deck.cue(); save(); });
    els.sync.addEventListener('click', () => { s().sync = !s().sync; deck.update(); renderDecks(); save(); });
    els.loop.addEventListener('click', () => { s().loop = !s().loop; deck.update(); renderDecks(); save(); });
    els.pfl.addEventListener('click', () => { s().pfl = !s().pfl; deck.updateTone(); renderDecks(); save(); });
    for (const b of els.modes) b.addEventListener('click', () => setPadMode(id, b.dataset.mode));
    // Pads : appui et relâchement (le sampler et les effets agissent tant que le pad est tenu).
    els.pads.forEach((b, i) => {
      let down = false;
      const up = () => { if (down) { down = false; padPress(id, i, false); } };
      b.addEventListener('pointerdown', e => { if (e.button !== 0) return; down = true; try { b.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ } padPress(id, i, true); });
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
      b.addEventListener('contextmenu', e => { e.preventDefault(); if (s().padMode === 'hot') { deck.clearHotCue(i); save(); } });
    });
    const sbank = els.sbank.querySelector('select');
    sbank.addEventListener('change', () => setSamplerBank(+sbank.value));
    els.pitch.addEventListener('input', () => { s().pitch = +els.pitch.value; deck.update(); renderDecks(); saveSettings(); });
    els.pitch.addEventListener('dblclick', () => { s().pitch = 0; deck.update(); renderDecks(); save(); });
    els.vol.addEventListener('input', () => { cancelAuto(true); s().vol = +els.vol.value; deck.update(); renderDecks(); if (state.page === 'decks') renderKnobs(); saveSettings(); });
    els.vol.addEventListener('dblclick', () => { s().vol = 0.8; deck.update(); renderDecks(); save(); });
    // Forme d'onde : un clic place la lecture (ou le cue à l'arrêt).
    els.wave.addEventListener('pointerdown', e => {
      if (!deck.buffer) return;
      const r = els.wave.getBoundingClientRect();
      deck.seek((e.clientX - r.left) / r.width * deck.duration);
      if (!deck.playing) s().cue = deck.pos;
      renderDecks();
    });
    // Vinyle : la souris tient le disque et le fait tourner ; le son suit la position du disque (à l'envers aussi).
    let last = null;
    const angleAt = e => { const r = els.vinyl.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2); };
    els.vinyl.addEventListener('pointerdown', e => {
      if (!deck.buffer) return;
      cancelAuto(true);
      try { els.vinyl.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ }
      last = { a: angleAt(e) };
      els.held = true;
      deck.scratchStart();
    });
    els.vinyl.addEventListener('pointermove', e => {
      if (!last) return;
      // Tous les points du geste (la souris en donne plus que d'images) : un scratch fin et régulier.
      let da = 0;
      for (const ev of e.getCoalescedEvents?.() ?? [e]) {
        const a = angleAt(ev);
        let d = a - last.a;
        if (d > Math.PI) d -= 2 * Math.PI;
        if (d < -Math.PI) d += 2 * Math.PI;
        da += d;
        last.a = a;
      }
      if (da) deck.scratchMove(secFromTurns(da / (2 * Math.PI)));
    });
    const release = () => { if (!last) return; last = null; els.held = false; deck.scratchEnd(); };
    els.vinyl.addEventListener('pointerup', release);
    els.vinyl.addEventListener('pointercancel', release);
    // Glisser un morceau de la bibliothèque de musiques, ou un fichier audio, sur le deck.
    el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('dragover'); });
    el.addEventListener('dragleave', () => el.classList.remove('dragover'));
    el.addEventListener('drop', e => { e.preventDefault(); el.classList.remove('dragover'); deckDrop(id, e); });
    // Table de mixage : aigus, médiums, basses, filtre (de haut en bas, comme sur une table), puis casque et fader.
    for (const k of ['high', 'mid', 'low', 'filter']) makeKnob(id, k, strip.querySelector('.deck-knobs'), els);
  }
  const xf = $('#deck-xfade');
  $('#deck-auto').addEventListener('click', autoTransition);
  const ap = $('#deck-auto-preset');
  for (const k of Object.keys(AUTO_PRESETS)) ap.add(new Option(t(`deck.autoP.${k}`), k));
  ap.addEventListener('change', () => { state.decks.autoPreset = ap.value; renderDecks(); saveSettings(); });
  xf.addEventListener('input', () => { cancelAuto(true); state.decks.xfade = +xf.value; decks.update(); if (state.page === 'decks') renderKnobs(); saveSettings(); });
  xf.addEventListener('dblclick', () => { state.decks.xfade = 0.5; decks.update(); renderDecks(); save(); });
  // Casque : CUE MIX (pré-écoute -> master) et volume.
  for (const [sel, k] of [['#deck-cue-mix', 'cueMix'], ['#deck-cue-vol', 'cueVol']]) {
    $(sel).addEventListener('input', e => { state.decks[k] = +e.target.value; decks.updateXfade(); saveSettings(); });
  }
  buildPhones();
  buildMusic();
  // Sons déjà chargés (sauvegarde) : remis sur les decks, à l'arrêt.
  for (const id of DECK_IDS) {
    const sid = state.decks[id].sampleId;
    if (sid && !sid.startsWith(MUSIC_PREFIX)) ensureBuffer(sid).then(buf => { if (buf) { decks.decks[id].setBuffer(buf); decks.decks[id].update(); drawDeckWave(id); renderDecks(); } });
  }
  renderDecks();
  everyFrame(() => { DECK_IDS.forEach(drawDeck); renderPadsLit(); }, () => wm?.isOpen('decks'));
  // Fenêtre redimensionnée : les formes d'onde sont redessinées à la bonne largeur.
  let resizeTimer;
  new ResizeObserver(() => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => DECK_IDS.forEach(drawDeckWave), 120); }).observe($('.decks'));
}

// Pads allumés (un son du sampler finit tout seul) : seulement les classes qui changent.
function renderPadsLit() {
  for (const id of DECK_IDS) deckEls[id]?.pads.forEach((b, i) => { const on = padLit(id, i); if (b.classList.contains('lit') !== on) b.classList.toggle('lit', on); });
}

// Analyse d'un son pour l'affichage et les transitions : crêtes, basses et énergie par tranche de 1/150 s.
export const DECK_BINS = 150;
export function deckAnalyse(buffer) {
  const sr = buffer.sampleRate;
  const L = buffer.getChannelData(0), R = buffer.getChannelData(Math.min(1, buffer.numberOfChannels - 1));
  const per = Math.max(1, Math.round(sr / DECK_BINS));
  const n = Math.ceil(L.length / per);
  const peak = new Float32Array(n), low = new Float32Array(n), rms = new Float32Array(n);
  const a = 1 - Math.exp(-2 * Math.PI * 160 / sr);   // passe-bas ~160 Hz : la grosse caisse et la basse
  let lp = 0;
  for (let b = 0; b < n; b++) {
    let p = 0, q = 0, s = 0;
    const end = Math.min(L.length, (b + 1) * per);
    for (let i = b * per; i < end; i++) {
      const x = (L[i] + R[i]) * 0.5;
      lp += (x - lp) * a;
      const ax = Math.abs(x);
      if (ax > p) p = ax;
      const al = Math.abs(lp);
      if (al > q) q = al;
      s += x * x;
    }
    peak[b] = p; low[b] = Math.min(1, q * 1.6); rms[b] = Math.sqrt(s / Math.max(1, end - b * per));
  }
  return { peak, low, rms, bins: DECK_BINS };
}

export const deckInfo = {};   // id -> analyse du son chargé
export const DECK_COLORS = { A: ['#2ec4ff', '#0b5f86'], B: ['#ff4fd8', '#86106f'] };

export function drawDeckWave(id) {
  const deck = decks.decks[id];
  // Analyse faite une fois par son (un redimensionnement ne fait que redessiner).
  deckInfo[id] = !deck.buffer ? null : deckInfo[id]?.src === deck.buffer ? deckInfo[id] : { ...deckAnalyse(deck.buffer), src: deck.buffer };
  // Fenêtre fermée : rien à dessiner (elle sera redessinée à son ouverture).
  if (!deckEls[id].wave.clientHeight) { deckEls[id].waveImg = null; return; }
  for (const cv of [deckEls[id].wave, deckEls[id].zoom]) {
    cv.width = Math.max(200, Math.round(cv.clientWidth * devicePixelRatio));
    cv.height = Math.max(1, Math.round(cv.clientHeight * devicePixelRatio));
  }
  // Vue d'ensemble : dessinée une fois, la tête de lecture passe par-dessus.
  const cv = deckEls[id].wave;
  const off = document.createElement('canvas');
  off.width = cv.width; off.height = cv.height;
  const g = off.getContext('2d');
  const info = deckInfo[id];
  if (info) {
    const [hi, lo] = DECK_COLORS[id];
    const w = off.width, h = off.height, n = info.peak.length;
    for (let x = 0; x < w; x++) {
      let p = 0, q = 0;
      for (let b = Math.floor(x * n / w); b < Math.floor((x + 1) * n / w); b++) { p = Math.max(p, info.peak[b]); q = Math.max(q, info.low[b]); }
      g.fillStyle = hi; g.fillRect(x, (1 - p) * h / 2, 1, Math.max(1, p * h));
      g.fillStyle = lo; g.fillRect(x, (1 - q * p) * h / 2, 1, Math.max(1, q * p * h));
    }
  }
  deckEls[id].waveImg = off;
}

// Une image : forme d'onde zoomée (qui défile, grille des temps), vue d'ensemble, platine.
export function drawDeck(id) {
  const deck = decks.decks[id];
  const els = deckEls[id];
  const info = deckInfo[id];
  const s = state.decks[id];
  const pos = deck.posAt();
  const [hi, lo] = DECK_COLORS[id];
  // Vue d'ensemble.
  {
    const cv = els.wave, g = cv.getContext('2d');
    g.clearRect(0, 0, cv.width, cv.height);
    if (els.waveImg) {
      g.globalAlpha = 0.45; g.drawImage(els.waveImg, 0, 0); g.globalAlpha = 1;
      if (deck.duration) {
        const x = pos / deck.duration * cv.width;
        g.save(); g.beginPath(); g.rect(0, 0, x, cv.height); g.clip(); g.drawImage(els.waveImg, 0, 0); g.restore();
        g.fillStyle = '#ffd23f'; g.fillRect(s.cue / deck.duration * cv.width - 1, 0, 2, cv.height);
        s.hot.forEach((h, i) => { if (h !== null) { g.fillStyle = HOT_COLORS[i]; g.fillRect(h / deck.duration * cv.width - 1, 0, 3, cv.height * 0.45); } });
        g.fillStyle = '#fff'; g.fillRect(x - 1, 0, 2, cv.height);
      }
    }
  }
  // Forme d'onde zoomée : 4 mesures autour de la tête de lecture.
  {
    const cv = els.zoom, g = cv.getContext('2d');
    const w = cv.width, h = cv.height;
    g.fillStyle = '#0b0c10'; g.fillRect(0, 0, w, h);
    if (info && deck.duration) {
      const span = s.bpm ? (16 * 60) / s.bpm : 8;   // secondes de son visibles
      const t0 = pos - span / 2;
      const bins = info.peak.length;
      const n = (span * info.bins) / w;
      for (let x = 0; x < w; x++) {
        let b0 = (t0 * info.bins) + x * n;
        if (s.loop) b0 = ((b0 % bins) + bins) % bins;
        const b = Math.floor(b0);
        if (b < 0 || b >= bins) continue;
        let p = 0, q = 0;
        for (let k = b; k < Math.min(bins, b + Math.max(1, Math.ceil(n))); k++) { p = Math.max(p, info.peak[k]); q = Math.max(q, info.low[k]); }
        const past = t0 + (x / w) * span < pos;
        g.fillStyle = past ? hi + '88' : hi;
        g.fillRect(x, (1 - p) * h / 2, 1, Math.max(1, p * h));
        g.fillStyle = past ? '#ff8a3d88' : '#ff8a3d';
        g.fillRect(x, (1 - q * p) * h / 2, 1, Math.max(1, q * p * h));
      }
      // Grille : temps, mesures (plus marquées), et numéro de mesure.
      if (s.bpm) {
        const beat = 60 / s.bpm;
        g.font = `${Math.round(9 * devicePixelRatio)}px system-ui, sans-serif`;
        for (let k = Math.ceil(t0 / beat); k * beat < t0 + span; k++) {
          const x = Math.round(((k * beat - t0) / span) * w) + 0.5;
          const bar = k % 4 === 0;
          g.fillStyle = bar ? '#ffffff55' : '#ffffff1c';
          g.fillRect(x, 0, bar ? 2 : 1, h);
          if (bar) { g.fillStyle = '#ffffff88'; g.fillText(String(Math.floor(((k % (deck.duration / beat)) + deck.duration / beat) % (deck.duration / beat) / 4) + 1), x + 3, 10 * devicePixelRatio); }
        }
      }
      // Boucle en cours : la partie qui se répète est éclairée.
      if (deck.beatLoop && s.bpm) {
        const b = 60 / s.bpm, ls = Math.floor(pos / b + 1e-6) * b;
        const lo0 = deck.loopStart ?? ls, lo1 = lo0 + deck.beatLoop * b;
        g.fillStyle = '#3ddc8426';
        g.fillRect(((lo0 - t0) / span) * w, 0, ((lo1 - lo0) / span) * w, h);
      }
      s.hot.forEach((hc, i) => { if (hc !== null && hc > t0 && hc < t0 + span) { g.fillStyle = HOT_COLORS[i]; g.fillRect(Math.round(((hc - t0) / span) * w), 0, 2, h); } });
      g.fillStyle = '#fff';
      g.fillRect(Math.round(w / 2) - 1, 0, 2, h);
    }
  }
  drawPlatter(id, pos);
}

// Platine : plateau et ses points stroboscopiques, vinyle (sillons, reflets fixes), étiquette, bras de lecture.
export function drawPlatter(id, pos) {
  const deck = decks.decks[id];
  const els = deckEls[id];
  const v = els.vinyl;
  const dpr = devicePixelRatio || 1;
  const W = Math.round(v.clientWidth * dpr), H = Math.round(v.clientHeight * dpr);
  if (v.width !== W || v.height !== H) { v.width = W; v.height = H; }
  const g = v.getContext('2d');
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, W, H);
  const R = Math.min(W * 0.86, H) / 2 - 2 * dpr;   // rayon du plateau
  const cx = R + 2 * dpr, cy = H / 2;
  const a = vinylTurns(pos) * 2 * Math.PI;
  const [hi, lo] = DECK_COLORS[id];
  const playing = deck.playing;
  // Halo quand le deck joue.
  if (playing) { g.shadowColor = hi; g.shadowBlur = 14 * dpr; }
  // Plateau métal.
  const metal = g.createRadialGradient(cx - R * 0.3, cy - R * 0.3, R * 0.1, cx, cy, R);
  metal.addColorStop(0, '#5a5e66'); metal.addColorStop(0.7, '#2c2f35'); metal.addColorStop(1, '#17181c');
  g.fillStyle = metal;
  g.beginPath(); g.arc(cx, cy, R, 0, 2 * Math.PI); g.fill();
  g.shadowBlur = 0;
  // Points stroboscopiques sur le bord (tournent avec le plateau).
  g.save(); g.translate(cx, cy); g.rotate(a);
  g.fillStyle = '#c9ccd3';
  for (let k = 0; k < 48; k++) { const t = (k / 48) * 2 * Math.PI; g.fillRect(Math.cos(t) * (R - 4 * dpr) - dpr, Math.sin(t) * (R - 4 * dpr) - dpr, 2 * dpr, 2 * dpr); }
  g.restore();
  // Vinyle : noir, sillons fins.
  const rv = R - 9 * dpr;
  g.fillStyle = '#08080a';
  g.beginPath(); g.arc(cx, cy, rv, 0, 2 * Math.PI); g.fill();
  for (let k = rv * 0.36; k < rv - 2 * dpr; k += 2.2 * dpr) {
    g.strokeStyle = (Math.round(k) % 3) ? '#16161b' : '#1f1f26';
    g.lineWidth = dpr * 0.8;
    g.beginPath(); g.arc(cx, cy, k, 0, 2 * Math.PI); g.stroke();
  }
  // Reflets : la lumière ne tourne pas avec le disque.
  if (g.createConicGradient) {
    const sheen = g.createConicGradient(-Math.PI / 4, cx, cy);
    for (const [p, c] of [[0, '#ffffff00'], [0.07, '#ffffff22'], [0.14, '#ffffff00'], [0.5, '#ffffff00'], [0.57, '#ffffff18'], [0.64, '#ffffff00'], [1, '#ffffff00']]) sheen.addColorStop(p, c);
    g.fillStyle = sheen;
    g.beginPath(); g.arc(cx, cy, rv, 0, 2 * Math.PI); g.arc(cx, cy, rv * 0.36, 0, 2 * Math.PI, true); g.fill();
  }
  // Étiquette (tourne), repère et nom du son.
  g.save(); g.translate(cx, cy); g.rotate(a);
  const rl = rv * 0.34;
  const label = g.createRadialGradient(0, 0, rl * 0.1, 0, 0, rl);
  label.addColorStop(0, hi); label.addColorStop(1, lo);
  g.fillStyle = label;
  g.beginPath(); g.arc(0, 0, rl, 0, 2 * Math.PI); g.fill();
  g.fillStyle = '#ffffffcc';
  g.font = `700 ${Math.round(rl * 0.42)}px system-ui, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(id, 0, -rl * 0.45);
  g.font = `600 ${Math.round(rl * 0.17)}px system-ui, sans-serif`;
  const name = (state.decks[id].name || '').slice(0, 14);
  if (name) g.fillText(name, 0, rl * 0.42);
  g.fillStyle = '#ffffffee';
  g.fillRect(-1.5 * dpr, -rv + 3 * dpr, 3 * dpr, rv * 0.5);   // repère (autocollant) sur le disque
  g.restore();
  // Axe.
  g.fillStyle = '#d7d9de';
  g.beginPath(); g.arc(cx, cy, 3.5 * dpr, 0, 2 * Math.PI); g.fill();
  // Bras : du bord vers le centre à mesure que le son avance (un vrai disque se lit de l'extérieur vers l'intérieur).
  const px = cx + R * 1.02, py = cy - R * 0.86;   // pivot
  // Une boucle n'a ni début ni fin : le bras reste posé au même endroit.
  const prog = !deck.duration ? 0 : state.decks[id].loop ? 0.3 : Math.min(1, pos / deck.duration);
  // Pointe : sur le disque, du côté du pivot ; sans son, le bras est sur son repose-bras, hors du disque.
  const thp = Math.atan2(py - cy, px - cx);
  const stylus = deck.buffer ? rv * (0.93 - 0.52 * prog) : rv * 1.18;
  const ths = thp + (deck.buffer ? 0.62 : 0.95);
  const sx = cx + Math.cos(ths) * stylus, sy = cy + Math.sin(ths) * stylus;
  const ta = Math.atan2(sy - py, sx - px);
  g.strokeStyle = '#000000aa'; g.lineWidth = 6 * dpr; g.lineCap = 'round';
  g.beginPath(); g.moveTo(px + 3 * dpr, py + 4 * dpr); g.lineTo(sx + 3 * dpr, sy + 4 * dpr); g.stroke();   // ombre
  const arm = g.createLinearGradient(px, py, sx, sy);
  arm.addColorStop(0, '#e9ebef'); arm.addColorStop(1, '#9aa0a8');
  g.strokeStyle = arm; g.lineWidth = 3.5 * dpr;
  g.beginPath(); g.moveTo(px, py); g.lineTo(sx, sy); g.stroke();
  g.fillStyle = '#c0c4cb';
  g.save(); g.translate(sx, sy); g.rotate(ta); g.fillRect(-3 * dpr, -5 * dpr, 12 * dpr, 10 * dpr); g.restore();   // tête de lecture
  g.fillStyle = '#3a3d44'; g.beginPath(); g.arc(px, py, 9 * dpr, 0, 2 * Math.PI); g.fill();
  g.fillStyle = '#9aa0a8'; g.beginPath(); g.arc(px, py, 4 * dpr, 0, 2 * Math.PI); g.fill();
  // Main posée : anneau lumineux.
  if (els.held) { g.strokeStyle = '#ffffffaa'; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(cx, cy, rv + 1 * dpr, 0, 2 * Math.PI); g.stroke(); }
}

// ---- Transition automatique ----
// Elle part du deck qui joue vers l'autre. Le style se choisit à côté du bouton (presets ci-dessous) ; par défaut
// (« Automatique ») elle choisit :
// - le moment : la prochaine phrase du morceau qui joue (8 mesures si elle arrive vite, sinon 4), l'autre part pile dessus ;
// - la longueur : 16 mesures si l'arrivant commence calme (une intro), 8 sinon, moins si le morceau qui part se termine avant ;
// - le mix : l'arrivant entre sans basses et un peu filtré, le crossfader va au milieu, les basses s'échangent net
//   sur une mesure à mi-parcours, puis le partant s'éloigne (filtre passe-haut, aigus) et s'arrête.
// Sans tempo connu (synchro impossible) : fondu de quelques secondes, basses échangées en douceur.
// Presets : bars (null : choisi comme ci-dessus), style du mix, moment de l'échange des basses (fraction), fondu sans tempo (s).
export const AUTO_PRESETS = {
  auto: { bars: null, style: 'blend', swap: 0.5, free: 8 },
  long: { bars: 32, style: 'blend', swap: 0.5, free: 16 },
  quick: { bars: 4, style: 'blend', swap: 0.5, free: 4 },
  filter: { bars: 8, style: 'filter', swap: 0.75, free: 8 },
  cut: { bars: 0, style: 'cut', swap: 0, free: 0 },
  brake: { bars: 1, style: 'brake', swap: 0.5, free: 2 },
};
export const autoPreset = () => (AUTO_PRESETS[state.decks.autoPreset] ? state.decks.autoPreset : 'auto');
export let autoX = null;
export const smooth = x => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
export const lerp = (a, b, u) => a + (b - a) * u;

// L'arrivant commence-t-il calme ? Énergie de ses 8 premières mesures (depuis le cue) comparée à celle du morceau entier.
export function introCalm(id) {
  const info = deckInfo[id], s = state.decks[id];
  if (!info || !s.bpm) return false;
  const from = Math.floor(s.cue * info.bins), to = Math.min(info.rms.length, from + Math.round(((8 * 4 * 60) / s.bpm) * info.bins));
  const mean = (a, b) => { let x = 0; for (let k = a; k < b; k++) x += info.rms[k]; return x / Math.max(1, b - a); };
  return to - from > info.bins && mean(from, to) < 0.65 * mean(0, info.rms.length);
}

export function planTransition(from, to, preset = autoPreset()) {
  const P = AUTO_PRESETS[preset] ?? AUTO_PRESETS.auto;
  const F = decks.decks[from], T = decks.decks[to], sf = state.decks[from], st = state.decks[to];
  const now = engine.ctx.currentTime;
  const synced = sf.bpm && st.bpm && sf.sync && st.sync;
  if (!synced) return { from, to, preset, synced: false, startAt: now + 0.1, dur: Math.max(0.05, P.free), bars: 0, wait: 0.1 };
  const bd = 60 / engine.bpm;   // les deux decks suivent le tempo global
  const beats = (F.posAt(now + 0.06) * sf.bpm) / 60;   // position du partant, en temps de son morceau
  let next = Math.ceil((beats + 0.5) / 32) * 32;
  if ((next - beats) * bd > 8) next = Math.ceil((beats + 0.5) / 16) * 16;
  const wait = 0.06 + (next - beats) * bd;
  let bars = P.bars ?? (introCalm(to) ? 16 : 8);
  if (P.style === 'blend' || P.style === 'filter') {
    if (!sf.loop) { const left = (F.duration * sf.bpm) / 60 - next; while (bars > 4 && bars * 4 > left) bars /= 2; }
    if (!st.loop) { const len = (T.duration * st.bpm) / 60 - (st.cue * st.bpm) / 60; while (bars > 4 && bars * 4 > len) bars /= 2; }
  }
  return { from, to, preset, synced: true, startAt: now + wait, dur: Math.max(0.05, bars * 4 * bd), bars, wait };
}

// Réglages de l'arrivant au départ, selon le style.
const AUTO_START = {
  blend: { low: 0, mid: 0.5, high: 0.3, filter: 0.66 },
  filter: { low: 0, mid: 0.5, high: 0.5, filter: 0.2 },
  cut: { low: 0.5, mid: 0.5, high: 0.5, filter: 0.5 },
  brake: { low: 0, mid: 0.5, high: 0.5, filter: 0.5 },
};

export function autoTransition() {
  if (autoX) { cancelAuto(true); return; }
  const A = decks.decks.A, B = decks.decks.B;
  const from = A.playing && !B.playing ? 'A' : B.playing && !A.playing ? 'B' : A.playing && B.playing ? (state.decks.xfade <= 0.5 ? 'A' : 'B') : null;
  if (!from) { toast(t('deck.autoNone'), 3500); return; }
  const to = from === 'A' ? 'B' : 'A';
  const T = decks.decks[to], st = state.decks[to];
  if (!T.buffer) { toast(t('deck.autoLoad', { id: to }), 3500); return; }
  const plan = planTransition(from, to);
  const P = AUTO_PRESETS[plan.preset];
  // L'arrivant part de son cue, ramené sur une mesure (pour tomber en phase).
  if (st.bpm) { const bar = 240 / st.bpm; st.cue = Math.round(st.cue / bar) * bar; }
  if (T.playing) T.pause();
  T.seek(st.cue);
  Object.assign(st, AUTO_START[P.style]);
  T.updateTone();
  T.play(plan.startAt);
  autoX = { ...plan, style: P.style, swapU: P.swap, x0: from === 'A' ? 0 : 1, x1: to === 'A' ? 0 : 1, swapped: false, swapAt: 0, braked: false, timer: setInterval(autoStep, 25) };
  // Coupure nette : le crossfader bascule à l'échantillon près, sur le temps.
  if (P.style === 'cut') {
    const F = decks.decks[from], at = plan.startAt;
    F.xf.gain.setValueAtTime(0, at);
    T.xf.gain.setValueAtTime(1, at);
  }
  $('#deck-auto').classList.add('active');
  autoStep();
  const name = t(`deck.autoP.${plan.preset}`);
  const instant = P.style === 'cut' || P.style === 'brake';
  toast(!plan.synced ? (instant ? t('deck.autoPlanNow', { from, to, name }) : t('deck.autoPlanFree', { from, to, name, s: plan.dur.toFixed(0) }))
    : instant ? t('deck.autoPlanCut', { from, to, name, wait: plan.wait.toFixed(1) })
      : t('deck.autoPlan', { from, to, name, bars: plan.bars, wait: plan.wait.toFixed(1) }), 5000);
}

export function autoStep() {
  const x = autoX;
  if (!x) return;
  const now = engine.ctx.currentTime;
  const u = (now - x.startAt) / x.dur;
  const sf = state.decks[x.from], st = state.decks[x.to];
  const F = decks.decks[x.from], T = decks.decks[x.to];
  if (u >= 1) { finishAuto(); return; }
  if (u >= 0) {
    if (x.style === 'blend') {
      state.decks.xfade = u < 0.4 ? lerp(x.x0, 0.5, smooth(u / 0.4)) : u < 0.7 ? 0.5 : lerp(0.5, x.x1, smooth((u - 0.7) / 0.25));
      st.high = lerp(0.3, 0.5, smooth(u / 0.5));
      st.filter = lerp(0.66, 0.5, smooth(u / 0.45));
      sf.filter = u < 0.65 ? 0.5 : lerp(0.5, 0.8, smooth((u - 0.65) / 0.35));
      sf.high = u < 0.7 ? 0.5 : lerp(0.5, 0.3, smooth((u - 0.7) / 0.3));
    } else if (x.style === 'filter') {
      // L'arrivant s'ouvre (passe-bas qui se lève) pendant que le partant monte au passe-haut, basses échangées aux 3/4.
      state.decks.xfade = u < 0.3 ? lerp(x.x0, 0.5, smooth(u / 0.3)) : u < 0.78 ? 0.5 : lerp(0.5, x.x1, smooth((u - 0.78) / 0.2));
      st.filter = lerp(0.2, 0.5, smooth(u / 0.65));
      sf.filter = u < 0.25 ? 0.5 : lerp(0.5, 0.92, smooth((u - 0.25) / 0.7));
    } else if (x.style === 'cut') {
      state.decks.xfade = x.x1;
    } else if (x.style === 'brake') {
      // Le partant freine sur le temps, l'arrivant prend la place : crossfader au milieu le temps du frein.
      if (!x.braked) { x.braked = true; F.brake(Math.min(2, x.dur * 0.9)); }
      state.decks.xfade = u < 0.5 ? 0.5 : lerp(0.5, x.x1, smooth((u - 0.5) / 0.4));
      if (!x.synced) st.low = u < 0.5 ? 0 : 0.5;
    }
    if (!x.synced && (x.style === 'blend' || x.style === 'filter')) { st.low = lerp(0, 0.5, smooth((u - 0.3) / 0.3)); sf.low = lerp(0.5, 0, smooth((u - 0.4) / 0.3)); }
  }
  // Échange des basses, net, sur une mesure : programmé à l'échantillon près.
  if (x.synced && !x.swapped && x.swapU > 0) {
    const at = x.startAt + x.dur * x.swapU;
    if (at - now < 0.1) {
      x.swapped = true;
      F.low.gain.setValueAtTime(-40, at);
      T.low.gain.setValueAtTime(0, at);
      x.swapAt = at;
    }
  }
  if (x.swapAt && now >= x.swapAt) { sf.low = 0; st.low = 0.5; }
  if (x.style !== 'cut' || u >= 0) decks.updateXfade();
  F.updateTone();
  T.updateTone();
  renderDecks();
  const btn = $('#deck-auto');
  btn.style.setProperty('--p', `${Math.round(Math.max(0, u) * 100)}%`);
  $('#deck-auto-info').textContent = u < 0 ? t('deck.autoIn', { s: (-u * x.dur).toFixed(1) }) : `${x.from} → ${x.to} · ${Math.round(u * 100)}%`;
}

// Fin : le partant s'arrête, ses réglages reviennent au neutre ; l'arrivant reste seul, crossfader de son côté.
export function finishAuto() {
  const x = autoX;
  cancelAuto(false);
  const F = decks.decks[x.from];
  F.pause();
  Object.assign(state.decks[x.from], { low: 0.5, mid: 0.5, high: 0.5, filter: 0.5 });
  Object.assign(state.decks[x.to], { low: 0.5, mid: 0.5, high: 0.5, filter: 0.5 });
  state.decks.xfade = x.x1;
  decks.update();
  renderDecks();
  save();
  toast(t('deck.autoDone', { to: x.to }), 2500);
}

// Un geste de l'utilisateur sur les platines reprend la main : la transition s'arrête là où elle en est.
export function cancelAuto(manual) {
  if (!autoX) return;
  clearInterval(autoX.timer);
  if (manual && autoX.swapAt > engine.ctx.currentTime) {   // échange des basses programmé : annulé
    for (const id of DECK_IDS) decks.decks[id].low.gain.cancelScheduledValues(engine.ctx.currentTime);
  }
  if (manual && autoX.style === 'cut' && autoX.startAt > engine.ctx.currentTime) {   // bascule programmée : annulée
    for (const id of DECK_IDS) decks.decks[id].xf.gain.cancelScheduledValues(engine.ctx.currentTime);
  }
  autoX = null;
  $('#deck-auto').style.removeProperty('--p');
  $('#deck-auto').classList.remove('active');
  $('#deck-auto-info').textContent = '';
  if (manual) { decks.update(); save(); }
}

export function renderDecks() {
  onDecksRendered();
  if (!deckEls.A) return;
  const bank = samplerBank();
  for (const id of DECK_IDS) {
    const s = state.decks[id];
    const deck = decks.decks[id];
    const els = deckEls[id];
    const waiting = deckAwaitsFolder(id);
    els.name.textContent = s.name ? (waiting ? t('deck.awaitsFolder', { name: s.name }) : s.name) : t('deck.empty');
    els.name.classList.toggle('hint', !s.name || waiting);
    const rate = deck.baseRate();
    els.bpm.textContent = s.bpm ? `${Math.round(s.bpm * rate * 10) / 10} BPM` : t('deck.bpmUnknown');
    els.play.textContent = '';
    els.play.dataset.icon = deck.playing ? 'pause' : 'play';
    els.play.classList.add('icon-only');
    els.play.classList.toggle('active', deck.playing);
    els.sync.classList.toggle('active', s.sync);
    els.pfl.classList.toggle('active', s.pfl);
    els.sync.disabled = !s.bpm;
    els.loop.classList.toggle('active', s.loop);
    // Pads : leur mode, leur texte, leur couleur.
    for (const b of els.modes) b.classList.toggle('active', b.dataset.mode === s.padMode);
    els.el.dataset.padMode = s.padMode;
    els.pads.forEach((b, i) => {
      const l = padLabel(id, i);
      b.firstChild.textContent = l.text;
      b.title = l.title;
      b.classList.toggle('lit', padLit(id, i));
      b.classList.toggle('empty', !!l.empty);
      b.style.setProperty('--c', s.padMode === 'hot' ? HOT_COLORS[i] : l.color ?? '');
      b.disabled = s.padMode === 'loop' && !s.bpm;
    });
    els.help.textContent = t(`deck.mode.${s.padMode}.help`);
    els.sbank.hidden = s.padMode !== 'sampler';
    const sel = els.sbank.querySelector('select');
    if (sel.options.length !== BANKS) { sel.replaceChildren(); for (let b = 0; b < BANKS; b++) { const nm = bankName(b); sel.add(new Option(`${b + 1}${nm ? ` · ${nm}` : ''}`, b)); } }
    sel.value = bank;
    els.pitch.value = s.pitch;
    els.pitch.disabled = s.sync && !!s.bpm;
    els.pitchLabel.textContent = s.sync && s.bpm ? `${rate >= 1 ? '+' : ''}${((rate - 1) * 100).toFixed(1)}%` : `${s.pitch >= 0 ? '+' : ''}${(s.pitch * 100).toFixed(1)}%`;
    els.vol.value = s.vol;
    els.volLabel.textContent = `${Math.round(s.vol * 100)}%`;
    for (const [k, knob] of els.knobs) {
      const p = s[k];
      knob.querySelector('.arc').setAttribute('d', p > 0.001 ? arcPath(p) : '');
      knob.querySelector('.value').textContent = k === 'filter' ? (Math.abs(p - 0.5) < 0.02 ? '—' : p < 0.5 ? 'LP' : 'HP') : p < 0.02 ? 'kill' : `${p > 0.5 ? '+' : ''}${Math.round((p - 0.5) * 24)}`;
    }
  }
  $('#deck-xfade').value = state.decks.xfade;
  const ap = $('#deck-auto-preset');
  ap.value = autoPreset();
  ap.title = t(`deck.autoP.${ap.value}.title`);
  ap.disabled = !!autoX;
  renderPhones();
  renderMusic();
}
