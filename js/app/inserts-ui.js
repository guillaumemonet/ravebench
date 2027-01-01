// Rack d'effets d'insert (voies du mixeur, pistes de la timeline) : liste des effets avec leurs réglages,
// menu pour en ajouter, bouton pour en retirer.
import { t } from '../i18n.js';
import { DUCK_BUS, FX_LOG, FX_TYPES, GATE_DIVS, LFO_BARS, PEQ_OFF, ROOMS, SHIMMER_INTERVALS, fxParamLabel, newFx, peqResponse } from '../mixer.js';
import { BUS_COUNT } from '../timeline.js';
import { everyFrame } from '../ticker.js';
import { engine, state } from './core.js';
import { save } from './save.js';
import { guessCat } from '../library.js';
import * as store from '../storage.js';
import { decodeAudio } from '../decode.js';
import { bufferCache } from './sounds.js';

export const fxOptions = (exclude = []) => Object.keys(FX_TYPES).filter(k => !exclude.includes(k)).map(k => `<option value="${k}">${t(`fx.${k}`)}</option>`).join('');

// Libellé d'un réglage : propre à l'effet s'il en a un (fx.duck.p.depth), sinon commun (fx.p.depth).
export const paramLabel = (type, key) => { const k = `fx.${type}.p.${key}`, v = t(k); return v === k ? t(`fx.p.${key}`) : v; };
// Réglages à choix (menu) : source et bande d'une baisse commandée par une autre piste.
const BUS_LETTERS = 'ABCDEFGH';
function choicesOf(type, key, owner) {
  if (type === 'reverb' && key === 'gate') return [[0, t('fx.reverb.gateOff')], [1, t('fx.reverb.gateOn')]];
  if (type === 'reverb' && key === 'sync') return GATE_DIVS.map((_, k) => [k, t(`fx.reverb.sync.${k}`)]);
  if (type === 'reverb' && key === 'shInt') return SHIMMER_INTERVALS.map((n, k) => [k, t(`fx.reverb.int.${n}`)]);
  if (type === 'reverb' && key === 'room') return [...ROOMS.map((_, k) => [k, fxParamLabel('reverb', 'room', k)]), [ROOMS.length, t('fx.reverb.roomIr')]];
  if (type === 'echo' && key === 'ping') return [[0, t('fx.echo.pingOff')], [1, t('fx.echo.pingOn')]];
  if (type === 'formant' && key === 'mouth') return t('fx.formant.mouths').map((l, k) => [k, l]);
  if ((type === 'notch' || type === 'formant') && key === 'rate') return LFO_BARS.map((b, k) => [k, fxParamLabel(type, 'rate', k)]);
  if (type === 'comb' && key === 'follow') return [[0, t('fx.comb.followOff')], [1, t('fx.comb.followOn')]];
  if ((type === 'duck' || type === 'trans') && key === 'band') return [[0, t('fx.duck.bandOff')], [1, t('fx.duck.bandOn')]];
  if (type !== 'duck') return null;
  if (key !== 'src') return null;
  const tracks = state.tl.tracks.map((tr, i) => [i, tr.name || t('tl.track', { n: i + 1 })]).filter(([i]) => i !== owner?.track);
  const buses = Array.from({ length: BUS_COUNT }, (_, b) => [DUCK_BUS + b, `${t('fx.duck.bus')} ${BUS_LETTERS[b]}${state.tl.buses[b]?.name ? ` · ${state.tl.buses[b].name}` : ''}`]).filter(([k]) => k !== DUCK_BUS + (owner?.bus ?? -9));
  return [[-1, t('fx.duck.none')], ...tracks, ...buses];
}

