// Lignes d'automation de la timeline : sous une piste (bouton A de son en-tête), la courbe d'un réglage de la piste
// (volume, pano, filtres, envois), d'un réglage de l'un de ses inserts ou du volume de son bus, sur toute la durée du morceau. Clic = point (calé au quart de temps, Maj = libre),
// glisser = déplacer, clic droit = supprimer ; « Effacer » retire la courbe du réglage. Pendant la lecture, la courbe
// remplace le potentiomètre ; elle est dans l'export WAV.
import { ACID_AUTO, acidFmt, defaultAcidState } from '../acid.js';
import { t } from '../i18n.js';
import { FX_AUTO, FX_TYPES, fxParamLabel, insAutoPos, insAutoValue } from '../mixer.js';
import { ACID_AUTO_IDS, AUTO_PARAMS, autoAt, autoPos, autoValue, hasAuto } from '../timeline.js';
import { BUS_LETTERS } from './buses-ui.js';
import { state, timeline } from './core.js';
import { paramLabel } from './inserts-ui.js';
import { save } from './save.js';
import { TRACK_KNOBS, beatPx, renderTl } from './tl.js';

export const AUTO_H = 64;   // hauteur d'une ligne d'automation (px)
const SVG = 'http://www.w3.org/2000/svg';
const knob = id => TRACK_KNOBS.find(d => d.id === id);
export const fmtAuto = (id, v) => knob(id).fmt(autoValue(id, v));

// Ligne `id` de la piste `i` : où est sa courbe, sa valeur sans courbe, son affichage. null si elle n'existe plus
// (insert retiré, piste sortie de son bus).
export function laneOf(i, id) {
  const tr = state.tl.tracks[i];
  if (!tr) return null;
  const refresh = () => timeline.refreshAutomation(i);
  if (id in AUTO_PARAMS) {
    return { get: () => tr.auto[id], set: pts => { if (pts) tr.auto[id] = pts; else delete tr.auto[id]; return pts; },
      base: autoPos(id, tr[id] ?? AUTO_PARAMS[id].def), fmt: v => fmtAuto(id, v), label: t(`tl.k.${id}`), refresh };
  }
  const m = /^i(\d)\.(\w+)$/.exec(id);
  if (m) {
    const fx = tr.inserts[+m[1]], key = m[2];
    if (!fx || !FX_AUTO[fx.type]?.includes(key)) return null;
    const step = FX_TYPES[fx.type][key][2];
    return { get: () => fx.auto?.[key], set: pts => { if (pts) (fx.auto ??= {})[key] = pts; else if (fx.auto) { delete fx.auto[key]; if (!Object.keys(fx.auto).length) delete fx.auto; } return pts; },
      base: insAutoPos(fx.type, key, fx.p[key]), label: `${t(`fx.${fx.type}`)} · ${paramLabel(fx.type, key)}`, refresh,
      fmt: v => fxParamLabel(fx.type, key, Math.round(insAutoValue(fx.type, key, v) / step) * step, fx.p) };
  }
  // Réglage des blocs 303 de la piste (position du potentiomètre) : sans courbe, chaque bloc garde le sien.
  if (ACID_AUTO_IDS.includes(id)) {
    const key = id.slice(2), own = tr.clips.find(c => c.acid)?.acid.params[key] ?? defaultAcidState().params[key];
    return { get: () => tr.auto[id], set: pts => { if (pts) tr.auto[id] = pts; else delete tr.auto[id]; return pts; },
      base: own, fmt: v => acidFmt(key, v), label: `TB-303 · ${t(`acid.p.${key}`)}`, refresh };
  }
  if (id === 'bus.vol') {
    const b = tr.bus, bus = b === null || b === undefined ? null : state.tl.buses[b];
    if (!bus) return null;
    return { get: () => bus.auto?.vol, set: pts => { if (pts) bus.auto = { vol: pts }; else delete bus.auto; return pts; },
      base: autoPos('vol', bus.vol), fmt: v => fmtAuto('vol', v), label: t('auto.busVol', { bus: BUS_LETTERS[b] }), refresh: () => timeline.refreshBusAutomation(b) };
  }
  return null;
}
// Ligne affichée : celle choisie, ou le volume si elle n'existe plus.
const shownId = i => (laneOf(i, state.tl.tracks[i].autoParam) ? state.tl.tracks[i].autoParam : 'vol');
// Menu des lignes : réglages de la piste, de chacun de ses inserts automatisables, volume de son bus.
function fillLaneMenu(sel, i) {
  const tr = state.tl.tracks[i];
  const acid = tr.clips.some(c => c.acid) || ACID_AUTO_IDS.some(id => tr.auto[id]);
  const sig = JSON.stringify([acid, tr.inserts.map(f => [f.type, Object.keys(f.auto ?? {})]), tr.bus, Object.keys(tr.auto), state.tl.buses[tr.bus]?.auto ? 1 : 0, document.documentElement.lang]);
  if (sel.dataset.sig === sig) return;
  sel.dataset.sig = sig;
  sel.innerHTML = '';
  const group = (label, items) => {
    const g = document.createElement('optgroup');
    g.label = label;
    for (const id of items) { const l = laneOf(i, id); if (l) g.appendChild(new Option(`${id.startsWith('i') ? paramLabel(tr.inserts[+id[1]].type, id.slice(3)) : l.label}${l.get()?.length ? ' •' : ''}`, id)); }
    if (g.children.length) sel.appendChild(g);
  };
  group(t('auto.track'), Object.keys(AUTO_PARAMS));
  tr.inserts.forEach((fx, k) => group(`${k + 1}. ${t(`fx.${fx.type}`)}`, (FX_AUTO[fx.type] ?? []).map(key => `i${k}.${key}`)));
  if (tr.bus !== null && tr.bus !== undefined) group(t('auto.bus', { bus: BUS_LETTERS[tr.bus] }), ['bus.vol']);
  if (acid) group('TB-303', ACID_AUTO.map(k => `a.${k}`));   // (blocs 303 de la piste)
}

