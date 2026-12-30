// Fenêtre Masquage : sur un passage choisi, le niveau de chaque piste dans 6 bandes de fréquences ; une bande où
// plusieurs pistes sont à moins de 6 dB de la plus forte est colorée (elles se masquent : rien ne ressort). Calcul hors
// ligne, à la demande, une piste après l'autre (chaque piste est rendue comme son stem, sur le passage seulement).

import { t } from '../i18n.js';
import { MASK_BANDS, bandLevels, maskGroups } from '../masking.js';
import { BEATS_PER_BAR, trackAudible } from '../timeline.js';
import { $, engine, state } from './core.js';
import { renderSong } from './export.js';
import { trackName } from './tl.js';

const PREROLL = BEATS_PER_BAR;   // une mesure rendue avant le passage (traînes des reverbs, notes déjà tenues), non mesurée
let run = null;                  // analyse en cours : { stop }
let result = null;               // dernière analyse : { from, to, rows: [{ track, levels }] }

const escapeHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Pistes qui jouent dans le passage [from, to) (en temps) et s'entendent dans le mix.
export function maskTracks(from, to) {
  const tracks = state.tl.tracks;
  return tracks.map((tr, i) => i).filter(i => trackAudible(tracks, i, state.tl.buses)
    && tracks[i].clips.some(c => c.start < to && c.start + Math.max(0.25, c.len) > from - PREROLL));
}

// Niveaux par bande de la piste `i` sur le passage (null si trop court ou silencieux).
export async function maskLevels(i, from, to) {
  const pre = Math.max(0, from - PREROLL);
  const [L, R] = await renderSong(i, { from: pre, to });
  const sr = engine.ctx.sampleRate, bd = 60 / state.bpm;
  const a = Math.round((from - pre) * bd * sr), b = Math.min(L.length, a + Math.round((to - from) * bd * sr));
  return bandLevels(L.subarray(a, b), R.subarray(a, b), sr);
}

// Analyse du passage, piste par piste ; onStep(fait, total) après chaque piste.
export async function analyseMasking(from, to, onStep = () => {}) {
  const list = maskTracks(from, to);
  const rows = [];
  const me = { stop: false };
  run = me;
  try {
    for (const [k, i] of list.entries()) {
      if (me.stop) break;
      rows.push({ track: i, levels: await maskLevels(i, from, to) });
      onStep(k + 1, list.length, rows);
    }
  } finally { if (run === me) run = null; }
  return me.stop ? null : rows;
}

export function buildMasking() {
  $('#mask-run').addEventListener('click', start);
  $('#mask-marker').addEventListener('change', e => {
    const v = e.target.value;
    if (!v) return;
    const [a, b] = v.split(':').map(Number);
    $('#mask-from').value = a / BEATS_PER_BAR + 1;
    $('#mask-to').value = b / BEATS_PER_BAR;
    e.target.value = '';
  });
}

// À l'ouverture : passage par défaut = 8 mesures depuis la tête de lecture ; repères proposés comme passages.
export function renderMasking() {
  const bars = state.tl.bars;
  const fromIn = $('#mask-from'), toIn = $('#mask-to');
  fromIn.max = toIn.max = bars;
  if (!fromIn.value) {
    const first = Math.floor(state.tl.playhead / BEATS_PER_BAR) + 1;
    fromIn.value = Math.min(first, bars);
    toIn.value = Math.min(bars, first + 7);
  }
  const sel = $('#mask-marker');
  const marks = [...state.tl.markers].sort((a, b) => a.beat - b.beat);
  sel.innerHTML = `<option value="">${t('mask.passage')}</option>` + marks.map((m, k) => {
    const a = Math.floor(m.beat / BEATS_PER_BAR) * BEATS_PER_BAR, b = k + 1 < marks.length ? Math.floor(marks[k + 1].beat / BEATS_PER_BAR) * BEATS_PER_BAR : bars * BEATS_PER_BAR;
    return b > a ? `<option value="${a}:${b}">${escapeHtml(m.name || '—')} (${a / BEATS_PER_BAR + 1}–${b / BEATS_PER_BAR})</option>` : '';
  }).join('');
  sel.hidden = !marks.length;
  drawTable();
}

