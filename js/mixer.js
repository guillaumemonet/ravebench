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
// Transitoires, peigne et décaleur du shimmer (js/fx-worklet.js) : chargé une fois par contexte, au démarrage du moteur.
const FX_WORKLET = 'js/fx-worklet.js?v=4';
const fxModules = new WeakMap(), fxReady = new WeakSet();
export function loadFxWorklet(ctx) {
  if (!fxModules.has(ctx)) fxModules.set(ctx, ctx.audioWorklet.addModule(FX_WORKLET).then(() => { fxReady.add(ctx); }));
  return fxModules.get(ctx);
}
// Nœud du fil audio de js/fx-worklet.js, créé dès que le module est là ; `then(node)` une fois créé.
function fxNode(ctx, name, then) {
  const make = () => then(new AudioWorkletNode(ctx, name, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2] }));
  if (fxReady.has(ctx)) make();
  else loadFxWorklet(ctx).then(make, err => console.warn('Effet indisponible', name, err));
}
// Réglages de fréquence (curseurs et automation sur une échelle logarithmique).
export const FX_LOG = { peq: new Set(['hpf', 'lpf', 'f1', 'f2', 'f3', 'f4']), duck: new Set(['lo', 'hi']), mdist: new Set(['lo', 'hi']),
  trans: new Set(['lo', 'hi']), comb: new Set(['freq']), reverb: new Set(['shTone']), notch: new Set(['freq']), echo: new Set(['lo', 'hi']) };
