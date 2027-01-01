// Fenêtre de la TB-303 : ses 8 motifs (1 à 64 pas), ou un bloc 303 de la timeline ouvert dedans (double-clic sur le
// bloc, ou « Ouvrir dans la 303 ») : les changements de motif et de son vont alors dans le bloc.
import { ACID_BASE, ACID_MAX_STEPS, ACID_PARAMS, ACID_PATTERNS, ACID_ROWS, ACID_STEP, acidFmt, acidRest, acidSeq, acidSteps, cleanAcidBlock, defaultAcidState, seqToSteps } from '../acid.js';
import { acidLine } from '../patterngen.js';
import { t } from '../i18n.js';
import { catColor } from '../library.js';
import { download } from '../recorder.js';
import { writeMidi } from '../smf.js';
import { clipEvents, patLen } from '../notes.js';
import { BEATS_PER_BAR } from '../timeline.js';
import { $, acid, acidBlock, acidEdit, acidSt, drum, setAcidEdit, state, timeline, tlHistory, wm } from './core.js';
import { arcPath } from './knobs.js';
import { freeTracks } from './midi-files.js';
import { toast } from './misc.js';
import { acidPresets, acidSoundChanged, buildAcidPresets } from './presets-bar.js';
import { save } from './save.js';
import { renderTr } from './drum-ui.js';
import { growSong, renderTl, trackName } from './tl.js';

// ---------- TB-303 ----------

export let acidCells = [];          // acidCells[ligne][pas] ; lignes : notes de fa aigu à fa, puis Oct +, Oct −, Accent, Slide
export let acidHeads = [];
export const ACID_FLAGS = ['up', 'down', 'acc', 'slide'];
export let acidStepRec = false;     // saisie pas à pas au clavier
export let acidCursor = 0;
export const acidPattern = () => { const s = acidSt(); return s.patterns[s.pattern]; };
const setPattern = steps => { const s = acidSt(); s.patterns[s.pattern] = steps; };

export function buildAcid() {
  acid.onStep = renderAcidHead;
  acid.onPattern = () => { renderAcid(); save(); };
  // La 303 peut suivre l'horloge de la 909 (et s'arrêter avec elle).
  drum.listeners.push((step, time, dur) => acid.onClock(step, time, dur));
  const prevStop = drum.onStop;
  drum.onStop = () => { prevStop(); acid.clockStopped(); renderAcid(); };
  $('#acid-play').addEventListener('click', toggleAcid);
  $('#acid-wave').addEventListener('click', () => { const s = acidSt(); s.wave = s.wave === 'sawtooth' ? 'square' : 'sawtooth'; acidSoundChanged(); });
  $('#acid-link').addEventListener('click', () => { state.acid.link = !state.acid.link; if (!state.acid.link) acid.clockStopped(); renderAcid(); save(); });
  $('#acid-rec').addEventListener('click', () => { acidStepRec = !acidStepRec; acidCursor = 0; renderAcid(); });
  $('#acid-rest').addEventListener('click', () => acidWrite(null));
  $('#acid-random').addEventListener('click', () => {
    const n = acidPattern().length, line = acidLine();
    setPattern(Array.from({ length: n }, (_, k) => ({ ...line[k % line.length] })));
    renderAcid();
    save();
  });
  $('#acid-clear').addEventListener('click', () => { setPattern(acidPattern().map(acidRest)); renderAcid(); save(); });
  $('#acid-len').addEventListener('change', e => setAcidLen(+e.target.value));
  $('#acid-to-tl').addEventListener('click', () => acidToTimeline());
  $('#acid-recmode').addEventListener('click', () => { state.acid.recMode = state.acid.recMode === 'motif' ? 'audio' : 'motif'; renderAcid(); save(); });
  $('#acid-ok').addEventListener('click', () => closeAcidBlock());
  $('#acid-cancel').addEventListener('click', () => cancelAcidBlock());
  for (let k = 0; k < ACID_PATTERNS; k++) {
    const btn = document.createElement('button');
    btn.textContent = k + 1;
    btn.title = t('acid.pattern', { n: k + 1 });
    btn.addEventListener('click', () => acid.selectPattern(k));
    $('#acid-patterns').appendChild(btn);
  }
  buildAcidKnobs();
  buildAcidPresets();
  renderAcid();
}