// Réverbe à réponse chargée : bouton pour choisir un WAV (gardé comme son de l'utilisateur, il est sauvé avec le projet).
function irRow(fx, changed) {
  const row = document.createElement('div');
  row.className = 'fx-param fx-ir';
  row.title = t('fx.reverb.irTitle');
  row.innerHTML = `<button type="button" data-icon="folder"></button><em></em><input type="file" accept="audio/*,.wav" hidden>`;
  const [btn, em, inp] = row.children;
  btn.textContent = t('fx.reverb.irLoad');
  em.textContent = fx.p.irName || t('fx.reverb.irNone');
  btn.addEventListener('click', () => inp.click());
  inp.addEventListener('change', async () => {
    const file = inp.files?.[0];
    if (!file) return;
    const data = await file.arrayBuffer();
    let buffer;
    try { buffer = await decodeAudio(engine.ctx, data.slice(0)); } catch { alert(t('editor.unreadable', { name: file.name })); return; }
    const sampleId = `user:${crypto.randomUUID()}`, name = file.name.replace(/\.[^.]+$/, '').slice(0, 32);
    await store.saveSample(sampleId, { name, data });
    bufferCache.set(sampleId, buffer);
    state.userSounds.push({ sampleId, name, cat: guessCat(name), from: 'ir' });
    fx.p.ir = sampleId; fx.p.irName = name;
    changed();
  });
  return row;
}

/**
 * Affiche les effets de `list()` dans `box` (vidé avant) et relie le menu `add` (un <select>).
 * @param {HTMLElement} box
 * @param {HTMLSelectElement} add
 * @param {() => object[]} list   effets { type, p } (state.mix.channels[id].fx, state.tl.tracks[i].inserts)
 * @param {{ max: number, rebuild: () => void, update: (k: number) => void, node?: (k: number) => object }} o
 *   node(k) : l'effet `k` en train de jouer (spectre de l'égaliseur paramétrique), s'il existe
 */
export function renderInsertRack(box, add, list, o) {
  const fxs = list();
  box.innerHTML = '';
  fxs.forEach((fx, k) => {
    const item = document.createElement('div');
    item.className = 'fx';
    item.innerHTML = `<div class="fx-head"><b>${t(`fx.${fx.type}`)}</b><button class="fx-del" title="${t('mix.removeFx')}">✕</button></div>`;
    if (fx.type === 'peq') peqEditor(item, fx, k, o);
    else for (const [key, [min, max, step]] of Object.entries(FX_TYPES[fx.type])) {
      if ((fx.type === 'duck' || fx.type === 'trans') && (key === 'lo' || key === 'hi') && !fx.p.band) continue;   // plage : seulement avec une bande
      if ((fx.type === 'notch' || fx.type === 'formant') && key === 'lfo' && !fx.p.rate) continue;   // balayage : seulement avec un LFO
      // Réverbe : réglages de la coupure seulement avec le gate ; la durée en ms seulement hors fraction de temps.
      if (fx.type === 'reverb' && ((['sync', 'hold', 'close'].includes(key) && !fx.p.gate) || (key === 'hold' && fx.p.sync))) continue;
      const row = document.createElement('label');
      row.className = 'fx-param';
      const choices = choicesOf(fx.type, key, o.owner);
      if (choices) {
        row.innerHTML = `<span>${paramLabel(fx.type, key)}</span><select>${choices.map(([v, l]) => `<option value="${v}"${v === fx.p[key] ? ' selected' : ''}>${escapeHtml(l)}</option>`).join('')}</select>`;
        row.querySelector('select').addEventListener('change', e => { fx.p[key] = +e.target.value; o.update(k); renderInsertRack(box, add, list, o); save(); });
        item.appendChild(row);
        if (fx.type === 'reverb' && key === 'room' && fx.p.room === ROOMS.length) item.appendChild(irRow(fx, () => { o.update(k); renderInsertRack(box, add, list, o); save(); }));
        continue;
      }
      const log = FX_LOG[fx.type]?.has(key);
      const toPos = v => (log ? Math.round(Math.log(v / min) / Math.log(max / min) * 1000) : v);
      const fromPos = x => (log ? Math.round(min * Math.pow(max / min, x / 1000)) : x);
      row.innerHTML = `<span>${paramLabel(fx.type, key)}</span><input type="range" min="${log ? 0 : min}" max="${log ? 1000 : max}" step="${log ? 1 : step}" value="${toPos(fx.p[key])}"><em></em>`;
      const inp = row.querySelector('input');
      const em = row.querySelector('em');
      em.textContent = fxParamLabel(fx.type, key, fx.p[key], fx.p);
      inp.addEventListener('input', () => {
        fx.p[key] = fromPos(+inp.value);
        o.update(k);
        if (key === 'mode') { renderInsertRack(box, add, list, o); save(); } else em.textContent = fxParamLabel(fx.type, key, fx.p[key], fx.p);
      });
      inp.addEventListener('change', () => save());   // au lâcher : une seule étape d'annulation par geste
      inp.addEventListener('dblclick', () => {   // retour à la valeur par défaut
        fx.p[key] = FX_TYPES[fx.type][key][3];
        o.update(k);
        renderInsertRack(box, add, list, o);
        save();
      });
      item.appendChild(row);
    }
    item.querySelector('.fx-del').addEventListener('click', () => {
      fxs.splice(k, 1);
      o.rebuild();
      renderInsertRack(box, add, list, o);
      save();
    });
    box.appendChild(item);
  });
  add.disabled = fxs.length >= o.max;
  add.onchange = () => {
    const type = add.value;
    add.value = '';
    if (!type || list().length >= o.max) return;
    list().push(newFx(type));
    o.rebuild();
    renderInsertRack(box, add, list, o);
    save();
  };
}

