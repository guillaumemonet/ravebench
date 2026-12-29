// Bibliothèque de musiques des platines : les morceaux d'un dossier de l'ordinateur, au milieu de la fenêtre des platines,
// parcourus à la souris ou avec la molette BROWSE d'un contrôleur DJ, chargés sur un deck avec LOAD A / LOAD B.
// Un navigateur ne lit un dossier que si on le lui donne :
// - Chrome, Edge : showDirectoryPicker ; l'accès est gardé et redemandé d'un clic à la visite suivante ;
// - Firefox : choix du dossier (<input webkitdirectory>) ou dossier glissé sur la liste ; l'accès ne dure que la visite :
//   la liste est gardée, un clic sur « Rouvrir » redonne l'accès.
// Les morceaux ne sont jamais copiés dans le navigateur ni dans les fichiers de projet : seul leur chemin est gardé.
import { t } from '../i18n.js';
import { decodeAudio } from '../decode.js';
import { DECK_IDS } from '../decks.js';
import * as store from '../storage.js';
import { $, decks, engine, state } from './core.js';
import { drawDeckWave, loadDeck, renderDecks } from './decks-ui.js';
import { toast } from './misc.js';
import { bufferCache } from './sounds.js';

const AUDIO = /\.(mp3|wav|flac|ogg|oga|opus|m4a|aac|aiff?|webm)$/i;
const MAX_TRACKS = 20000;
const SHOWN = 400;              // lignes affichées au plus (la recherche affine)
const KEY = 'music-lib';
export const MUSIC_PREFIX = 'music:';

let folder = '';                 // nom du dossier
let tracks = [];                 // { path, name, dir, size, file?, handle? } triés par chemin
let dirHandle = null;            // Chrome / Edge : accès au dossier, gardé d'une visite à l'autre
let needsAccess = false;         // liste connue, fichiers pas encore accessibles (nouvelle visite)
let durations = {};              // chemin -> durée (secondes), apprise au chargement
let query = '';
let shown = [];
export let musicSelected = null; // chemin du morceau choisi

const pickerOk = () => typeof window.showDirectoryPicker === 'function';
const available = tr => !!(tr?.file || tr?.handle) && !needsAccess;
/** Des morceaux sont-ils prêts à charger ? (sinon la molette parcourt la bibliothèque de sons) */
export const musicReady = () => tracks.some(available);
const trackOf = path => tracks.find(tr => tr.path === path);

function addTrack(list, path, size, src) {
  if (!AUDIO.test(path) || list.length >= MAX_TRACKS) return;
  const parts = path.split('/');
  const base = parts.pop();
  list.push({ path, name: base.replace(/\.[^.]+$/, ''), dir: parts.join(' / '), size, ...src });
}

function setTracks(name, list, handle = null, quiet = false) {
  folder = name;
  tracks = list.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: 'base' }));
  dirHandle = handle;
  needsAccess = false;
  if (musicSelected && !trackOf(musicSelected)) musicSelected = null;
  persist();
  renderMusic();
  restoreDecks();
  if (!quiet) toast(t('music.opened', { n: tracks.length, name: folder }), 3000);
}

function persist() {
  const data = { folder, durations, tracks: tracks.map(({ path, size }) => ({ path, size })) };
  if (dirHandle) data.handle = dirHandle;
  store.saveKey(KEY, data).catch(() => {});
}

// ---------- Ouvrir un dossier ----------

async function scanHandle(dir, prefix, list, depth = 0) {
  if (depth > 8) return;
  for await (const [name, h] of dir.entries()) {
    if (list.length >= MAX_TRACKS) return;
    if (name.startsWith('.')) continue;
    const path = prefix ? `${prefix}/${name}` : name;
    if (h.kind === 'directory') await scanHandle(h, path, list, depth + 1);
    else if (AUDIO.test(name)) addTrack(list, path, 0, { handle: h });
  }
}

async function openWithHandle(handle, quiet = false) {
  const list = [];
  $('#music-info').textContent = t('music.scanning');
  await scanHandle(handle, '', list);
  setTracks(handle.name, list, handle, quiet);
}

export async function pickFolder() {
  if (pickerOk()) {
    let handle;
    try { handle = await window.showDirectoryPicker({ id: 'ravebench-music', mode: 'read' }); } catch { return; }   // annulé
    await openWithHandle(handle);
  } else $('#music-input').click();
}

// Firefox : les fichiers du dossier choisi (chemin relatif au dossier).
export function fromInput(files) {
  const list = [];
  let name = '';
  for (const f of files) {
    const rel = f.webkitRelativePath || f.name;
    const parts = rel.split('/');
    if (parts.length > 1) { const top = parts.shift(); name ||= top; }
    addTrack(list, parts.join('/'), f.size, { file: f });
  }
  if (!list.length) { toast(t('music.none'), 3500); return; }
  setTracks(name || t('music.dropped'), list);
}

