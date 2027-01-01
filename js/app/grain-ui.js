// Fenêtre Nuage de grains (js/granular.js) : un son (le bloc audio sélectionné, prise ou bloc rendu, ou un pad de la
// banque jouée) changé en nuage de grains. Écouter, puis Générer : un bloc audio à la tête de lecture, sur une piste
// libre. Le bloc garde ses réglages et son son d'origine : sélectionné, la fenêtre les reprend, et « Appliquer au bloc »
// le recalcule (même graine, même nuage).
import { GRAIN_BARS, GRAIN_DIRS, GRAIN_RANGES, mergeGrain, renderGrains } from '../granular.js';
import { t } from '../i18n.js';
import { catColor } from '../library.js';
import { encodeWav } from '../recorder.js';
import * as store from '../storage.js';
import { BEATS_PER_BAR } from '../timeline.js';
import { $, engine, state, timeline, wm } from './core.js';
import { freeLanes } from './gen.js';
import { renderLibrary } from './library-ui.js';
import { toast } from './misc.js';
import { save } from './save.js';
import { bufferCache, loadPad } from './sounds.js';
import { ensureBuffer, growSong, renderTl, tlSel, trackName } from './tl.js';
import { tlSelect } from './tl-select.js';

// Source : -1 = le bloc audio sélectionné (ou le dernier choisi), sinon un pad de la banque jouée.
export const defaultGrainState = () => ({ ...mergeGrain(null), srcPad: -1 });
export function mergeGrainState(saved) {
  const v = { ...mergeGrain(saved), srcPad: -1 };
  if (Number.isInteger(saved?.srcPad) && saved.srcPad >= -1 && saved.srcPad < 40) v.srcPad = saved.srcPad;
  return v;
}
const settings = () => { const { srcPad, ...s } = state.grain; return mergeGrain(s); };

let grainClipId = null;
const findClip = id => {
  for (const [track, tr] of state.tl.tracks.entries()) { const clip = tr.clips.find(c => c.id === id); if (clip) return { track, clip }; }
  return null;
};
// Le bloc audio visé : le bloc sélectionné s'il est audio, sinon le dernier choisi. Un bloc déjà en grains rend ses réglages.
export function grainTarget() {
  const c = tlSel?.clip;
  if (c && !c.type && c.sampleId && c.id !== grainClipId) {
    grainClipId = c.id;
    if (c.grain) Object.assign(state.grain, mergeGrain(c.grain), { srcPad: -1 });
  }
  return grainClipId ? findClip(grainClipId) : null;
}
// Ouvre la fenêtre sur un bloc (menu du bloc).
export function openGrain(track, clip) {
  tlSelect(track, clip);
  grainClipId = clip.id;
  if (clip.grain) Object.assign(state.grain, mergeGrain(clip.grain));
  state.grain.srcPad = -1;
  wm.toggle('grain', true);
  renderTl();
  renderGrainWin();
}

// Son source : { id, name, buffer } (le bloc en grains repart de son son d'origine).
async function source() {
  if (state.grain.srcPad >= 0) {
    const pad = state.banks[state.bank]?.[state.grain.srcPad];
    if (!pad) return null;
    await loadPad(pad);
    return pad.buffer ? { id: pad.sampleId, name: pad.name, buffer: pad.buffer } : null;
  }
  const target = grainTarget();
  if (!target) return null;
  const id = target.clip.grain?.src ?? target.clip.sampleId;
  const buffer = await ensureBuffer(id);
  return buffer ? { id, name: target.clip.name ?? '', buffer } : null;
}
const bpmAt = b => timeline.tempo.bpmAt(Math.max(0, b));
// Rendu (même fréquence que le moteur), `bars` mesures au tempo de l'endroit.
export async function grainBuffer(at = state.tl.playhead) {
  const src = await source();
  if (!src) return null;
  const s = settings(), sr = engine.ctx.sampleRate, sec = s.bars * BEATS_PER_BAR * 60 / bpmAt(at);
  const chans = [...Array(Math.min(2, src.buffer.numberOfChannels)).keys()].map(c => src.buffer.getChannelData(c));
  const { left, right } = renderGrains(chans, src.buffer.sampleRate, s, sec, sr);
  const buf = engine.ctx.createBuffer(2, left.length, sr);
  buf.copyToChannel(left, 0);
  buf.copyToChannel(right, 1);
  return { buffer: buf, src };
}

