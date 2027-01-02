// Fenêtre de la bibliothèque de sons.
import { PALETTE } from '../apc.js';
import { t } from '../i18n.js';
import { catColor, familyColor, libraryItems, libraryTree } from '../library.js';
import { BEATS_PER_BAR } from '../timeline.js';
import { FX_FAMILY_COLORS } from '../trackfx.js';
import { loadItemIntoPad } from './actions.js';
import { $, engine, kit, newPad, state } from './core.js';
import { deleteCurve, openCurve } from './curve-ui.js';
import { loadDeck } from './decks-ui.js';
import { padEls } from './pads.js';
import { slotFromLibrary } from './launcher.js';
import { beatPx, ensureBuffer, tlPlaceItem, tlTarget } from './tl.js';
import { FX_FAMILIES, fxColor, fxItems, tlPlaceFx } from './trackfx-ui.js';
import { openSlicer } from './slicer-ui.js';
import { openLibMenu } from './lib-menu.js';
import { motifItems, motifPlaying, motifToSlot, placeMotif, previewMotif } from './motifs-ui.js';
import { stopTlPreview, tlPrev } from './tl-listen.js';

// ---------- Bibliothèque de sons ----------

export let libManifest = null;
export let libCat = 'Drums';          // famille choisie (sons) ou famille d'effets (effets de piste)
export let libTab = 'sounds';          // onglet de la bibliothèque : sons ou effets de piste
export const libCats = { sounds: 'Drums', fx: 'volume' };
export let libType = '';               // type choisi dans la famille ('' : tous)
export let libKind = 'all';            // all, hit (coups), loop (boucles), motif (motifs : blocs de notes enregistrés) ou mine (★ à vous)
export let libQuery = '';
export let libSelected = null;     // dernier son choisi : un clic dans une case vide le pose
// Pad qui joue un son de la bibliothèque (banque `bankName`, son `name`) : celui des banques s'il y est, sinon posé sur
// le premier pad libre. -> { bank, pad } | null
export async function libraryPad(bankName, name) {
  const lb = libManifest?.banks.find(b => b.name === bankName);
  const p = lb?.pads.find(x => x?.name === name);
  if (!p) return null;
  const sampleId = `lib:${p.file}`;
  for (let b = 0; b < state.banks.length; b++) {
    const i = state.banks[b].findIndex(x => x?.sampleId === sampleId);
    if (i >= 0) return { bank: b, pad: i };
  }
  const buffer = await ensureBuffer(sampleId);
  if (!buffer) return null;
  for (let b = 0; b < state.banks.length; b++) {
    const i = state.banks[b].findIndex(x => !x);
    if (i < 0) continue;
    state.banks[b][i] = newPad(name, catColor(p.cat ?? 'drums'), sampleId, buffer, p.bpm || 0);
    return { bank: b, pad: i };
  }
  return null;
}

export let libPreview = null;      // { src, sampleId }

export function previewSample(item) {
  if (item.motif) { if (libPreview) { try { libPreview.src.stop(); } catch { /* déjà fini */ } libPreview = null; } previewMotif(item.motifId); return; }
  if (tlPrev?.clipId?.startsWith('motif:')) stopTlPreview();
  const same = libPreview?.sampleId === item.sampleId;
  if (libPreview) { try { libPreview.src.stop(); } catch { /* déjà fini */ } libPreview = null; renderLibraryPlaying(); }
  if (same) return;
  ensureBuffer(item.sampleId).then(buf => {
    if (!buf) return;
    const src = engine.ctx.createBufferSource();
    src.buffer = buf;
    if (item.bpm) src.playbackRate.value = state.bpm / item.bpm;
    src.connect(engine.master);
    src.start();
    libPreview = { src, sampleId: item.sampleId };
    src.onended = () => { if (libPreview?.src === src) { libPreview = null; renderLibraryPlaying(); } };
    renderLibraryPlaying();
  });
}

