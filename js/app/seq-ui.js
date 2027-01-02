// Fenêtre du séquenceur pas à pas (js/stepseq.js) : une ligne par son, 16 à 64 pas, 8 patterns. Une ligne prend le son
// et les réglages d'un pad (ou un son de la bibliothèque) et les garde : changer le pad ensuite ne change pas la ligne
// (« Reprendre le pad » recopie ses réglages). Les coups jouent ce son (même sidechain), s'enregistrent dans la timeline (source « Séquenceur ») et le pattern peut
// y être posé en bloc séquenceur, rouvert ensuite dans cette fenêtre (ou changé en blocs de pads).
import { PALETTE } from '../apc.js';
import { t } from '../i18n.js';
import { SEQ_LENS, SEQ_ROWS_MAX, cleanSeqBlock, seqBlockNotes, seqPatternUsed, seqRow, setSeqLength } from '../stepseq.js';
import { BEATS_PER_BAR } from '../timeline.js';
import { $, engine, seqBlock, seqEdit, seqSt, setSeqEdit, sidechain, state, stepSeq, timeline, tlHistory, uiColor, wm } from './core.js';
import { catColor } from '../library.js';
import { freeTracks } from './midi-files.js';
import { buildPatternButtons, renderPatternButtons } from './drum-ui.js';
import { freeLanes } from './gen.js';
import { toast } from './misc.js';
import { save } from './save.js';
import { openSendTo } from './send-to.js';
import { padCat } from './sidechain-ui.js';
import { loadPad, loadPads, padSnapshot, rowKey, rowPad } from './sounds.js';
import { defaultPositions } from '../params.js';
import { growSong, renderTl, trackName } from './tl.js';
import { REC_GRID, hitClip, tlRecordPad } from './tl-record.js';

export const seqPat = () => { const st = seqSt(); return st.patterns[st.pattern]; };   // (motif affiché, ou celui du bloc ouvert)
export const seqPad = rowPad;   // le son que joue une ligne (le sien, sinon celui de son pad)
export let seqHead = -1;
export let seqPaint = null;   // valeur posée en glissant sur la grille

// Sons des lignes : décodés avant de jouer.
export const loadSeqPads = () => loadPads([...state.seq.patterns, seqPat()].flatMap(p => p.rows.map(seqPad)));

// Un coup du séquenceur : le pad joue à l'instant prévu (et s'enregistre si la timeline enregistre le séquenceur).
export function seqHit(row, time, vel) {
  const pad = seqPad(row);
  if (!pad) return;
  if (!pad.buffer) { loadPad(pad); return; }   // pas encore décodé : prêt pour le prochain passage
  const v = engine.playPad(rowKey(row), pad, { when: time, oneShot: true, vel });
  if (padCat(pad) === 'kick') sidechain.kick(time);
  if (v) tlRecordPad(row.bank, row.pad, time, 'seq', vel, pad);
}

export function toggleSeqPlay() {
  if (stepSeq.running) stepSeq.stop();
  else { loadSeqPads(); stepSeq.start(timeline.playing); }
  renderSeq();
}

export function onSeqStep(step) {
  seqHead = step;
  renderSeqHead();
}

// ---- Lignes ----