// Dossier (ou fichiers) glissé sur la liste.
export async function fromDrop(dt) {
  const entries = [...dt.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean);
  if (!entries.length) { fromInput(dt.files); return; }
  const list = [];
  const fileOf = e => new Promise(res => e.file(res, () => res(null)));
  const readAll = async dir => {
    const r = dir.createReader(), out = [];
    for (;;) { const batch = await new Promise(res => r.readEntries(res, () => res([]))); if (!batch.length) return out; out.push(...batch); }
  };
  const walk = async (e, prefix, depth) => {
    if (list.length >= MAX_TRACKS || depth > 8 || e.name.startsWith('.')) return;
    const path = prefix ? `${prefix}/${e.name}` : e.name;
    if (e.isDirectory) { for (const c of await readAll(e)) await walk(c, path, depth + 1); }
    else if (AUDIO.test(e.name)) { const f = await fileOf(e); if (f) addTrack(list, path, f.size, { file: f }); }
  };
  $('#music-info').textContent = t('music.scanning');
  const single = entries.length === 1 && entries[0].isDirectory;
  if (single) { for (const c of await readAll(entries[0])) await walk(c, '', 0); }
  else for (const e of entries) await walk(e, '', 0);
  if (!list.length) { toast(t('music.none'), 3500); renderMusic(); return; }
  setTracks(single ? entries[0].name : t('music.dropped'), list);
}

// Chrome / Edge : l'accès gardé est redemandé (un clic suffit : le navigateur exige un geste).
async function grantAccess() {
  if (!dirHandle) return pickFolder();
  try {
    if (await dirHandle.requestPermission({ mode: 'read' }) === 'granted') await openWithHandle(dirHandle);
  } catch { pickFolder(); }
}

// ---------- Charger un morceau ----------

// Un seul morceau décodé par deck : ceux qui ne sont plus sur un deck sont libérés (un morceau pèse lourd).
function prune() {
  const used = new Set(DECK_IDS.map(id => state.decks[id].sampleId));
  for (const k of [...bufferCache.keys()]) if (k.startsWith(MUSIC_PREFIX) && !used.has(k)) bufferCache.delete(k);
}

async function decodeTrack(tr) {
  const file = tr.file ?? await tr.handle.getFile();
  const buffer = await decodeAudio(engine.ctx, await file.arrayBuffer());
  durations[tr.path] = Math.round(buffer.duration);
  return buffer;
}

export async function loadMusic(id, path = musicSelected) {
  const tr = trackOf(path);
  if (!tr) { toast(t('deck.pickFirst'), 3000); return false; }
  if (!available(tr)) { toast(t('music.reopen', { name: folder }), 4000); return false; }
  const el = $(`#music-list [data-path="${CSS.escape(tr.path)}"]`);
  el?.classList.add('loading');
  toast(t('music.loading', { name: tr.name, deck: id }), 2000);
  let buffer;
  try { buffer = await decodeTrack(tr); } catch {
    el?.classList.remove('loading');
    toast(t('editor.unreadable', { name: tr.name }), 4000);
    return false;
  }
  const sampleId = MUSIC_PREFIX + tr.path;
  bufferCache.set(sampleId, buffer);
  await loadDeck(id, { sampleId, name: tr.name, song: true, bpm: 0 });
  prune();
  persist();
  renderMusic();
  return true;
}

// Nouvelle visite : les decks qui avaient un morceau le retrouvent dès que le dossier est de nouveau accessible.
async function restoreDecks() {
  for (const id of DECK_IDS) {
    const s = state.decks[id], deck = decks.decks[id];
    if (!s.sampleId?.startsWith(MUSIC_PREFIX) || deck.buffer) continue;
    const tr = trackOf(s.sampleId.slice(MUSIC_PREFIX.length));
    if (!available(tr)) continue;
    try {
      const buf = await decodeTrack(tr);
      bufferCache.set(s.sampleId, buf);
      deck.setBuffer(buf);
      deck.update();
      drawDeckWave(id);
    } catch { /* fichier déplacé ou illisible : le deck reste vide */ }
  }
  renderDecks();
}

// Deck libre pour un double-clic : celui qui ne joue pas (A d'abord).
const freeDeck = () => DECK_IDS.find(id => !decks.decks[id].playing) ?? 'A';

// ---------- Molette BROWSE ----------

export function musicStep(dir) {
  if (!shown.length) return null;
  const i = shown.findIndex(tr => tr.path === musicSelected);
  const tr = shown[i < 0 ? (dir > 0 ? 0 : shown.length - 1) : Math.max(0, Math.min(shown.length - 1, i + dir))];
  musicSelected = tr.path;
  renderMusic();
  $('#music-list .music-row.selected')?.scrollIntoView({ block: 'nearest' });
  return tr;
}