export function buildLibrary() {
  for (const b of $('#lib-tabs').children) b.addEventListener('click', () => setLibTab(b.dataset.tab));
  $('#lib-search').addEventListener('input', e => { libQuery = e.target.value.trim().toLowerCase(); renderLibrary(); });
  for (const b of $('#lib-kind').children) b.addEventListener('click', () => { libKind = b.dataset.kind; renderLibrary(); });
  renderLibrary();
}

export function setLibTab(tab) {
  libTab = tab;
  libCat = libCats[tab];
  libType = '';
  renderLibrary();
}
// Montre un onglet et une famille (après un ajout fait ailleurs : courbe, kick).
export function showLibrary(tab, cat, query = libQuery, type = '') {
  libTab = tab;
  libCat = libCats[tab] = cat;
  libType = type;
  libQuery = query;
  renderLibrary();
}

// Bouton d'une famille, d'un type ou d'un filtre : pastille de couleur, nom, nombre de sons.
function chip(cls, label, color, count, active, onClick) {
  const btn = document.createElement('button');
  btn.className = cls + (active ? ' active' : '');
  btn.style.setProperty('--c', color);
  btn.append(document.createElement('i'), label, Object.assign(document.createElement('small'), { textContent: count }));
  btn.addEventListener('click', onClick);
  return btn;
}
// Un son correspond à la recherche par son nom, son type, sa famille, sa note ou ses étiquettes.
const matches = (item, q) => [item.name, item.type, item.family, item.note, ...(item.tags ?? [])].some(v => v?.toLowerCase().includes(q));

