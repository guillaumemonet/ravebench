// Breizh generator : airs à la manière des sonneurs bretons (bombarde, biniou, cornemuse), avec ornements et bourdons.
// Un air traditionnel se joue en parties répétées (A A B B) : chaque partie est une phrase de quelques mesures,
// une « question » qui s'arrête sur la quinte puis une « réponse » qui revient à la tonique ; la partie B monte plus haut.
// Le rythme vient de la danse (an dro, gavotte, marche, gwerz) ; la mélodie avance surtout par degrés conjoints
// dans le mode choisi, ses temps forts sur les notes de l'accord de tonique. Les ornements (notes d'agrément très
// courtes avant une note, comme les « gracenotes » de la cornemuse) donnent le son des sonneurs.
import { rng } from './melody.js';

export const BZ_MODES = { minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], mixolydian: [0, 2, 4, 5, 7, 9, 10], major: [0, 2, 4, 5, 7, 9, 11] };
export const BZ_DANCES = ['andro', 'gavotte', 'march', 'gwerz'];
export const BZ_ORNAMENTS = ['none', 'light', 'rich'];
export const BZ_DRONES = ['none', 'tonic', 'fifth'];
export const BZ_FORMS = ['A', 'AB'];
// Instruments : preset de la mélodie, note la plus grave possible pour la tonique, deuxième voix (couple de sonneurs, bagad).
// Couple : la bombarde reprend son souffle à la fin de chaque phrase de deux mesures, le biniou joue tout à l'octave au-dessus.
// `pipe` : chalumeau de cornemuse, joué avec sa propre gamme (voir TUNINGS dans js/notes.js) comme ses bourdons,
// et ses notes d'agrément sur le sol aigu.
export const BZ_INSTRUMENTS = {
  bombarde: { lead: 'bombarde', low: 62 },
  biniou: { lead: 'biniou', low: 74 },
  cornemuse: { lead: 'cornemuse', low: 64, pipe: true },
  couple: { lead: 'bombarde', low: 62, breathe: true, second: { preset: 'biniou', shift: 12 } },
  bagad: { lead: 'bagad', low: 64, pipe: true, second: { preset: 'bombardes', shift: -12 } },
};

// Cellules rythmiques d'une mesure de 4 temps ([début, longueur] en temps) ; `end` : mesure de fin de phrase (note longue).
const RHYTHMS = {
  andro: {
    cells: [[[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 0.5], [2.5, 0.5], [3, 1]], [[0, 1], [1, 0.5], [1.5, 0.5], [2, 0.5], [2.5, 0.5], [3, 0.5], [3.5, 0.5]],
      [[0, 0.5], [0.5, 0.5], [1, 1], [2, 0.5], [2.5, 0.5], [3, 1]]],
    end: [[[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 2]], [[0, 1], [1, 0.5], [1.5, 0.5], [2, 2]]],
  },
  gavotte: {
    cells: [[[0, 0.5], [0.5, 1], [1.5, 0.5], [2, 0.5], [2.5, 0.5], [3, 1]], [[0, 0.75], [0.75, 0.25], [1, 0.5], [1.5, 0.5], [2, 1], [3, 0.5], [3.5, 0.5]],
      [[0, 0.5], [0.5, 0.5], [1, 0.5], [1.5, 0.5], [2, 0.5], [2.5, 1], [3.5, 0.5]]],
    end: [[[0, 0.5], [0.5, 0.5], [1, 1], [2, 2]], [[0, 0.5], [0.5, 1], [1.5, 0.5], [2, 2]]],
  },
  march: {
    cells: [[[0, 0.75], [0.75, 0.25], [1, 0.75], [1.75, 0.25], [2, 1], [3, 1]], [[0, 1], [1, 0.75], [1.75, 0.25], [2, 0.75], [2.75, 0.25], [3, 1]],
      [[0, 0.5], [0.5, 0.5], [1, 0.75], [1.75, 0.25], [2, 1], [3, 0.5], [3.5, 0.5]]],
    end: [[[0, 0.75], [0.75, 0.25], [1, 1], [2, 2]], [[0, 1], [1, 1], [2, 2]]],
  },
  gwerz: {
    cells: [[[0, 2], [2, 1], [3, 1]], [[0, 1.5], [1.5, 0.5], [2, 2]], [[0, 1], [1, 1], [2, 1.5], [3.5, 0.5]]],
    end: [[[0, 1], [1, 3]], [[0, 4]]],
  },
};
const GRACE = 0.0625;   // durée d'une note d'agrément (en temps : 25 ms à 150 BPM)

