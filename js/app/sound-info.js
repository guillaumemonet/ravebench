// Fiche d'un son de la bibliothèque (clic droit › Informations…) : nature, rangement, tempo, tonalité, longueur,
// étiquettes, origine, et « Utilisé dans » (blocs de la timeline, pads, cases du lanceur, platines, découpeur, motifs) ;
// un clic sur un usage y mène. Actions : Écouter, Dupliquer (motif), Retirer (vos sons et vos motifs, avec un
// avertissement s'il sert quelque part).
// Coût : l'inventaire des usages est fait à l'ouverture de la fiche (un parcours du projet), jamais pendant la lecture.
import { DECK_IDS } from '../decks.js';
import { t } from '../i18n.js';
import { BEATS_PER_BAR } from '../timeline.js';
import * as store from '../storage.js';
import { setBank, selectPad } from './actions.js';
import { bankName } from './banks-ui.js';
import { state, wm } from './core.js';
import { sampleIdsOf } from './files.js';
import { LN_COLS } from './launcher.js';
import { libManifest, previewSample, renderLibrary } from './library-ui.js';
import { motifKindLabel, motifPlaying } from './motifs-ui.js';
import { save } from './save.js';
import { bufferCache } from './sounds.js';
import { ensureBuffer, renderTl, trackName } from './tl.js';
import { stopTlPreview } from './tl-listen.js';
import { tlSelect } from './tl-select.js';
import { editRecipe, recipeOf } from './recipes.js';

const usesSample = (c, id) => c && (c.sampleId === id || c.tune?.src === id || c.grain?.src === id);

/**
 * Où sert un son : [{ kind: 'clip' | 'pad' | 'slot' | 'deck' | 'slicer' | 'motif', … }].
 * Un son audio : par son identifiant ; un motif : les blocs et les cases posés depuis lui (clip.motif).
 */
export function soundUsage(item, s = state) {
  const out = [];
  const hit = item.motif ? c => c?.motif === item.motifId : c => usesSample(c, item.sampleId);
  s.tl.tracks.forEach((tr, track) => { for (const clip of tr.clips) if (hit(clip)) out.push({ kind: 'clip', track, clip }); });
  (s.launcher?.slots ?? []).forEach((r, row) => r.forEach((c, col) => { if (hit(c)) out.push({ kind: 'slot', row, col }); }));
  if (item.motif) return out;
  s.banks.forEach((bank, b) => bank.forEach((p, pad) => { if (p?.sampleId === item.sampleId) out.push({ kind: 'pad', bank: b, pad }); }));
  for (const id of DECK_IDS) if (s.decks?.[id]?.sampleId === item.sampleId) out.push({ kind: 'deck', id });
  if (s.slicer?.sampleId === item.sampleId) out.push({ kind: 'slicer' });
  for (const m of s.userMotifs ?? []) if (m.pads.some(p => p.snap.sampleId === item.sampleId)) out.push({ kind: 'motif', motif: m });
  return out;
}

/** D'où vient un son (texte de la fiche). */
export function soundOrigin(item) {
  if (item.motif) { const m = state.userMotifs.find(x => x.id === item.motifId); return t('info.origin.motif', { kind: m ? motifKindLabel(m) : '' }); }
  const id = item.sampleId;
  if (id.startsWith('lib:')) {
    const bank = libManifest?.banks.find(b => b.pads.some(p => p && `lib:${p.file}` === id));
    return bank ? t('info.origin.libBank', { bank: bank.name }) : t('info.origin.lib');
  }
  if (id.startsWith('builtin:')) return t('info.origin.builtin');
  if (id.startsWith('rec:')) return t('info.origin.rec');
  const u = state.userSounds.find(x => x.sampleId === id);
  return t(`info.origin.${['kick', 'ir', 'import', 'slice'].includes(u?.from) ? u.from : 'user'}`);
}

