// Carte de tempo : le tempo du projet (bpm) et des points de tempo sur la timeline, { b (temps), bpm, ramp }.
// Un point sans rampe change le tempo d'un coup à son temps ; avec rampe, le tempo va de celui du point d'avant (ou du
// tempo du projet) jusqu'au sien, linéairement au fil des temps, et l'atteint à son temps.
// Durée d'une rampe de b0 à b1 (tempo t0 -> t1, pente k = (t1 - t0) / (b1 - b0)) : ∫ 60 / (t0 + k·x) dx = 60 / k · ln(t(b) / t0).
// Sans point (le cas de presque tous les projets), constant : les mêmes calculs qu'avant (x × 60 / bpm), même arrondi.
// Coût : une table de segments faite une fois (mise en cache par contenu) ; chaque conversion cherche son segment par
// dichotomie (quelques comparaisons), rien par échantillon.

export const BPM_MIN = 40;
export const BPM_MAX = 400;
export const MAX_TEMPO_POINTS = 256;

export const clampBpm = bpm => Math.round(Math.min(BPM_MAX, Math.max(BPM_MIN, bpm)) * 100) / 100;

/** Points de tempo d'une sauvegarde, nettoyés et triés (null / absent -> []). */
export function cleanTempo(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const p of raw) {
    if (!p || !Number.isFinite(p.b) || !Number.isFinite(p.bpm) || p.b <= 0) continue;
    out.push({ b: Math.round(p.b * 1000) / 1000, bpm: clampBpm(p.bpm), ...(p.ramp ? { ramp: true } : {}) });
  }
  out.sort((x, y) => x.b - y.b);
  // Un seul point par temps (le dernier écrit gagne).
  return out.filter((p, i) => i === out.length - 1 || out[i + 1].b !== p.b).slice(0, MAX_TEMPO_POINTS);
}

const cache = new Map();
let lastConst = null;

/**
 * Carte de tempo. -> { constant, bpm (du projet), bpmAt(b), sec(b) (secondes depuis le temps 0), beat(s), span(b0, b1),
 * changes(b0, b1, step) (instants où le tempo change : sauts, et pas de `step` temps dans les rampes) }
 */
export function tempoMap(bpm, points) {
  if (!points?.length) {   // tempo fixe : une seule carte par tempo (rien à recréer à chaque appel)
    if (lastConst?.bpm !== bpm) lastConst = constantMap(bpm);
    return lastConst;
  }
  const key = `${bpm}|${points.map(p => `${p.b},${p.bpm},${p.ramp ? 1 : 0}`).join(';')}`;
  let m = cache.get(key);
  if (!m) {
    if (cache.size > 32) cache.delete(cache.keys().next().value);
    m = buildMap(bpm, points);
    cache.set(key, m);
  }
  return m;
}

function constantMap(bpm) {
  const bd = 60 / bpm;
  return {
    constant: true, bpm,
    bpmAt: () => bpm,
    sec: b => b * bd,
    beat: s => s / bd,
    span: (b0, b1) => (b1 - b0) * bd,
    changes: () => [],
  };
}

function buildMap(bpm, points) {
  // Segments [b0, b1[ : tempo t0 au début, t1 à la fin (égaux hors rampe) ; s0 = secondes au début du segment.
  const segs = [];
  let b = 0, cur = bpm, s = 0;
  for (const p of points) {
    if (p.b <= b) { cur = p.bpm; continue; }
    const t1 = p.ramp ? p.bpm : cur;
    segs.push({ b0: b, b1: p.b, t0: cur, t1, s0: s });
    s += segDur(cur, t1, p.b - b);
    b = p.b;
    cur = p.bpm;
  }
  segs.push({ b0: b, b1: Infinity, t0: cur, t1: cur, s0: s });
  const find = x => {   // segment du temps x (x < 0 : le premier, prolongé)
    let lo = 0, hi = segs.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (segs[mid].b0 <= x) lo = mid; else hi = mid - 1; }
    return segs[lo];
  };
  const findS = y => {
    let lo = 0, hi = segs.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (segs[mid].s0 <= y) lo = mid; else hi = mid - 1; }
    return segs[lo];
  };
  const bpmIn = (g, x) => (g.t0 === g.t1 ? g.t0 : g.t0 + (g.t1 - g.t0) * (x - g.b0) / (g.b1 - g.b0));
  const sec = x => { const g = find(x); return g.s0 + segDur(g.t0, bpmIn(g, x), x - g.b0); };
  return {
    constant: false, bpm, segs,
    bpmAt: x => bpmIn(find(x), x),
    sec,
    beat: y => {
      const g = findS(y), d = y - g.s0;
      if (g.t0 === g.t1) return g.b0 + d * g.t0 / 60;
      const k = (g.t1 - g.t0) / (g.b1 - g.b0);
      return g.b0 + g.t0 * (Math.exp(k * d / 60) - 1) / k;
    },
    span: (b0, b1) => sec(b1) - sec(b0),
    changes(b0, b1, step = 0.25) {
      const out = [];
      for (const g of segs) {
        if (g.b1 <= b0 || g.b0 >= b1) continue;
        if (g.b0 >= b0) out.push(g.b0);
        if (g.t0 !== g.t1) for (let x = Math.ceil((Math.max(b0, g.b0) + 1e-9) / step) * step; x < Math.min(b1, g.b1); x += step) if (x > g.b0) out.push(x);
      }
      return out;
    },
  };
}

// Secondes pour n temps d'un tempo t0 à t1 (linéaire au fil des temps).
function segDur(t0, t1, n) {
  if (n <= 0) return 0;
  if (t0 === t1) return n * 60 / t0;
  return 60 * n / (t1 - t0) * Math.log(t1 / t0);
}