// Grille : une colonne par pas du motif affiché (refaite quand sa longueur change).
let gridLen = 0;
function buildAcidGrid(n) {
  const grid = $('#acid-grid');
  grid.innerHTML = '';
  grid.style.gridTemplateColumns = `56px repeat(${n}, minmax(${n > 32 ? 9 : 14}px, 1fr))`;
  grid.classList.toggle('long', n > 32);
  acidCells = [];
  acidHeads = [];
  // En-tête : numéros des pas (tête de lecture, curseur de saisie).
  grid.appendChild(document.createElement('span'));
  for (let s = 0; s < n; s++) {
    const h = document.createElement('button');
    h.className = 'acid-head';
    h.textContent = n > 32 && s % 4 ? '' : s + 1;
    h.title = t('acid.cursor');
    h.addEventListener('click', () => { acidCursor = s; renderAcid(); });
    grid.appendChild(h);
    acidHeads[s] = h;
  }
  const names = t('notes');
  for (let r = 0; r < ACID_ROWS + ACID_FLAGS.length; r++) {
    const note = ACID_ROWS - 1 - r;   // fa aigu en haut
    const isNote = r < ACID_ROWS;
    const label = document.createElement('span');
    label.className = 'acid-label' + (isNote ? '' : ' flag');
    label.textContent = isNote ? names[(ACID_BASE + note) % 12] + (note === ACID_ROWS - 1 ? '′' : '') : t(`acid.f.${ACID_FLAGS[r - ACID_ROWS]}`);
    grid.appendChild(label);
    acidCells[r] = [];
    for (let s = 0; s < n; s++) {
      const cell = document.createElement('button');
      const sharp = isNote && [1, 3, 6, 8, 10].includes((ACID_BASE + note) % 12);
      cell.className = 'acid-cell' + (s % 4 === 0 ? ' beat' : '') + (sharp ? ' sharp' : '') + (isNote ? '' : ` flag ${ACID_FLAGS[r - ACID_ROWS]}`);
      cell.addEventListener('click', () => (isNote ? acidToggleNote(s, note) : acidToggleFlag(s, ACID_FLAGS[r - ACID_ROWS])));
      grid.appendChild(cell);
      acidCells[r][s] = cell;
    }
  }
  gridLen = n;
  acidHead = -1;
}

// Longueur du motif affiché : de 1 à 64 pas (des silences ajoutés à la fin, ou les derniers pas retirés).
export function setAcidLen(n) {
  n = Math.min(ACID_MAX_STEPS, Math.max(1, Math.round(n) || 16));
  const pat = acidPattern();
  if (n === pat.length) { renderAcid(); return; }
  setPattern(Array.from({ length: n }, (_, k) => (pat[k] ? { ...pat[k] } : acidRest())));
  acidCursor = Math.min(acidCursor, n - 1);
  renderAcid();
  save();
}

export function acidToggleNote(s, note) {
  const st = acidPattern()[s];
  if (st.gate && st.note === note) st.gate = false;
  else { st.gate = true; st.note = note; acid.preview(st); }
  renderAcid();
  save();
}

export function acidToggleFlag(s, flag) {
  const st = acidPattern()[s];
  if (flag === 'up') st.oct = st.oct === 1 ? 0 : 1;
  else if (flag === 'down') st.oct = st.oct === -1 ? 0 : -1;
  else st[flag] = !st[flag];
  renderAcid();
  save();
}

// Saisie au clavier : la note jouée va dans le pas du curseur, qui avance (silence : bouton « Silence »).
export function acidWrite(midi, velocity = 0.8) {
  const pat = acidPattern();
  const st = pat[acidCursor];
  if (midi === null) {
    st.gate = false;
  } else {
    const i = midi - ACID_BASE;
    const oct = Math.max(-1, Math.min(1, Math.floor(i / 12)));
    Object.assign(st, { gate: true, note: ((i % 12) + 12) % 12, oct, acc: velocity > 0.85, slide: false });
    acid.preview(st);
  }
  acidCursor = (acidCursor + 1) % pat.length;
  renderAcid();
  save();
}

// Touche du clavier (APC ou ordinateur) : true si la saisie de la 303 l'a prise.
export function acidKey(note, velocity, on) {
  if (!acidStepRec || !wm.isOpen('acid')) return false;
  if (on) acidWrite(note, velocity);
  return true;
}

export function toggleAcid() {
  if (acid.playing) {
    if (acid.linked) drum.stop(); else acid.stop();
  } else if (state.acid.link) {
    drum.start(timeline.playing);   // suit la 909 : les deux démarrent ensemble
  } else {
    acid.start(timeline.playing);
  }
  renderAcid();
  renderTr();
}