// Bouton A et réglages (choix du réglage, effacer) dans l'en-tête de la piste.
export function autoHead(head, i) {
  const btn = document.createElement('button');
  btn.className = 'tl-auto';
  btn.textContent = 'A';
  btn.title = t('auto.toggle');
  btn.addEventListener('click', () => { const tr = state.tl.tracks[i]; tr.autoOpen = !tr.autoOpen; renderTl(); save(); });
  head.appendChild(btn);
  const ctl = document.createElement('div');
  ctl.className = 'tl-auto-ctl';
  const sel = document.createElement('select');
  sel.addEventListener('change', () => { state.tl.tracks[i].autoParam = sel.value; renderTl(); save(); });
  const clear = document.createElement('button');
  clear.className = 'icon-only';
  clear.dataset.icon = 'trash';
  clear.title = t('auto.clear');
  clear.addEventListener('click', () => {
    const lane = laneOf(i, shownId(i));
    lane?.set(null);
    lane?.refresh();
    renderTl();
    save();
  });
  ctl.append(sel, clear);
  head.appendChild(ctl);
}

// En-tête : bouton allumé si la piste a des courbes ; réglages visibles si la ligne est ouverte.
export function renderAutoHead(head, tr, bottom) {
  const btn = head.querySelector('.tl-auto');
  const i = state.tl.tracks.indexOf(tr);
  btn.classList.toggle('active', hasAuto(tr));
  btn.classList.toggle('open', !!tr.autoOpen);
  const ctl = head.querySelector('.tl-auto-ctl');
  ctl.hidden = !tr.autoOpen;
  ctl.style.bottom = `${bottom}px`;
  const sel = ctl.querySelector('select');
  fillLaneMenu(sel, i);
  sel.value = shownId(i);
}

