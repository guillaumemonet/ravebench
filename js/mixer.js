// Table de mixage : une voie par outil (pads, synthé, TR-909) avec effets en insert,
// panoramique, fader, envois delay / reverb, muet / solo et vumètre, puis le master du moteur.
import { t } from './i18n.js';
import { distCurve, SHAPES } from './drummachine.js';
import { CLIP_PARAMS, OTT_PARAMS, STEREO_PARAMS, buildClipper, buildOtt, buildStereo } from './dynamics.js';
import { AMP_PARAMS, buildAmp } from './amp.js';
import { rng } from './rng.js';

// Les niveaux de chaque son restent dans leur outil (volume des pads, niveaux de la 909).
export const CHANNELS = ['pads', 'synth', 'tr', 'tl', 'acid', 'decks', 'osc', 'tr8'];   // TB-303, platines, synthé à oscillateurs : K5, K6, K7 sur les pages mixeur ; TR-808 : à l'écran
export const APC_CHANNELS = 7;   // voies réglées par les potentiomètres de l'APC (K8 = volume général)
export const MIX_FIELDS = ['vol', 'pan', 'delay', 'reverb'];   // pages de potentiomètres Maj + piste 1 à 4
export const MAX_FX = 4;

// Égaliseur paramétrique : coupe-bas et coupe-haut (pente 12 ou 24 dB par octave ; 20 Hz / 20 kHz = coupé), puis quatre
// bandes : fréquence, gain, largeur (Q), forme (0 cloche, 1 plateau grave, 2 plateau aigu ; le Q ne joue que sur la cloche).
export const PEQ_SHAPES = ['peaking', 'lowshelf', 'highshelf'];
export const PEQ_OFF = { hpf: 20, lpf: 20000 };
export const PEQ_PARAMS = {
  hpf: [20, 1000, 1, 20], hps: [12, 24, 12, 12], lpf: [1000, 20000, 10, 20000], lps: [12, 24, 12, 12],
  ...Object.fromEntries([[100, 1], [400, 0], [2500, 0], [8000, 2]].flatMap(([f, sh], k) => [
    [`f${k + 1}`, [20, 20000, 1, f]], [`g${k + 1}`, [-15, 15, 0.5, 0]], [`q${k + 1}`, [0.3, 10, 0.05, 0.7]], [`t${k + 1}`, [0, 2, 1, sh]]])),
};
// Baisse commandée par une autre piste (js/duck-worklet.js) : source (-1 = aucune, 0 à 63 = piste, 64 à 71 = bus A à H),
// profondeur (dB), attaque et relâche (ms), bande (0 = tout le son, 1 = seulement de `lo` à `hi`).
export const DUCK_PARAMS = {
  src: [-1, 71, 1, -1], depth: [0, 24, 0.5, 6], attack: [1, 200, 1, 10], release: [10, 1000, 5, 150],
  band: [0, 1, 1, 0], lo: [20, 20000, 1, 200], hi: [20, 20000, 1, 2000],
};
export const DUCK_BUS = 64;   // source = DUCK_BUS + n : le bus n
const DUCK_WORKLET = 'js/duck-worklet.js?v=2';
const duckModules = new WeakMap(), duckReady = new WeakSet();
export function loadDuckWorklet(ctx) {
  if (!duckModules.has(ctx)) duckModules.set(ctx, ctx.audioWorklet.addModule(DUCK_WORKLET).then(() => { duckReady.add(ctx); }));
  return duckModules.get(ctx);
}
// Réglages de fréquence (curseurs et automation sur une échelle logarithmique).
export const FX_LOG = { peq: new Set(['hpf', 'lpf', 'f1', 'f2', 'f3', 'f4']), duck: new Set(['lo', 'hi']), mdist: new Set(['lo', 'hi']) };
const BUTTER4 = [0.5412, 1.3066];   // Q des deux filtres d'une pente de 24 dB par octave (Butterworth d'ordre 4)

// Étages de l'égaliseur paramétrique qui agissent (les autres ne sont pas branchés : ils ne coûtent rien) :
// { hp: 0 | 1 | 2 filtres, lp: idem, bands: [1..4] }. `held` : réglages automatisés (leur étage reste branché).
export function peqStages(p, held = new Set()) {
  const n = (key, off, slope) => (Math.abs(p[key] - off) > 0.5 || held.has(key) ? (p[slope] > 12 ? 2 : 1) : 0);
  return { hp: n('hpf', PEQ_OFF.hpf, 'hps'), lp: n('lpf', PEQ_OFF.lpf, 'lps'),
    bands: [1, 2, 3, 4].filter(b => Math.abs(p[`g${b}`]) > 0.01 || held.has(`g${b}`)) };
}