export function setSeqRow(r, bank, pad) {
  const row = seqPat().rows[r];
  if (!row) return;
  Object.assign(row, { bank, pad });
  const snd = padSnapshot(state.banks[bank]?.[pad]);
  if (snd) row.snd = snd; else delete row.snd;
  loadPad(seqPad(row));
  renderSeq();
  save();
}
export function addSeqRow(bank = state.bank, pad = state.selected) {
  const p = seqPat();
  if (p.rows.length >= SEQ_ROWS_MAX) { toast(t('seq.full', { n: SEQ_ROWS_MAX }), 3000); return; }
  p.rows.push(seqRow(bank, pad, p.len, padSnapshot(state.banks[bank]?.[pad])));
  loadPad(seqPad(p.rows[p.rows.length - 1]));
  renderSeq();
  save();
}
// Une ligne qui joue un son de la bibliothèque (clic droit sur le son › Séquenceur), réglages d'un pad neuf.
export function addSeqRowSound(item) {
  const p = seqPat();
  if (p.rows.length >= SEQ_ROWS_MAX) { toast(t('seq.full', { n: SEQ_ROWS_MAX }), 3000); return null; }
  const snd = { sampleId: item.sampleId, name: String(item.name ?? '').slice(0, 24), color: catColor(item.cat ?? 'drums'), bpm: 0, p: defaultPositions('pad') };
  p.rows.push(seqRow(-1, -1, p.len, snd));
  loadPad(seqPad(p.rows[p.rows.length - 1]));
  wm.toggle('seq', true);
  renderSeq();
  save();
  toast(t('seq.rowAdded', { name: snd.name }), 2500);
  return p.rows.length - 1;
}
// « Reprendre le pad » : la ligne recopie le son et les réglages actuels du pad d'où elle vient.
export function refreshSeqRow(r) {
  const row = seqPat().rows[r];
  const snd = row && padSnapshot(state.banks[row.bank]?.[row.pad]);
  if (!snd) return false;
  row.snd = snd;
  loadPad(seqPad(row));
  renderSeq();
  save();
  return true;
}
export function removeSeqRow(r) {
  seqPat().rows.splice(r, 1);
  renderSeq();
  save();
}
export function setSeqStep(r, s, v) {
  const row = seqPat().rows[r];
  if (!row || row.steps[s] === v) return;
  row.steps[s] = v;
  renderSeqCells();
  save();
}
export function setSeqLen(len) {
  setSeqLength(seqPat(), len);
  state.seq.page = Math.min(state.seq.page, len / 16 - 1);
  renderSeq();
  save();
}
export function clearSeqPattern() {
  for (const row of seqPat().rows) row.steps.fill(0);
  renderSeq();
  save();
}

// Choisir le son d'une ligne : la grille des pads de « Envoyer vers… », dans n'importe quelle banque.
export function pickRowPad(r, x, y) {
  openSendTo(null, null, x, y, { name: '', head: t('seq.pickHead', { n: r + 1 }), hint: t('seq.pickHint'), pick: true,
    toPad: (b, i) => setSeqRow(r, b, i) });
}

export function auditionRow(row) {
  const pad = seqPad(row);
  if (pad) loadPad(pad).then(buf => buf && engine.playPad(rowKey(row), pad, { oneShot: true }));
}

// ---- Vers la timeline : le pattern en blocs de pads, une piste par ligne ----

export function seqToTimeline(times = state.seq.times, p = seqPat(), accent = seqSt().globals.accent, start = Math.floor(state.tl.playhead / BEATS_PER_BAR) * BEATS_PER_BAR) {
  const rows = p.rows.filter(r => !r.mute && seqPad(r) && r.steps.some(Boolean));
  if (!rows.length) { toast(t('seq.emptyPattern'), 3000); return null; }
  const steps = p.len, stepBeats = 0.25, total = steps * stepBeats * times;
  const lanes = freeLanes(start, total, rows.length);
  if (!lanes) return null;
  rows.forEach((row, k) => {
    const pad = seqPad(row);
    const hits = [];
    for (let n = 0; n < times; n++) row.steps.forEach((v, s) => { if (v) hits.push({ beat: (n * steps + s) * stepBeats, v }); });
    const natural = pad.buffer ? Math.max(REC_GRID, Math.ceil(pad.buffer.duration / timeline.beatDur / REC_GRID) * REC_GRID) : 1;
    hits.forEach((h, j) => {
      const next = hits[j + 1]?.beat ?? total;   // le coup suivant coupe celui-ci (même pad)
      const vel = h.v === 2 ? 1 : 1 - accent * 0.45;
      const clip = { ...hitClip(row.bank, row.pad, pad, start + h.beat, Math.min(natural, next - h.beat), vel), ...(state.banks[row.bank]?.[row.pad]?.sampleId === pad.sampleId ? { vel } : {}) };
      state.tl.tracks[lanes[k]].clips.push(clip);
      growSong(clip);
    });
  });
  renderTl();
  save();
  toast(t('seq.done', { bars: total / BEATS_PER_BAR, bar: start / BEATS_PER_BAR + 1, track: lanes.map(i => i + 1).join(' + ') }), 4000);
  return lanes;
}