const usageLabel = u => {
  if (u.kind === 'clip') return t('info.use.clip', { name: u.clip.name ?? '', track: trackName(u.track), bar: Math.floor(u.clip.start / BEATS_PER_BAR) + 1 });
  if (u.kind === 'pad') return t('info.use.pad', { bank: u.bank + 1, name: bankName(u.bank), pad: u.pad + 1 });
  if (u.kind === 'slot') return t('info.use.slot', { track: u.col < LN_COLS ? trackName(u.col) : u.col + 1, row: u.row + 1 });
  if (u.kind === 'deck') return t('info.use.deck', { deck: u.id });
  if (u.kind === 'slicer') return t('info.use.slicer');
  return t('info.use.motif', { name: u.motif.name });
};
// Aller à un usage : le bloc sélectionné et montré, le pad choisi dans sa banque, la fenêtre ouverte.
function goTo(u) {
  closeSoundInfo();
  if (u.kind === 'clip') {
    tlSelect(u.track, u.clip);
    renderTl();
    [...document.querySelectorAll('.tl-clip')].find(el => el._obj === u.clip)?.scrollIntoView({ block: 'nearest', inline: 'center' });
  } else if (u.kind === 'pad') { wm.toggle('pads', true); setBank(u.bank); selectPad(u.pad); }
  else if (u.kind === 'slot') wm.toggle('launcher', true);
  else if (u.kind === 'deck') wm.toggle('decks', true);
  else if (u.kind === 'slicer') wm.toggle('slicer', true);
}

// ---------- Retirer ----------

/** Retire un de vos sons de la bibliothèque (avertit s'il sert ; son fichier n'est effacé que s'il ne sert plus nulle part). */
export function removeOwnSound(item) {
  const uses = soundUsage(item);
  if (!confirm(uses.length ? t('info.removeUsed', { name: item.name, n: uses.length }) : t('lib.removeConfirm', { name: item.name }))) return false;
  state.userSounds = state.userSounds.filter(s => s.sampleId !== item.sampleId);
  if (!sampleIdsOf(state).includes(item.sampleId)) { store.deleteSample(item.sampleId).catch(() => {}); bufferCache.delete(item.sampleId); }
  renderLibrary();
  save();
  return true;
}
/** Retire un motif (les blocs posés depuis lui restent : ce sont des copies). */
export function removeOwnMotif(item) {
  const uses = soundUsage(item);
  if (uses.length && !confirm(t('info.removeMotifUsed', { name: item.name, n: uses.length }))) return false;
  if (motifPlaying(item.motifId)) stopTlPreview();
  state.userMotifs = state.userMotifs.filter(m => m.id !== item.motifId);
  renderLibrary();
  save();
  return true;
}
/** Copie d'un motif, rangée à côté de l'original. -> le nouveau motif */
export function duplicateMotif(id) {
  const m = state.userMotifs.find(x => x.id === id);
  if (!m) return null;
  const copy = { ...JSON.parse(JSON.stringify(m)), id: `u:m-${crypto.randomUUID()}`, name: t('info.copyName', { name: m.name }).slice(0, 40) };
  state.userMotifs.splice(state.userMotifs.indexOf(m) + 1, 0, copy);
  renderLibrary();
  save();
  return copy;
}

// ---------- La fiche ----------

let box = null;
const outside = e => { if (box && !box.contains(e.target)) closeSoundInfo(); };
const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); closeSoundInfo(); } };
export function closeSoundInfo() {
  box?.remove();
  box = null;
  window.removeEventListener('pointerdown', outside, true);
  window.removeEventListener('keydown', onKey, true);
}
const MAX_USES = 12;   // au-delà : « et N autres »