const pick = (r, list) => list[Math.floor(r() * list.length)];
// Note d'un degré du mode (0 = tonique, 7 = octave, -1 = degré sous la tonique).
export function bzDegree(tonic, mode, d) {
  const s = BZ_MODES[mode] ?? BZ_MODES.minor;
  const o = Math.floor(d / 7);
  return tonic + 12 * o + s[((d % 7) + 7) % 7];
}
// Tonique dans le registre de l'instrument (classe de hauteur 0-11 -> note MIDI).
export const bzTonic = (instrument, pc) => { const low = (BZ_INSTRUMENTS[instrument] ?? BZ_INSTRUMENTS.bombarde).low; return low + ((pc - low) % 12 + 12) % 12; };
// Durée d'un passage de l'air (en temps) : la phrase, ou A A B B.
export const bzPhraseBeats = o => (o.bars ?? 4) * 4 * (o.form === 'A' ? 1 : 4);

const CHORD = [0, 2, 4, 7];            // degrés de l'accord de tonique (temps forts)
const STEPS = [-1, -1, -1, 1, 1, 1, -2, 2, 0, 1, -1, 3, -3];

/**
 * Air sur `bars` mesures (une partie) : [{ t, len, note, vel }].
 * `high` : partie B (plus haute) ; la phrase est coupée en question (fin sur la quinte) / réponse (fin sur la tonique).
 */
function phrase(r, o, tonic, high) {
  const rh = RHYTHMS[o.dance] ?? RHYTHMS.andro;
  const bars = o.bars ?? 4;
  const main = pick(r, rh.cells), alt = pick(r, rh.cells), end = pick(r, rh.end), half = pick(r, rh.end);
  const motif = Array.from({ length: 8 }, () => pick(r, STEPS));
  const out = [];
  let d = high ? pick(r, [4, 4, 5, 7]) : pick(r, [0, 2, 2, 4]);
  const lo = -1, hi = 7;
  for (let b = 0; b < bars; b++) {
    const last = b === bars - 1, mid = bars >= 2 && b === bars / 2 - 1;
    const cell = last ? end : mid && bars >= 4 ? half : b % 2 === 0 ? main : alt;
    // La 3e mesure reprend le motif de la 1re (un ton plus haut ou plus bas) : l'air se retient.
    const shift = b === 2 ? pick(r, [1, -1, 0]) : 0;
    cell.forEach(([t, len], k) => {
      const first = b === 0 && k === 0;
      if (!first) d += motif[(k + (b % 2) * 3) % motif.length] + (k === 0 ? shift : 0);
      if (d < lo) d = lo + 1;
      if (d > hi) d = hi - 1;
      // Temps forts : une note de l'accord de tonique (la plus proche).
      if (t === 0 || t === 2) d = CHORD.reduce((best, c) => (Math.abs(c - d) < Math.abs(best - d) ? c : best), CHORD[0]);
      // Fin de la question sur la quinte, fin de la phrase sur la tonique.
      if (k === cell.length - 1 && (mid || last)) d = last ? (high && r() < 0.3 ? 7 : 0) : 4;
      out.push({ t: b * 4 + t, len, note: bzDegree(tonic, o.mode, d), vel: t === 0 ? 0.95 : t % 1 === 0 ? 0.88 : 0.8, d });
    });
  }
  return out;
}

// Notes d'agrément : une (ou deux) notes très courtes avant les notes posées sur un temps.
// Cornemuse et bagad : le sol aigu (septième degré au-dessus de la tonique), l'agrément le plus courant du chalumeau ;
// sur le sol aigu lui-même, le la aigu. Bombarde et biniou : le degré au-dessus.
function ornament(seq, r, o, tonic) {
  const amount = o.ornaments === 'rich' ? 0.75 : o.ornaments === 'light' ? 0.35 : 0;
  if (!amount) return seq;
  const pipes = !!BZ_INSTRUMENTS[o.instrument]?.pipe;
  const out = [];
  for (let i = 0; i < seq.length; i++) {
    const n = seq[i], prev = out[out.length - 1];
    const room = prev ? n.t - prev.t : n.t;
    if (n.t % 1 === 0 && n.len >= 0.5 && room >= 0.5 && r() < amount) {
      const top = pipes ? bzDegree(tonic, o.mode, n.d === 6 ? 7 : 6) : bzDegree(tonic, o.mode, n.d + 1);
      const graces = o.ornaments === 'rich' && n.len >= 1 && r() < 0.5 ? [top, bzDegree(tonic, o.mode, n.d + 1)] : [top];
      const start = n.t - graces.length * GRACE;
      if (start >= 0) {
        if (prev && prev.t + prev.len > start) prev.len = +(start - prev.t).toFixed(4);
        graces.forEach((note, k) => out.push({ t: +(start + k * GRACE).toFixed(4), len: GRACE, note, vel: 0.7, d: n.d, grace: true }));
      }
    }
    out.push({ ...n });
  }
  return out;
}

