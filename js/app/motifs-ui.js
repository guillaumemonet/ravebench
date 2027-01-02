// Motifs dans la bibliothèque (voir js/motifs.js) : « ☆ Dans la bibliothèque » dans la TR-909, la TR-808, la TB-303,
// le séquenceur pas à pas, le piano roll et le menu d'un bloc de notes ; dans la bibliothèque, le filtre Motifs, l'écoute
// au clic (le motif joué par son instrument, au tempo du projet, sans rien ouvrir), la pose par glisser sur une piste ou
// une case du lanceur, et le clic droit (poser à la tête de lecture, renommer et ranger, retirer).
// Coût : un motif pèse quelques Ko ; rien n'est calculé tant qu'on ne l'écoute ou ne le pose pas.
import { t } from '../i18n.js';
import { catColor } from '../library.js';
import { motifClip, motifFromClip, remapPads } from '../motifs.js';
import { BEATS_PER_BAR, cleanTrack } from '../timeline.js';
import { ACID_STEP, cleanAcidBlock } from '../acid.js';
import { cleanDrumBlock } from '../drumblock.js';
import { cleanSeqBlock } from '../stepseq.js';
import { $, BANKS, acidBlock, acidSt, drumBlock, drumSt, seqBlock, seqSt, state } from './core.js';
import { acidPattern } from './acid-ui.js';
import { libManifest, renderLibrary, renderLibraryPlaying } from './library-ui.js';
import { freeTracks } from './midi-files.js';
import { toast } from './misc.js';
import { save } from './save.js';
import { setSlot } from './launcher.js';
import { ensureBuffer, growSong, renderTl, trackName } from './tl.js';
import { setPreviewEnd, stopTlPreview, tlPrev, tlPreviewClip } from './tl-listen.js';
import { tlSelect } from './tl-select.js';
import { padSnapshot } from './sounds.js';

const NAMES = { tr: 'TR-909', tr8: 'TR-808' };
export const motifKindLabel = m => (m.kind === 'drum' ? NAMES[m.clip.drum.machine] ?? 'TR' : t(`motif.kind.${m.kind}`));
const motifById = id => state.userMotifs.find(m => m.id === id);

/** Les motifs, comme des sons de la bibliothèque (ils se reconnaissent à `motif`). */
export const motifItems = () => state.userMotifs.map(m => ({
  sampleId: `motif:${m.id}`, motifId: m.id, motif: true, own: true, mine: true, name: m.name, family: m.family, type: m.type,
  cat: m.clip.cat ?? 'lead', note: '', tags: [motifKindLabel(m)], bpm: m.bpm, bars: m.bars, loop: true,
}));

// ---------- Ce qu'on enregistre ----------

// Le motif affiché dans une fenêtre : le bloc en cours de modification, sinon le pattern affiché (en bloc de 1 passage).
export function drumMotifClip(id) {
  const block = drumBlock(id);
  if (block) return block;
  const st = drumSt(id);
  const d = cleanDrumBlock({ machine: id, pattern: st.patterns[st.pattern], params: st.params, globals: st.globals, mutes: st.mutes, kit: st.kit });
  if (!d || !Object.values(d.pattern).some(r => r.some(Boolean))) return null;
  return { type: 'note', len: BEATS_PER_BAR, name: `${NAMES[id]} ${st.pattern + 1}`, color: catColor('drums'), cat: 'drums', drum: d };
}
export function acidMotifClip() {
  const block = acidBlock();
  if (block) return block;
  const st = acidSt();
  const a = cleanAcidBlock({ steps: acidPattern(), wave: st.wave, params: st.params, sound: st.sound });
  if (!a?.steps.some(s => s.gate)) return null;
  return { type: 'note', len: a.steps.length * ACID_STEP, name: t('acid.blockName'), color: catColor('bass'), cat: 'bass', acid: a };
}
export function seqMotifClip() {
  const block = seqBlock();
  if (block) return block;
  const st = seqSt(), p = st.patterns[st.pattern];
  const d = cleanSeqBlock({ pattern: p, globals: st.globals });
  if (!d?.pattern.rows.some(r => r.steps.some(Boolean))) return null;
  return { type: 'note', len: d.pattern.len * 0.25, name: `${t('seq.blockName')} ${st.pattern + 1}`, color: catColor('drums'), cat: 'drums', seqp: d };
}
const clipEmpty = c => !c || (!c.drum && !c.acid && !c.seqp && !(c.seq?.length || c.notes?.length || Number.isFinite(c.note)));