export const acidKnobEls = [];
export function buildAcidKnobs() {
  const wrap = $('#acid-knobs');
  ACID_PARAMS.forEach((id, k) => {
    const el = document.createElement('div');
    el.className = 'knob';
    el.innerHTML = `
      <svg viewBox="0 0 80 80">
        <path class="track" d="${arcPath(1)}" fill="none" stroke-width="8" stroke-linecap="round"/>
        <path class="arc" fill="none" stroke-width="8" stroke-linecap="round"/>
      </svg>
      <div class="value"></div><div class="label">${t(`acid.p.${id}`)}</div>`;
    const turn = pos => {
      const steps = acidSteps(id);
      acidSt().params[id] = Math.min(1, Math.max(0, steps ? Math.round(pos * (steps - 1)) / (steps - 1) : pos));
      acidSoundChanged();
    };
    let lastY = null;
    el.addEventListener('pointerdown', e => { lastY = e.clientY; try { el.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ } });
    el.addEventListener('pointermove', e => {
      if (lastY === null || Math.abs(lastY - e.clientY) < 2) return;
      const step = acidSteps(id) ? 1 / (acidSteps(id) - 1) / 3 : 0.005;
      turn(acidSt().params[id] + (lastY - e.clientY) * step * (e.shiftKey ? 0.25 : 1));
      lastY = e.clientY;
    });
    el.addEventListener('pointerup', () => { if (lastY !== null) save(); lastY = null; });
    el.addEventListener('wheel', e => { e.preventDefault(); turn(acidSt().params[id] + (e.deltaY < 0 ? 0.02 : -0.02)); }, { passive: false });
    el.addEventListener('dblclick', () => { turn(defaultAcidState().params[id]); save(); });
    acidKnobEls[k] = el;
    wrap.appendChild(el);
  });
}

export function renderAcidKnobs() {
  const params = acidSt().params;
  ACID_PARAMS.forEach((id, k) => {
    const el = acidKnobEls[k];
    if (!el) return;
    const p = params[id];
    el.querySelector('.arc').setAttribute('d', p > 0.001 ? arcPath(p) : '');
    el.querySelector('.value').textContent = acidFmt(id, p);
  });
  blockTouched();
}

export function renderAcid() {
  if (!$('#acid-grid')) return;
  if (acidEdit && !acidBlock()) closeAcidBlock(false);   // bloc supprimé (ou annulé) : retour aux motifs
  const st = acidSt(), block = acidBlock();
  const pat = acidPattern(), n = pat.length;
  if (n !== gridLen) buildAcidGrid(n);
  const play = $('#acid-play');
  play.textContent = acid.playing ? t('tr.stop') : t('tr.play');
  play.dataset.icon = acid.playing ? 'stop' : 'play';
  play.classList.toggle('active', acid.playing);
  $('#acid-wave').textContent = st.wave === 'sawtooth' ? t('acid.saw') : t('acid.square');
  $('#acid-wave').dataset.icon = st.wave === 'sawtooth' ? 'w-saw' : 'w-square';
  $('#acid-link').classList.toggle('active', state.acid.link);
  $('#acid-rec').classList.toggle('active', acidStepRec);
  $('#acid-rest').disabled = !acidStepRec;
  $('#acid-len').value = n;
  $('#acid-recmode').textContent = t(state.acid.recMode === 'motif' ? 'acid.recMotif' : 'acid.recAudio');
  $('#acid-recmode').classList.toggle('active', state.acid.recMode === 'motif');
  $('#acid-patterns').hidden = !!block;
  $('#acid-to-tl').hidden = !!block;
  $('#acid-cancel').hidden = !block;
  $('#acid-block').hidden = !block;
  if (block) $('#acid-block-name').textContent = t('acid.blockEdit', { name: block.name, track: trackName(state.tl.tracks.findIndex(tr => tr.clips.includes(block))) });
  [...$('#acid-patterns').children].forEach((btn, k) => {
    btn.classList.toggle('active', k === state.acid.pattern);
    btn.classList.toggle('queued', k === acid.queued);
    btn.classList.toggle('used', state.acid.patterns[k].some(s => s.gate));
  });
  for (let s = 0; s < n; s++) {
    const step = pat[s];
    for (let r = 0; r < ACID_ROWS; r++) {
      const cell = acidCells[r][s];
      const on = step.gate && step.note === ACID_ROWS - 1 - r;
      cell.classList.toggle('on', on);
      cell.classList.toggle('accent', on && step.acc);
      cell.textContent = on && step.oct ? (step.oct > 0 ? '↑' : '↓') : '';
    }
    const flags = { up: step.oct === 1, down: step.oct === -1, acc: step.acc, slide: step.slide };
    ACID_FLAGS.forEach((f, k) => acidCells[ACID_ROWS + k][s].classList.toggle('on', flags[f]));
    acidHeads[s].classList.toggle('cursor', acidStepRec && s === acidCursor);
  }
  renderAcidKnobs();
}