export function renderLibrary() {
  const list = $('#lib-list');
  if (!list || !kit) return;
  // Deux onglets : les sons (par catégorie) et les effets de piste (par famille).
  const items = libTab === 'fx' ? fxItems() : [...motifItems(), ...libraryItems({ manifest: libManifest, kit, banks: state.banks, tl: state.tl, userSounds: state.userSounds })];
  for (const b of $('#lib-tabs').children) b.classList.toggle('active', b.dataset.tab === libTab);
  const sounds = libTab === 'sounds';
  const tree = sounds ? libraryTree(libManifest, items) : null;
  const cats = sounds ? tree.map(n => ({ id: n.family, color: familyColor(n.family), label: n.family }))
    : FX_FAMILIES.map(id => ({ id, color: PALETTE[FX_FAMILY_COLORS[id]], label: t(`tfx.family.${id}`) }));
  const kindOk = i => !sounds || libKind === 'all' || (libKind === 'mine' ? !!i.mine : libKind === 'motif' ? !!i.motif : !i.motif && (libKind === 'loop') === !!i.loop);
  const inCat = i => (sounds ? i.family : i.cat) === libCat;
  const pick = () => { libQuery = ''; $('#lib-search').value = ''; renderLibrary(); };
  // Familles (sons) ou familles d'effets.
  $('#lib-cats').innerHTML = '';
  // Avec un filtre (★ à vous, motifs), seules les familles qui ont des sons restent ; la famille choisie suit.
  const count = c => items.filter(i => (sounds ? i.family : i.cat) === c.id && kindOk(i)).length;
  const narrow = sounds && (libKind === 'mine' || libKind === 'motif');
  if (narrow && !libQuery && !count({ id: libCat })) { const first = cats.find(count); if (first) { libCat = libCats.sounds = first.id; libType = ''; } }
  for (const c of cats) {
    const n = count(c);
    if (!n && narrow) continue;
    $('#lib-cats').appendChild(chip('lib-cat', c.label, c.color, n, c.id === libCat && !libQuery, () => { libCat = libCats[libTab] = c.id; libType = ''; pick(); }));
  }
  // Types de la famille choisie, et le filtre coups / boucles.
  const types = $('#lib-types');
  types.innerHTML = '';
  types.hidden = !sounds || !!libQuery;
  $('#lib-kind').hidden = !sounds;
  for (const b of $('#lib-kind').children) b.classList.toggle('active', b.dataset.kind === libKind);
  if (sounds && !libQuery) {
    const node = tree.find(n => n.family === libCat);
    const color = familyColor(libCat);
    const inFamily = items.filter(i => inCat(i) && kindOk(i));
    if (libType && !inFamily.some(i => i.type === libType)) libType = '';
    types.appendChild(chip('lib-type', t('lib.all'), color, inFamily.length, !libType, () => { libType = ''; renderLibrary(); }));
    for (const type of node?.types ?? []) {
      const n = inFamily.filter(i => i.type === type).length;
      if (n) types.appendChild(chip('lib-type', type, color, n, type === libType, () => { libType = type; renderLibrary(); }));
    }
  }
  const shown = (libQuery ? items.filter(i => matches(i, libQuery)) : items.filter(i => inCat(i) && (!sounds || !libType || i.type === libType))).filter(kindOk);
  libShown = shown.filter(i => i.kind !== 'fx');
  list.innerHTML = '';
  for (const item of shown) {
    const row = document.createElement('div');
    row.className = 'lib-item' + (libSelected?.sampleId === item.sampleId ? ' selected' : '');
    row.dataset.id = item.sampleId;
    row.style.setProperty('--c', item.kind === 'fx' ? fxColor(item) : familyColor(item.family));
    const small = item.kind === 'fx' ? t(`tfx.family.${item.family}`) : item.motif ? `${t('lib.motif')} · ${t('lib.bars', { n: +item.bars.toFixed(2) })}`
      : [item.note, item.loop ? t('lib.bars', { n: item.bars || '↻' }) : t('lib.oneshot')].filter(Boolean).join(' · ');
    if (item.motif) row.classList.add('motif');
    if (item.mine) row.classList.add('mine');   // ★ : à vous (vos sons, vos prises, vos motifs)
    // Texte brut : le nom vient parfois d'un fichier ouvert (jamais interprété comme du HTML).
    row.append(document.createElement('i'), Object.assign(document.createElement('span'), { textContent: item.name ?? '' }), ...(item.mine ? [Object.assign(document.createElement('b'), { className: 'lib-star', textContent: '★' })] : []), Object.assign(document.createElement('small'), { textContent: small }));
    if (item.kind === 'fx') row.title = t(item.curveId ? 'curve.libTitle' : 'tfx.libTitle');
    else row.title = [`${item.family} › ${item.type}`, item.bpm ? `${item.bpm} BPM` : '', (item.tags ?? []).join(', ')].filter(Boolean).join(' · ');
    if (item.curveId) {
      row.addEventListener('dblclick', () => openCurve(item.curveId));
      if (item.ownCurve) row.addEventListener('contextmenu', e => { e.preventDefault(); deleteCurve(item.curveId); });
    }
    row.addEventListener('pointerdown', e => startLibDrag(e, item));
    if (item.kind !== 'fx') row.addEventListener('contextmenu', e => { e.preventDefault(); openLibMenu(item, e.clientX, e.clientY); });
    if (item.own) row.title = t(item.motif ? 'lib.motifTitle' : 'lib.ownTitle', { kind: item.tags[0] });
    list.appendChild(row);
  }
  if (!shown.length) list.innerHTML = `<p class="hint">${t('lib.empty')}</p>`;
  renderLibraryPlaying();
}

// Sons affichés (dans l'ordre de la liste) : le bouton BROWSE d'un contrôleur DJ s'y déplace.
let libShown = [];
export function libStep(dir) {
  if (!libShown.length) return null;
  const i = libShown.findIndex(x => x.sampleId === libSelected?.sampleId);
  libSelected = libShown[i < 0 ? (dir > 0 ? 0 : libShown.length - 1) : Math.max(0, Math.min(libShown.length - 1, i + dir))];
  renderLibrary();
  $('#lib-list .lib-item.selected')?.scrollIntoView({ block: 'nearest' });
  return libSelected;
}

