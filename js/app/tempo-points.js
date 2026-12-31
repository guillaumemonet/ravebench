// Points de tempo de la timeline (rangée « Tempo » de la règle, sous les marqueurs) : le tempo change d'un coup à un point,
// ou en rampe (accélération / ralenti depuis le point d'avant). Clic = régler (BPM, rampe) ; glisser = déplacer (à la
// mesure, Maj = au temps) ; clic droit = supprimer ; double-clic dans la rangée ou « + Tempo » = nouveau point.
// La courbe du tempo est dessinée dans la rangée (un seul tracé SVG, refait seulement quand les points changent).
import { t } from '../i18n.js';
import { BEATS_PER_BAR } from '../timeline.js';
import { BPM_MAX, BPM_MIN, MAX_TEMPO_POINTS, clampBpm } from '../tempo-map.js';
import { $, state, timeline } from './core.js';
import { save } from './save.js';
import { beatPx, renderTlTime } from './tl.js';

const points = () => state.tl.tempo;
const sortPoints = () => points().sort((a, b) => a.b - b.b);
let editor = null;

/** Tempo juste avant le temps b (celui que le point posé là remplacerait). */
const tempoAt = b => timeline.tempo.bpmAt(Math.max(0, b - 1e-6));

// Points modifiés : la lecture repart d'où elle est (les instants à venir changent), l'affichage suit.
function changed() {
  sortPoints();
  if (timeline.playing && !timeline.recording) timeline.play(timeline.position());
  save();
  renderTempoPoints();
  renderTlTime(timeline.playing ? timeline.position() : state.tl.playhead);
}

export function addTempoPoint(b, bpm) {
  if (points().length >= MAX_TEMPO_POINTS || !(b > 0)) return null;
  const exist = points().find(p => Math.abs(p.b - b) < 1e-6);
  if (exist) return exist;
  const p = { b, bpm: clampBpm(bpm ?? tempoAt(b)) };
  points().push(p);
  changed();
  return p;
}

export function removeTempoPoint(p) {
  const i = points().indexOf(p);
  if (i >= 0) points().splice(i, 1);
  closeEditor();
  changed();
}

function closeEditor() { editor?.remove(); editor = null; }

// Petit panneau de réglage d'un point : BPM, rampe, supprimer.
function openEditor(p, anchor) {
  closeEditor();
  const box = document.createElement('div');
  box.className = 'tempo-edit';
  const bpm = document.createElement('input');
  Object.assign(bpm, { type: 'number', min: BPM_MIN, max: BPM_MAX, step: 1, value: p.bpm, title: t('tp.bpmTitle') });
  const ramp = document.createElement('input');
  ramp.type = 'checkbox';
  ramp.checked = !!p.ramp;
  const rampLabel = document.createElement('label');
  rampLabel.title = t('tp.rampTitle');
  rampLabel.append(ramp, document.createTextNode(` ${t('tp.ramp')}`));
  const del = document.createElement('button');
  del.textContent = t('tp.remove');
  del.dataset.icon = 'trash';
  bpm.addEventListener('change', () => { if (Number.isFinite(+bpm.value)) { p.bpm = clampBpm(+bpm.value); bpm.value = p.bpm; changed(); } });
  ramp.addEventListener('change', () => { if (ramp.checked) p.ramp = true; else delete p.ramp; changed(); });
  del.addEventListener('click', () => removeTempoPoint(p));
  for (const el of [bpm, ramp, del]) el.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Escape' || e.key === 'Enter') { bpm.dispatchEvent(new Event('change')); closeEditor(); } });
  box.append(bpm, document.createTextNode(' BPM '), rampLabel, del);
  box.addEventListener('pointerdown', e => e.stopPropagation());
  const r = anchor.getBoundingClientRect();
  box.style.left = `${r.left}px`;
  box.style.top = `${r.bottom + 4}px`;
  document.body.appendChild(box);
  editor = box;
  bpm.focus();
  bpm.select();
  // Clic ailleurs : fermé.
  setTimeout(() => window.addEventListener('pointerdown', function off(e) { if (!box.contains(e.target)) { window.removeEventListener('pointerdown', off); if (editor === box) closeEditor(); } }), 0);
}