/** Enregistre un bloc comme motif (sans boîte de dialogue). -> le motif, ou null. */
export function addMotif(clip, opts = {}) {
  if (clipEmpty(clip)) { toast(t('motif.empty'), 3000); return null; }
  const m = motifFromClip(clip, { id: `u:m-${crypto.randomUUID()}`, name: opts.name || clip.name, family: opts.family, type: opts.type, bpm: state.bpm,
    pads: (b, p) => state.banks[b]?.[p] ?? null });
  if (!m) return null;
  state.userMotifs.push(m);
  save();
  renderLibrary();
  toast(t('motif.saved', { name: m.name, place: `${m.family} › ${m.type}` }), 3500);
  return m;
}

// ---------- Boîte « Ranger dans la bibliothèque » ----------

let dlg = null;
export function closeMotifDialog() { dlg?.remove(); dlg = null; }
// Nom, famille et type (déjà remplis). `motif` : un motif déjà rangé (renommer et ranger) ; sinon `clip` à enregistrer.
// `sound` : un de vos sons audio (entrée de state.userSounds) à renommer et ranger ; `place` : sa place affichée.
export function openMotifDialog({ clip = null, motif = null, sound = null, place = null, x = innerWidth / 2, y = innerHeight / 3 } = {}) {
  closeMotifDialog();
  if (!motif && !sound && clipEmpty(clip)) { toast(t('motif.empty'), 3000); return; }
  const base = sound ? { name: sound.name, ...place } : motif ?? motifFromClip(clip, { id: 'u:m-draft', name: clip.name });
  dlg = document.createElement('div');
  dlg.className = 'clip-menu motif-dlg';
  dlg.setAttribute('role', 'dialog');
  const head = Object.assign(document.createElement('div'), { className: 'cm-head', textContent: t(motif || sound ? 'motif.edit' : 'motif.dlgTitle') });
  const name = Object.assign(document.createElement('input'), { className: 'motif-name', value: base.name, maxLength: 40 });
  const fam = document.createElement('select');
  const type = document.createElement('select');
  fam.className = 'motif-family';
  type.className = 'motif-type';
  const tree = { ...(libManifest?.catalog?.tree ?? {}) };
  if (!tree[base.family]) tree[base.family] = [base.type];
  for (const f of Object.keys(tree)) fam.add(new Option(f, f));
  fam.value = base.family;
  const fillTypes = keep => {
    type.innerHTML = '';
    const list = [...new Set([...(tree[fam.value] ?? []), ...(keep && fam.value === base.family ? [base.type] : [])])];
    for (const ty of list) type.add(new Option(ty, ty));
    type.value = keep && list.includes(base.type) ? base.type : list[0];
  };
  fillTypes(true);
  fam.addEventListener('change', () => fillTypes(false));
  const row = (label, el) => {
    const r = document.createElement('label');
    r.className = 'cm-row';
    r.append(Object.assign(document.createElement('span'), { textContent: label }), el);
    return r;
  };
  const ok = Object.assign(document.createElement('button'), { className: 'primary motif-ok', textContent: t('motif.ok') });
  ok.dataset.icon = 'star';
  const cancel = Object.assign(document.createElement('button'), { className: 'motif-cancel', textContent: t('motif.cancel') });
  const foot = document.createElement('div');
  foot.className = 'motif-foot';
  foot.append(ok, cancel);
  const hint = Object.assign(document.createElement('p'), { className: 'hint', textContent: sound ? t('motif.soundHint') : t('motif.dlgHint', { kind: motifKindLabel(base) }) });
  dlg.append(head, row(t('motif.name'), name), row(t('motif.family'), fam), row(t('motif.type'), type), hint, foot);
  const confirm = () => {
    const opts = { name: name.value.trim() || base.name, family: fam.value, type: type.value };
    closeMotifDialog();
    if (motif || sound) {
      Object.assign(motif ?? sound, opts);
      save();
      renderLibrary();
    } else addMotif(clip, opts);
  };
  ok.addEventListener('click', confirm);
  cancel.addEventListener('click', closeMotifDialog);
  dlg.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Enter') confirm();
    else if (e.key === 'Escape') closeMotifDialog();
  });
  document.body.appendChild(dlg);
  const w = dlg.offsetWidth, h = dlg.offsetHeight;
  dlg.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, x))}px`;
  dlg.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, y))}px`;
  name.focus();
  name.select();
}

// Lignes de séquenceur d'un motif posé : celles qui n'ont pas leur son (motifs d'avant) prennent celui du pad retrouvé.
const freezeRows = clip => { for (const r of clip.seqp?.pattern.rows ?? []) if (!r.snd && r.pad >= 0) { const snd = padSnapshot(state.banks[r.bank]?.[r.pad]); if (snd) r.snd = snd; } };

// ---------- Les pads d'un motif ----------