export function renderLibraryPlaying() {
  for (const row of $('#lib-list').querySelectorAll('.lib-item')) row.classList.toggle('playing', row.dataset.id === libPreview?.sampleId || (row.dataset.id.startsWith('motif:') && motifPlaying(row.dataset.id.slice(6))));
}

// Glisser un son de la bibliothèque vers la timeline ; un simple clic le pré-écoute et le choisit.
export function startLibDrag(e, item) {
  if (e.button !== 0) return;
  e.preventDefault();
  const sx = e.clientX;
  const sy = e.clientY;
  let ghost = null;
  let target = null;
  const drop = document.createElement('div');
  drop.className = 'tl-drop';
  const onMove = ev => {
    if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
    if (!ghost) {
      ghost = document.createElement('div');
      ghost.className = 'lib-ghost';
      ghost.textContent = item.name;
      ghost.style.setProperty('--c', item.kind === 'fx' ? fxColor(item) : familyColor(item.family));
      document.body.appendChild(ghost);
    }
    ghost.style.left = `${ev.clientX + 12}px`;
    ghost.style.top = `${ev.clientY + 8}px`;
    const under = document.elementFromPoint(ev.clientX, ev.clientY);
    const audio = item.kind !== 'fx' && !item.motif;   // un motif se pose sur une piste ou une case du lanceur
    const deckEl = audio ? under?.closest('.deck') : null;
    const padEl = audio ? under?.closest('#pads .pad') : null;
    const slotEl = item.kind !== 'fx' ? under?.closest('.ln-slot') : null;
    const slicerEl = audio ? under?.closest('#sl-wave-wrap') : null;
    for (const d of document.querySelectorAll('.deck.dragover, #pads .pad.dragover, .ln-slot.dragover, #sl-wave-wrap.dragover')) if (d !== deckEl && d !== padEl && d !== slotEl && d !== slicerEl) d.classList.remove('dragover');
    (deckEl ?? padEl ?? slotEl ?? slicerEl)?.classList.add('dragover');
    target = deckEl ? { deck: deckEl.dataset.deck } : padEl ? { pad: padEls.indexOf(padEl) } : slotEl ? { slot: [+slotEl.dataset.row, +slotEl.dataset.col] } : slicerEl ? { slicer: true } : tlTarget(ev);
    if (target && !target.deck && target.pad === undefined && !target.slot && !target.slicer) {
      const bars = item.kind === 'fx' ? item.len / BEATS_PER_BAR : item.loop && item.bars ? item.bars : 1;
      Object.assign(drop.style, { left: `${target.beat * beatPx()}px`, width: `${bars * state.tl.zoom}px` });
      target.lane.appendChild(drop);
    } else drop.remove();
  };
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    drop.remove();
    ghost?.remove();
    libSelected = item;
    if (!ghost) { if (item.kind !== 'fx') previewSample(item); renderLibrary(); return; }
    for (const d of document.querySelectorAll('.deck.dragover, #pads .pad.dragover, .ln-slot.dragover, #sl-wave-wrap.dragover')) d.classList.remove('dragover');
    if (target?.slicer) openSlicer({ sampleId: item.sampleId, name: item.name, bpm: item.loop ? item.bpm : 0 });
    else if (target?.slot) (item.motif ? motifToSlot(item.motifId, ...target.slot) : slotFromLibrary(...target.slot, item));
    else if (target?.deck) loadDeck(target.deck, item);
    else if (target?.pad >= 0) loadItemIntoPad(item, target.pad);
    else if (target && item.motif) placeMotif(item.motifId, target.track, target.beat);
    else if (target) (item.kind === 'fx' ? tlPlaceFx : tlPlaceItem)(item, target.track, target.beat);
    renderLibrary();
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

// Variables modifiées depuis d'autres modules.
export function setLibManifest(v) { return (libManifest = v); }