// Ligne d'automation d'une piste (dans son couloir, au-dessus de la ligne d'effets).
export function renderAutoLane(lane, i, bottom) {
  const tr = state.tl.tracks[i];
  let box = lane.querySelector('.tl-autolane');
  if (!tr.autoOpen) { box?.remove(); return 0; }
  if (!box) {
    box = document.createElement('div');
    box.className = 'tl-autolane';
    box.addEventListener('pointerdown', e => autoDown(e, i, box));
    box.addEventListener('contextmenu', e => e.preventDefault());
    lane.appendChild(box);
  }
  box.style.bottom = `${bottom}px`;
  box.style.height = `${AUTO_H}px`;
  drawAuto(box, i);
  return AUTO_H;
}

const H = AUTO_H - 8;   // hauteur utile (4 px de marge en haut et en bas)
const yOf = v => 4 + (1 - v) * H;
const vOf = y => Math.min(1, Math.max(0, 1 - (y - 4) / H));

function drawAuto(box, i) {
  const lane = laneOf(i, shownId(i)), pts = lane.get() ?? [];
  const w = state.tl.bars * state.tl.zoom, bp = beatPx();
  box.innerHTML = '';
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('width', w);
  svg.setAttribute('height', AUTO_H);
  // Ligne du potentiomètre quand il n'y a pas de courbe (pointillés), sinon la courbe.
  const line = document.createElementNS(SVG, 'polyline');
  const base = lane.base;
  const xy = pts.length ? [[0, pts[0].v], ...pts.map(p => [p.b * bp, p.v]), [w, pts[pts.length - 1].v]] : [[0, base], [w, base]];
  line.setAttribute('points', xy.map(([x, v]) => `${x},${yOf(v)}`).join(' '));
  line.setAttribute('class', pts.length ? 'auto-line' : 'auto-line idle');
  svg.appendChild(line);
  pts.forEach((p, k) => {
    const c = document.createElementNS(SVG, 'circle');
    c.setAttribute('cx', p.b * bp);
    c.setAttribute('cy', yOf(p.v));
    c.setAttribute('r', 4.5);
    c.setAttribute('class', 'auto-pt');
    c.dataset.k = k;
    const tip = document.createElementNS(SVG, 'title');
    tip.textContent = `${lane.fmt(p.v)} · ${t('auto.ptTitle')}`;
    c.appendChild(tip);
    svg.appendChild(c);
  });
  const label = document.createElement('span');
  label.className = 'tl-auto-label';
  label.textContent = pts.length ? lane.label : t('auto.empty', { p: lane.label });
  box.append(svg, label);
}

// Clic : nouveau point ou point existant ; glisser : déplacer ; clic droit : supprimer.
function autoDown(e, i, box) {
  e.stopPropagation();
  const lane = laneOf(i, shownId(i));
  const pts = lane.get() ?? lane.set([]);
  const r = box.getBoundingClientRect(), bp = beatPx();
  const at = ev => {
    const raw = Math.max(0, (ev.clientX - r.left) / bp);
    return { b: ev.shiftKey ? +raw.toFixed(3) : Math.round(raw * 4) / 4, v: +vOf(ev.clientY - r.top).toFixed(4) };
  };
  const hit = e.target.closest?.('.auto-pt');
  let p = hit ? pts[+hit.dataset.k] : null;
  if (e.button === 2) {
    if (p) { pts.splice(pts.indexOf(p), 1); if (!pts.length) lane.set(null); lane.refresh(); renderTl(); save(); }
    return;
  }
  if (e.button !== 0) return;
  if (!p) {
    const n = at(e);
    p = pts.find(q => Math.abs(q.b - n.b) < 1e-6) ?? n;
    if (!pts.includes(p)) pts.push(p);
    p.v = n.v;
    pts.sort((a, b) => a.b - b.b);
  }
  lane.refresh();
  drawAuto(box, i);
  const onMove = ev => {
    const n = at(ev);
    p.b = n.b;
    p.v = n.v;
    pts.sort((a, b) => a.b - b.b);
    drawAuto(box, i);
    lane.refresh();
  };
  const onUp = () => {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    // Deux points au même temps : le dernier déplacé gagne.
    lane.set(pts.filter((q, k) => q === p || Math.abs(q.b - p.b) > 1e-6 || k > pts.indexOf(p)));
    lane.refresh();
    renderTl();
    save();
  };
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

export { autoAt };
