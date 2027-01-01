// Recettes : un son fabriqué par un outil garde les réglages qui l'ont fait, pour être modifié plus tard dans cet outil.
// Outils : designer de kick (vers la bibliothèque, vers un pad), texture, montée (chaque élément).
// state.recipes = { [identifiant du son]: { tool, data } } (vos sons « user: » sont aussi gardés avec vos éléments).
//
// Modifier (menu d'un bloc, fiche du son, menu de la bibliothèque) : l'outil s'ouvre avec la recette, un bandeau
// « En modification : nom · Appliquer · Annuler » apparaît. Appliquer recalcule le son : s'il ne sert qu'à un endroit,
// il est remplacé ; s'il sert à plusieurs, Ravebench demande « Modifier partout » ou « Seulement ici » (une variante :
// un nouveau son, à l'endroit d'où on l'a ouvert). Annuler rend à l'outil ses réglages d'avant.
// Le son modifié est un nouveau fichier ; l'ancien reste : Ctrl+Z rend aux blocs, pads et cases leur ancien son (vos
// sons de la bibliothèque gardent la nouvelle version). Les recettes des sons plus utilisés partent au chargement.
// Coût : rien pendant la lecture ; un rendu hors temps réel à chaque Appliquer.
import { buildupParts, mergeBuildup } from '../buildup.js';
import { renderKick as synthKick } from '../kickdesign.js';
import { t } from '../i18n.js';
import { encodeWav } from '../recorder.js';
import { mergeTexture, renderTexture } from '../textures.js';
import * as store from '../storage.js';
import { engine, state, timeline, wm } from './core.js';
import { renderLibrary } from './library-ui.js';
import { toast } from './misc.js';
import { save } from './save.js';
import { bufferCache } from './sounds.js';
import { renderTl } from './tl.js';
import { soundUsage } from './sound-info.js';

export const RECIPE_TOOLS = ['kick', 'texture', 'buildup'];
const clone = x => JSON.parse(JSON.stringify(x));

/** Recettes valides d'une sauvegarde. */
export function cleanRecipes(saved) {
  const out = {};
  for (const [id, r] of Object.entries(saved && typeof saved === 'object' ? saved : {})) {
    if (typeof id !== 'string' || !/^(user|rec):/.test(id) || id.length > 200 || !RECIPE_TOOLS.includes(r?.tool) || !r.data || typeof r.data !== 'object') continue;
    out[id] = { tool: r.tool, data: r.data };
  }
  return out;
}
export const recipeOf = sampleId => (sampleId && state.recipes?.[sampleId]) || null;
/** Note la recette d'un son qu'un outil vient de faire. */
export function recordRecipe(sampleId, tool, data) {
  if (!sampleId) return;
  state.recipes ??= {};
  state.recipes[sampleId] = { tool, data: clone(data) };
}

// ---------- Ce que chaque outil sait faire : ses réglages, les recharger, calculer le son ----------

const mono2 = data => { const b = engine.ctx.createBuffer(2, data.length, engine.ctx.sampleRate); b.copyToChannel(data, 0); b.copyToChannel(data, 1); return b; };
const TOOLS = {
  kick: {
    win: 'kick',
    snapshot: () => ({ params: clone(state.kick.params), expert: !!state.kick.expert }),
    load: d => { state.kick.params = { ...state.kick.params, ...clone(d.params) }; state.kick.expert = !!d.expert; },
    render: async d => mono2(await synthKick({ ...state.kick.params, ...d.params }, engine.ctx.sampleRate)),
    name: () => t('kick.title'),
  },
  texture: {
    win: 'texture',
    snapshot: () => ({ ...clone(state.texture), bpm: state.bpm }),
    load: d => { state.texture = mergeTexture(d); },
    render: async d => {
      const sr = engine.ctx.sampleRate, s = mergeTexture(d);
      const { left, right } = renderTexture(s.kind === 'steps' ? { ...s, bpm: d.bpm || state.bpm } : s, sr);
      const b = engine.ctx.createBuffer(2, left.length, sr);
      b.copyToChannel(left, 0);
      b.copyToChannel(right, 1);
      return b;
    },
    name: () => t('tex.title'),
  },
  buildup: {
    win: 'buildup',
    snapshot: () => clone(state.buildup),
    load: d => { state.buildup = mergeBuildup(d); },
    // Un élément de la montée (d.part), au tempo où elle a été faite, avec le kick d'alors pour le roulement de kick.
    render: async d => {
      const sr = engine.ctx.sampleRate;
      const kick = d.kick ? await synthKick(d.kick, sr) : null;
      const parts = await buildupParts(mergeBuildup(d), d.bpm || state.bpm, sr, kick);
      return parts.find(p => p.id === d.part)?.buffer ?? null;
    },
    name: () => t('bu.title'),
  },
};
export const toolName = tool => TOOLS[tool]?.name() ?? tool;

