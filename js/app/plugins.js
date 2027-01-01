// Barre des plugins et ouverture des fenêtres.
import { DECK_IDS } from '../decks.js';
import { t } from '../i18n.js';
import { WINDOWS, mergeWindows } from '../windows.js';
import { $, acid, decks, drum, drum808, playing, state, stepSeq, viz, wm } from './core.js';
import { launcherPlaying } from './launcher.js';
import { curvePreviewStop, renderCurveCanvas } from './curve-ui.js';
import { inputWinOpened } from './audio-input.js';
import { renderBreizh, renderBreizhRoll, stopBreizhPreview } from './breizh-ui.js';
import { renderVoiceWin, stopVoicePreview } from './voice-ui.js';
import { renderTuneWin, scheduleTuneRender, stopTunePreview } from './tune-ui.js';
import { renderBankMgr } from './banks-ui.js';
import { renderBuildup, stopBuildupPreview } from './buildup-ui.js';
import { renderTextureWin, stopTexturePreview } from './texture-ui.js';
import { renderGrainWin, stopGrainPreview } from './grain-ui.js';
import { renderBuses } from './buses-ui.js';
import { drawDeckWave } from './decks-ui.js';
import { renderGenRoll, stopGenPreview } from './gen.js';
import { renderPatch } from './patch-ui.js';
import { buildPiano } from './piano.js';
import { pianoRoll, rollStop } from './roll-ui.js';
import { renderSeq } from './seq-ui.js';
import { drawSlicer, stopSlicerPreview } from './slicer-ui.js';
import { renderStart } from './start-ui.js';
import { renderMasking } from './masking-ui.js';
import { saveSettings } from './save.js';

// ---------- Fenêtres des plugins ----------

// Barre des plugins rangée en groupes : instruments, outils, studio, système.
export const PLUGIN_GROUPS = [
  ['instruments', ['pads', 'tr', 'tr8', 'seq', 'acid', 'piano', 'osc', 'decks']],
  ['tools', ['start', 'roll', 'editor', 'slicer', 'kick', 'curve', 'gen', 'breizh', 'buildup', 'voice', 'texture', 'grain', 'tune']],
  ['studio', ['mix', 'buses', 'mask', 'banks', 'patch', 'launcher', 'scenes', 'perf', 'viz']],
  ['system', ['monitor', 'input']],
];

export const PLUGIN_ICONS = { start: 'plus', pads: 'pads', tr: 'tr', tr8: 'tr8', seq: 'seq', slicer: 'slice', acid: 'acid', piano: 'keys', osc: 'osc', decks: 'decks', roll: 'roll', editor: 'editor', kick: 'kick', curve: 'curve', gen: 'wand', breizh: 'triskell', buildup: 'rise', banks: 'pads', voice: 'voice', texture: 'bounce', grain: 'grain', tune: 'tune', buses: 'mix', mask: 'viz', launcher: 'grid', input: 'rec', mix: 'mix', patch: 'patch', scenes: 'scenes', perf: 'perf', monitor: 'monitor', viz: 'viz' };

// ---------- Espaces de travail : Production et Live ----------
// Même projet, même moteur audio : chaque mode a sa barre (les fenêtres qui lui servent) et sa disposition (fenêtres
// ouvertes, place, taille), mémorisée. « Autres fenêtres » montre aussi celles de l'autre mode ; une fenêtre ouverte
// garde toujours son bouton. Changer de mode n'arrête pas le son.
export const MODES = ['prod', 'live'];
const PLAYED = ['pads', 'tr', 'tr8', 'seq', 'acid', 'piano'];
export const MODE_WINDOWS = {
  prod: [...PLAYED, 'osc', ...PLUGIN_GROUPS[1][1], 'mix', 'buses', 'mask', 'banks', 'patch', 'monitor', 'input'],
  live: [...PLAYED, 'decks', 'launcher', 'scenes', 'perf', 'viz', 'mix', 'monitor', 'input'],
};
const inMode = (id, mode = state.workspace.mode) => MODE_WINDOWS[mode].includes(id);
let showAll = false;

// Passer d'un mode à l'autre : la disposition du mode quitté est gardée, celle de l'autre revient (la première fois :
// les fenêtres ouvertes qui servent dans ce mode, à leur place).
export function setMode(mode) {
  const ws = state.workspace;
  if (!MODES.includes(mode) || mode === ws.mode) return;
  const before = state.windows;
  ws.layouts[ws.mode] = structuredClone(before);
  const next = ws.layouts[mode] ?? Object.fromEntries(Object.entries(before).map(([id, b]) => [id, { ...b, open: b.open && inMode(id, mode) }]));
  state.windows = mergeWindows(next);
  ws.layouts[mode] = null;   // (la disposition en cours est state.windows)
  ws.mode = mode;
  showAll = false;
  wm.closeHelp?.();
  wm.applyAll();
  for (const id of WINDOWS) if (!!before[id]?.open !== wm.isOpen(id)) wm.onToggle(id, wm.isOpen(id));
  wm.pickActive();
  renderPluginBar();
  saveSettings();
}

