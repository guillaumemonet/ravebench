// Fenêtre Bus : huit bus (A à H) qui regroupent des pistes de la timeline pour les traiter ensemble :
// nom, effets d'insert, panoramique, volume, muet / solo, vumètre, pistes envoyées.
// Les bus E à H ne s'affichent que s'ils servent (pistes, nom, effets, réglages) ou quand on les déplie.
import { t } from '../i18n.js';
import { BUS_COUNT, BUS_DEFAULTS, MAX_INSERTS } from '../timeline.js';
import { everyFrame } from '../ticker.js';
import { $, state, timeline, wm } from './core.js';
import { levelMeter } from './meters.js';
import { fxOptions, renderInsertRack } from './inserts-ui.js';
import { save } from './save.js';
import { renderTl, trackName } from './tl.js';

export const BUS_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
export const BUS_COLORS = ['#ff8a3d', '#3d9bff', '#3dd68c', '#b06bff', '#ff5c8a', '#e6d03d', '#3dd6d6', '#8fa1b3'];
export const BUS_SHOWN = 4;   // bus toujours affichés ; les suivants : s'ils servent, ou dépliés
export let busesAll = false;
export function setBusesAll(v) { busesAll = v; renderBuses(); }
// Un bus sert : des pistes y vont, ou il a un nom, des effets, des réglages, muet / solo.
export const busUsed = b => {
  const bus = state.tl.buses[b];
  return !!bus && (state.tl.tracks.some(tr => tr.bus === b) || !!bus.name || bus.inserts.length > 0 || bus.mute || bus.solo
    || Object.entries(BUS_DEFAULTS).some(([k, v]) => bus[k] !== v));
};
export const busName = b => state.tl.buses[b]?.name || t('bus.name', { l: BUS_LETTERS[b] });
const els = [];
const pct = v => `${Math.round(v * 100)}%`;
const panFmt = v => (Math.abs(v) < 0.02 ? 'C' : v < 0 ? `${t('fmt.left')}${Math.round(-v * 100)}` : `${t('fmt.right')}${Math.round(v * 100)}`);

export function buildBuses() {
  const wrap = $('#buses');
  for (let b = 0; b < BUS_COUNT; b++) {
    const el = document.createElement('div');
    el.className = 'strip bus-strip';
    el.style.setProperty('--bc', BUS_COLORS[b]);
    el.innerHTML = `
      <div class="bus-letter">${BUS_LETTERS[b]}</div>
      <input class="bus-name" maxlength="24" spellcheck="false" placeholder="${t('bus.name', { l: BUS_LETTERS[b] })}">
      <div class="bus-tracks hint"></div>
      <div class="fx-list"></div>
      <select class="fx-add"><option value="">${t('mix.addFx')}</option>${fxOptions()}</select>
      <label class="send"><span>${t('mix.pan')}</span><input type="range" min="-1" max="1" step="0.01" data-field="pan"><em></em></label>
      <div class="fader"><canvas class="vu" width="6" height="150"></canvas><input type="range" min="0" max="1.5" step="0.005" data-field="vol" orient="vertical"></div>
      <div class="db"></div>
      <div class="ms"><button class="mute" title="${t('bus.muteTitle')}">M</button><button class="solo" title="${t('bus.soloTitle')}">S</button></div>`;
    const bus = () => state.tl.buses[b];
    const name = el.querySelector('.bus-name');
    name.addEventListener('input', () => { bus().name = name.value.slice(0, 24); renderTl(); });
    name.addEventListener('change', () => { bus().name = name.value.trim().slice(0, 24); save(); });
    name.addEventListener('keydown', e => e.stopPropagation());
    for (const inp of el.querySelectorAll('input[data-field]')) {
      const f = inp.dataset.field;
      inp.addEventListener('input', () => { bus()[f] = +inp.value; timeline.updateBus(b); renderBus(b); });
      inp.addEventListener('change', () => save());   // au lâcher : une seule étape d'annulation par geste
      inp.addEventListener('dblclick', () => { bus()[f] = BUS_DEFAULTS[f]; timeline.updateBus(b); renderBus(b); save(); });
    }
    el.querySelector('.mute').addEventListener('click', () => { bus().mute = !bus().mute; timeline.updateMutes(); renderBus(b); renderTl(); save(); });
    el.querySelector('.solo').addEventListener('click', () => { bus().solo = !bus().solo; timeline.updateMutes(); renderBus(b); renderTl(); save(); });
    els[b] = el;
    wrap.appendChild(el);
  }
  $('#buses-more').addEventListener('click', () => setBusesAll(!busesAll));
  renderBuses();
  // Vumètres (seulement quand la fenêtre est ouverte).
  const meters = els.map(el => levelMeter(el.querySelector('.vu'), { vertical: true }));
  everyFrame(() => meters.forEach((m, b) => m(timeline.busLevel(b))), () => wm?.isOpen('buses'));
}

export function renderBus(b) {
  const el = els[b];
  if (!el) return;
  const bus = state.tl.buses[b];
  const name = el.querySelector('.bus-name');
  if (document.activeElement !== name) name.value = bus.name;
  for (const inp of el.querySelectorAll('input[data-field]')) {
    inp.value = bus[inp.dataset.field];
    const em = inp.nextElementSibling;
    if (em?.tagName === 'EM') em.textContent = panFmt(bus.pan);
  }
  el.querySelector('.db').textContent = pct(bus.vol);
  el.querySelector('.mute').classList.toggle('active', bus.mute);
  el.querySelector('.solo').classList.toggle('active', bus.solo);
  const tracks = state.tl.tracks.map((tr, i) => (tr.bus === b ? trackName(i) : null)).filter(Boolean);
  const list = el.querySelector('.bus-tracks');
  list.textContent = tracks.length ? tracks.join(', ') : t('bus.empty');
  list.title = list.textContent;
  renderInsertRack(el.querySelector('.fx-list'), el.querySelector('.fx-add'), () => state.tl.buses[b].inserts,
    { max: MAX_INSERTS, rebuild: () => timeline.rebuildBusInserts(b), update: k => timeline.updateBusInsert(b, k),
      node: k => [...(timeline.busChains.get(b)?.values() ?? [])][0]?.inserts[k], owner: { bus: b } });
}

export function renderBuses() {
  for (let b = 0; b < BUS_COUNT; b++) {
    renderBus(b);
    if (els[b]) els[b].hidden = b >= BUS_SHOWN && !busesAll && !busUsed(b);
  }
  const more = $('#buses-more');
  if (more) {
    const hidden = els.filter(el => el?.hidden).length;
    more.textContent = busesAll ? t('buses.less') : t('buses.more', { n: hidden });
    more.setAttribute('aria-pressed', String(busesAll));
    more.hidden = !busesAll && hidden === 0;
  }
}