// Réponse de l'égaliseur paramétrique (dB) aux fréquences `freqs` (Float32Array), calculée par les filtres du navigateur.
export function peqResponse(ctx, p, freqs) {
  const out = new Float32Array(freqs.length), mag = new Float32Array(freqs.length), ph = new Float32Array(freqs.length);
  const f = ctx.createBiquadFilter();
  const add = (type, freq, q, gain = 0) => {
    f.type = type; f.frequency.value = freq; f.Q.value = q; f.gain.value = gain;
    f.getFrequencyResponse(freqs, mag, ph);
    for (let i = 0; i < freqs.length; i++) out[i] += 20 * Math.log10(Math.max(1e-9, mag[i]));
  };
  const st = peqStages(p);
  const cut = (type, freq, n) => { if (n === 1) add(type, freq, Math.SQRT1_2); else if (n === 2) BUTTER4.forEach(q => add(type, freq, q)); };
  cut('highpass', p.hpf, st.hp);
  cut('lowpass', p.lpf, st.lp);
  for (const b of st.bands) add(PEQ_SHAPES[p[`t${b}`]] ?? 'peaking', p[`f${b}`], p[`q${b}`], p[`g${b}`]);
  return out;
}

// Effets d'insert : paramètres en valeurs réelles (min, max, pas, défaut).
export const FX_TYPES = {
  dist: { drive: [0, 1, 0.01, 0.5], shape: [0, SHAPES.length - 1, 1, 2] },
  // Distorsion à 3 bandes : deux fréquences de coupure (filtres de Linkwitz-Riley, la somme reste plate), et pour chaque
  // bande une forme, une quantité et un niveau. Les trois quantités à zéro et les niveaux à 0 dB : le son passe tel quel.
  mdist: { lo: [60, 1000, 10, 200], hi: [1000, 10000, 100, 2500], s1: [0, SHAPES.length - 1, 1, 2], a1: [0, 1, 0.01, 0.4], l1: [-12, 12, 0.5, 0],
    s2: [0, SHAPES.length - 1, 1, 0], a2: [0, 1, 0.01, 0.2], l2: [-12, 12, 0.5, 0], s3: [0, SHAPES.length - 1, 1, 3], a3: [0, 1, 0.01, 0.3], l3: [-12, 12, 0.5, 0] },
  filter: { mode: [0, 1, 1, 0], cutoff: [0, 1, 0.005, 1], reso: [0, 1, 0.01, 0.2] },
  comp: { threshold: [-60, 0, 1, -24], ratio: [1, 20, 0.5, 4], makeup: [0, 24, 0.5, 6] },
  // gate : réverbe coupée net (« gated ») : chaque son garde sa réverbe `hold` ms (ou une fraction de temps, `sync`), puis
  // elle se ferme en `close` ms. Éteinte par défaut (anciens projets : même son).
  reverb: { size: [0.3, 6, 0.1, 2], mix: [0, 1, 0.01, 0.3], gate: [0, 1, 1, 0], sync: [0, 5, 1, 0], hold: [50, 800, 10, 250], close: [5, 200, 5, 40] },
  eq: { low: [-12, 12, 0.5, 0], mid: [-12, 12, 0.5, 0], high: [-12, 12, 0.5, 0] },
  ott: OTT_PARAMS,     // compression multibande façon OTT et écrêteur : les mêmes que sur le master (js/dynamics.js)
  clip: CLIP_PARAMS,
  stereo: STEREO_PARAMS,   // graves en mono et largeur
  amp: AMP_PARAMS,         // ampli de guitare (js/amp.js) : gain, graves, médiums, aigus, présence, niveau, baffle
  peq: PEQ_PARAMS,         // égaliseur paramétrique : coupe-bas, coupe-haut, 4 bandes
  duck: DUCK_PARAMS,       // baisse commandée par une autre piste ou un bus (pistes et bus de la timeline seulement)
};
// Réglages d'insert automatisables sur la timeline : ceux faits de paramètres audio (les formes, pentes, courbes de
// saturation, baffles et le multibande ne le sont pas). La taille de la reverb passe par un fondu entre deux réponses
// (la plus courte et la plus longue de la courbe).
export const FX_AUTO = {
  filter: ['cutoff', 'reso'], comp: ['threshold', 'ratio', 'makeup'], reverb: ['mix', 'size'], eq: ['low', 'mid', 'high'],
  peq: ['hpf', 'lpf', ...[1, 2, 3, 4].flatMap(b => [`f${b}`, `g${b}`, `q${b}`])], duck: ['depth', 'attack', 'release', 'lo', 'hi'],
  amp: ['bass', 'mid', 'treble', 'presence', 'level'], stereo: ['width'], mdist: ['l1', 'l2', 'l3'],
};
// Position 0..1 d'une courbe <-> valeur du réglage (échelle logarithmique pour les fréquences).
export function insAutoValue(type, key, v) {
  const [min, max] = FX_TYPES[type][key];
  return FX_LOG[type]?.has(key) ? min * Math.pow(max / min, v) : min + (max - min) * v;
}
export function insAutoPos(type, key, x) {
  const [min, max] = FX_TYPES[type][key];
  return Math.min(1, Math.max(0, FX_LOG[type]?.has(key) ? Math.log(x / min) / Math.log(max / min) : (x - min) / (max - min)));
}
const dbGain = v => Math.pow(10, v / 20);
// Effets propres aux pistes et aux bus de la timeline (absents des voies de la table de mixage).
export const TRACK_ONLY_FX = ['duck'];
// Effets d'insert valides (anciennes sauvegardes, fichiers) : type connu, réglages dans leurs bornes.
export function cleanInsert(fx) {
  const def = FX_TYPES[fx?.type];
  if (!def) return null;
  const p = {};
  for (const [k, [min, max, , d]] of Object.entries(def)) p[k] = Number.isFinite(fx.p?.[k]) ? Math.min(max, Math.max(min, fx.p[k])) : d;
  // Courbes d'automation de ses réglages (timeline) : { clé: [{ b, v }] }, seulement les réglages automatisables.
  const auto = {};
  for (const k of FX_AUTO[fx.type] ?? []) {
    const pts = Array.isArray(fx.auto?.[k]) ? fx.auto[k].filter(q => Number.isFinite(q?.b) && q.b >= 0 && Number.isFinite(q?.v)) : [];
    if (pts.length) auto[k] = pts.map(q => ({ b: +q.b, v: Math.min(1, Math.max(0, q.v)) })).sort((a, b) => a.b - b.b).slice(0, 2000);
  }
  return Object.keys(auto).length ? { type: fx.type, p, auto } : { type: fx.type, p };
}