// ---------- Égaliseur paramétrique : courbe (spectre de la piste derrière), poignées, réglages de l'étage choisi ----------

const F_MIN = 20, F_MAX = 20000, G_RANGE = 18;
const logPos = (v, min, max) => Math.log(v / min) / Math.log(max / min);
const logVal = (x, min, max) => min * Math.pow(max / min, x);
const STAGES = ['hp', 1, 2, 3, 4, 'lp'];
const escapeHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function peqEditor(item, fx, k, o) {
  const p = fx.p;
  const wrap = document.createElement('div');
  wrap.className = 'peq';
  wrap.innerHTML = `<canvas class="peq-graph" title="${t('fx.peq.graphTitle')}"></canvas>
    <div class="peq-stages">${STAGES.map(s => `<button data-s="${s}" title="${typeof s === 'number' ? t('fx.peq.band', { n: s }) : t(`fx.peq.${s}`)}">${typeof s === 'number' ? s : t(`fx.peq.${s}Short`)}</button>`).join('')}</div>
    <div class="peq-ctl"></div>`;
  item.appendChild(wrap);
  const cv = wrap.querySelector('canvas'), ctl = wrap.querySelector('.peq-ctl');
  let sel = wrap.peqSel ?? 1, spectrum = null, specNode = null;
  const changed = (key, full) => { o.update(k); draw(); if (full) renderCtl(); else refreshLabels(); };

  // Réglages de l'étage choisi (mêmes lignes que les autres effets).
  const keysOf = s => (s === 'hp' ? ['hpf', 'hps'] : s === 'lp' ? ['lpf', 'lps'] : [`t${s}`, `f${s}`, `g${s}`, `q${s}`]);
  const labels = [];
  function refreshLabels() { for (const [key, em] of labels) em.textContent = fxParamLabel('peq', key, p[key], p); }
  function renderCtl() {
    wrap.querySelectorAll('.peq-stages button').forEach(b => b.classList.toggle('active', b.dataset.s === String(sel)));
    ctl.innerHTML = '';
    labels.length = 0;
    for (const key of keysOf(sel)) {
      const [min, max, step, def] = FX_TYPES.peq[key];
      const row = document.createElement('label');
      row.className = 'fx-param';
      const name = t(`fx.peq.p.${key.replace(/\d/, '')}`);
      if (key[0] === 't' || key.endsWith('s')) {
        const opts = key[0] === 't' ? [0, 1, 2].map(v => [v, t(`fx.peq.t.${v}`)]) : [[12, '12 dB/oct'], [24, '24 dB/oct']];
        row.innerHTML = `<span>${name}</span><select>${opts.map(([v, l]) => `<option value="${v}"${v === p[key] ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
        row.querySelector('select').addEventListener('change', e => { p[key] = +e.target.value; changed(key, true); save(); });
      } else {
        const log = FX_LOG.peq.has(key);
        row.innerHTML = `<span>${name}</span><input type="range" min="${log ? 0 : min}" max="${log ? 1000 : max}" step="${log ? 1 : step}"><em></em>`;
        const inp = row.querySelector('input'), em = row.querySelector('em');
        inp.value = log ? Math.round(logPos(p[key], min, max) * 1000) : p[key];
        labels.push([key, em]);
        inp.addEventListener('input', () => { p[key] = log ? Math.round(logVal(+inp.value / 1000, min, max)) : +inp.value; changed(key); });
        inp.addEventListener('change', () => save());
        inp.addEventListener('dblclick', () => { p[key] = def; inp.value = log ? Math.round(logPos(def, min, max) * 1000) : def; changed(key); save(); });
      }
      ctl.appendChild(row);
    }
    refreshLabels();
  }
  wrap.querySelectorAll('.peq-stages button').forEach(b => b.addEventListener('click', () => { sel = wrap.peqSel = /\d/.test(b.dataset.s) ? +b.dataset.s : b.dataset.s; renderCtl(); draw(); }));

  // Graphique : fréquences en échelle logarithmique (20 Hz - 20 kHz), gain de -18 à +18 dB.
  const W = () => cv.clientWidth || 200, H = () => cv.clientHeight || 90;
  const xOf = f => logPos(f, F_MIN, F_MAX) * W(), fOf = x => logVal(Math.min(1, Math.max(0, x / W())), F_MIN, F_MAX);
  const yOf = g => H() / 2 - (g / G_RANGE) * (H() / 2 - 6), gOf = y => ((H() / 2 - y) / (H() / 2 - 6)) * G_RANGE;
  const handles = () => [
    { s: 'hp', f: p.hpf, g: -12, off: Math.abs(p.hpf - PEQ_OFF.hpf) <= 0.5 },
    ...[1, 2, 3, 4].map(b => ({ s: b, f: p[`f${b}`], g: p[`g${b}`], off: Math.abs(p[`g${b}`]) <= 0.01 })),
    { s: 'lp', f: p.lpf, g: -12, off: Math.abs(p.lpf - PEQ_OFF.lpf) <= 0.5 },
  ];
  function draw() {
    const dpr = window.devicePixelRatio || 1, w = W(), h = H();
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const css = getComputedStyle(cv);
    g.strokeStyle = css.getPropertyValue('--line') || '#333';
    g.lineWidth = 1;
    g.beginPath();
    for (const f of [100, 1000, 10000]) { g.moveTo(xOf(f) + 0.5, 0); g.lineTo(xOf(f) + 0.5, h); }
    g.moveTo(0, yOf(0) + 0.5); g.lineTo(w, yOf(0) + 0.5);
    g.stroke();
    // Spectre de la piste (après l'égaliseur), s'il joue.
    if (spectrum) {
      const bins = spectrum.frequencyBinCount, data = spectrum.data ??= new Float32Array(bins);
      spectrum.getFloatFrequencyData(data);
      const sr = spectrum.context.sampleRate;
      g.fillStyle = 'rgba(140,140,160,0.25)';
      g.beginPath();
      g.moveTo(0, h);
      for (let x = 0; x <= w; x += 2) {
        const i = Math.min(bins - 1, Math.round(fOf(x) / (sr / 2) * bins));
        const db = Math.max(-100, Math.min(-10, data[i]));
        g.lineTo(x, h - ((db + 100) / 90) * h);
      }
      g.lineTo(w, h);
      g.fill();
    }
    // Courbe de réponse.
    const n = Math.max(32, Math.round(w / 2)), freqs = new Float32Array(n);
    for (let i = 0; i < n; i++) freqs[i] = fOf((i / (n - 1)) * w);
    const resp = peqResponse(engine.ctx, p, freqs);
    g.strokeStyle = css.getPropertyValue('--accent') || '#f80';
    g.lineWidth = 2;
    g.beginPath();
    resp.forEach((db, i) => { const x = (i / (n - 1)) * w, y = yOf(Math.max(-G_RANGE - 6, Math.min(G_RANGE + 6, db))); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.stroke();
    for (const hd of handles()) {
      g.beginPath();
      g.arc(xOf(hd.f), yOf(hd.g), hd.s === sel ? 6 : 4.5, 0, Math.PI * 2);
      g.fillStyle = hd.off ? 'rgba(160,160,170,0.6)' : (css.getPropertyValue('--accent') || '#f80');
      g.fill();
      g.fillStyle = '#000';
      g.font = '9px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      if (typeof hd.s === 'number') g.fillText(hd.s, xOf(hd.f), yOf(hd.g) + 0.5);
    }
  }

  // Poignées : glisser (fréquence, gain), molette (largeur Q), double-clic (étage remis à plat).
  const pick = ev => {
    const r = cv.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top;
    let best = null, bd = 14;
    for (const hd of handles()) { const d = Math.hypot(xOf(hd.f) - x, yOf(hd.g) - y); if (d < bd) { bd = d; best = hd; } }
    return { best, x, y };
  };
  cv.addEventListener('pointerdown', ev => {
    const { best } = pick(ev);
    if (!best) return;
    ev.preventDefault();
    sel = wrap.peqSel = best.s;
    renderCtl();
    cv.setPointerCapture(ev.pointerId);
    const move = e => {
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      const [fk, gk] = best.s === 'hp' ? ['hpf', null] : best.s === 'lp' ? ['lpf', null] : [`f${best.s}`, `g${best.s}`];
      const [fmin, fmax] = FX_TYPES.peq[fk];
      p[fk] = Math.round(Math.min(fmax, Math.max(fmin, fOf(x))));
      if (gk) p[gk] = Math.round(Math.min(15, Math.max(-15, gOf(y))) * 2) / 2;
      changed(fk);
      renderCtl();
    };
    const up = () => { cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); save(); };
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
  });
  cv.addEventListener('wheel', ev => {
    const { best } = pick(ev);
    if (!best || typeof best.s !== 'number') return;
    ev.preventDefault();
    const key = `q${best.s}`;
    p[key] = Math.round(Math.min(10, Math.max(0.3, p[key] * (ev.deltaY < 0 ? 1.12 : 1 / 1.12))) * 100) / 100;
    sel = wrap.peqSel = best.s;
    changed(key);
    renderCtl();
    clearTimeout(cv.saveTimer);
    cv.saveTimer = setTimeout(save, 400);
  }, { passive: false });
  cv.addEventListener('dblclick', ev => {
    const { best } = pick(ev);
    if (!best) return;
    if (best.s === 'hp') p.hpf = PEQ_OFF.hpf; else if (best.s === 'lp') p.lpf = PEQ_OFF.lpf; else p[`g${best.s}`] = 0;
    changed(null, true);
    save();
  });

  // Spectre : l'effet qui joue (s'il y en a un) est écouté tant que le graphique est affiché.
  const stop = everyFrame(() => {
    if (!cv.isConnected) { stop(); if (spectrum && specNode) { try { specNode.output.disconnect(spectrum); } catch { /* déjà */ } } return; }
    const live = o.node?.(k) ?? null;
    if (live !== specNode) {
      if (spectrum && specNode) { try { specNode.output.disconnect(spectrum); } catch { /* déjà */ } }
      specNode = live;
      if (live) {
        spectrum = live.output.context.createAnalyser();
        spectrum.fftSize = 4096;
        spectrum.smoothingTimeConstant = 0.8;
        live.output.connect(spectrum);
      } else spectrum = null;
    }
    if (spectrum && cv.offsetParent) draw();
  });
  requestAnimationFrame(() => draw());
  renderCtl();
}