export function buildPluginBar() {
  const nav = $('#plugins');
  const sw = document.createElement('div');
  sw.className = 'segmented mode-switch';
  sw.id = 'mode-switch';
  sw.title = t('mode.title');
  for (const m of MODES) {
    const b = document.createElement('button');
    b.dataset.mode = m;
    b.dataset.icon = m === 'live' ? 'play' : 'editor';
    b.textContent = t(`mode.${m}`);
    b.title = t(`mode.${m}.title`);
    b.addEventListener('click', () => setMode(m));
    sw.appendChild(b);
  }
  nav.appendChild(sw);
  for (const [group, ids] of PLUGIN_GROUPS) {
    const g = document.createElement('div');
    g.className = 'plugin-group';
    const label = document.createElement('span');
    label.className = 'plugin-group-label';
    label.textContent = t(`plugins.group.${group}`);
    g.appendChild(label);
    for (const id of ids.filter(i => WINDOWS.includes(i))) {
      const btn = document.createElement('button');
      btn.dataset.plugin = id;
      btn.dataset.icon = PLUGIN_ICONS[id];
      btn.textContent = t(`win.${id}`);
      btn.addEventListener('click', () => wm.toggle(id));
      g.appendChild(btn);
    }
    nav.appendChild(g);
  }
  const more = document.createElement('button');
  more.id = 'plugins-more';
  more.dataset.icon = 'plus';
  more.addEventListener('click', () => { showAll = !showAll; renderPluginBar(); });
  nav.appendChild(more);
  renderPluginBar();
}

export function renderPluginBar() {
  const nav = $('#plugins'), mode = state.workspace.mode;
  for (const btn of nav.querySelectorAll('button[data-plugin]')) {
    const id = btn.dataset.plugin, open = wm.isOpen(id);
    btn.classList.toggle('active', open);
    btn.hidden = !(showAll || open || inMode(id));
    btn.classList.toggle('other-mode', !inMode(id));
  }
  for (const g of nav.querySelectorAll('.plugin-group')) g.hidden = ![...g.querySelectorAll('button[data-plugin]')].some(b => !b.hidden);
  for (const b of nav.querySelectorAll('#mode-switch button')) b.classList.toggle('active', b.dataset.mode === mode);
  document.body.dataset.mode = mode;
  const more = $('#plugins-more');
  more.textContent = t(showAll ? 'mode.less' : 'mode.more');
  more.title = t(showAll ? 'mode.less.title' : 'mode.more.title');
  more.classList.toggle('active', showAll);
  renderRunning();
}

// Un instrument qui joue alors que sa fenêtre est fermée : son bouton clignote (on le retrouve pour l'arrêter).
const RUNNING = {
  tr: () => drum?.running, tr8: () => drum808?.running, acid: () => acid?.playing, seq: () => stepSeq?.running,
  decks: () => decks?.playing, pads: () => playing.size > 0, launcher: () => launcherPlaying(),
};
export const instrumentRunning = id => !!RUNNING[id]?.();
function renderRunning() {
  for (const btn of $('#plugins').querySelectorAll('button[data-plugin]')) {
    const id = btn.dataset.plugin;
    const on = !!RUNNING[id] && !wm.isOpen(id) && instrumentRunning(id);
    if (btn.classList.contains('running') !== on) {
      btn.classList.toggle('running', on);
      btn.title = on ? t('plugins.running', { name: t(`win.${id}`) }) : '';
    }
  }
}
setInterval(() => { if ($('#plugins') && wm) renderRunning(); }, 250);

export function onWindowToggle(id, open) {
  renderPluginBar();
  if (open && (id === 'piano' || id === 'osc')) buildPiano();
  if (open && id === 'decks') requestAnimationFrame(() => DECK_IDS.forEach(drawDeckWave));   // à la bonne largeur
  if (open && id === 'patch') requestAnimationFrame(renderPatch);
  if (open && id === 'roll') requestAnimationFrame(() => pianoRoll.fit());
  if (!open && id === 'roll') rollStop();
  if (!open && id === 'curve') curvePreviewStop();
  if (open && id === 'curve') requestAnimationFrame(renderCurveCanvas);
  if (open && id === 'gen') requestAnimationFrame(() => renderGenRoll(true));
  if (open && id === 'breizh') { renderBreizh(); requestAnimationFrame(() => renderBreizhRoll(true)); }
  if (open && id === 'voice') renderVoiceWin();
  if (open && id === 'texture') renderTextureWin();
  if (open && id === 'grain') renderGrainWin();
  if (!open && id === 'grain') stopGrainPreview();
  if (!open && id === 'texture') stopTexturePreview();
  if (open && id === 'tune') { renderTuneWin(); scheduleTuneRender(); }
  if (open && id === 'buses') renderBuses();
  if (open && id === 'mask') renderMasking();
  if (open && id === 'banks') renderBankMgr();
  if (open && id === 'buildup') renderBuildup();
  if (open && id === 'start') renderStart();
  if (!open && id === 'buildup') stopBuildupPreview();
  if (open && id === 'input') inputWinOpened();
  if (open && id === 'seq') renderSeq();
  if (open && id === 'slicer') requestAnimationFrame(drawSlicer);   // à la bonne largeur
  if (!open && id === 'slicer') stopSlicerPreview();
  if (!open && id === 'gen') stopGenPreview();
  if (!open && id === 'breizh') stopBreizhPreview();
  if (!open && id === 'voice') stopVoicePreview();
  if (!open && id === 'tune') stopTunePreview();
  if (id === 'viz') { if (open) viz.addOutput($('#viz-canvas'), { preview: true }); else viz.removeOutput($('#viz-canvas')); }
}
