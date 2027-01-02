// Motifs de la bibliothèque : un bloc de notes (TR-909 / TR-808, TB-303, séquenceur pas à pas, notes du piano roll, du
// générateur ou du breizh) enregistré avec l'instrument qui le joue, pour le retrouver d'un projet à l'autre.
// Un motif : { id: 'u:m-…', name, family, type, kind, bars, bpm, clip, pads }
// - clip : le bloc tel qu'il est sur la timeline, sans sa place (id, start) : posé, il en devient une copie ;
// - pads : les pads qu'il joue (séquenceur, instrument échantillon), avec leur son et leurs réglages au moment de
//   l'enregistrement : posé dans un autre projet, il les retrouve (ou les remet sur des pads libres).
// Pur : aucun accès à l'application (testable seul).
import { cleanAcidBlock } from './acid.js';
import { cleanDrumBlock } from './drumblock.js';
import { cleanSeqBlock } from './stepseq.js';

export const MOTIF_KINDS = ['drum', 'acid', 'seq', 'notes'];
const MAX_BEATS = 4096;
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');

/** Nature d'un bloc de notes : 'drum' (TR-909 / TR-808), 'acid' (TB-303), 'seq' (séquenceur pas à pas) ou 'notes'. */
export const motifKind = clip => (clip.drum ? 'drum' : clip.acid ? 'acid' : clip.seqp ? 'seq' : 'notes');

// Place dans l'arbre de la bibliothèque d'après l'instrument (on peut la changer à l'enregistrement).
const NOTE_PLACE = { bass: ['Bass', 'Synth Bass'], lead: ['Leads', 'Melodies'], pad: ['Pads & Strings', 'Pads'], keys: ['Keys', 'Stabs'],
  kick: ['Drums', 'Kicks'], drums: ['Drums', 'Beats'], voice: ['Vocals', 'Vocal FX'], fx: ['FX', 'Bleeps'], guitar: ['Guitars', 'Riffs'] };
export function motifPlace(clip) {
  const k = motifKind(clip);
  if (k === 'drum' || k === 'seq') return { family: 'Drums', type: 'Beats' };
  if (k === 'acid') return { family: 'Leads', type: 'Acid' };
  const [family, type] = NOTE_PLACE[clip.cat] ?? NOTE_PLACE.lead;
  return { family, type };
}

/** Pads joués par un bloc : [{ bank, pad }] (lignes du séquenceur, instrument échantillon), sans doublon. */
export function padRefs(clip) {
  const out = new Map();
  const put = r => { if (Number.isInteger(r?.bank) && Number.isInteger(r?.pad)) out.set(`${r.bank}:${r.pad}`, { bank: r.bank, pad: r.pad }); };
  for (const r of clip.seqp?.pattern?.rows ?? []) if (!r.snd) put(r);   // (une ligne qui a son son n'a pas besoin de pad)
  for (const r of Array.isArray(clip.smps) ? clip.smps : []) put(r);
  return [...out.values()];
}

/** Change les pads joués par un bloc : map « banque:pad » -> { bank, pad }. */
export function remapPads(clip, map) {
  const move = r => { const to = map.get(`${r.bank}:${r.pad}`); if (to) { r.bank = to.bank; r.pad = to.pad; } };
  for (const r of clip.seqp?.pattern?.rows ?? []) move(r);
  for (const r of Array.isArray(clip.smps) ? clip.smps : []) if (r) move(r);
}

const clone = x => JSON.parse(JSON.stringify(x));

/**
 * Motif à partir d'un bloc : { name, family?, type?, bpm, pads: (bank, pad) -> pad de l'application ou null }.
 * Le bloc est copié (le motif ne bouge plus si le bloc change).
 */
export function motifFromClip(clip, { id, name, family, type, bpm = 0, pads = () => null }) {
  const c = clone(clip);
  delete c.id;
  delete c.start;
  delete c.motif;
  const place = motifPlace(c);
  const snaps = padRefs(c).map(r => {
    const p = pads(r.bank, r.pad);
    if (!p?.sampleId) return null;
    const { buffer, ...rest } = p;   // le son lui-même reste dans la bibliothèque : le pad n'en garde que l'identifiant
    return { bank: r.bank, pad: r.pad, snap: clone(rest) };
  }).filter(Boolean);
  return cleanMotif({ id, name, family: family || place.family, type: type || place.type, bpm, bars: +(c.len / 4).toFixed(3), clip: c, pads: snaps });
}

/** Motif vérifié (sauvegarde, fichier ouvert), ou null. */
export function cleanMotif(m) {
  if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !m.id.startsWith('u:m-') || m.id.length > 64) return null;
  const c = m.clip;
  if (!c || typeof c !== 'object' || c.type !== 'note' || !(c.len > 0 && c.len <= MAX_BEATS)) return null;
  const clip = clone(c);
  delete clip.id;
  delete clip.start;
  delete clip.motif;
  if (clip.acid) { const a = cleanAcidBlock(clip.acid); if (!a) return null; clip.acid = a; }
  if (clip.drum) { const d = cleanDrumBlock(clip.drum); if (!d) return null; clip.drum = d; }
  if (clip.seqp) { const d = cleanSeqBlock(clip.seqp); if (!d) return null; clip.seqp = d; }
  clip.name = str(clip.name, 64);
  const place = motifPlace(clip);
  const pads = (Array.isArray(m.pads) ? m.pads : []).filter(p => Number.isInteger(p?.bank) && Number.isInteger(p?.pad)
    && typeof p.snap?.sampleId === 'string' && p.snap.sampleId.length < 200).slice(0, 64)
    .map(p => ({ bank: p.bank, pad: p.pad, snap: { ...p.snap, name: str(p.snap.name, 64) } }));
  return {
    id: m.id,
    name: str(m.name, 40).trim() || clip.name || 'Motif',
    family: str(m.family, 40) || place.family,
    type: str(m.type, 40) || place.type,
    kind: motifKind(clip),
    bars: +(clip.len / 4).toFixed(3),
    bpm: Number.isFinite(m.bpm) && m.bpm > 0 && m.bpm < 1000 ? +m.bpm : 0,
    clip,
    pads,
  };
}
export const cleanMotifs = list => (Array.isArray(list) ? list : []).map(cleanMotif).filter(Boolean);

/** Nouveau bloc de la timeline qui joue le motif, à `start` (en temps) : une copie indépendante. */
export const motifClip = (m, start) => ({ ...clone(m.clip), id: crypto.randomUUID(), start, motif: m.id });   // (motif : d'où vient le bloc)

/** Sons cités par les motifs (pour les garder dans le navigateur et les emporter dans un fichier projet). */
export const motifSampleIds = list => (Array.isArray(list) ? list : []).flatMap(m => [...(m?.pads ?? []).map(p => p?.snap?.sampleId), ...(m?.clip?.seqp?.pattern?.rows ?? []).map(r => r?.snd?.sampleId)]).filter(Boolean);