let preview = null;
export function stopGrainPreview() {
  if (!preview) return false;
  try { preview.stop(); } catch { /* déjà fini */ }
  preview = null;
  $('#grain-listen')?.classList.remove('active');
  return true;
}
export async function previewGrain() {
  if (stopGrainPreview()) return;
  const res = await grainBuffer();
  if (!res) { toast(t('grain.noSource'), 3500); return; }
  const src = engine.ctx.createBufferSource();
  src.buffer = res.buffer;
  src.connect(engine.master);
  src.start(engine.ctx.currentTime + 0.05);
  src.onended = () => { if (preview === src) stopGrainPreview(); };
  preview = src;
  $('#grain-listen')?.classList.add('active');
}

function keep(buf, name) {
  const id = `rec:${crypto.randomUUID()}`;
  bufferCache.set(id, buf);
  store.saveSample(id, { name, data: encodeWav([0, 1].map(c => buf.getChannelData(c)), buf.sampleRate) }).then(renderLibrary).catch(err => console.warn('Grains', err));
  return id;
}

// Générer : un nouveau bloc à la tête de lecture, sur une piste libre.
export async function generateGrainClip() {
  stopGrainPreview();
  const start = Math.max(0, state.tl.playhead), res = await grainBuffer(start);
  if (!res) { toast(t('grain.noSource'), 3500); return null; }
  const s = settings(), len = s.bars * BEATS_PER_BAR, lanes = freeLanes(start, len, 1);
  if (!lanes) return null;
  const j = lanes[0], name = `${t('grain.clipName')} ${res.src.name}`.trim().slice(0, 24);
  const clip = { id: crypto.randomUUID(), start, len, sampleId: keep(res.buffer, name), name, cat: 'fx', color: catColor('fx'), bpm: bpmAt(start), loop: false, grain: { src: res.src.id, ...s } };
  const dst = state.tl.tracks[j];
  if (!dst.clips.length && !dst.name) dst.name = t('grain.trackName');
  dst.clips.push(clip);
  growSong(clip);
  timeline.updateTrack(j);
  grainClipId = clip.id;
  renderTl();
  save();
  renderLibrary();
  renderGrainWin();
  toast(t('grain.done', { track: trackName(j), bar: Math.floor(start / BEATS_PER_BAR) + 1 }), 4000);
  return { track: j, clip };
}

// Appliquer au bloc en grains visé : recalculé avec les réglages de la fenêtre (son d'origine gardé).
export async function applyGrain() {
  stopGrainPreview();
  const target = grainTarget();
  if (!target?.clip.grain) return null;
  state.grain.srcPad = -1;
  const res = await grainBuffer(target.clip.start), ref = findClip(target.clip.id);
  if (!res || !ref) return null;
  const { clip, track } = ref, s = settings();
  clip.sampleId = keep(res.buffer, clip.name ?? t('grain.clipName'));
  clip.grain = { src: res.src.id, ...s };
  clip.len = s.bars * BEATS_PER_BAR;
  clip.bpm = bpmAt(clip.start);
  growSong(clip);
  timeline.updateTrack(track);
  renderTl();
  save();
  renderGrainWin();
  toast(t('grain.applied', { track: trackName(track) }), 3500);
  return { track, clip };
}

// ---- Fenêtre ----

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const field = (label, input) => el('label', {}, el('span', { textContent: label }), input);
function onChange() { stopGrainPreview(); save(); renderGrainWin(); }
const fmt = (k, v) => (k === 'size' ? `${v} ms` : k === 'density' ? t('grain.perSec', { n: v }) : k === 'pitch' ? `${v > 0 ? '+' : ''}${v}` : k === 'spread' ? `± ${v}` : k === 'drift' ? `${v > 0 ? '+' : ''}${Math.round(v * 100)} %` : `${Math.round(v * 100)} %`);

