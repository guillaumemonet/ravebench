// Sons à la demande : un son n'est téléchargé et décodé que lorsqu'il sert (banque affichée, bloc de la timeline,
// scène, platine, écoute…). Au démarrage : la banque affichée, les pads joués par la timeline et par les scènes ;
// les autres banques se chargent quand on les affiche, et un pad pas encore chargé part dès qu'il est décodé.
import * as store from '../storage.js';
import { engine, kit, padKey, state } from './core.js';
import { decodeAudio } from '../decode.js';
import { cleanSnd } from '../stepseq.js';

export const bufferCache = new Map();   // sampleId -> AudioBuffer : sons décodés, partagés (pads, blocs, platines)
// Sons en couches (banques de la bibliothèque, `layers` dans sounds/banks.json) : sampleId du son du pad -> [force][variante]
// (sampleIds). Un pad qui joue ce son choisit sa couche selon la vélocité et alterne les variantes (Engine.padBuffer).
export const padLayers = new Map();
const loading = new Map();              // sampleId -> Promise<AudioBuffer|null> : décodages en cours

/**
 * Décode un son une seule fois, même s'il est demandé plusieurs fois en même temps.
 * @param {string} id  'lib:…' (bibliothèque), 'user:…' / 'rec:…' (navigateur), 'builtin:n' (kit de départ)
 * @returns {Promise<AudioBuffer|null>} null si le son est introuvable ou illisible
 */
export function loadSound(id) {
  if (!id) return Promise.resolve(null);
  if (bufferCache.has(id)) return Promise.resolve(bufferCache.get(id));
  if (id.startsWith('builtin:')) {
    const b = kit?.[+id.slice(8)]?.buffer ?? null;
    if (b) bufferCache.set(id, b);
    return Promise.resolve(b);
  }
  if (!loading.has(id)) {
    loading.set(id, readSound(id).then(buf => {
      loading.delete(id);
      if (buf) bufferCache.set(id, buf);
      return buf;
    }));
  }
  return loading.get(id);
}

async function readSound(id) {
  let data = null;
  if (id.startsWith('lib:')) data = await fetch(`sounds/${id.slice(4)}`, { cache: 'no-cache' }).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null);
  else data = (await store.loadSample(id).catch(() => null))?.data?.slice(0);
  return data ? decodeAudio(engine.ctx, data).catch(() => null) : null;
}

/**
 * Son d'un pad, décodé à la première demande (le pad le garde ensuite).
 * @param {import('./core.js').Pad|null} pad
 * @returns {Promise<AudioBuffer|null>}
 */
export async function loadPad(pad) {
  if (!pad) return null;
  const id = pad.sampleId;
  const rows = padLayers.get(id);
  // Couches (forces et variantes) : décodées avec le son du pad, avant lui (un pad qui a son son a aussi ses couches).
  if (rows && pad.layersFor !== id) {
    const bufs = await Promise.all(rows.map(r => Promise.all(r.map(loadSound))));
    if (pad.sampleId === id && bufs.every(r => r.every(Boolean))) { pad.layers = bufs; pad.layersFor = id; }
  }
  if (pad.buffer) return pad.buffer;
  const buf = await loadSound(id);
  if (buf && pad.sampleId === id && !pad.buffer) pad.buffer = buf;   // le son du pad a pu changer entre-temps
  return pad.buffer;
}

export const loadPads = pads => Promise.all(pads.filter(Boolean).map(loadPad));

// ---- Son d'une ligne du séquenceur (js/stepseq.js : row.snd) ----
// Le « pad » que joue une ligne : son propre son et ses réglages (un objet pad créé une fois par son, qui garde son
// buffer), sinon (ancienne ligne) le pad d'où elle vient. Partagé par la timeline, le rendu hors ligne, le lanceur,
// l'écoute et le séquenceur en direct : même son partout.
const rowPads = new WeakMap();
export function rowPad(row) {
  if (!row?.snd) return state.banks[row?.bank]?.[row?.pad] ?? null;
  let pad = rowPads.get(row.snd);
  if (!pad) { pad = { ...row.snd, buffer: bufferCache.get(row.snd.sampleId) ?? null }; rowPads.set(row.snd, pad); }
  return pad;
}
// Voix d'une ligne : celle du pad d'où elle vient (un coup coupe le précédent, comme avant) ; une ligne venue de la
// bibliothèque a la sienne (numéros au-delà des 25 × 40 pads).
const hashId = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return Math.abs(h) % 10000; };
export const rowKey = row => (row.pad >= 0 ? padKey(row.bank, row.pad) : 50000 + hashId(row.snd?.sampleId ?? ''));
/** Son et réglages d'un pad, pour une ligne du séquenceur (null : pad vide). */
export const padSnapshot = pad => (pad?.sampleId ? cleanSnd({ sampleId: pad.sampleId, name: pad.name, color: pad.color, bpm: pad.bpm ?? 0, p: pad.p ?? {}, ...(pad.smp ? { smp: pad.smp } : {}) }) : null);
/**
 * Les lignes qui désignent encore un pad reçoivent son son et ses réglages (patterns du séquenceur, blocs séquenceur de
 * la timeline et du lanceur) : à l'ouverture d'un projet ou d'une sauvegarde, elles sonnent comme avant, puis gardent
 * leur son si le pad change. -> nombre de lignes complétées
 */
export function freezeSeqRows() {
  let n = 0;
  const fix = rows => { for (const r of rows ?? []) if (!r.snd && r.pad >= 0) { const snd = padSnapshot(state.banks[r.bank]?.[r.pad]); if (snd) { r.snd = snd; n++; } } };
  for (const p of state.seq.patterns) fix(p.rows);
  for (const tr of state.tl.tracks) for (const c of tr.clips) fix(c.seqp?.pattern.rows);
  for (const row of state.launcher?.slots ?? []) for (const c of row) fix(c?.seqp?.pattern.rows);
  return n;
}
export const loadBank = b => loadPads(state.banks[b] ?? []);
export const bankLoaded = b => (state.banks[b] ?? []).every(p => !p || p.buffer);

// Pads qui servent hors de la banque affichée : coups de pads posés sur la timeline, boucles des scènes.
export function padsInUse() {
  const pads = new Set();
  const add = (b, i) => { const p = state.banks[b]?.[i]; if (p) pads.add(p); };
  for (const clip of state.tl.tracks.flatMap(tr => tr.clips)) {
    if (clip.type === 'pad') add(clip.bank, clip.pad);
    for (const r of clip.smps ?? []) add(r.bank, r.pad);   // instrument échantillon
    for (const r of clip.seqp?.pattern.rows ?? []) pads.add(rowPad(r));   // bloc séquenceur : le son de chaque ligne
  }
  for (const sc of state.scenes) for (const key of sc?.loops ?? []) add(Math.floor(key / 40), key % 40);
  for (const p of state.seq.patterns) for (const row of p.rows) pads.add(rowPad(row));
  pads.delete(null);
  return [...pads];
}