// ---------- Affichage ----------

const fmtDur = s => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : '');

export function renderMusic() {
  const list = $('#music-list');
  if (!list) return;
  const q = query.trim().toLowerCase();
  shown = q ? tracks.filter(tr => tr.path.toLowerCase().includes(q)) : tracks;
  const onDeck = Object.fromEntries(DECK_IDS.map(id => [state.decks[id].sampleId, id]));
  $('#music-folder').textContent = folder || t('music.noFolder');
  $('#music-open').textContent = needsAccess ? t('music.reopenBtn') : folder ? t('music.change') : t('music.open');
  $('#music-open').classList.toggle('primary', !folder || needsAccess);
  $('#music-search').hidden = !tracks.length;
  list.classList.toggle('stale', needsAccess);
  list.replaceChildren();
  if (!tracks.length) {
    const empty = document.createElement('div');
    empty.className = 'music-empty hint';
    empty.innerHTML = `<p>${t('music.empty')}</p><p>${t(pickerOk() ? 'music.emptyKeep' : 'music.emptyFirefox')}</p>`;
    list.appendChild(empty);
  }
  for (const tr of shown.slice(0, SHOWN)) {
    const row = document.createElement('div');
    row.className = 'music-row';
    row.dataset.path = tr.path;
    row.draggable = !needsAccess;
    row.classList.toggle('selected', tr.path === musicSelected);
    const deck = onDeck[MUSIC_PREFIX + tr.path];
    row.innerHTML = `<span class="music-deck">${deck ?? ''}</span><span class="music-name"></span><span class="music-dir hint"></span><span class="music-dur hint">${fmtDur(durations[tr.path])}</span>`;
    row.querySelector('.music-name').textContent = tr.name;
    row.querySelector('.music-dir').textContent = tr.dir;
    row.title = tr.path;
    if (deck) row.dataset.deck = deck;
    list.appendChild(row);
  }
  const more = shown.length - SHOWN;
  $('#music-info').textContent = needsAccess ? t('music.stale', { name: folder })
    : !tracks.length ? '' : more > 0 ? t('music.more', { n: shown.length, more }) : t('music.count', { n: shown.length });
}

export async function buildMusic() {
  const list = $('#music-list');
  $('#music-open').addEventListener('click', () => (needsAccess && dirHandle ? grantAccess() : pickFolder()));
  const input = $('#music-input');
  input.addEventListener('change', () => { if (input.files.length) fromInput(input.files); input.value = ''; });
  $('#music-search').addEventListener('input', e => { query = e.target.value; renderMusic(); });
  list.addEventListener('click', e => {
    const row = e.target.closest('.music-row');
    if (!row) return;
    musicSelected = row.dataset.path;
    renderMusic();
  });
  list.addEventListener('dblclick', e => { const row = e.target.closest('.music-row'); if (row) loadMusic(freeDeck(), row.dataset.path); });
  list.addEventListener('dragstart', e => {
    const row = e.target.closest('.music-row');
    if (!row) return;
    e.dataTransfer.setData('application/x-ravebench-music', row.dataset.path);
    e.dataTransfer.effectAllowed = 'copy';
  });
  // Dossier glissé depuis l'explorateur de fichiers.
  list.addEventListener('dragover', e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); list.classList.add('dragover'); } });
  list.addEventListener('dragleave', () => list.classList.remove('dragover'));
  list.addEventListener('drop', e => { if (!e.dataTransfer.types.includes('Files')) return; e.preventDefault(); list.classList.remove('dragover'); fromDrop(e.dataTransfer); });
  for (const id of DECK_IDS) $(`#music-load-${id}`).addEventListener('click', () => loadMusic(id));
  // Visite précédente : la liste revient ; l'accès aux fichiers est rendu tout de suite si le navigateur l'a gardé.
  const saved = await store.loadKey(KEY).catch(() => null);
  if (saved?.tracks?.length) {
    folder = String(saved.folder ?? '');
    durations = saved.durations && typeof saved.durations === 'object' ? saved.durations : {};
    tracks = saved.tracks.filter(x => typeof x?.path === 'string').map(x => { const l = []; addTrack(l, x.path, x.size ?? 0, {}); return l[0]; }).filter(Boolean);
    needsAccess = true;
    dirHandle = saved.handle ?? null;
    if (dirHandle?.queryPermission) {
      try { if (await dirHandle.queryPermission({ mode: 'read' }) === 'granted') { await openWithHandle(dirHandle, true); return; } } catch { /* accès perdu */ }
    }
  }
  renderMusic();
}

/** Le deck a-t-il un morceau du dossier qui attend l'accès ? (son nom s'affiche, le son revient avec le dossier) */
export const deckAwaitsFolder = id => !!state.decks[id].sampleId?.startsWith(MUSIC_PREFIX) && !decks.decks[id].buffer;
