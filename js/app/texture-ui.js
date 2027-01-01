// Fenêtre Textures organiques (js/textures.js) : boue, eau, gouttes, souffle, bois, cris lointains, insectes, tirés
// d'une graine. Écouter, puis Générer : la texture devient un bloc audio sur une piste libre, à la tête de lecture,
// enregistré avec le projet comme une prise.
import { t } from '../i18n.js';
import { onRecipeLoad, recordRecipe } from './recipes.js';
import { catColor } from '../library.js';
import { encodeWav } from '../recorder.js';
import * as store from '../storage.js';
import { BEATS_PER_BAR } from '../timeline.js';
import { TEXTURE_KINDS, TEXTURE_ONLY, TEXTURE_RANGES, renderTexture } from '../textures.js';
import { $, engine, state, timeline } from './core.js';
import { freeLanes } from './gen.js';
import { renderLibrary } from './library-ui.js';
import { toast } from './misc.js';
import { save } from './save.js';
import { bufferCache } from './sounds.js';
import { growSong, renderTl, trackName } from './tl.js';

// Rendu en AudioBuffer (même fréquence que le moteur).
export function textureBuffer(s = state.texture) {
  // Petits pas : au tempo du morceau à la tête de lecture (points de tempo compris).
  const sr = engine.ctx.sampleRate, { left, right } = renderTexture(s.kind === 'steps' ? { ...s, bpm: timeline.tempo.bpmAt(Math.max(0, state.tl.playhead)) } : s, sr);
  const buf = engine.ctx.createBuffer(2, left.length, sr);
  buf.copyToChannel(left, 0);
  buf.copyToChannel(right, 1);
  return buf;
}

let preview = null;
export function stopTexturePreview() {
  if (!preview) return false;
  try { preview.stop(); } catch { /* déjà fini */ }
  preview = null;
  $('#tex-listen')?.classList.remove('active');
  return true;
}
export function previewTexture() {
  if (stopTexturePreview()) return;
  const src = engine.ctx.createBufferSource();
  src.buffer = textureBuffer();
  src.connect(engine.master);
  src.start(engine.ctx.currentTime + 0.05);
  src.onended = () => { if (preview === src) stopTexturePreview(); };
  preview = src;
  $('#tex-listen')?.classList.add('active');
}

// Générer : un bloc audio à la tête de lecture, sur la première piste libre.
export function generateTextureClip() {
  stopTexturePreview();
  const s = state.texture, bd = 60 / state.bpm, T = timeline.tempo;
  const buf = textureBuffer(s);
  // (points de tempo : longueur mesurée sur la carte, le son garde sa vitesse)
  const start = Math.max(0, state.tl.playhead), len = Math.max(1, Math.ceil((T.constant ? buf.duration / bd : T.beat(T.sec(start) + buf.duration) - start) - 1e-3));
  const lanes = freeLanes(start, len, 1);
  if (!lanes) return null;
  const j = lanes[0];
  const id = `rec:${crypto.randomUUID()}`;
  const name = `${t(`tex.kind.${s.kind}`)} #${s.seed}`.slice(0, 24);
  bufferCache.set(id, buf);
  recordRecipe(id, 'texture', { ...state.texture, bpm: timeline.tempo.bpmAt(Math.max(0, state.tl.playhead)) });
  const clip = { id: crypto.randomUUID(), start, len, sampleId: id, name, cat: 'fx', color: catColor('fx'), bpm: T.constant ? state.bpm : 0, loop: false };
  const dst = state.tl.tracks[j];
  if (!dst.clips.length) dst.name = t('tex.trackName');
  dst.clips.push(clip);
  growSong(clip);
  timeline.updateTrack(j);
  renderTl();
  save();
  toast(t('tex.done', { track: trackName(j), bar: Math.floor(start / BEATS_PER_BAR) + 1 }), 4000);
  store.saveSample(id, { name, data: encodeWav([0, 1].map(c => buf.getChannelData(c)), buf.sampleRate) }).then(renderLibrary).catch(err => console.warn('Texture', err));
  renderLibrary();
  return { track: j, clip };
}

// ---- Fenêtre ----

const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const field = (label, input) => el('label', {}, el('span', { textContent: label }), input);
function onChange() { stopTexturePreview(); save(); renderTextureWin(); }

export function buildTextureWin() {
  onRecipeLoad('texture', () => { stopTexturePreview(); renderTextureWin(); });
  const box = $('#texture');
  if (!box) return;
  const row = (...els) => el('div', { className: 'gen-row' }, ...els);
  const kind = el('select', { id: 'tex-kind' });
  for (const k of TEXTURE_KINDS) kind.add(new Option(t(`tex.kind.${k}`), k));
  kind.addEventListener('change', () => { state.texture.kind = kind.value; onChange(); });
  const seed = el('input', { id: 'tex-seed', type: 'number', min: 1, step: 1 });
  seed.addEventListener('change', () => { state.texture.seed = Math.max(1, Math.round(+seed.value) || 1); onChange(); });
  seed.addEventListener('keydown', e => e.stopPropagation());
  const dice = el('button', { id: 'tex-dice', className: 'icon-only', title: t('tex.diceTitle') });
  dice.dataset.icon = 'dice';
  dice.addEventListener('click', () => { state.texture.seed = 1 + Math.floor(Math.random() * 99999); onChange(); });   // seule l'interface tire au hasard : le rendu vient de la graine
  const range = key => {
    const [min, max, step] = TEXTURE_RANGES[key];
    const r = el('input', { type: 'range', min, max, step });
    r.dataset.key = key;
    r.addEventListener('input', () => { state.texture[key] = +r.value; renderTextureValues(); });
    r.addEventListener('change', onChange);
    return el('label', {}, el('span', { textContent: t(`tex.${key}`) }), r, el('output', { className: 'tex-val' }));
  };
  const listen = el('button', { id: 'tex-listen', textContent: t('gen.listen') });
  listen.dataset.icon = 'play';
  listen.addEventListener('click', previewTexture);
  const go = el('button', { id: 'tex-go', className: 'primary', textContent: t('gen.go') });
  go.dataset.icon = 'plus';
  go.addEventListener('click', generateTextureClip);
  const actions = row(listen, go);
  actions.classList.add('gen-actions');
  box.append(
    el('p', { className: 'hint', textContent: t('tex.intro') }),
    row(field(t('tex.kind'), kind), el('label', {}, el('span', { textContent: t('tex.seed') }), seed, dice)),
    row(range('dur'), range('density')),
    row(range('pitch'), range('distance')),
    row(range('period'), range('force')),
    row(range('pebbles'), range('foliage')),
    actions);
  renderTextureWin();
}

function renderTextureValues() {
  const box = $('#texture'), s = state.texture;
  for (const r of box.querySelectorAll('input[type=range][data-key]')) {
    const k = r.dataset.key, v = s[k];
    r.nextElementSibling.textContent = k === 'dur' || k === 'period' ? `${v} s` : k === 'pitch' ? `${v > 0 ? '+' : ''}${v}` : `${Math.round(v * 100)} %`;
    r.parentElement.hidden = !!TEXTURE_ONLY[k] && !TEXTURE_ONLY[k].includes(s.kind);   // réglages d'une seule sorte
  }
}

export function renderTextureWin() {
  const box = $('#texture');
  if (!box?.firstChild) return;
  const s = state.texture;
  $('#tex-kind').value = s.kind;
  $('#tex-seed').value = s.seed;
  for (const r of box.querySelectorAll('input[type=range][data-key]')) r.value = s[r.dataset.key];
  renderTextureValues();
}