// Les pads que joue le motif (séquenceur, instrument échantillon) : celui d'origine s'il a toujours le même son, sinon un
// pad qui a ce son, sinon le premier pad libre (le son et ses réglages y sont remis). -> map « banque:pad » -> { bank, pad }
async function resolvePads(m, { place = true } = {}) {
  const map = new Map();
  let moved = 0, missing = 0;
  for (const { bank, pad, snap } of m.pads) {
    const key = `${bank}:${pad}`;
    if (state.banks[bank]?.[pad]?.sampleId === snap.sampleId) continue;
    let found = null;
    for (let b = 0; b < BANKS && !found; b++) { const i = state.banks[b].findIndex(p => p?.sampleId === snap.sampleId); if (i >= 0) found = { bank: b, pad: i }; }
    if (!found && place) {
      const buffer = await ensureBuffer(snap.sampleId);
      for (let b = 0; b < BANKS && !found && buffer; b++) {
        const i = state.banks[b].findIndex(p => !p);
        if (i >= 0) { state.banks[b][i] = { bpm: 0, ...snap, buffer }; found = { bank: b, pad: i }; moved++; }
      }
    }
    if (found) map.set(key, found); else missing++;
  }
  return { map, moved, missing };
}
const padsToast = ({ moved, missing }) => {
  if (missing) toast(t('motif.padsMissing', { n: missing }), 4000);
  else if (moved) toast(t('motif.padsMoved', { n: moved }), 3500);
};

// ---------- Écouter, poser ----------

/** Écoute (ou arrête) un motif : joué par son instrument, au tempo du projet, sur une piste neutre. */
export async function previewMotif(id) {
  const m = motifById(id);
  if (!m) return;
  if (tlPrev?.clipId === `motif:${m.id}`) { stopTlPreview(); renderLibrary(); return; }
  const { map } = await resolvePads(m, { place: false });
  const clip = { ...motifClip(m, 0), id: `motif:${m.id}` };
  remapPads(clip, map);
  freezeRows(clip);
  await tlPreviewClip(-1, clip, cleanTrack({}));
  renderLibrary();
}
export const motifPlaying = id => tlPrev?.clipId === `motif:${id}`;

/** Pose un motif sur une piste, au temps `beat` : un bloc, copie indépendante du motif. -> le bloc */
export async function placeMotif(id, track, beat) {
  const m = motifById(id);
  if (!m || !state.tl.tracks[track]) return null;
  const res = await resolvePads(m);
  const clip = motifClip(m, beat);
  remapPads(clip, res.map);
  freezeRows(clip);
  state.tl.tracks[track].clips.push(clip);
  growSong(clip);
  tlSelect(track, clip);
  renderTl();
  save();
  padsToast(res);
  return clip;
}
/** À la tête de lecture : piste armée, ou prochaine piste libre à cette mesure. */
export async function motifToPlayhead(id) {
  const m = motifById(id);
  if (!m) return null;
  const start = Math.floor(state.tl.playhead / BEATS_PER_BAR) * BEATS_PER_BAR;
  const [track] = freeTracks(start, start + m.clip.len, 1);
  if (track === undefined) { toast(t('lib.menu.noTrack'), 3000); return null; }
  const clip = await placeMotif(id, track, start);
  if (clip) toast(t('motif.placed', { name: m.name, track: trackName(track), bar: start / BEATS_PER_BAR + 1 }), 3000);
  return clip;
}
/** Dans une case du lanceur. */
export async function motifToSlot(id, row, col) {
  const m = motifById(id);
  if (!m) return;
  const res = await resolvePads(m);
  const clip = motifClip(m, 0);
  remapPads(clip, res.map);
  freezeRows(clip);
  setSlot(row, col, clip);
  padsToast(res);
}

export const renameMotif = (id, x, y) => { const m = motifById(id); if (m) openMotifDialog({ motif: m, x, y }); };
// Un de vos sons audio : son nom et sa place dans l'arbre (famille › type), gardés avec vos sons.
export function renameSound(item, x, y) {
  const u = state.userSounds.find(s => s.sampleId === item.sampleId);
  if (u) openMotifDialog({ sound: u, place: { family: item.family, type: item.type }, x, y });
}

// Boutons « ☆ Dans la bibliothèque » des fenêtres.
export function buildMotifButtons() {
  const on = (sel, get) => $(sel)?.addEventListener('click', e => openMotifDialog({ clip: get(), x: e.clientX, y: e.clientY + 12 }));
  on('#tr-to-lib', () => drumMotifClip('tr'));
  on('#tr8-to-lib', () => drumMotifClip('tr8'));
  on('#acid-to-lib', acidMotifClip);
  on('#seq-to-lib', seqMotifClip);
  on('#roll-lib', () => state.tl.tracks.flatMap(tr => tr.clips).find(c => c.id === state.roll.clip) ?? null);
  setPreviewEnd(renderLibraryPlaying);
}
