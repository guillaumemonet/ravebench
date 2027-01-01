// Blocs TR de la timeline (TR-909, TR-808) : « Vers la timeline » dans la fenêtre d'une boîte à rythmes, bloc rouvert
// dedans (double-clic, « Ouvrir dans la TR-909 / TR-808 ») et modifié, bloc de notes -> bloc TR et retour, fichier MIDI,
// enregistrement en motif. Le moteur : js/drumblock.js et Timeline.scheduleDrum.
import { DRUM_MACHINES, DRUM_STEP, cleanDrumBlock, drumSeq, seqToDrum } from '../drumblock.js';
import { t } from '../i18n.js';
import { catColor } from '../library.js';
import { clipEvents, patLen } from '../notes.js';
import { download } from '../recorder.js';
import { writeMidi } from '../smf.js';
import { BEATS_PER_BAR } from '../timeline.js';
import { $, drum, drum808, drumBlock, drumEdit, drumSt, state, timeline, tlHistory, wm } from './core.js';
import { freeTracks } from './midi-files.js';
import { toast } from './misc.js';
import { save } from './save.js';
import { growSong, renderTl, trackName } from './tl.js';

const machineOf = id => (id === 'tr8' ? drum808 : drum);
const NAMES = { tr: 'TR-909', tr8: 'TR-808' };
let renderAll = () => {};   // (renderTr, fourni par la fenêtre : évite un import circulaire au chargement)
export const setDrumRender = fn => { renderAll = fn; };

// Notes du bloc tirées de son motif (affichage, sortie MIDI, export en notes).
export function syncDrumNotes(clip) {
  const { seq, pat } = drumSeq(clip.drum);
  clip.seq = seq;
  clip.pat = pat;
  delete clip.note; delete clip.notes; delete clip.vel;
}

export function buildDrumBlockUi(id) {
  $(`#${id}-to-tl`).addEventListener('click', () => drumToTimeline(id));
  $(`#${id}-recmode`).addEventListener('click', () => { const st = state[id]; st.recMode = st.recMode === 'motif' ? 'audio' : 'motif'; renderAll(); save(); });
  $(`#${id}-ok`).addEventListener('click', () => closeDrumBlock(id));
  $(`#${id}-cancel`).addEventListener('click', () => cancelDrumBlock(id));
}

export function renderDrumBlockUi(id) {
  if (drumEdit[id] && !drumBlock(id)) closeDrumBlock(id, false);   // bloc supprimé (ou annulé)
  const block = drumBlock(id);
  $(`#${id}-patterns`).hidden = !!block;
  $(`#${id}-to-tl`).hidden = !!block;
  $(`#${id}-cancel`).hidden = !block;
  $(`#${id}-block`).hidden = !block;
  if (block) $(`#${id}-block-name`).textContent = t('drum.blockEdit', { name: block.name, track: trackName(state.tl.tracks.findIndex(tr => tr.clips.includes(block))) });
  const rec = $(`#${id}-recmode`);
  rec.textContent = t(state[id].recMode === 'motif' ? 'acid.recMotif' : 'acid.recAudio');
  rec.classList.toggle('active', state[id].recMode === 'motif');
  touched(id);
}

// Le bloc ouvert a changé : ses notes et la timeline suivent (la lecture lit le motif à chaque pas : rien à relancer).
const sigs = { tr: '', tr8: '' };
function touched(id) {
  const c = drumBlock(id);
  if (!c) { sigs[id] = ''; return; }
  const sig = JSON.stringify([c.drum.pattern, c.drum.mutes, c.drum.globals.accent]);
  if (sig === sigs[id]) return;
  const first = !sigs[id];
  sigs[id] = sig;
  if (first) return;
  syncDrumNotes(c);
  renderTl();
}

// À l'ouverture : une copie du bloc (pour « Annuler ») et un repère dans l'historique (toute la modification = une étape).
const opened = { tr: null, tr8: null };
export function openDrumBlock(clip) {
  const id = clip?.drum?.machine;
  if (!id) return;
  if (drumEdit[id] === clip.id) { wm.toggle(id, true); return; }
  if (drumEdit[id]) closeDrumBlock(id, false);   // un autre bloc était ouvert : ses modifications sont validées
  const m = machineOf(id);
  if (m.running) m.stop();
  opened[id] = { drum: JSON.stringify(clip.drum), mark: tlHistory?.mark() ?? 0 };
  drumEdit[id] = clip.id;
  sigs[id] = JSON.stringify([clip.drum.pattern, clip.drum.mutes, clip.drum.globals.accent]);
  wm.toggle(id, true);
  m.setVolume(clip.drum.globals.volume);
  renderAll();
}

// « Valider les modifications » : le bloc garde ce qui a été fait ; la fenêtre revient aux motifs.
export function closeDrumBlock(id, render = true) {
  if (!drumEdit[id]) return;
  const m = machineOf(id);
  if (m.running) m.stop();
  drumEdit[id] = null;
  sigs[id] = '';
  m.setVolume(state[id].globals.volume);
  if (opened[id]) { tlHistory?.squash(opened[id].mark); opened[id] = null; }
  if (render) renderAll();
}

// « Annuler » : le bloc redevient tel qu'il était à l'ouverture (motif, kit, réglages), puis la fenêtre revient aux motifs.
export function cancelDrumBlock(id) {
  const c = drumBlock(id);
  if (c && opened[id]) {
    c.drum = JSON.parse(opened[id].drum);
    touched(id);
    save();
  }
  closeDrumBlock(id);
}