const UNITY = 0.75;   // position du fader à 0 dB
export const faderGain = pos => (pos / UNITY) ** 2;
const toDb = g => (g < 0.001 ? '-∞' : `${(20 * Math.log10(g)).toFixed(1)} dB`);
const pct = v => `${Math.round(v * 100)}%`;
const panFmt = v => (Math.abs(v - 0.5) < 0.01 ? 'C' : v < 0.5 ? `${t('fmt.left')}${Math.round((0.5 - v) * 200)}` : `${t('fmt.right')}${Math.round((v - 0.5) * 200)}`);
const cutoffHz = pos => 40 * Math.pow(500, pos);   // 40 Hz .. 20 kHz

export function defaultMixState() {
  return {
    channels: Object.fromEntries(CHANNELS.map(id => [id, { vol: UNITY, pan: 0.5, delay: 0, reverb: 0, mute: false, solo: false, fx: [] }])),
    sendDuck: { dly: false, rev: false },   // retours delay / reverb qui s'effacent pendant le jeu (Engine.setSendDuck)
  };
}

export function mergeMixState(saved) {
  const base = defaultMixState();
  for (const id of CHANNELS) Object.assign(base.channels[id], saved?.channels?.[id]);
  base.sendDuck = { dly: !!saved?.sendDuck?.dly, rev: !!saved?.sendDuck?.rev };
  return base;
}

export function newFx(type) {
  return { type, p: Object.fromEntries(Object.entries(FX_TYPES[type]).map(([k, [, , , d]]) => [k, d])) };
}