export function buildGrainWin() {
  const box = $('#grain');
  if (!box) return;
  const row = (...els) => el('div', { className: 'gen-row' }, ...els);
  const srcSel = el('select', { id: 'grain-src' });
  srcSel.addEventListener('change', () => { state.grain.srcPad = +srcSel.value; onChange(); });
  const sel = (key, options) => {
    const s = el('select');
    s.dataset.key = key;
    for (const [v, text] of options) s.add(new Option(text, v));
    s.addEventListener('change', () => { state.grain[key] = key === 'dir' ? s.value : +s.value; onChange(); });
    return field(t(`grain.${key}`), s);
  };
  const range = key => {
    const [min, max, step] = GRAIN_RANGES[key];
    const r = el('input', { type: 'range', min, max, step });
    r.dataset.key = key;
    r.addEventListener('input', () => { state.grain[key] = +r.value; r.nextElementSibling.textContent = fmt(key, +r.value); });
    r.addEventListener('change', onChange);
    return el('label', {}, el('span', { textContent: t(`grain.${key}`) }), r, el('output', { className: 'tex-val' }));
  };
  const seed = el('input', { id: 'grain-seed', type: 'number', min: 1, step: 1 });
  seed.addEventListener('change', () => { state.grain.seed = Math.max(1, Math.round(+seed.value) || 1); onChange(); });
  seed.addEventListener('keydown', e => e.stopPropagation());
  const dice = el('button', { className: 'icon-only', title: t('tex.diceTitle') });
  dice.dataset.icon = 'dice';
  dice.addEventListener('click', () => { state.grain.seed = 1 + Math.floor(Math.random() * 99999); onChange(); });   // seule l'interface tire au hasard
  const listen = el('button', { id: 'grain-listen', textContent: t('gen.listen') });
  listen.dataset.icon = 'play';
  listen.addEventListener('click', previewGrain);
  const go = el('button', { id: 'grain-go', className: 'primary', textContent: t('gen.go') });
  go.dataset.icon = 'plus';
  go.addEventListener('click', generateGrainClip);
  const apply = el('button', { id: 'grain-apply', textContent: t('grain.apply'), title: t('grain.applyTitle') });
  apply.dataset.icon = 'save';
  apply.addEventListener('click', applyGrain);
  const actions = row(listen, go, apply);
  actions.classList.add('gen-actions');
  box.append(
    el('p', { className: 'hint', textContent: t('grain.intro') }),
    row(field(t('grain.src'), srcSel), el('span', { className: 'hint grain-target' })),
    row(range('size'), range('density')),
    row(range('pos'), range('drift'), range('spray')),
    row(range('pitch'), range('spread'), sel('dir', GRAIN_DIRS.map(d => [d, t(`grain.dir.${d}`)]))),
    row(range('width'), sel('bars', GRAIN_BARS.map(n => [n, t('tl.bars', { n })])), el('label', {}, el('span', { textContent: t('tex.seed') }), seed, dice)),
    actions);
  renderGrainWin();
}

export function renderGrainWin() {
  const box = $('#grain');
  if (!box?.firstChild) return;
  const target = grainTarget(), g = state.grain;
  const srcSel = $('#grain-src');
  srcSel.replaceChildren(new Option(t('grain.srcBlock'), -1), ...(state.banks[state.bank] ?? []).map((p, k) => (p ? new Option(`${t('grain.srcPad', { n: k + 1 })} · ${p.name ?? ''}`, k) : null)).filter(Boolean));
  srcSel.value = String(g.srcPad);
  if (srcSel.selectedIndex < 0) { g.srcPad = -1; srcSel.value = '-1'; }
  for (const r of box.querySelectorAll('input[type=range][data-key]')) { r.value = g[r.dataset.key]; r.nextElementSibling.textContent = fmt(r.dataset.key, g[r.dataset.key]); }
  for (const s of box.querySelectorAll('select[data-key]')) s.value = String(g[s.dataset.key]);
  $('#grain-seed').value = g.seed;
  box.querySelector('.grain-target').textContent = g.srcPad >= 0 ? '' : target ? t(target.clip.grain ? 'grain.targetGrain' : 'grain.target', { name: target.clip.name ?? '', track: trackName(target.track) }) : t('grain.noSource');
  $('#grain-apply').hidden = !(g.srcPad < 0 && target?.clip.grain);
}