// ---------- Modifier ----------

// Session en cours : { sampleId, tool, name, before (réglages de l'outil avant), clipId (bloc d'où on l'a ouvert) }.
export let recipeEdit = null;

/** Ouvre l'outil d'un son avec sa recette. `clipId` : le bloc d'où on l'ouvre (pour « Seulement ici »). */
export function editRecipe(sampleId, name, clipId = null) {
  const r = recipeOf(sampleId);
  const tool = TOOLS[r?.tool];
  if (!tool) return false;
  if (recipeEdit) cancelRecipe(false);
  recipeEdit = { sampleId, tool: r.tool, name, before: tool.snapshot(), clipId, data: r.data };
  tool.load(r.data);
  wm.toggle(tool.win, true);
  refreshTool(r.tool);
  renderRecipeBand();
  return true;
}
const refreshers = {};
/** Chaque outil branche son rafraîchissement (après un chargement de réglages). */
export const onRecipeLoad = (tool, fn) => { refreshers[tool] = fn; };
const refreshTool = tool => refreshers[tool]?.();

/** Annuler : l'outil reprend ses réglages d'avant. */
export function cancelRecipe(render = true) {
  if (!recipeEdit) return;
  const { tool, before } = recipeEdit;
  recipeEdit = null;
  TOOLS[tool].load(before);
  if (render) { refreshTool(tool); renderRecipeBand(); }
}

/**
 * Appliquer : le son recalculé avec les réglages de l'outil. `scope` : 'all' (partout), 'here' (seulement le bloc
 * d'où on l'a ouvert, ou une variante dans la bibliothèque), ou null (demandé s'il sert à plusieurs endroits).
 * -> { sampleId, scope } | null
 */
export async function applyRecipe(scope = null) {
  const e = recipeEdit;
  if (!e) return null;
  const tool = TOOLS[e.tool];
  const uses = soundUsage({ sampleId: e.sampleId });
  if (!scope) scope = uses.length > 1 ? await askScope(uses.length) : 'all';
  if (!scope) return null;
  const data = e.tool === 'buildup' ? { ...tool.snapshot(), bpm: e.data.bpm, kick: e.data.kick, part: e.data.part } : tool.snapshot();
  toast(t('recipe.rendering'), 20000);
  const buf = await tool.render(data);
  if (!buf) { toast(t('recipe.fail'), 3000); return null; }
  // Un nouveau fichier, de la même famille (vos sons : « user: », sons du projet : « rec: »).
  const newId = `${e.sampleId.startsWith('user:') ? 'user' : 'rec'}:${crypto.randomUUID()}`;
  bufferCache.set(newId, buf);
  await store.saveSample(newId, { name: e.name, data: encodeWav([0, 1].map(c => buf.getChannelData(Math.min(c, buf.numberOfChannels - 1))), buf.sampleRate) });
  recordRecipe(newId, e.tool, data);
  replaceSound(e.sampleId, newId, buf, scope === 'all' ? null : e.clipId, e.name);
  recipeEdit = null;
  TOOLS[e.tool].load(e.before);
  refreshTool(e.tool);
  renderRecipeBand();
  save();
  renderTl();
  renderLibrary();
  toast(t(scope === 'all' ? 'recipe.appliedAll' : 'recipe.appliedHere', { name: e.name, n: uses.length }), 3500);
  return { sampleId: newId, scope };
}