/**
 * Un passage de l'air (A, ou A A B B) : [{ t, len, note, vel }], temps depuis le début.
 * @param {{ instrument?: string, dance?: string, tonic?: number, mode?: string, bars?: number, form?: string, ornaments?: string, seed?: number }} o
 */
export function generateBreizh(o = {}) {
  const r = rng(o.seed ?? 1);
  const tonic = bzTonic(o.instrument, o.tonic ?? 5);
  const bars = o.bars ?? 4, part = bars * 4;
  const a = phrase(r, o, tonic, false);
  let seq = a;
  if (o.form !== 'A') {
    const b = phrase(r, o, tonic, true);
    seq = [...a, ...a.map(n => ({ ...n, t: n.t + part })), ...b.map(n => ({ ...n, t: n.t + 2 * part })), ...b.map(n => ({ ...n, t: n.t + 3 * part }))];
  }
  seq = ornament(seq, r, o, tonic);
  return seq.map(({ t, len, note, vel }) => ({ t: +t.toFixed(4), len: +len.toFixed(4), note, vel })).sort((x, y) => x.t - y.t || x.note - y.note);
}

// Voix de la bombarde dans un couple : elle respire à la fin de chaque phrase de deux mesures (le biniou continue) ;
// plus de note sur le dernier temps, la note tenue s'arrête un demi-temps avant la fin de la phrase.
export const bzBreathe = seq => seq.filter(n => n.t % 8 < 7 - 1e-6)
  .map(n => ({ ...n, len: +Math.min(n.len, Math.floor(n.t / 8) * 8 + 7.5 - n.t).toFixed(4) }));
// Deuxième voix (biniou à l'octave au-dessus, bombardes du bagad à l'octave au-dessous).
export const bzShift = (seq, shift) => seq.map(n => ({ ...n, note: n.note + shift })).filter(n => n.note >= 24 && n.note <= 108);
// Notes du bourdon : la tonique une octave sous la mélodie (deux pour le biniou), et la quinte pour « tonique + quinte ».
// Le preset Bourdon joue chaque note comme un jeu de bourdons : deux ténors et une basse à l'octave au-dessous.
export function bzDroneNotes(o) {
  if (!o.drone || o.drone === 'none') return [];
  const t0 = bzTonic(o.instrument, o.tonic ?? 5);
  const base = BZ_INSTRUMENTS[o.instrument]?.low >= 74 ? t0 - 24 : t0 - 12;
  return o.drone === 'fifth' ? [base, base + 7] : [base];
}
// Justesse d'une voix (champ `tune` du bloc) : la gamme de la cornemuse autour de la tonique de l'air, sinon aucune.
export const bzTune = o => (BZ_INSTRUMENTS[o.instrument]?.pipe ? { root: bzTonic(o.instrument, o.tonic ?? 5), scale: 'pipe' } : null);