// ---- Fenêtre ----

export function buildSeq() {
  $('[data-win="seq"]').addEventListener('pointerdown', () => loadSeqPads(), { once: true });
  $('#seq-play').addEventListener('click', toggleSeqPlay);
  buildPatternButtons($('#seq-patterns'), k => { stepSeq.selectPattern(k); });
  $('#seq-accent').addEventListener('input', e => { seqSt().globals.accent = e.target.value / 100; seqTouched(); save(); });
  $('#seq-shuffle').addEventListener('input', e => { seqSt().globals.shuffle = e.target.value / 100; save(); });
  for (const len of SEQ_LENS) {
    const b = document.createElement('button');
    b.dataset.len = len;
    b.textContent = len;
    b.title = t('seq.lenTitle', { n: len / 16 });
    b.addEventListener('click', () => setSeqLen(len));
    $('#seq-len').appendChild(b);
  }
  $('#seq-add').addEventListener('click', () => addSeqRow());
  $('#seq-clear').addEventListener('click', clearSeqPattern);
  $('#seq-times').addEventListener('change', e => { state.seq.times = +e.target.value; save(); });
  $('#seq-to-tl').addEventListener('click', () => seqBlockToTimeline());
  $('#seq-ok').addEventListener('click', () => closeSeqBlock());
  $('#seq-cancel').addEventListener('click', () => cancelSeqBlock());
  window.addEventListener('pointerup', () => { seqPaint = null; });
  renderSeq();
}