export function buildTempoPoints() {
  const ruler = $('#tl-ruler');
  const add = document.createElement('button');
  add.id = 'tl-tempo-add';
  add.dataset.icon = 'plus';
  add.textContent = t('tp.add');
  add.title = t('tp.addTitle');
  add.addEventListener('click', () => {
    const pos = timeline.playing ? timeline.position() : state.tl.playhead;
    const b = Math.max(BEATS_PER_BAR, Math.round(pos / BEATS_PER_BAR) * BEATS_PER_BAR);
    const p = addTempoPoint(b);
    const el = p && [...ruler.querySelectorAll('.tl-tempo')].find(x => x._obj === p);
    if (el) openEditor(p, el);
  });
  $('#tl-grid .tl-corner').appendChild(add);
  // Double-clic dans la rangée du tempo : un point à cette mesure.
  ruler.addEventListener('dblclick', e => {
    if (!e.target.closest('.tl-tempo-row') || e.target.closest('.tl-tempo')) return;
    e.stopPropagation();
    const r = ruler.getBoundingClientRect();
    const b = Math.round((e.clientX - r.left) / beatPx() / BEATS_PER_BAR) * BEATS_PER_BAR;
    if (b > 0) addTempoPoint(b);
  }, true);
  renderTempoPoints();
}

export function renderTempoPoints() {
  const ruler = $('#tl-ruler');
  if (!ruler) return;
  ruler.querySelector('.tl-tempo-row')?.remove();
  const row = document.createElement('div');
  row.className = 'tl-tempo-row';
  row.title = t('tp.rowTitle');
  const bp = beatPx(), list = points();
  // Courbe du tempo (hauteur : de 40 à 400 BPM en échelle logarithmique), seulement s'il y a des points.
  if (list.length) {
    const T = timeline.tempo, end = state.tl.bars * BEATS_PER_BAR, H = 14;
    const y = bpm => (1 - Math.log(bpm / BPM_MIN) / Math.log(BPM_MAX / BPM_MIN)) * (H - 2) + 1;
    const xs = [0];
    for (const p of list) xs.push(p.b);
    xs.push(end);
    const d = [];
    let prev = T.bpmAt(0);
    d.push(`M0 ${y(prev).toFixed(1)}`);
    for (const p of list) {
      if (p.b > end) break;
      const x = (p.b * bp).toFixed(1);
      if (p.ramp) d.push(`L${x} ${y(p.bpm).toFixed(1)}`);
      else d.push(`L${x} ${y(prev).toFixed(1)}`, `L${x} ${y(p.bpm).toFixed(1)}`);
      prev = p.bpm;
    }
    d.push(`L${(end * bp).toFixed(1)} ${y(prev).toFixed(1)}`);
    row.innerHTML = `<svg class="tl-tempo-curve" width="${end * bp}" height="${H}"><path d="${d.join(' ')}"/></svg>`;
  }
  for (const p of list) {
    const el = document.createElement('div');
    el.className = `tl-tempo${p.ramp ? ' ramp' : ''}`;
    el.style.left = `${p.b * bp}px`;
    el.textContent = `${p.ramp ? '↗ ' : ''}${Math.round(p.bpm * 10) / 10}`;
    el.title = t('tp.title');
    el._obj = p;
    el.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); removeTempoPoint(p); });
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      e.stopPropagation();
      const x0 = e.clientX, b0 = p.b;
      let moved = false;
      const onMove = ev => {
        if (!moved && Math.abs(ev.clientX - x0) < 4) return;
        moved = true;
        const raw = Math.max(0, b0 + (ev.clientX - x0) / bp);
        const b = ev.shiftKey ? Math.round(raw) : Math.round(raw / BEATS_PER_BAR) * BEATS_PER_BAR;
        if (b > 0) { p.b = b; el.style.left = `${b * bp}px`; }
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (moved) {
          // Deux points sur le même temps : celui qu'on vient de poser remplace l'autre.
          state.tl.tempo = points().filter(q => q === p || Math.abs(q.b - p.b) > 1e-6);
          changed();
        } else openEditor(p, el);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
    row.appendChild(el);
  }
  ruler.appendChild(row);
}