// ---- Percussions de bagad (caisse claire, ténors, grosse caisse ; banque « Bagad » de la bibliothèque) ----
export const BZ_DRUMS = ['none', 'solo', 'section'];
// Sons : clé -> nom du pad dans la banque, caisse seule ou pupitre.
export const BZ_DRUM_PADS = {
  solo: { snare: 'Pipe snare', accent: 'Pipe snare accent', frise: 'Pipe snare frise', flam: 'Pipe snare flam', roll: 'Pipe snare roll' },
  section: { snare: 'Snare section', accent: 'Snare section accent', frise: 'Snare section frise', flam: 'Snare section flam', roll: 'Snare section roll' },
  skins: { high: 'Tenor high', mid: 'Tenor mid', low: 'Tenor low', bass: 'Bagad bass drum' },
};
// Avance des coups qui ont une attaque avant le temps (en secondes dans le son) : le frisé finit sur le temps, la fla aussi.
export const BZ_DRUM_LEAD = { frise: 0.17, flam: 0.03 };
// Une mesure par danse : caisse [temps, son], ténors [temps, son], grosse caisse [temps].
// Marche : croches, accents sur 1 et 3 ; an dro : appuis sur 1, 2, 3 puis un silence ; gavotte : 1 et 3 avec un temps boiteux.
const DRUM_BARS = {
  march: { snare: [[0, 'accent'], [0.5, 'snare'], [1, 'snare'], [1.5, 'snare'], [2, 'accent'], [2.5, 'snare'], [3, 'snare'], [3.5, 'snare']],
    frise: [2, 0], skins: [[0, 'high'], [1, 'low'], [2, 'mid'], [3, 'low']], bass: [0, 2] },
  andro: { snare: [[0, 'accent'], [0.5, 'snare'], [1, 'accent'], [1.5, 'snare'], [2, 'accent'], [2.75, 'snare']],
    frise: [2, 1], skins: [[0, 'high'], [1, 'mid'], [2, 'low']], bass: [0, 1, 2] },
  gavotte: { snare: [[0, 'accent'], [0.75, 'snare'], [1, 'snare'], [1.5, 'snare'], [2, 'accent'], [2.5, 'snare'], [3, 'snare']],
    frise: [2, 3], skins: [[0, 'mid'], [1.5, 'high'], [2, 'low'], [3.5, 'high']], bass: [0, 2] },
};
/**
 * Coups de percussion d'un passage de l'air (même longueur que la mélodie) : [{ t, part, sound, vel, len? }],
 * part = 'snare' | 'skins' | 'bass'. Frisés (un temps fort sur deux, au hasard de la graine), fla au début de chaque
 * partie, roulement à la fin de chaque partie (un ou deux temps, il mène au premier temps suivant). Gwerz : rien.
 * Les frisés et les flas sont posés en avance (BZ_DRUM_LEAD, selon `o.bpm`) pour que leur coup tombe sur le temps.
 */
export function bzDrums(o = {}) {
  const bar = DRUM_BARS[o.dance];
  if (!bar || !o.drums || o.drums === 'none') return [];
  const r = rng(((o.seed ?? 1) * 31 + 7) >>> 0), bd = 60 / (o.bpm || 120);
  const bars = o.bars ?? 4, total = bzPhraseBeats(o), out = [];
  const early = sound => (BZ_DRUM_LEAD[sound] ?? 0) / bd;
  for (let b = 0; b * 4 < total; b++) {
    const t0 = b * 4, inPart = b % bars, last = inPart === bars - 1;
    const rollBeats = last ? (r() < 0.5 ? 1 : 2) : 0, rollAt = 4 - rollBeats;
    const friseAt = !last && r() < 0.5 ? bar.frise[0] : -1;
    for (const [t, s] of bar.snare) {
      if (last && t >= rollAt) continue;
      let sound = s;
      if (inPart === 0 && t === 0) sound = 'flam';
      else if (t === friseAt) sound = 'frise';
      if (t0 + t - early(sound) < 0) sound = s;   // tout au début du passage : pas de place pour l'avance
      out.push({ t: t0 + t - early(sound), part: 'snare', sound, vel: s === 'accent' || sound !== s ? 1 : 0.82 });
    }
    if (last) out.push({ t: t0 + rollAt, part: 'snare', sound: 'roll', vel: 0.95, len: rollBeats });
    for (const [t, s] of bar.skins) out.push({ t: t0 + t, part: 'skins', sound: s, vel: t === 0 ? 1 : 0.85 });
    for (const t of bar.bass) out.push({ t: t0 + t, part: 'bass', sound: 'bass', vel: t === 0 ? 1 : 0.88 });
  }
  // Pendant l'avance d'un frisé ou d'une fla (et pendant un roulement), la caisse ne joue rien d'autre.
  const busy = out.filter(h => h.part === 'snare' && (h.sound in BZ_DRUM_LEAD || h.sound === 'roll'))
    .map(h => [h.t, h.sound === 'roll' ? h.t + h.len : h.t + early(h.sound)]);
  const free = h => h.part !== 'snare' || h.sound in BZ_DRUM_LEAD || h.sound === 'roll' || !busy.some(([a, z]) => h.t > a - 1e-6 && h.t < z - 1e-6);
  return out.filter(h => h.t >= 0 && free(h)).map(h => ({ ...h, t: +h.t.toFixed(4) })).sort((a, b) => a.t - b.t);
}