async function start() {
  const btn = $('#mask-run'), status = $('#mask-status');
  if (run) { run.stop = true; return; }
  const bars = state.tl.bars;
  let a = Math.max(1, Math.min(bars, Math.round(+$('#mask-from').value || 1))), b = Math.max(1, Math.min(bars, Math.round(+$('#mask-to').value || a)));
  if (b < a) [a, b] = [b, a];
  $('#mask-from').value = a;
  $('#mask-to').value = b;
  const from = (a - 1) * BEATS_PER_BAR, to = b * BEATS_PER_BAR;
  if (!maskTracks(from, to).length) { status.textContent = t('mask.empty'); return; }
  btn.textContent = t('mask.stop');
  btn.dataset.icon = 'stop';
  const t0 = performance.now();
  const rows = await analyseMasking(from, to, (k, n, part) => {
    status.textContent = t('mask.progress', { k, n });
    result = { from, to, rows: part };
    drawTable();
  });
  btn.textContent = t('mask.run');
  btn.dataset.icon = 'viz';
  status.textContent = rows ? t('mask.done', { s: ((performance.now() - t0) / 1000).toFixed(1) }) : t('mask.stopped');
}

function drawTable() {
  const box = $('#mask-table');
  if (!result?.rows.length) { box.innerHTML = `<p class="hint">${t('mask.none')}</p>`; return; }
  const levels = result.rows.map(r => r.levels);
  const { active, bands } = maskGroups(levels);
  const head = MASK_BANDS.map((b, k) => {
    const n = bands[k].length;
    return `<th class="${n >= 4 ? 'mask-hot' : n >= 2 ? 'mask-warm' : ''}" title="${b.lo}–${b.hi} Hz">${t(`mask.band.${b.id}`)}<small>${b.lo >= 1000 ? `${b.lo / 1000}k` : b.lo}–${b.hi >= 1000 ? `${b.hi / 1000}k` : b.hi}</small>${n >= 2 ? `<em>${t('mask.count', { n })}</em>` : ''}</th>`;
  }).join('');
  const body = result.rows.map((r, row) => {
    const tr = state.tl.tracks[r.track];
    const cells = MASK_BANDS.map((_, k) => {
      const v = r.levels?.[k];
      const grp = bands[k], at = grp.indexOf(row);
      const cls = at < 0 || grp.length < 2 ? (v !== undefined && v < -48 ? 'mask-low' : '') : `${grp.length >= 4 ? 'mask-hot' : 'mask-warm'}${at === 0 ? ' mask-top' : ''}`;
      return `<td class="${cls}">${v === undefined || v === null ? '—' : Math.round(v)}</td>`;
    }).join('');
    return `<tr class="${active[row] ? '' : 'mask-idle'}"><th><i style="--c:${tr?.color || 'transparent'}"></i>${escapeHtml(trackName(r.track))}</th>${cells}</tr>`;
  }).join('');
  const busy = MASK_BANDS.map((b, k) => [b, bands[k]]).filter(([, g]) => g.length >= 2);
  const sum = busy.length
    ? `<ul class="mask-sum">${busy.map(([b, g]) => `<li>${t('mask.line', { band: `<b>${t(`mask.band.${b.id}`)}</b>`, tracks: g.map(row => escapeHtml(trackName(result.rows[row].track))).join(', ') })}</li>`).join('')}</ul>`
    : `<p class="hint">${t('mask.clear')}</p>`;
  box.innerHTML = `<table class="mask-grid"><thead><tr><th>${t('mask.passageBars', { a: result.from / BEATS_PER_BAR + 1, b: result.to / BEATS_PER_BAR })}</th>${head}</tr></thead><tbody>${body}</tbody></table>${sum}`;
}
