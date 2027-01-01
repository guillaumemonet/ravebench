// Blocs TR de la timeline (TR-909, TR-808) : un bloc de notes qui porte aussi un motif de boîte à rythmes de 16 pas et
// son kit (clip.drum = { machine: 'tr' | 'tr8', pattern: { instrument: [16 × 0 | 1 | 2] }, params, globals, mutes, kit }),
// joué par sa propre machine (mêmes voix que la fenêtre). Ses notes (clip.seq) sont tirées du motif sur la carte de
// batterie General MIDI (grosse caisse 36, caisse claire 38…) : affichage, sortie MIDI, export en notes ; des notes
// (bloc, fichier MIDI) se changent en motif par la même carte.
import { TR_DEF } from './tr909.js';
import { TR8_DEF } from './tr808.js';

export const DRUM_STEP = 0.25;
export const DRUM_MACHINES = { tr: TR_DEF, tr8: TR8_DEF };

// Instrument -> note General MIDI (canal 10).
export const GM_DRUMS = {
  tr: { bd: 36, sd: 38, lt: 41, mt: 45, ht: 50, rs: 37, hc: 39, ch: 42, oh: 46, cr: 49, rd: 51 },
  tr8: { bd: 36, sd: 38, lt: 41, mt: 45, ht: 50, rs: 37, cp: 39, ch: 42, oh: 46, cy: 49, cb: 56, cl: 75, ma: 70 },
};
// Notes voisines ramenées à l'instrument le plus proche (les autres sont perdues).
const GM_NEAR = {
  35: 'bd', 40: 'sd', 43: 'lt', 47: 'mt', 48: 'ht', 44: 'ch', 57: 'cr', 52: 'cr', 55: 'cr', 59: 'rd', 53: 'rd', 54: 'ma', 69: 'ma', 82: 'ma', 76: 'cl', 77: 'cl', 31: 'rs',
};
const ALIAS = { tr: { cp: 'hc', cy: 'cr', cb: null, cl: null, ma: null }, tr8: { hc: 'cp', cr: 'cy', rd: 'cy' } };

// Instrument de la machine pour une note (ou null).
export function drumOfNote(machine, note) {
  const map = GM_DRUMS[machine];
  let id = Object.keys(map).find(k => map[k] === note) ?? GM_NEAR[note] ?? null;
  if (id && !(id in map)) id = ALIAS[machine][id] ?? null;
  return id;
}

const velOf = (v, accent) => (v === 2 ? 1 : 1 - accent * 0.45);

// Notes d'un motif : une note par coup, vélocité de la machine (accent = 1), longueur d'un demi-pas.
export function drumSeq(d) {
  const map = GM_DRUMS[d.machine], seq = [];
  for (const [id, row] of Object.entries(d.pattern)) {
    if (!(id in map) || d.mutes?.[id]) continue;
    row.forEach((v, k) => { if (v) seq.push({ t: +(k * DRUM_STEP).toFixed(4), len: DRUM_STEP / 2, note: map[id], vel: +velOf(v, d.globals.accent).toFixed(3) }); });
  }
  seq.sort((a, b) => a.t - b.t || a.note - b.note);
  return { seq, pat: 16 * DRUM_STEP };
}

// Motif tiré de notes (calées à la double croche, sur 16 pas) : accent = vélocité au-dessus de 0,85.
// -> { pattern, lost (notes sans instrument ou au-delà des 16 pas), moved (notes ramenées à un instrument voisin) }
export function seqToDrum(machine, notes) {
  const def = DRUM_MACHINES[machine], pattern = def.emptyPattern(), map = GM_DRUMS[machine];
  let lost = 0, moved = 0;
  for (const n of notes) {
    const k = Math.round(n.t / DRUM_STEP), id = drumOfNote(machine, Math.round(n.note));
    if (!id || k < 0 || k >= 16) { lost++; continue; }
    if (map[id] !== Math.round(n.note)) moved++;
    pattern[id][k] = Math.max(pattern[id][k], (n.vel ?? 0.85) > 0.85 ? 2 : 1);
  }
  return { pattern, lost, moved };
}

// Contenu d'un bloc TR vérifié, ou null.
export function cleanDrumBlock(d) {
  const def = DRUM_MACHINES[d?.machine];
  if (!def || !d.pattern || typeof d.pattern !== 'object') return null;
  const base = def.defaultState();
  const pattern = def.emptyPattern();
  for (const { id } of def.instruments) {
    const row = d.pattern[id];
    if (Array.isArray(row)) pattern[id] = Array.from({ length: 16 }, (_, k) => ([0, 1, 2].includes(row[k]) ? row[k] : 0));
  }
  for (const { id } of def.instruments) Object.assign(base.params[id], d.params?.[id]);
  const num = (v, x) => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : x);
  const globals = Object.fromEntries(Object.entries(base.globals).map(([k, x]) => [k, num(d.globals?.[k], x)]));
  const mutes = Object.fromEntries(def.instruments.filter(({ id }) => d.mutes?.[id]).map(({ id }) => [id, true]));
  return { machine: d.machine, pattern, params: base.params, globals, mutes, kit: typeof d.kit === 'string' ? d.kit : null };
}