// Remplace un son par un autre : partout (onlyClip null), ou dans un seul bloc (une variante rejoint alors vos sons
// s'il venait de vos sons). Les blocs d'un coup prennent la longueur du nouveau son.
function replaceSound(oldId, newId, buf, onlyClip, name) {
  const fitLen = c => { if (!c.loop && !c.warp) c.len = Math.max(1, Math.ceil(buf.duration / timeline.beatDur - 1e-3)); };
  for (const tr of state.tl.tracks) for (const c of tr.clips) {
    if (c.sampleId !== oldId || (onlyClip && c.id !== onlyClip)) continue;
    c.sampleId = newId;
    fitLen(c);
  }
  const u = state.userSounds.find(s => s.sampleId === oldId);
  if (onlyClip) {
    if (u) state.userSounds.push({ ...u, sampleId: newId, name: t('recipe.variantName', { name }).slice(0, 40) });
    return;
  }
  for (const bank of state.banks) for (const p of bank) if (p?.sampleId === oldId) { p.sampleId = newId; p.buffer = buf; }
  for (const row of state.launcher.slots) for (const c of row) if (c?.sampleId === oldId) c.sampleId = newId;
  for (const m of state.userMotifs) for (const p of m.pads) if (p.snap.sampleId === oldId) p.snap.sampleId = newId;
  if (u) u.sampleId = newId;
  for (let i = 0; i < state.tl.tracks.length; i++) timeline.updateTrack(i);
}

// « Modifier partout » ou « Seulement ici » (le son sert à `n` endroits). -> 'all' | 'here' | null
let scopeBox = null;
function askScope(n) {
  return new Promise(resolve => {
    scopeBox?.remove();
    const box = scopeBox = document.createElement('div');
    box.className = 'clip-menu recipe-scope';
    box.setAttribute('role', 'dialog');
    const esc = e => { if (e.key === 'Escape') done(null); };
    const done = v => { box.remove(); scopeBox = null; removeEventListener('keydown', esc); resolve(v); };
    addEventListener('keydown', esc);
    box.append(Object.assign(document.createElement('div'), { className: 'cm-head', textContent: t('recipe.scopeTitle', { n }) }));
    const btn = (label, v, cls = '') => { const b = Object.assign(document.createElement('button'), { className: `cm-item ${cls}`, textContent: label }); b.addEventListener('click', () => done(v)); box.appendChild(b); return b; };
    btn(t('recipe.scopeAll', { n }), 'all', 'recipe-all');
    btn(recipeEdit?.clipId ? t('recipe.scopeHere') : t('recipe.scopeVariant'), 'here', 'recipe-here');
    btn(t('motif.cancel'), null, 'recipe-no');
    document.body.appendChild(box);
    box.style.left = `${Math.max(8, innerWidth / 2 - box.offsetWidth / 2)}px`;
    box.style.top = `${Math.max(8, innerHeight / 3)}px`;
  });
}

// ---------- Bandeau dans la fenêtre de l'outil ----------

export function renderRecipeBand() {
  for (const tool of RECIPE_TOOLS) {
    const win = document.querySelector(`section[data-win="${TOOLS[tool].win}"]`);
    if (!win) continue;
    let band = win.querySelector('.recipe-band');
    const on = recipeEdit?.tool === tool;
    if (!on) { band?.remove(); continue; }
    if (!band) {
      band = document.createElement('div');
      band.className = 'acid-block recipe-band';
      const name = document.createElement('span');
      const ok = Object.assign(document.createElement('button'), { className: 'primary recipe-apply', textContent: t('recipe.apply') });
      ok.dataset.icon = 'save';
      ok.title = t('recipe.applyTitle');
      ok.addEventListener('click', () => applyRecipe());
      const no = Object.assign(document.createElement('button'), { className: 'recipe-cancel', textContent: t('motif.cancel') });
      no.dataset.icon = 'undo';
      no.title = t('recipe.cancelTitle');
      no.addEventListener('click', () => cancelRecipe());
      band.append(name, ok, no);
      win.querySelector('.section-title')?.after(band);
    }
    band.querySelector('span').textContent = t(tool === 'buildup' ? 'recipe.editingPart' : 'recipe.editing', { name: recipeEdit.name });
  }
}