const blockFromWindow = id => {
  const st = drumSt(id);
  return cleanDrumBlock({ machine: id, pattern: st.patterns[st.pattern], params: st.params, globals: st.globals, mutes: st.mutes, kit: st.kit });
};
const newClip = (id, start, len, d, name) => {
  const clip = { id: crypto.randomUUID(), type: 'note', start, len, name, color: catColor('drums'), cat: 'drums', drum: d };
  syncDrumNotes(clip);
  return clip;
};

// « Vers la timeline » : le motif affiché et le kit en bloc TR de 4 mesures, à la mesure de la tête de lecture.
export function drumToTimeline(id) {
  const d = blockFromWindow(id);
  if (!Object.values(d.pattern).some(r => r.some(Boolean))) { toast(t('acid.emptyPattern'), 3000); return null; }
  const start = Math.floor(state.tl.playhead / BEATS_PER_BAR) * BEATS_PER_BAR, len = BEATS_PER_BAR * 4;
  const [track] = freeTracks(start, start + len, 1);
  if (track === undefined) { toast(t('lib.menu.noTrack'), 3000); return null; }
  const n = state.tl.tracks.flatMap(tr => tr.clips).filter(c => c.drum?.machine === id).length + 1;
  const clip = newClip(id, start, len, d, `${NAMES[id]} ${n}`);
  state.tl.tracks[track].clips.push(clip);
  growSong(clip);
  renderTl();
  save();
  toast(t('drum.placed', { machine: NAMES[id], track: trackName(track), bar: start / BEATS_PER_BAR + 1 }), 3000);
  return { track, clip };
}

// Bloc de notes -> bloc TR (kit : celui de la machine) : carte de batterie General MIDI, grille à la double croche, 16 pas.
export function notesToDrum(clip, id) {
  if (clip.type !== 'note' || clip.drum || clip.acid || clip.smps || clip.kick) return false;
  const pat = Math.min(patLen(clip), 16 * DRUM_STEP);
  const notes = clipEvents({ ...clip, len: Math.min(clip.len, patLen(clip)) });
  const { pattern, lost, moved } = seqToDrum(id, notes);
  const st = state[id];
  clip.drum = cleanDrumBlock({ machine: id, pattern, params: st.params, globals: st.globals, mutes: {}, kit: st.kit });
  delete clip.osc; delete clip.preset;
  syncDrumNotes(clip);
  renderTl();
  save();
  if (lost || moved || patLen(clip) > pat) toast(t('drum.imported', { lost, moved }), 5000);
  return true;
}

// Bloc TR -> bloc de notes ordinaire (les mêmes notes).
export function drumToNotes(clip) {
  if (!clip.drum) return false;
  syncDrumNotes(clip);
  if (drumEdit[clip.drum.machine] === clip.id) closeDrumBlock(clip.drum.machine);
  delete clip.drum;
  renderTl();
  save();
  return true;
}

// Fichier MIDI du bloc (canal 10 : batterie General MIDI).
export function drumBlockMidi(clip) {
  syncDrumNotes(clip);
  const notes = clipEvents(clip).map(e => ({ t: e.t, len: e.len, note: e.note, vel: e.vel }));
  const name = (clip.name || NAMES[clip.drum.machine]).replace(/[\\/:*?"<>|]+/g, '_');
  download(new Blob([writeMidi([{ name, channel: 9, notes }], state.bpm, [])], { type: 'audio/midi' }), `${name}.mid`);
}

// Enregistrement en motif : les pas joués pendant la prise deviennent des blocs TR (un par suite du même motif).
const played = { tr: [], tr8: [] };
export function drumRecStart(id) { played[id] = []; machineOf(id).onPlayed = (step, time, pattern) => played[id].push({ step, time, pattern }); }
export function drumRecBlocks(id, rec, track) {
  machineOf(id).onPlayed = null;
  const list = played[id];
  played[id] = [];
  if (!list.length) return 0;
  const T = timeline.tempo, beatOf = time => (T.constant ? rec.beat + (time - rec.time) * rec.bpm / 60 : T.beat(T.sec(rec.beat) + (time - rec.time)));
  const runs = [];
  for (const p of list) {
    const last = runs[runs.length - 1];
    if (last && last.pattern === p.pattern && p.step === (last.first + last.n) % 16) last.n++;
    else runs.push({ pattern: p.pattern, first: p.step, n: 1, time: p.time });
  }
  const st = state[id];
  for (const r of runs) {
    const src = st.patterns[r.pattern], pattern = {};
    for (const [inst, row] of Object.entries(src)) pattern[inst] = row.map((_, k) => row[(r.first + k) % 16]);   // à partir du pas pris
    const d = cleanDrumBlock({ machine: id, pattern, params: st.params, globals: st.globals, mutes: st.mutes, kit: st.kit });
    const start = Math.max(0, Math.round(beatOf(r.time) / DRUM_STEP) * DRUM_STEP);
    const clip = newClip(id, start, r.n * DRUM_STEP, d, `${NAMES[id]} ${r.pattern + 1}`);
    state.tl.tracks[track].clips.push(clip);
    growSong(clip);
  }
  return runs.length;
}

export const DRUM_BLOCK_MACHINES = Object.keys(DRUM_MACHINES);
export const drumMachineName = id => NAMES[id];