export function renderSeq() {
  const el = $('#seq-grid');
  if (!el) return;
  if (seqEdit && !seqBlock()) closeSeqBlock(false);   // bloc supprimé (ou annulé) : retour aux motifs
  const st = seqSt(), p = seqPat(), block = seqBlock();
  $('#seq-patterns').hidden = !!block;
  $('#seq-to-tl').hidden = !!block;
  $('#seq-times').parentElement.hidden = !!block;
  $('#seq-cancel').hidden = !block;
  $('#seq-block').hidden = !block;
  if (block) $('#seq-block-name').textContent = t('drum.blockEdit', { name: block.name, track: trackName(state.tl.tracks.findIndex(tr => tr.clips.includes(block))) });
  const play = $('#seq-play');
  play.textContent = stepSeq.running ? t('tr.stop') : t('tr.play');
  play.dataset.icon = stepSeq.running ? 'stop' : 'play';
  play.classList.toggle('active', stepSeq.running);
  renderPatternButtons($('#seq-patterns'), st.pattern, stepSeq.queued, k => !!st.patterns[k] && seqPatternUsed(st.patterns[k]));
  $('#seq-accent').value = Math.round(st.globals.accent * 100);
  $('#seq-shuffle').value = Math.round(st.globals.shuffle * 100);
  $('#seq-times').value = st.times;
  for (const b of $('#seq-len').children) b.classList.toggle('active', +b.dataset.len === p.len);
  // Pages de 16 pas (patterns de 32 ou 64 pas).
  const pages = $('#seq-pages');
  pages.innerHTML = '';
  pages.hidden = p.len <= 16;
  for (let k = 0; k < p.len / 16; k++) {
    const b = document.createElement('button');
    b.textContent = t('seq.page', { n: k + 1 });
    b.classList.toggle('active', k === st.page);
    b.addEventListener('click', () => { st.page = k; renderSeq(); });
    pages.appendChild(b);
  }
  el.innerHTML = '';
  p.rows.forEach((row, r) => {
    const pad = seqPad(row);
    const name = document.createElement('button');
    name.className = 'tr-name seq-name';
    name.textContent = pad?.name ?? '—';
    // Le pad d'où vient la ligne a changé depuis (autre son ou autres réglages) : la ligne garde le sien, signalé.
    const src = row.pad >= 0 ? state.banks[row.bank]?.[row.pad] : null;
    const changed = !!row.snd && row.pad >= 0 && JSON.stringify(padSnapshot(src)) !== JSON.stringify(row.snd);
    name.classList.toggle('changed', changed);
    name.title = row.pad < 0 ? t('seq.rowLibTitle') : t(changed ? 'seq.rowChangedTitle' : 'seq.rowTitle', { bank: row.bank + 1, pad: row.pad + 1 });
    if (pad) name.style.setProperty('--c', PALETTE[uiColor(pad.color)]);
    name.classList.toggle('muted', row.mute);
    name.addEventListener('click', () => auditionRow(row));
    el.appendChild(name);
    for (let s = 0; s < 16; s++) {
      const step = st.page * 16 + s;
      const cell = document.createElement('button');
      cell.className = 'tr-cell' + (s % 4 === 0 ? ' beat' : '');
      cell.dataset.r = r;
      cell.dataset.s = step;
      cell.addEventListener('pointerdown', e => {
        e.preventDefault();
        seqPaint = (row.steps[step] + 1) % 3;   // silence -> note -> accent -> silence ; en glissant, la même valeur
        setSeqStep(r, step, seqPaint);
      });
      cell.addEventListener('pointerenter', () => { if (seqPaint !== null) setSeqStep(r, step, seqPaint); });
      el.appendChild(cell);
    }
    const tools = [
      ['pads', 'seq.pick.title', e => pickRowPad(r, e.clientX, e.clientY)],
      ['mute', 'seq.mute.title', () => { row.mute = !row.mute; renderSeq(); save(); }],
      ['trash', 'seq.remove.title', () => removeSeqRow(r)],
    ];
    for (const [icon, title, fn] of tools) {
      const b = document.createElement('button');
      b.className = 'seq-tool';
      b.dataset.icon = icon;
      b.title = t(title);
      if (icon === 'mute') b.classList.toggle('active', row.mute);
      b.addEventListener('click', fn);
      el.appendChild(b);
    }
  });
  $('#seq-empty').hidden = p.rows.length > 0;
  renderSeqCells();
}

// ---- Bloc séquenceur sur la timeline ----

// Notes du bloc tirées de son motif (affichage, sortie MIDI).
export function syncSeqNotes(clip) {
  Object.assign(clip, seqBlockNotes(clip.seqp));
  delete clip.note; delete clip.notes; delete clip.vel;
}
// Le bloc ouvert a changé : ses notes et la timeline suivent (la lecture lit le motif à chaque pas).
let seqSig = '';
function seqTouched() {
  const c = seqBlock();
  if (!c) { seqSig = ''; return; }
  const sig = JSON.stringify([c.seqp.pattern, c.seqp.globals.accent]);
  if (sig === seqSig) return;
  const first = !seqSig;
  seqSig = sig;
  if (first) return;
  syncSeqNotes(c);
  renderTl();
}