export let acidHead = -1;
export function renderAcidHead(step) {
  if (acidHead >= 0) for (const row of acidCells) row[acidHead]?.classList.remove('head');
  acidHeads[acidHead]?.classList.remove('playing');
  acidHead = step;
  if (step >= 0 && acidHeads[step]) {
    for (const row of acidCells) row[step].classList.add('head');
    acidHeads[step].classList.add('playing');
  } else if (step < 0) {
    renderAcid();
  }
}

// ---------- Blocs 303 de la timeline ----------

// Notes du bloc tirées de son motif (affichage, sortie MIDI, export en notes) : un motif, répété sur la longueur du bloc.
export function syncAcidNotes(clip) {
  const { seq, pat } = acidSeq(clip.acid.steps);
  clip.seq = seq;
  clip.pat = pat;
  delete clip.note; delete clip.notes; delete clip.vel;
}

// Le bloc ouvert a changé (motif, son) : ses notes et la timeline suivent ; en lecture, la suite joue le nouveau motif.
let blockSig = '', replayTimer = 0;
function blockTouched() {
  const c = acidBlock();
  if (!c) { blockSig = ''; return; }
  const sig = JSON.stringify(c.acid);
  if (sig === blockSig) return;
  const first = !blockSig;
  blockSig = sig;
  if (first) return;
  syncAcidNotes(c);
  renderTl();
  if (!timeline.playing) return;
  clearTimeout(replayTimer);
  replayTimer = setTimeout(() => {
    if (!timeline.playing || timeline.recording) return;
    const pos = timeline.position();
    timeline.play(state.tl.loop ? pos % timeline.length : pos);
  }, 250);
}

// Ouvrir un bloc 303 dans la fenêtre (la 303 joue alors son motif et son son).
// À l'ouverture : une copie du bloc (pour « Annuler ») et un repère dans l'historique (toute la modification = une étape).
let opened = null;
export function openAcidBlock(clip) {
  if (!clip?.acid) return;
  if (acidEdit === clip.id) { wm.toggle('acid', true); return; }
  if (acidEdit) closeAcidBlock(false);   // un autre bloc était ouvert : ses modifications sont validées
  if (acid.playing) acid.stop();
  opened = { acid: JSON.stringify(clip.acid), mark: tlHistory?.mark() ?? 0 };
  setAcidEdit(clip.id);
  blockSig = JSON.stringify(clip.acid);
  acidCursor = 0;
  wm.toggle('acid', true);
  acid.update();
  renderAcid();
  acidPresets?.render();
}

// « Valider les modifications » : le bloc garde ce qui a été fait ; la fenêtre revient aux motifs.
export function closeAcidBlock(render = true) {
  if (!acidEdit) return;
  if (acid.playing) acid.stop();
  setAcidEdit(null);
  blockSig = '';
  acid.update();
  if (opened) { tlHistory?.squash(opened.mark); opened = null; }
  if (render) { renderAcid(); acidPresets?.render(); }
}

// « Annuler » : le bloc redevient tel qu'il était à l'ouverture (motif, longueur, son), puis la fenêtre revient aux motifs.
export function cancelAcidBlock() {
  const c = acidBlock();
  if (c && opened) {
    c.acid = JSON.parse(opened.acid);
    blockTouched();   // notes, timeline et lecture suivent
    save();
  }
  closeAcidBlock();
}

// Contenu d'un nouveau bloc : le motif affiché et le son de la 303 (copies : le bloc est indépendant).
const blockFromWindow = () => {
  const st = acidSt();
  return cleanAcidBlock({ steps: acidPattern(), wave: st.wave, params: st.params, sound: st.sound });
};

// « Vers la timeline » : un bloc 303 à la mesure de la tête de lecture, sur la piste armée ou la première piste libre ;
// il dure 4 mesures (ou un nombre entier de motifs s'ils ne tombent pas juste).
export function acidToTimeline() {
  const a = blockFromWindow();
  if (!a.steps.some(s => s.gate)) { toast(t('acid.emptyPattern'), 3000); return null; }
  const pat = a.steps.length * ACID_STEP;
  const bars = BEATS_PER_BAR * 4;
  const len = Math.abs(bars / pat - Math.round(bars / pat)) < 1e-6 ? bars : Math.ceil(bars / pat) * pat;
  const start = Math.floor(state.tl.playhead / BEATS_PER_BAR) * BEATS_PER_BAR;
  const [track] = freeTracks(start, start + len, 1);
  if (track === undefined) { toast(t('lib.menu.noTrack'), 3000); return null; }
  const n = state.tl.tracks.flatMap(tr => tr.clips).filter(c => c.acid).length + 1;
  const clip = { id: crypto.randomUUID(), type: 'note', start, len, name: `${t('acid.blockName')} ${n}`, color: catColor('bass'), cat: 'bass', acid: a };
  syncAcidNotes(clip);
  state.tl.tracks[track].clips.push(clip);
  growSong(clip);
  renderTl();
  save();
  toast(t('acid.placed', { track: trackName(track), bar: start / BEATS_PER_BAR + 1 }), 3000);
  return { track, clip };
}