// Plage de l'automation d'un réglage quand elle diffère de celle du curseur (courbes des anciens projets inchangées :
// la taille de la réverbe va jusqu'à 10 s, ses courbes restent sur 0,3 - 6 s).
const AUTO_RANGE = { reverb: { size: [0.3, 6] } };
export const SHIMMER_INTERVALS = [12, 7, -12];
// Lieux de la réverbe (0 : la salle d'origine ; ROOMS.length : réponse impulsionnelle chargée, p.ir). Pour chacun : taille
// relative, pré-délai (s), premières réflexions [ms, niveau], montée (s), coupe-haut au début et à la fin de la queue (Hz),
// coupe-bas (Hz).
export const ROOMS = ['hall', 'dolmen', 'cave', 'nave', 'plate'];
const ROOM_SHAPES = {
  dolmen: { scale: 0.4, pre: 0.002, taps: [[3.1, 0.9], [5.3, 0.75], [7.9, 0.7], [11.2, 0.55], [14.6, 0.5], [19.3, 0.4], [24.8, 0.35]], rise: 0.004, lp: [7000, 2500], hp: 80, tail: 0.35 },
  cave: { scale: 1.3, pre: 0.015, taps: [[23, 0.6], [41, 0.5], [67, 0.45], [97, 0.4], [131, 0.33], [173, 0.3], [226, 0.25]], rise: 0.06, lp: [2500, 500], hp: 40, tail: 0.6, smear: 1 },
  nave: { scale: 1.6, pre: 0.035, taps: [[37, 0.3], [53, 0.25], [71, 0.2]], rise: 0.12, lp: [6000, 1500], hp: 50, tail: 1 },
  plate: { scale: 0.9, pre: 0, taps: [], rise: 0.005, lp: [12000, 6000], hp: 200, tail: 1 },
};
// Réponse d'un lieu (graine fixe : même réponse à chaque rendu) : pré-délai, réflexions nettes (un peu décalées d'un
// côté à l'autre), queue de bruit qui monte en `rise`, décroît de 60 dB sur sa longueur et s'assourdit (coupe-haut qui
// descend), coupe-bas.
function roomImpulse(ctx, seconds, room) {
  const R = ROOM_SHAPES[room], sr = ctx.sampleRate, sec = Math.max(0.05, seconds * R.scale);
  const pre = Math.round(R.pre * sr), len = pre + Math.max(1, Math.floor(sr * sec));
  const buf = ctx.createBuffer(2, len, sr);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c), r = rng(0x700 + ROOMS.indexOf(room) * 31 + len + c), n = len - pre;
    let y = 0, hy = 0, hx = 0, a = 0;
    const ha = Math.exp(-2 * Math.PI * R.hp / sr);
    for (let i = 0; i < n; i++) {
      if (i % 64 === 0) a = 1 - Math.exp(-2 * Math.PI * R.lp[0] * Math.pow(R.lp[1] / R.lp[0], i / n) / sr);
      const env = Math.min(1, i / (R.rise * sr + 1)) * Math.exp(-6.9 * i / n) * R.tail;
      y += a * ((r() * 2 - 1) * env - y);
      hy = ha * (hy + y - hx); hx = y;   // coupe-bas
      d[pre + i] = hy;
    }
    for (const [ms, g] of R.taps) {
      const at = pre + Math.round(ms * (1 + 0.07 * c) / 1000 * sr);
      if (R.smear) {   // écho de paroi lointaine : un souffle bref et sourd
        let z = 0;
        const la = 1 - Math.exp(-2 * Math.PI * R.lp[0] / sr);
        for (let k = 0; k < 96 && at + k < len; k++) { z += la * ((r() * 2 - 1) - z); d[at + k] += z * g * 1.5 * Math.exp(-k / 24); }
      } else if (at < len) d[at] += g * (c ? -1 : 1) * 2;
    }
  }
  return buf;
}
// Réponse coupée net (gate) appliquée à une réponse quelconque : gardée `hold` s, puis fermée en `close` s.
function gateBuffer(ctx, src, { hold, close }) {
  const sr = ctx.sampleRate, nh = Math.round(hold * sr), nc = Math.max(1, Math.round(close * sr)), len = Math.min(src.length, nh + nc);
  const buf = ctx.createBuffer(src.numberOfChannels, Math.max(1, len), sr);
  for (let c = 0; c < src.numberOfChannels; c++) {
    const s = src.getChannelData(c), d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = s[i] * (i < nh ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * (i - nh) / nc));
  }
  return buf;
}
// Réponse chargée (WAV de l'utilisateur) : fournie par l'application d'après son identifiant ; ramenée à la fréquence
// d'échantillonnage du contexte (le convolueur l'exige), en stéréo, gardée en cache.
let insertIr = () => null, insertIrLoad = () => null;
export const setInsertIr = (get, load) => { insertIr = get; insertIrLoad = load; };
const irCache = new Map();
function loadedIr(ctx, id) {
  const src = id ? insertIr(id) : null;
  if (!src) return null;
  const key = `${id}|${ctx.sampleRate}`;
  if (irCache.get(key)?.src === src) return irCache.get(key).buf;
  const k = src.sampleRate / ctx.sampleRate, len = Math.max(1, Math.min(Math.floor(src.length / k), ctx.sampleRate * 20));
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const s = src.getChannelData(Math.min(c, src.numberOfChannels - 1)), d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) { const u = i * k, j = Math.floor(u), f = u - j; d[i] = (s[j] ?? 0) * (1 - f) + (s[j + 1] ?? 0) * f; }
  }
  irCache.set(key, { src, buf });
  return buf;
}
// Périodes des LFO du notch et des formants, en mesures (0 : pas de LFO).
export const LFO_BARS = [0, 0.25, 0.5, 1, 2, 4, 8, 16, 32];
// Taille de la bouche du filtre à formants : homme, femme, géant (fréquences multipliées).
export const MOUTHS = [1, 1.18, 0.72];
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
  // mix : distorsion parallèle (le son sec reste, le saturé s'ajoute) ; asym : courbe décentrée (harmoniques paires), la
  // composante continue retirée après. 100 % et 0 par défaut : anciens projets inchangés, rien de plus n'est branché.
  dist: { drive: [0, 1, 0.01, 0.5], shape: [0, SHAPES.length - 1, 1, 2], mix: [0, 1, 0.01, 1], asym: [-1, 1, 0.01, 0] },
  // Distorsion à 3 bandes : deux fréquences de coupure (filtres de Linkwitz-Riley, la somme reste plate), et pour chaque
  // bande une forme, une quantité et un niveau. Les trois quantités à zéro et les niveaux à 0 dB : le son passe tel quel.
  mdist: { lo: [60, 1000, 10, 200], hi: [1000, 10000, 100, 2500], s1: [0, SHAPES.length - 1, 1, 2], a1: [0, 1, 0.01, 0.4], l1: [-12, 12, 0.5, 0],
    s2: [0, SHAPES.length - 1, 1, 0], a2: [0, 1, 0.01, 0.2], l2: [-12, 12, 0.5, 0], s3: [0, SHAPES.length - 1, 1, 3], a3: [0, 1, 0.01, 0.3], l3: [-12, 12, 0.5, 0],
    mix: [0, 1, 0.01, 1], asym: [-1, 1, 0.01, 0] },
  filter: { mode: [0, 1, 1, 0], cutoff: [0, 1, 0.005, 1], reso: [0, 1, 0.01, 0.2] },
  comp: { threshold: [-60, 0, 1, -24], ratio: [1, 20, 0.5, 4], makeup: [0, 24, 0.5, 6] },
  // gate : réverbe coupée net (« gated ») : chaque son garde sa réverbe `hold` ms (ou une fraction de temps, `sync`), puis
  // elle se ferme en `close` ms. Éteinte par défaut (anciens projets : même son).
  // shimmer : la queue remonte d'un intervalle (shInt : octave, quinte, octave en dessous) à chaque tour de la boucle,
  // coupée au-dessus de shTone. À zéro par défaut (anciens projets : même son).
  reverb: { size: [0.3, 10, 0.1, 2], mix: [0, 1, 0.01, 0.3], gate: [0, 1, 1, 0], sync: [0, 5, 1, 0], hold: [50, 800, 10, 250], close: [5, 200, 5, 40],
    shimmer: [0, 1, 0.01, 0], shInt: [0, 2, 1, 0], shTone: [1000, 16000, 100, 6000], room: [0, ROOMS.length, 1, 0] },
  // Transitoires : attaque et corps (dB), durée de l'attaque, et une bande facultative (De - À). Attaque et corps à zéro :
  // rien n'est branché.
  trans: { attack: [-12, 12, 0.5, 0], body: [-12, 12, 0.5, 0], time: [1, 50, 1, 10], band: [0, 1, 1, 0], lo: [20, 20000, 1, 40], hi: [20, 20000, 1, 8000] },
  // Peigne : hauteur (Hz, ou la note jouée avec « suit la note »), réinjection, amortissement des aigus, mix (0 : son intact).
  comb: { freq: [30, 2000, 1, 110], fb: [-0.95, 0.95, 0.01, 0.7], damp: [0, 1, 0.01, 0.3], mix: [0, 1, 0.01, 0.5], follow: [0, 1, 1, 0] },
  eq: { low: [-12, 12, 0.5, 0], mid: [-12, 12, 0.5, 0], high: [-12, 12, 0.5, 0] },
  // Notch : fréquence, largeur (octaves), profondeur (jusqu'à -60 dB), LFO (période en mesures, amplitude en octaves).
  notch: { freq: [20, 20000, 1, 1000], width: [0.1, 4, 0.05, 1], depth: [-60, 0, 1, -30], rate: [0, LFO_BARS.length - 1, 1, 0], lfo: [0, 6, 0.1, 2] },
  // Formants : voyelle (0 A, 1 E, 2 I, 3 O, 4 U, entre les deux), résonance, bouche, LFO sur la voyelle, mix.
  formant: { pos: [0, 4, 0.01, 0], reso: [0, 1, 0.01, 0.5], mouth: [0, MOUTHS.length - 1, 1, 0], rate: [0, LFO_BARS.length - 1, 1, 0], lfo: [0, 4, 0.05, 1], mix: [0, 1, 0.01, 1] },
  // Écho court : délai propre à la piste en ms, réinjection, coupe-bas et coupe-haut de l'écho, mix, ping-pong.
  echo: { time: [10, 500, 1, 100], fb: [0, 0.95, 0.01, 0], lo: [20, 2000, 1, 100], hi: [1000, 20000, 10, 8000], mix: [0, 1, 0.01, 0.3], ping: [0, 1, 1, 0] },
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
  filter: ['cutoff', 'reso'], comp: ['threshold', 'ratio', 'makeup'], reverb: ['mix', 'size', 'shimmer'], eq: ['low', 'mid', 'high'],
  trans: ['attack', 'body'], comb: ['freq', 'fb', 'mix'], notch: ['freq', 'width', 'depth'], formant: ['pos', 'reso', 'mix'], echo: ['time', 'fb', 'mix'],
  peq: ['hpf', 'lpf', ...[1, 2, 3, 4].flatMap(b => [`f${b}`, `g${b}`, `q${b}`])], duck: ['depth', 'attack', 'release', 'lo', 'hi'],
  amp: ['bass', 'mid', 'treble', 'presence', 'level'], stereo: ['width'], mdist: ['l1', 'l2', 'l3', 'mix'], dist: ['mix'],
};
// Position 0..1 d'une courbe <-> valeur du réglage (échelle logarithmique pour les fréquences).
export function insAutoValue(type, key, v) {
  const [min, max] = AUTO_RANGE[type]?.[key] ?? FX_TYPES[type][key];
  return FX_LOG[type]?.has(key) ? min * Math.pow(max / min, v) : min + (max - min) * v;
}
export function insAutoPos(type, key, x) {
  const [min, max] = AUTO_RANGE[type]?.[key] ?? FX_TYPES[type][key];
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
  // Réverbe : réponse chargée (son de l'utilisateur) et son nom.
  if (fx.type === 'reverb' && typeof fx.p?.ir === 'string' && /^(user|lib):/.test(fx.p.ir)) { p.ir = fx.p.ir; p.irName = String(fx.p.irName ?? '').slice(0, 40); }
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
  if ((type === 'notch' || type === 'formant') && key === 'rate') return v ? t('fx.lfoBars', { n: LFO_BARS[v] < 1 ? `1/${1 / LFO_BARS[v]}` : LFO_BARS[v] }) : t('fx.lfoOff');
  if (type === 'notch' && key === 'freq') return v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 1 : 2)} kHz` : `${Math.round(v)} Hz`;
  if (type === 'notch' && (key === 'width' || key === 'lfo')) return `${v.toFixed(key === 'lfo' ? 1 : 2)} oct`;
  if (type === 'notch' && key === 'depth') return `${v} dB`;
  if (type === 'formant' && key === 'pos') { const a = Math.floor(v + 1e-6), f = v - a; return f < 0.02 ? 'AEIOU'[a] : f > 0.98 ? 'AEIOU'[a + 1] : `${'AEIOU'[a]}›${'AEIOU'[a + 1]} ${Math.round(f * 100)} %`; }
  if (type === 'formant' && key === 'mouth') return t('fx.formant.mouths')[v];
  if (type === 'formant' && key === 'lfo') return `± ${(v / 2).toFixed(2)}`;
  if ((type === 'formant' || type === 'echo') && key === 'mix') return `${Math.round(v * 100)} %`;
  if (type === 'echo' && key === 'time') return `${Math.round(v)} ms`;
  if (type === 'echo' && key === 'fb') return `${Math.round(v * 100)} %`;
  if (type === 'echo' && (key === 'lo' || key === 'hi')) return v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`;
  if ((type === 'dist' || type === 'mdist') && (key === 'mix' || key === 'asym')) return `${v > 0 && key === 'asym' ? '+' : ''}${Math.round(v * 100)} %`;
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
  if (type === 'reverb' && key === 'room') return v === ROOMS.length ? t('fx.reverb.roomIr') : t(`fx.reverb.room.${ROOMS[v]}`);
  if (type === 'reverb' && (key === 'hold' || key === 'close')) return `${Math.round(v)} ms`;
  if (type === 'reverb' && key === 'shTone') return `${(v / 1000).toFixed(1)} kHz`;
  if (type === 'trans') {
    if (key === 'attack' || key === 'body') return `${v > 0 ? '+' : ''}${v} dB`;
    if (key === 'time') return `${Math.round(v)} ms`;
    if (key === 'lo' || key === 'hi') return v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 1 : 2)} kHz` : `${Math.round(v)} Hz`;
  }
  if (type === 'comb') {
    if (key === 'freq') { const m = 69 + 12 * Math.log2(v / 440), r = Math.round(m); return `${Math.round(v)} Hz · ${NOTE_NAMES[((r % 12) + 12) % 12]}${Math.floor(r / 12) - 1}${Math.abs(m - r) > 0.25 ? '~' : ''}`; }
    if (key === 'fb') return `${v > 0 ? '+' : ''}${Math.round(v * 100)}%`;
  }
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

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

export function impulse(ctx, seconds, gate = null, room = 0, ir = null) {
  if (room) {   // lieu ou réponse chargée (sans fichier : la salle d'origine)
    const buf = room === ROOMS.length ? loadedIr(ctx, ir) : roomImpulse(ctx, seconds, ROOMS[room]);
    if (buf) return gate ? gateBuffer(ctx, buf, gate) : buf;
  }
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
// Horloge des LFO des voies du mixeur hors timeline : instant du temps 0 (contexte audio). La timeline recale ses pistes
// et ses bus elle-même (node.sync) : même phase en direct et à l'export.
let insertOrigin = () => 0;
export const setInsertOrigin = fn => { insertOrigin = fn; };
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

// Courbe de saturation décentrée : le signal est décalé de `asym` / 2 avant la courbe, puis la sortie au repos est
// retirée (un silence reste un silence) ; les crêtes d'un côté saturent plus tôt que de l'autre (harmoniques paires).
// Nombre impair de points : l'entrée nulle tombe pile sur un point. asym = 0 : la courbe d'origine.
const asymCurves = new Map();
export function asymCurve(amount, shape, asym) {
  const c = distCurve(amount, shape);
  const q = Math.round(asym * 50) / 50;
  if (!q) return c;
  const key = `${shape}:${Math.round(amount * 50)}:${q}`;
  if (!asymCurves.has(key)) {
    const at = x => { const u = (Math.max(-1, Math.min(1, x)) + 1) / 2 * (c.length - 1), i = Math.min(c.length - 2, Math.floor(u)); return c[i] + (c[i + 1] - c[i]) * (u - i); };
    const b = q / 2, rest = at(b), n = 2049;
    const out = Float32Array.from({ length: n }, (_, i) => at((i / (n - 1)) * 2 - 1 + b) - rest);
    const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6);
    asymCurves.set(key, out.map(v => v / peak));
  }
  return asymCurves.get(key);
}
// Voie sèche d'une distorsion parallèle : le même suréchantillonnage que la courbe (une courbe identité), pour que le sec
// et le saturé restent calés à l'échantillon près ; le sec est baissé de 18 dB avant la courbe (elle s'arrête à ±1) et
// remonté après. `pre` : filtres à mettre devant (passe-tout de la multibande). Sortie : gain (1 − mix) × 8.
const IDENTITY = new Float32Array([-1, 0, 1]);
function dryPath(ctx, output, pre = []) {
  const down = ctx.createGain(), sh = ctx.createWaveShaper(), up = ctx.createGain();
  down.gain.value = 0.125; sh.curve = IDENTITY; sh.oversample = '2x'; up.gain.value = 0;
  [...pre, down, sh, up].reduce((a, b) => a.connect(b));
  up.connect(output);
  return { head: pre[0] ?? down, up };
}
// Niveau d'une bande de la multibande après sa courbe : la saturation compensée ; en parallèle sans saturation, × 8
// (la bande passe par la courbe identité baissée de 18 dB).
const bandTrim = (p, k) => { const a = p?.[`a${k}`] ?? 0; return a <= 0.005 && p?.mix < 1 ? 8 : 1 - a * 0.35; };
// Coupe-continu (passe-haut à 8 Hz) après une courbe décentrée.
const dcBlock = ctx => { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 8; f.Q.value = Math.SQRT1_2; return f; };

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
      const trim = ctx.createGain(), wet = ctx.createGain();
      input.connect(shaper).connect(tame).connect(trim).connect(wet).connect(output);
      // Mix < 100 % (ou automatisé) : la voie sèche est branchée ; asymétrie : le coupe-continu entre le saturé et la sortie.
      let dry = null, dc = null, force = false, last = null;
      const wire = () => {
        const par = force || last.mix < 1, asym = !!last.asym;
        if (par && !dry) { dry = dryPath(ctx, output); input.connect(dry.head); }
        if (asym !== !!dc) {
          wet.disconnect();
          if (asym) { dc = dcBlock(ctx); wet.connect(dc).connect(output); } else { dc.disconnect(); dc = null; wet.connect(output); }
        }
      };
      return { input, output, auto(k) {
        if (k !== 'mix') return null;
        force = true;
        if (last) wire();
        return [[wet.gain, v => v], [dry.up.gain, v => (1 - v) * 8]];
      }, update(p) {
        const first = !last;
        last = p;
        wire();
        const T = now();
        shaper.curve = asymCurve(p.drive, SHAPES[p.shape], p.asym ?? 0);
        tame.frequency.setTargetAtTime(16000 - p.drive * 8000, T, 0.02);
        trim.gain.setTargetAtTime(1 - p.drive * 0.35, T, 0.02);
        const mix = p.mix ?? 1, g = (a, v) => (first ? (a.value = v) : a.setTargetAtTime(v, T, 0.02));   // 1er réglage : tout de suite
        g(wet.gain, mix);
        if (dry) g(dry.up.gain, (1 - mix) * 8);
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
      const wet = ctx.createGain();
      wet.connect(output);
      const band = () => { const pre = ctx.createGain(), sh = ctx.createWaveShaper(); sh.oversample = '2x'; const g = ctx.createGain(); pre.connect(sh).connect(g).connect(wet); return { pre, sh, g }; };
      const B = [band(), band(), band()];
      lp1[0].connect(lp1[1]).connect(ap).connect(B[0].pre);
      hp1[0].connect(hp1[1]);
      hp1[1].connect(lp2[0]); lp2[0].connect(lp2[1]).connect(B[1].pre);
      hp1[1].connect(hp2[0]); hp2[0].connect(hp2[1]).connect(B[2].pre);
      // Mix < 100 % : voie sèche qui passe par les mêmes passe-tout que la somme des trois bandes (Linkwitz-Riley : grave +
      // médium + aigu = passe-tout à `lo` puis à `hi`) et le même suréchantillonnage : sec et saturé restent en phase.
      let wired = null, last = null, force = false, forceMix = false, dry = null, dc = null, apD = null;
      const wire = () => {
        const par = forceMix || last.mix < 1;
        const on = force || par || [1, 2, 3].some(k => last[`a${k}`] > 0.005 || last[`l${k}`] !== 0);
        const asym = on && !!last.asym && [1, 2, 3].some(k => last[`a${k}`] > 0.005);
        if (asym !== !!dc) {
          wet.disconnect();
          if (asym) { dc = dcBlock(ctx); wet.connect(dc).connect(output); } else { dc.disconnect(); dc = null; wet.connect(output); }
        }
        if (on === wired) return;
        wired = on;
        input.disconnect();
        if (on) {
          input.connect(lp1[0]); input.connect(hp1[0]);
          if (par) { if (!dry) { apD = [bq('allpass'), bq('allpass')]; apD[0].frequency.value = last.lo; apD[1].frequency.value = last.hi; dry = dryPath(ctx, output, apD); } input.connect(dry.head); }
        } else input.connect(output);
      };
      return { input, output, auto(k) {
        if (k === 'mix') {
          forceMix = true; wired = null;   // rebranché avec la voie sèche
          if (last) wire(); else return null;
          return [[wet.gain, v => v], [dry.up.gain, v => (1 - v) * 8]];
        }
        if (!/^l[123]$/.test(k)) return null;
        force = true;   // niveau automatisé : les bandes restent branchées
        if (last) wire();
        return [[B[+k[1] - 1].g.gain, v => dbGain(v) * bandTrim(last, +k[1])]];
      }, update(p) {
        if (last && (last.mix < 1) !== (p.mix < 1)) wired = null;   // passage en parallèle : rebranché avec la voie sèche
        const first = !last;
        last = p;
        const T = now(), set = (a, v) => a.setTargetAtTime(v, T, 0.02);
        for (const f of lp1) set(f.frequency, p.lo);
        for (const f of hp1) set(f.frequency, p.lo);
        for (const f of [...lp2, ...hp2, ap]) set(f.frequency, p.hi);
        B.forEach((b, k) => {
          const a = p[`a${k + 1}`], flat = a <= 0.005 && p.mix < 1;
          // En parallèle, une bande sans saturation passe par une courbe identité (même suréchantillonnage, donc même
          // retard que la voie sèche), baissée de 18 dB avant et remontée après.
          b.sh.curve = a > 0.005 ? asymCurve(a, SHAPES[p[`s${k + 1}`]], p.asym ?? 0) : flat ? IDENTITY : null;
          b.pre.gain.value = flat ? 0.125 : 1;
          set(b.g.gain, dbGain(p[`l${k + 1}`]) * bandTrim(p, k + 1));
        });
        wire();
        const mix = p.mix ?? 1, g = (a, v) => (first ? (a.value = v) : set(a, v));   // 1er réglage : tout de suite
        g(wet.gain, mix);
        if (dry) { g(apD[0].frequency, p.lo); g(apD[1].frequency, p.hi); g(dry.up.gain, (1 - mix) * 8); }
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
    case 'trans': case 'comb': case 'notch': case 'formant': {
      // Dans le fil audio (js/fx-worklet.js). Sans rien à faire (transitoires à 0 dB, mix du peigne ou des formants à zéro,
      // notch à 0 dB), rien n'est branché entre l'entrée et la sortie : le son passe tel quel et ne coûte rien. Un réglage
      // automatisé garde l'effet branché.
      const KEYS = { trans: ['attack', 'body', 'time', 'band', 'lo', 'hi'], comb: ['freq', 'fb', 'damp', 'mix'], notch: ['freq', 'width', 'depth', 'rate', 'lfo'],
        formant: ['pos', 'reso', 'mouth', 'rate', 'lfo', 'mix'] }[fx.type];
      const real = (k, v) => (k === 'rate' ? LFO_BARS[v] : k === 'mouth' ? MOUTHS[v] : v);
      const param = k => work.parameters.get(k === 'mouth' ? 'size' : k);
      let work = null, wired = false, last = null, force = false, first = true, clock = null;
      const active = () => force || (!last ? false : fx.type === 'trans' ? last.attack !== 0 || last.body !== 0 : fx.type === 'notch' ? last.depth < 0 : last.mix > 0.001);
      // LFO : instant du temps 0 et durée d'un temps (la timeline, sinon l'horloge des voies du mixeur).
      const setClock = () => {
        if (!work || !KEYS.includes('rate')) return;
        const c = clock ?? { origin: insertOrigin(), spb: 60 / insertBpm() };
        param('origin').setValueAtTime(c.origin, c.at ?? 0); param('spb').setValueAtTime(c.spb, c.at ?? 0);
      };
      const wire = () => {
        const want = !!work && !!active();
        if (want === wired) return;
        wired = want;
        input.disconnect();
        work?.disconnect();
        if (want) input.connect(work).connect(output); else input.connect(output);
      };
      const apply = p => {
        if (!work) return;
        for (const k of KEYS) {
          if (k === 'freq' && p.follow) continue;   // hauteur donnée par les notes jouées
          const a = param(k), v = real(k, p[k]);
          if (first || ctx.currentTime === 0 || k === 'rate' || k === 'mouth') a.value = v; else a.setTargetAtTime(v, now(), 0.02);
        }
        if (first || !clock) setClock();   // voies du mixeur : l'horloge suit le tempo
        first = false;
      };
      input.connect(output);
      fxNode(ctx, `gk-${fx.type}`, n => { work = n; if (last) apply(last); wire(); });
      return { input, output,
        auto(k) { force = true; if (last) wire(); return work ? [[param(k), v => v]] : null; },
        // LFO recalé par la timeline : instant `origin` du temps 0, `spb` s par temps, à partir de l'instant `at`.
        sync: KEYS.includes('rate') ? (origin, spb, at) => { clock = { origin, spb, at }; setClock(); } : undefined,
        // Peigne qui suit la note : la hauteur de chaque note jouée par la piste (blocs de notes), à son départ.
        note: fx.type === 'comb' ? (midi, when) => { if (work && last?.follow) work.parameters.get('freq').setValueAtTime(Math.min(2000, Math.max(30, 440 * 2 ** ((midi - 69) / 12))), when); } : undefined,
        update(p) { last = p; apply(p); wire(); } };
    }
    case 'echo': {
      // Écho court : délai en ms propre à la piste (le delay du mixeur est un départ commun calé sur le tempo). Son sec
      // × (1 − mix) + écho × mix ; l'écho passe par un coupe-bas et un coupe-haut, réinjecté dans le délai. Ping-pong : un
      // délai par côté, l'écho passe de gauche à droite. Mix à zéro : rien n'est branché.
      const dry = ctx.createGain(), wet = ctx.createGain(), mono = ctx.createGain();
      mono.channelCount = 1; mono.channelCountMode = 'explicit'; mono.channelInterpretation = 'speakers';
      const dl = ctx.createDelay(1), dr = ctx.createDelay(1), hp = ctx.createBiquadFilter(), lp = ctx.createBiquadFilter(), fb = ctx.createGain(), fbR = ctx.createGain();
      hp.type = 'highpass'; lp.type = 'lowpass'; hp.Q.value = lp.Q.value = Math.SQRT1_2;
      const merge = ctx.createChannelMerger(2), hpR = ctx.createBiquadFilter(), lpR = ctx.createBiquadFilter();
      hpR.type = 'highpass'; lpR.type = 'lowpass'; hpR.Q.value = lpR.Q.value = Math.SQRT1_2;
      dry.connect(output); wet.connect(output);
      let wired = null, ping = null, last = null, force = false;
      const wire = () => {
        const on = force || last.mix > 0.001, pp = !!last.ping;
        if (on === wired && (!on || pp === ping)) return;
        wired = on; ping = pp;
        input.disconnect();
        for (const n of [mono, dl, dr, hp, lp, fb, fbR, hpR, lpR, merge]) n.disconnect();
        if (!on) { input.connect(output); return; }
        input.connect(dry);
        if (pp) {
          // gauche -> droite -> gauche… : le son (en mono) entre à gauche, chaque répétition change de côté.
          input.connect(mono).connect(dl).connect(hp).connect(lp);
          lp.connect(merge, 0, 0); lp.connect(dr);
          dr.connect(hpR).connect(lpR); lpR.connect(merge, 0, 1); lpR.connect(fb).connect(dl);
          merge.connect(wet);
        } else {
          input.connect(dl).connect(hp).connect(lp).connect(wet);
          lp.connect(fb).connect(dl);
        }
      };
      return { input, output, auto(k) {
        force = true;
        if (last) wire();
        if (k === 'time') return [[dl.delayTime, v => v / 1000], [dr.delayTime, v => v / 1000]];
        if (k === 'fb') return [[fb.gain, v => v]];
        if (k === 'mix') return [[wet.gain, v => v], [dry.gain, v => 1 - v]];
        return null;
      }, update(p) {
        const first = !last;
        last = p;
        wire();
        const T = now(), g = (a, v) => (first || ctx.currentTime === 0 ? (a.value = v) : a.setTargetAtTime(v, T, 0.02));
        for (const d of [dl, dr]) g(d.delayTime, p.time / 1000);
        g(fb.gain, p.fb);
        for (const f of [hp, hpR]) g(f.frequency, p.lo);
        for (const f of [lp, lpR]) g(f.frequency, p.hi);
        g(wet.gain, p.mix); g(dry.gain, 1 - p.mix);
      } };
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
      // Shimmer : boucle réponse -> décaleur de hauteur -> coupe-haut -> coupe-bas -> réinjection -> retour dans la réponse.
      // Chaque tour monte (ou descend) d'un intervalle ; le coupe-haut éteint la queue. Créée au premier réglage non nul.
      let sh = null;
      const shimmer = p => {
        if (!sh && !(p.shimmer > 0)) return;   // (réglages d'un ancien projet sans shimmer : rien)
        if (!sh) {
          sh = { lp: ctx.createBiquadFilter(), hp: ctx.createBiquadFilter(), g: ctx.createGain(), d: ctx.createDelay(0.1), work: null };
          sh.lp.type = 'lowpass'; sh.hp.type = 'highpass'; sh.hp.frequency.value = 120; sh.d.delayTime.value = 0.03; sh.g.gain.value = 0;
          sh.lp.connect(sh.hp).connect(sh.g).connect(sh.d).connect(conv);
          fxNode(ctx, 'gk-shift', n => { sh.work = n; n.parameters.get('semis').value = SHIMMER_INTERVALS[sh.int ?? 0]; conv.connect(n).connect(sh.lp); });
        }
        sh.int = p.shInt ?? 0;
        sh.work?.parameters.get('semis').setValueAtTime(SHIMMER_INTERVALS[sh.int] ?? 12, now());
        const T = now(), set = (a, v) => (ctx.currentTime === 0 ? (a.value = v) : a.setTargetAtTime(v, T, 0.02));
        set(sh.lp.frequency, p.shTone ?? 6000);
        set(sh.g.gain, (p.shimmer || 0) * 0.6);
      };
      let room = 0, irId = null;
      const ir = s => impulse(ctx, s, gate, room, irId);
      // Taille automatisée : deux réponses (la plus courte et la plus longue de la courbe), fondu à puissance constante.
      const x = s => (range && range[1] > range[0] ? Math.min(1, Math.max(0, (s - range[0]) / (range[1] - range[0]))) : 0);
      const node = { input, output, auto(k) {
        if (k === 'mix') return [[dry.gain, m => 1 - m * 0.6], [wet.gain, m => m]];
        if (k === 'size' && range) return [[ga.gain, s => Math.cos(x(s) * Math.PI / 2)], [gb.gain, s => Math.sin(x(s) * Math.PI / 2)]];
        if (k === 'shimmer') { shimmer({ shInt: 0, shTone: 6000, ...node.lastP, shimmer: Math.max(0.001, node.lastP?.shimmer ?? 0) }); return [[sh.g.gain, v => v * 0.6]]; }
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
        node.lastP = p;
        shimmer(p);
        dry.gain.setTargetAtTime(1 - p.mix * 0.6, now(), 0.02);
        wet.gain.setTargetAtTime(p.mix, now(), 0.02);
        // Réponse coupée net (gate) : refaite quand sa durée change (réglage, tempo d'une fraction de temps).
        const g = p.gate ? { hold: gateHold(p), close: p.close / 1000 } : null, gk = g ? `${g.hold.toFixed(4)}|${g.close}` : '';
        const roomKey = `${p.room ?? 0}|${p.room === ROOMS.length ? p.ir ?? '' : ''}`;
        const gateChanged = gk !== gateKey || roomKey !== `${room}|${room === ROOMS.length ? irId ?? '' : ''}`;   // (ou le lieu)
        room = p.room ?? 0; irId = typeof p.ir === 'string' ? p.ir : null;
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
          // Réponse chargée pas encore lue (ouverture du projet) : la salle en attendant, la réponse dès qu'elle est là.
          if (room === ROOMS.length && irId && !loadedIr(ctx, irId)) {
            const want = irId;
            Promise.resolve(insertIrLoad(want)).then(() => { if (irId === want && room === ROOMS.length && !range) conv.buffer = ir(size); });
          }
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