// « Poser sur la timeline » : le motif en un bloc séquenceur, répété ×1 à ×8, à la mesure de la tête de lecture, sur la
// piste armée ou la première libre. Double-clic : il se modifie dans cette fenêtre.
export function seqBlockToTimeline(times = state.seq.times) {
  const st = seqSt(), p = seqPat();
  if (!seqPatternUsed(p)) { toast(t('seq.emptyPattern'), 3000); return null; }
  const d = cleanSeqBlock({ pattern: p, globals: st.globals });
  const start = Math.floor(state.tl.playhead / BEATS_PER_BAR) * BEATS_PER_BAR, len = p.len * 0.25 * times;
  const [track] = freeTracks(start, start + len, 1);
  if (track === undefined) { toast(t('lib.menu.noTrack'), 3000); return null; }
  const n = state.tl.tracks.flatMap(tr => tr.clips).filter(c => c.seqp).length + 1;
  const clip = { id: crypto.randomUUID(), type: 'note', start, len, name: `${t('seq.blockName')} ${n}`, color: catColor('drums'), cat: 'drums', seqp: d };
  syncSeqNotes(clip);
  state.tl.tracks[track].clips.push(clip);
  growSong(clip);
  renderTl();
  save();
  toast(t('seq.placed', { track: trackName(track), bar: start / BEATS_PER_BAR + 1 }), 3000);
  return { track, clip };
}

// À l'ouverture : une copie du bloc (pour « Annuler ») et un repère dans l'historique (toute la modification = une étape).
let opened = null;
export function openSeqBlock(clip) {
  if (!clip?.seqp) return;
  if (seqEdit === clip.id) { wm.toggle('seq', true); return; }
  if (seqEdit) closeSeqBlock(false);   // un autre bloc était ouvert : ses modifications sont validées
  if (stepSeq.running) stepSeq.stop();
  opened = { seqp: JSON.stringify(clip.seqp), mark: tlHistory?.mark() ?? 0 };
  setSeqEdit(clip.id);
  seqSig = JSON.stringify([clip.seqp.pattern, clip.seqp.globals.accent]);
  state.seq.page = 0;
  wm.toggle('seq', true);
  loadSeqPads();
  renderSeq();
}
// « Valider les modifications » : le bloc garde ce qui a été fait ; la fenêtre revient aux motifs.
export function closeSeqBlock(render = true) {
  if (!seqEdit) return;
  if (stepSeq.running) stepSeq.stop();
  setSeqEdit(null);
  seqSig = '';
  state.seq.page = Math.min(state.seq.page, seqPat().len / 16 - 1);
  if (opened) { tlHistory?.squash(opened.mark); opened = null; }
  if (render) renderSeq();
}

// « Annuler » : le bloc redevient tel qu'il était à l'ouverture (grille, lignes, longueur, accent, shuffle).
export function cancelSeqBlock() {
  const c = seqBlock();
  if (c && opened) {
    c.seqp = JSON.parse(opened.seqp);
    seqTouched();
    save();
  }
  closeSeqBlock();
}

// Bloc séquenceur -> blocs de pads (un bloc par coup, une piste par ligne, comme avant) : le bloc est retiré.
export function seqBlockToPads(track, clip) {
  if (!clip.seqp) return false;
  const i = state.tl.tracks[track].clips.indexOf(clip);
  if (i >= 0) state.tl.tracks[track].clips.splice(i, 1);   // (sa place se libère pour les coups)
  const lanes = seqToTimeline(Math.max(1, Math.round(clip.len / (clip.seqp.pattern.len * 0.25))), clip.seqp.pattern, clip.seqp.globals.accent, clip.start);
  if (!lanes && i >= 0) { state.tl.tracks[track].clips.splice(i, 0, clip); renderTl(); }
  if (seqEdit === clip.id && lanes) closeSeqBlock();
  return !!lanes;
}

export function renderSeqCells() {
  const p = seqPat();
  for (const cell of $('#seq-grid').querySelectorAll('.tr-cell')) {
    const v = p.rows[+cell.dataset.r]?.steps[+cell.dataset.s];
    cell.classList.toggle('on', v === 1);
    cell.classList.toggle('accent', v === 2);
  }
  renderSeqHead();
  seqTouched();
}

export function renderSeqHead() {
  if (!wm?.isOpen('seq')) return;
  for (const cell of $('#seq-grid').querySelectorAll('.tr-cell')) cell.classList.toggle('head', +cell.dataset.s === seqHead);
}