export function openSoundInfo(item, x = innerWidth / 2, y = innerHeight / 3) {
  closeSoundInfo();
  box = document.createElement('div');
  box.className = 'clip-menu sound-info';
  box.setAttribute('role', 'dialog');
  box.appendChild(Object.assign(document.createElement('div'), { className: 'cm-head', textContent: item.name }));
  const dl = document.createElement('dl');
  const field = (label, value, cls = '') => {
    if (value === '' || value === null || value === undefined) return null;
    const dd = Object.assign(document.createElement('dd'), { textContent: value, className: cls });
    dl.append(Object.assign(document.createElement('dt'), { textContent: label }), dd);
    return dd;
  };
  const nature = item.motif ? t('info.natureMotif', { kind: item.tags[0] }) : t(item.loop ? 'info.natureLoop' : 'info.natureHit');
  field(t('info.nature'), nature);
  field(t('info.place'), `${item.family} › ${item.type}`);
  field(t('info.tempo'), item.bpm ? `${+(+item.bpm).toFixed(1)} BPM` : '');
  field(t('info.key'), item.note || '');
  const len = field(t('info.length'), item.bars ? t('lib.bars', { n: +(+item.bars).toFixed(2) }) : '…', 'info-len');
  if (!item.bars && !item.motif) ensureBuffer(item.sampleId).then(buf => { if (len?.isConnected) len.textContent = buf ? t('info.seconds', { n: buf.duration.toFixed(2) }) : '—'; });
  field(t('info.tags'), (item.motif ? [] : item.tags ?? []).join(', '));
  field(t('info.origin'), soundOrigin(item), 'info-origin');
  box.appendChild(dl);

  // Utilisé dans.
  const uses = soundUsage(item);
  const head = Object.assign(document.createElement('div'), { className: 'lm-sep', textContent: t('info.usedIn', { n: uses.length }) });
  box.appendChild(head);
  const list = document.createElement('div');
  list.className = 'info-uses';
  if (!uses.length) list.appendChild(Object.assign(document.createElement('p'), { className: 'hint', textContent: t(item.motif ? 'info.unusedMotif' : 'info.unused') }));
  for (const u of uses.slice(0, MAX_USES)) {
    const b = Object.assign(document.createElement('button'), { className: 'cm-item info-use', textContent: usageLabel(u) });
    b.dataset.icon = { clip: 'tr', pad: 'pads', slot: 'scenes', deck: 'decks', slicer: 'slice', motif: 'grid' }[u.kind];
    b.addEventListener('click', () => goTo(u));
    list.appendChild(b);
  }
  if (uses.length > MAX_USES) list.appendChild(Object.assign(document.createElement('p'), { className: 'hint', textContent: t('info.more', { n: uses.length - MAX_USES }) }));
  box.appendChild(list);

  // Actions.
  const foot = document.createElement('div');
  foot.className = 'info-foot';
  const btn = (label, icon, fn, cls = '') => {
    const b = Object.assign(document.createElement('button'), { textContent: label, className: cls });
    b.dataset.icon = icon;
    b.addEventListener('click', fn);
    foot.appendChild(b);
    return b;
  };
  btn(t('bm.listen'), 'play', () => previewSample(item)).classList.add('info-listen');
  const rec = !item.motif && recipeOf(item.sampleId);
  if (rec) btn(t('recipe.editShort'), 'editor', () => { closeSoundInfo(); editRecipe(item.sampleId, item.name); }).classList.add('info-edit');
  if (item.motif) btn(t('info.duplicate'), 'plus', () => { closeSoundInfo(); duplicateMotif(item.motifId); }).classList.add('info-dup');
  if (item.own) btn(t('lib.menu.remove'), 'trash', () => { if (item.motif ? removeOwnMotif(item) : removeOwnSound(item)) closeSoundInfo(); }, 'info-remove');
  box.appendChild(foot);

  document.body.appendChild(box);
  const w = box.offsetWidth, h = box.offsetHeight;
  box.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, x))}px`;
  box.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, y))}px`;
  setTimeout(() => { window.addEventListener('pointerdown', outside, true); window.addEventListener('keydown', onKey, true); });
}