// Bloc de notes ordinaire -> bloc 303 (son : celui de la 303) : calé à la double croche, une note par pas, glissé quand
// les notes se chevauchent, accent quand elles sont fortes. Prévient si des notes sont perdues ou ramenées d'octave.
export function notesToAcid(clip) {
  if (clip.type !== 'note' || clip.acid || clip.smps || clip.kick) return false;
  const pat = patLen(clip);
  const notes = clipEvents({ ...clip, len: Math.min(clip.len, pat) });
  const { steps, lost, moved } = seqToSteps(notes, pat);
  const st = state.acid;
  clip.acid = cleanAcidBlock({ steps, wave: st.wave, params: st.params, sound: st.sound });
  delete clip.osc; delete clip.preset;
  if (pat > steps.length * ACID_STEP + 1e-6) toast(t('acid.tooLong', { n: steps.length }), 4000);
  syncAcidNotes(clip);
  renderTl();
  save();
  if (lost || moved) toast(t('acid.imported', { lost, moved }), 5000);
  return true;
}

// Bloc 303 -> bloc de notes ordinaire (joué par le synthé) : les mêmes notes ; l'inverse redonne le même motif.
export function acidToNotes(clip) {
  if (!clip.acid) return false;
  syncAcidNotes(clip);
  if (acidEdit === clip.id) closeAcidBlock();
  delete clip.acid;
  renderTl();
  save();
  return true;
}

// Enregistrement de la 303 en motif (réglage « Motif » de la fenêtre) : les pas joués pendant la prise deviennent des
// blocs 303 (un par suite du même motif), au lieu d'un enregistrement audio.
const played = [];
export function acidRecStart() { played.length = 0; }
export function acidRecStep(step, time, pattern) { played.push({ step, time, pattern }); }
export function acidRecBlocks(rec, track) {
  if (!played.length) return 0;
  const T = timeline.tempo, beatOf = time => (T.constant ? rec.beat + (time - rec.time) * rec.bpm / 60 : T.beat(T.sec(rec.beat) + (time - rec.time)));
  const runs = [];
  for (const p of played) {
    const last = runs[runs.length - 1];
    if (last && last.pattern === p.pattern && p.step === (last.steps.length + last.first) % state.acid.patterns[p.pattern].length) last.steps.push(p);
    else runs.push({ pattern: p.pattern, first: p.step, steps: [p] });
  }
  let made = 0;
  for (const r of runs) {
    const pat = state.acid.patterns[r.pattern], n = pat.length;
    const start = Math.max(0, Math.round(beatOf(r.steps[0].time) / ACID_STEP) * ACID_STEP);
    const steps = Array.from({ length: n }, (_, k) => ({ ...pat[(r.first + k) % n] }));   // le motif, à partir du pas où la prise l'a pris
    const a = cleanAcidBlock({ steps, wave: state.acid.wave, params: state.acid.params, sound: state.acid.sound });
    const clip = { id: crypto.randomUUID(), type: 'note', start, len: r.steps.length * ACID_STEP, name: `${t('acid.blockName')} ${r.pattern + 1}`, color: catColor('bass'), cat: 'bass', acid: a };
    syncAcidNotes(clip);
    state.tl.tracks[track].clips.push(clip);
    growSong(clip);
    made++;
  }
  played.length = 0;
  return made;
}

// Un bloc 303 en fichier MIDI (ses notes telles qu'elles sonnent sur la longueur du bloc ; rouvert puis changé en bloc
// 303, il redonne le même motif).
export function acidBlockMidi(clip) {
  syncAcidNotes(clip);
  const notes = clipEvents(clip).map(e => ({ t: e.t, len: e.len, note: e.note, vel: e.vel }));
  const name = (clip.name || 'TB-303').replace(/[\\/:*?"<>|]+/g, '_');
  download(new Blob([writeMidi([{ name, channel: 0, program: 38, notes }], state.bpm, [])], { type: 'audio/midi' }), `${name}.mid`);
}