export function fxParamLabel(type, key, v, p = {}) {
  if (type === 'dist' && key === 'shape') return t('tr.shapes')[v];
  if (type === 'mdist') {
    if (key[0] === 's') return t('tr.shapes')[v];
    if (key[0] === 'l') return `${v > 0 ? '+' : ''}${v} dB`;
    if (key === 'lo' || key === 'hi') return v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`;
  }
  if (type === 'filter' && key === 'mode') return v ? 'HP' : 'LP';
  if (type === 'filter' && key === 'cutoff') { const f = p.mode ? cutoffHz(1 - v) : cutoffHz(v); return f >= 1000 ? `${(f / 1000).toFixed(1)}k` : `${Math.round(f)}`; }
  if (type === 'comp' && key !== 'ratio') return `${v} dB`;
  if (type === 'comp') return `${v}:1`;
  if (type === 'reverb' && key === 'size') return `${v.toFixed(1)}s`;
  if (type === 'reverb' && (key === 'hold' || key === 'close')) return `${Math.round(v)} ms`;
  if (type === 'eq' || (type === 'ott' && key === 'output')) return `${v > 0 ? '+' : ''}${v} dB`;
  if (type === 'clip' && key !== 'soft') return `${v > 0 ? '+' : ''}${v} dB`;
  if (type === 'ott' && key === 'time') return `×${(v / 100).toFixed(2)}`;
  if (type === 'stereo' && key === 'freq') return `${v} Hz`;
  if (type === 'amp' && key === 'cab') return t(`fx.cab.${Math.round(v)}`);
  if (type === 'amp' && key !== 'gain' && key !== 'presence') return `${v > 0 ? '+' : ''}${v} dB`;
  if (type === 'peq') {
    const c = key[0];
    if (key === 'hpf' || key === 'lpf') { if (Math.abs(v - PEQ_OFF[key]) <= 0.5) return t('fx.peq.off'); }
    if (c === 'h' || c === 'l' || c === 'f') return key.endsWith('s') ? `${v} dB/oct` : v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 1 : 2)} kHz` : `${Math.round(v)} Hz`;
    if (c === 'g') return `${v > 0 ? '+' : ''}${v} dB`;
    if (c === 'q') return v.toFixed(2);
    if (c === 't') return t(`fx.peq.t.${Math.round(v)}`);
  }
  if (type === 'duck') {
    if (key === 'depth') return v ? `−${v} dB` : '0 dB';
    if (key === 'attack' || key === 'release') return `${Math.round(v)} ms`;
    if (key === 'band') return t(v ? 'fx.duck.bandOn' : 'fx.duck.bandOff');
    if (key === 'lo' || key === 'hi') return v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 1 : 2)} kHz` : `${Math.round(v)} Hz`;
  }
  if (type === 'ott' || type === 'clip' || type === 'stereo') return `${Math.round(v)}%`;
  return pct(v);
}

// Potentiomètres d'une page mixeur : une voie par outil pour le réglage `field` (K1, K2, K3…).
export function mixKnobDefs(field) {
  return CHANNELS.map(ch => ({
    id: field, ch, label: t(`mix.short.${ch}`), min: 0, max: 1,
    def: field === 'vol' ? UNITY : field === 'pan' ? 0.5 : 0,
    fmt: field === 'vol' ? v => toDb(faderGain(v)) : field === 'pan' ? panFmt : pct,
  }));
}

export function impulse(ctx, seconds, gate = null) {
  if (gate) return gatedImpulse(ctx, seconds, gate);
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    const r = rng(0x5eed + len + c);   // graine fixe : deux rendus identiques
    for (let i = 0; i < len; i++) d[i] = (r() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return buf;
}

// Tempo des fractions de temps (réverbe « gate » calée sur le tempo) : fourni par l'application.
let insertBpm = () => 120;
export const setInsertBpm = fn => { insertBpm = fn; };
export const GATE_DIVS = [0, 1 / 16, 1 / 8, 3 / 16, 1 / 4, 1 / 2];   // fraction de la ronde (0 = en millisecondes)
// Durée de la réverbe avant la coupure (s) : millisecondes, ou fraction de temps au tempo du moment.
export const gateHold = p => (p.sync ? GATE_DIVS[p.sync] * 4 * 60 / insertBpm() : p.hold / 1000);
// Réponse coupée net : elle monte vite, reste dense (décroissance lente réglée par la taille), puis se ferme en `close`.
// Même énergie qu'une réponse ordinaire de la même taille : le mélange garde son niveau.
function gatedImpulse(ctx, seconds, { hold, close }) {
  const sr = ctx.sampleRate, nh = Math.max(1, Math.round(hold * sr)), nc = Math.max(1, Math.round(close * sr)), len = nh + nc;
  const buf = ctx.createBuffer(2, len, sr);
  const full = Math.max(1, Math.floor(sr * seconds));
  let ref = 0;
  for (let i = 0; i < full; i++) ref += (1 - i / full) ** 6 / 3;   // énergie moyenne de la réponse ordinaire (bruit ±1 : 1/3)
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    const r = rng(0x9a7e + len + c);
    let e = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const env = (1 - Math.exp(-t / 0.006)) * Math.exp(-t * 1.5 / seconds) * (i < nh ? 1 : 1 - (i - nh) / nc);
      d[i] = (r() * 2 - 1) * env;
      e += d[i] * d[i];
    }
    const g = Math.sqrt(ref / Math.max(e, 1e-12));
    for (let i = 0; i < len; i++) d[i] *= g;
  }
  return buf;
}

// Un effet d'insert : { input, output, update(p) } (voies du mixeur et pistes de la timeline).
export function buildInsert(ctx, fx) {
  const input = ctx.createGain();
  const output = ctx.createGain();
  const now = () => ctx.currentTime;
  switch (fx.type) {
    case 'dist': {
      const shaper = ctx.createWaveShaper();
      shaper.oversample = '2x';
      const tame = ctx.createBiquadFilter();
      tame.type = 'lowpass';
      const trim = ctx.createGain();
      input.connect(shaper).connect(tame).connect(trim).connect(output);
      return { input, output, update(p) {
        shaper.curve = distCurve(p.drive, SHAPES[p.shape]);
        tame.frequency.setTargetAtTime(16000 - p.drive * 8000, now(), 0.02);
        trim.gain.setTargetAtTime(1 - p.drive * 0.35, now(), 0.02);
      } };
    }
    case 'mdist': {
      // Filtres de Linkwitz-Riley (deux Butterworth d'ordre 2 à la suite) : grave = passe-bas à `lo` ; le reste passe-haut
      // à `lo`, coupé à `hi` en médium et aigu ; le grave passe aussi par un passe-tout à `hi` (même phase que les deux
      // autres) : la somme des trois bandes est plate. Sans rien à faire (quantités nulles, niveaux à 0 dB), rien n'est
      // branché entre l'entrée et la sortie : le son passe tel quel et ne coûte rien.
      // (Q des passe-bas / passe-haut de Web Audio en dB : −3,01 dB = Butterworth ; celui du passe-tout est linéaire.)
      const bq = type => { const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = type === 'allpass' ? Math.SQRT1_2 : -3.0103; return f; };
      const lp1 = [bq('lowpass'), bq('lowpass')], hp1 = [bq('highpass'), bq('highpass')], ap = bq('allpass');
      const lp2 = [bq('lowpass'), bq('lowpass')], hp2 = [bq('highpass'), bq('highpass')];
      const band = () => { const sh = ctx.createWaveShaper(); sh.oversample = '2x'; const g = ctx.createGain(); sh.connect(g).connect(output); return { sh, g }; };
      const B = [band(), band(), band()];
      lp1[0].connect(lp1[1]).connect(ap).connect(B[0].sh);
      hp1[0].connect(hp1[1]);
      hp1[1].connect(lp2[0]); lp2[0].connect(lp2[1]).connect(B[1].sh);
      hp1[1].connect(hp2[0]); hp2[0].connect(hp2[1]).connect(B[2].sh);
      let wired = null, last = null, force = false;
      const wire = () => {
        const on = force || [1, 2, 3].some(k => last[`a${k}`] > 0.005 || last[`l${k}`] !== 0);
        if (on === wired) return;
        wired = on;
        input.disconnect();
        if (on) { input.connect(lp1[0]); input.connect(hp1[0]); } else input.connect(output);
      };
      return { input, output, auto(k) {
        if (!/^l[123]$/.test(k)) return null;
        force = true;   // niveau automatisé : les bandes restent branchées
        if (last) wire();
        return [[B[+k[1] - 1].g.gain, v => dbGain(v) * (1 - (last?.[`a${k[1]}`] ?? 0) * 0.35)]];
      }, update(p) {
        last = p;
        const T = now(), set = (a, v) => a.setTargetAtTime(v, T, 0.02);
        for (const f of lp1) set(f.frequency, p.lo);
        for (const f of hp1) set(f.frequency, p.lo);
        for (const f of [...lp2, ...hp2, ap]) set(f.frequency, p.hi);
        B.forEach((b, k) => {
          const a = p[`a${k + 1}`];
          b.sh.curve = a > 0.005 ? distCurve(a, SHAPES[p[`s${k + 1}`]]) : null;
          set(b.g.gain, dbGain(p[`l${k + 1}`]) * (1 - a * 0.35));
        });
        wire();
      } };
    }
    case 'filter': {
      const f = ctx.createBiquadFilter();
      input.connect(f).connect(output);
      let mode = 0;
      return { input, output, auto: k => (k === 'cutoff' ? [[f.frequency, v => (mode ? cutoffHz(1 - v) : cutoffHz(v))]] : k === 'reso' ? [[f.Q, v => 0.5 + v * 14]] : null), update(p) {
        mode = p.mode;
        f.type = p.mode ? 'highpass' : 'lowpass';
        f.frequency.setTargetAtTime(p.mode ? cutoffHz(1 - p.cutoff) : cutoffHz(p.cutoff), now(), 0.02);
        f.Q.setTargetAtTime(0.5 + p.reso * 14, now(), 0.02);
      } };
    }
    case 'comp': {
      const c = ctx.createDynamicsCompressor();
      c.attack.value = 0.005;
      c.release.value = 0.12;
      const makeup = ctx.createGain();
      input.connect(c).connect(makeup).connect(output);
      return { input, output, auto: k => ({ threshold: [[c.threshold, v => v]], ratio: [[c.ratio, v => v]], makeup: [[makeup.gain, dbGain]] })[k] ?? null, update(p) {
        c.threshold.setTargetAtTime(p.threshold, now(), 0.02);
        c.ratio.setTargetAtTime(p.ratio, now(), 0.02);
        makeup.gain.setTargetAtTime(Math.pow(10, p.makeup / 20), now(), 0.02);
      } };
    }
    case 'eq': {
      const lo = ctx.createBiquadFilter(), mid = ctx.createBiquadFilter(), hi = ctx.createBiquadFilter();
      lo.type = 'lowshelf'; lo.frequency.value = 120;
      mid.type = 'peaking'; mid.frequency.value = 1000; mid.Q.value = 0.8;
      hi.type = 'highshelf'; hi.frequency.value = 8000;
      input.connect(lo).connect(mid).connect(hi).connect(output);
      return { input, output, auto: k => ({ low: [[lo.gain, v => v]], mid: [[mid.gain, v => v]], high: [[hi.gain, v => v]] })[k] ?? null, update(p) {
        lo.gain.setTargetAtTime(p.low, now(), 0.02);
        mid.gain.setTargetAtTime(p.mid, now(), 0.02);
        hi.gain.setTargetAtTime(p.high, now(), 0.02);
      } };
    }
    case 'peq': {
      const bq = type => { const f = ctx.createBiquadFilter(); f.type = type; return f; };
      const hp = [bq('highpass'), bq('highpass')], lp = [bq('lowpass'), bq('lowpass')], bands = [1, 2, 3, 4].map(() => bq('peaking'));
      const all = [...hp, ...lp, ...bands];
      let wired = null;
      const node = { input, output, held: new Set(), auto(k) {
        if (k === 'hpf') return hp.map(f => [f.frequency, v => v]);
        if (k === 'lpf') return lp.map(f => [f.frequency, v => v]);
        const f = bands[+k.slice(1) - 1];
        return f ? [[{ f: f.frequency, g: f.gain, q: f.Q }[k[0]], v => v]] : null;
      }, update(p) {
        const T = now(), set = (param, v) => param.setTargetAtTime(v, T, 0.02);
        const st = peqStages(p, node.held);
        hp.forEach((f, k) => { set(f.frequency, p.hpf); f.Q.value = st.hp === 2 ? BUTTER4[k] : Math.SQRT1_2; });
        lp.forEach((f, k) => { set(f.frequency, p.lpf); f.Q.value = st.lp === 2 ? BUTTER4[k] : Math.SQRT1_2; });
        bands.forEach((f, k) => {
          const type = PEQ_SHAPES[p[`t${k + 1}`]] ?? 'peaking';
          if (f.type !== type) f.type = type;
          set(f.frequency, p[`f${k + 1}`]); set(f.gain, p[`g${k + 1}`]); set(f.Q, p[`q${k + 1}`]);
        });
        // Seuls les étages qui agissent sont branchés (un égaliseur neuf, tout à plat, ne coûte rien).
        const sig = `${st.hp}|${st.lp}|${st.bands}`;
        if (sig === wired) return;
        wired = sig;
        input.disconnect();
        for (const f of all) f.disconnect();
        let prev = input;
        for (const f of [...hp.slice(0, st.hp), ...lp.slice(0, st.lp), ...st.bands.map(b => bands[b - 1])]) prev = prev.connect(f);
        prev.connect(output);
      } };
      return node;
    }
    case 'duck': {
      // `side` reçoit le son de la source (branché par la timeline). Sans source : passage direct, rien n'est calculé.
      const side = ctx.createGain();
      let work = null, on = false, last = null, first = true;
      const wire = () => {
        const want = !!work && !!last && last.src >= 0;
        if (want === on) return;
        on = want;
        input.disconnect();
        work?.disconnect();
        if (want) input.connect(work).connect(output); else input.connect(output);
      };
      const apply = p => {
        if (!work) return;
        for (const k of ['depth', 'attack', 'release', 'band', 'lo', 'hi']) {
          const a = work.parameters.get(k);
          if (first || ctx.currentTime === 0) a.value = p[k]; else a.setTargetAtTime(p[k], now(), 0.02);
        }
        first = false;
      };
      const make = () => {
        work = new AudioWorkletNode(ctx, 'gk-duck', { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2] });
        side.connect(work, 0, 1);
        if (last) apply(last);
        wire();
      };
      input.connect(output);
      if (duckReady.has(ctx)) make();
      else loadDuckWorklet(ctx).then(make, err => console.warn('Baisse par une autre piste indisponible', err));
      return { input, output, side, auto: k => (work ? [[work.parameters.get(k), v => v]] : null), update(p) { last = p; apply(p); wire(); } };
    }
    case 'ott': case 'clip': case 'stereo': case 'amp': {
      const node = (fx.type === 'ott' ? buildOtt : fx.type === 'clip' ? buildClipper : fx.type === 'amp' ? buildAmp : buildStereo)(ctx);
      input.connect(node.input);
      node.output.connect(output);
      return { input, output, auto: k => node.auto?.(k) ?? null, update: p => node.update(p) };
    }
    case 'reverb': {
      const conv = ctx.createConvolver();
      const dry = ctx.createGain();
      const wet = ctx.createGain();
      const ga = ctx.createGain();   // part de la réponse `conv` (fondu de taille automatisé, sinon 1)
      input.connect(dry).connect(output);
      input.connect(conv).connect(ga).connect(wet).connect(output);
      let size = null, timer, range = null, convB = null, gb = null, gate = null, gateKey = '';
      const ir = s => impulse(ctx, s, gate);
      // Taille automatisée : deux réponses (la plus courte et la plus longue de la courbe), fondu à puissance constante.
      const x = s => (range && range[1] > range[0] ? Math.min(1, Math.max(0, (s - range[0]) / (range[1] - range[0]))) : 0);
      const node = { input, output, auto(k) {
        if (k === 'mix') return [[dry.gain, m => 1 - m * 0.6], [wet.gain, m => m]];
        if (k === 'size' && range) return [[ga.gain, s => Math.cos(x(s) * Math.PI / 2)], [gb.gain, s => Math.sin(x(s) * Math.PI / 2)]];
        return null;
      }, sizeRange(lo, hi) {
        const next = lo === null ? null : [lo, hi];
        if (JSON.stringify(next) === JSON.stringify(range)) return;
        range = next;
        clearTimeout(timer);
        if (!range) {
          convB?.disconnect(); gb?.disconnect(); convB = gb = null;
          ga.gain.cancelScheduledValues(0); ga.gain.value = 1;
          conv.buffer = ir(size ?? 2);
          return;
        }
        if (!convB) { convB = ctx.createConvolver(); gb = ctx.createGain(); input.connect(convB).connect(gb).connect(wet); }
        conv.buffer = ir(range[0]);
        convB.buffer = ir(Math.max(range[1], range[0] + 0.01));
      }, update(p) {
        dry.gain.setTargetAtTime(1 - p.mix * 0.6, now(), 0.02);
        wet.gain.setTargetAtTime(p.mix, now(), 0.02);
        // Réponse coupée net (gate) : refaite quand sa durée change (réglage, tempo d'une fraction de temps).
        const g = p.gate ? { hold: gateHold(p), close: p.close / 1000 } : null, gk = g ? `${g.hold.toFixed(4)}|${g.close}` : '';
        const gateChanged = gk !== gateKey;
        gate = g;
        gateKey = gk;
        if (range) {
          size = p.size;
          if (gateChanged) { const r = range; range = null; node.sizeRange(r[0], r[1]); }
          return;
        }   // taille suivie par la courbe
        if (p.size !== size || gateChanged) {
          size = p.size;
          clearTimeout(timer);   // régénérer la réponse coûte cher : on attend la fin du geste
          // (tout de suite la première fois, et dans un rendu hors ligne : il commence sans attendre)
          if (!conv.buffer || ctx instanceof OfflineAudioContext) conv.buffer = ir(size);
          else timer = setTimeout(() => { conv.buffer = ir(size); }, 150);
        }
      } };
      return node;
    }
  }
  input.connect(output);
  return { input, output, update() {} };
}

class Strip {
  constructor(mixer, id) {
    const { ctx, engine } = mixer;
    this.ctx = ctx;
    this.input = ctx.createGain();
    this.pan = ctx.createStereoPanner();
    this.fader = ctx.createGain();
    this.mute = ctx.createGain();
    this.dSend = ctx.createGain();
    this.rSend = ctx.createGain();
    this.meter = ctx.createAnalyser();
    this.meter.fftSize = 256;
    this.data = new Float32Array(this.meter.fftSize);
    this.fx = [];
    this.out = ctx.createGain();   // sortie de la voie : reliée par la page de câblage (master par défaut, voir js/patch.js)
    this.pan.connect(this.fader).connect(this.mute).connect(this.out);
    this.mute.connect(this.dSend).connect(engine.delayIn);
    this.mute.connect(this.rSend).connect(engine.reverbIn);
    this.mute.connect(this.meter);
    this.input.connect(this.pan);
  }

  // Reconstruit la chaîne d'effets : entrée -> fx... -> panoramique.
  rebuild(list) {
    this.input.disconnect();
    for (const f of this.fx) f.output.disconnect();
    this.fx = list.map(fx => { const node = buildInsert(this.ctx, fx); node.update(fx.p); return node; });
    let prev = this.input;
    for (const f of this.fx) { prev.connect(f.input); prev = f.output; }
    prev.connect(this.pan);
  }

  apply(ch, muted) {
    const now = this.ctx.currentTime;
    this.fader.gain.setTargetAtTime(faderGain(ch.vol), now, 0.015);
    this.pan.pan.setTargetAtTime(ch.pan * 2 - 1, now, 0.015);
    this.mute.gain.setTargetAtTime(muted ? 0 : 1, now, 0.008);
    this.dSend.gain.setTargetAtTime(ch.delay, now, 0.015);
    this.rSend.gain.setTargetAtTime(ch.reverb, now, 0.015);
  }

  level() {
    this.meter.getFloatTimeDomainData(this.data);
    let peak = 0;
    for (const v of this.data) peak = Math.max(peak, Math.abs(v));
    return peak;
  }
}

export class Mixer {
  constructor(engine, getState) {
    this.engine = engine;
    this.ctx = engine.ctx;
    this.getState = getState;
    this.strips = Object.fromEntries(CHANNELS.map(id => [id, new Strip(this, id)]));
    this.reload();
  }

  get st() { return this.getState(); }
  input(id) { return this.strips[id].input; }
  level(id) { return this.strips[id].level(); }

  // Volumes, panoramiques, envois, muet / solo (le solo d'une voie coupe les autres).
  update() {
    const chans = this.st.channels;
    const solo = CHANNELS.some(id => chans[id].solo);
    for (const id of CHANNELS) this.strips[id].apply(chans[id], chans[id].mute || (solo && !chans[id].solo));
    this.engine.setSendDuck?.(this.st.sendDuck);
  }

  rebuild(id) { this.strips[id].rebuild(this.st.channels[id].fx); }
  updateFx(id, k) { this.strips[id].fx[k]?.update(this.st.channels[id].fx[k].p); }

  // Après un chargement d'état complet (démarrage, import de session).
  reload() {
    for (const id of CHANNELS) this.rebuild(id);
    this.update();
  }
}
