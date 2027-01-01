// Moteur audio : synthé polyphonique (clavier), sampler (pads), delay et reverb en départs,
// effets de performance (roll, filtres, tape-stop, pump) et égaliseur général.
import { PAGES, WAVES, MODES, toValue } from './params.js';
import { kWeighting } from './lufs.js';
import { CLIP_PARAMS, OTT_PARAMS, STEREO_PARAMS, buildClipper, buildOtt, buildStereo, loadOttWorklet } from './dynamics.js';
import { rng } from './rng.js';
import { stringBuffer, STRING_KINDS, VARIANTS } from './guitar.js';
import { buildAmp } from './amp.js';
import { loadDuckWorklet, loadFxWorklet } from './mixer.js';
import { loadGlitchWorklet } from './trackfx.js';

const MASTER_WORKLET = 'js/master-worklet.js?v=2';
const SEND_DUCK = { depth: 10, attack: 20, release: 400 };   // retours qui s'effacent : -10 dB, remontée en 0,4 s

const PAD_DEFS = Object.fromEntries(PAGES.pad.params.map(d => [d.id, d]));
const midiToFreq = n => 440 * Math.pow(2, (n - 69) / 12);

// Caractère d'une voix de synthé (réglé par les presets, non exposé aux potentiomètres).
export const DEFAULT_VOICE = {
  unison: 2,          // oscillateurs empilés, écartés par le potentiomètre « Désaccord »
  sub: 0,             // niveau du sous-oscillateur (octave en dessous)
  bend: 0,            // demi-tons de départ, qui glissent vers la note (hoover, kick)
  bendTime: 0.06,
  vib: 0,             // vibrato en demi-tons
  vibRate: 5.5,
  vibDelay: 0.25,
  filterType: 'lowpass',
  lfoRate: 0,         // LFO sur la coupure (screech)
  lfoDepth: 0,
  decay: 0.25,
  sustain: 0.75,
  mono: false,        // monophonique avec glissé entre notes liées (acid)
  glide: 0,
  octave: 0,          // transposition en demi-tons
  layers: null,       // couches d'oscillateurs (voir js/presets.js) ; null = scies en unisson
  fenv: 0.4,          // enveloppe du filtre
  vibRange: 0.5,      // vibrato maximal (demi-tons) quand le potentiomètre est au bout
  velSens: 1,         // effet de la vélocité sur le niveau et la brillance (0 : cornemuse, toujours à fond)
  breath: 0,          // souffle (bruit) sous le son, avec une bouffée à l'attaque
  jitter: 0,          // instabilité rapide de la hauteur (centièmes), le grain d'une anche
  drift: 0,           // dérive lente et propre à chaque oscillateur (centièmes) : des sonneurs jamais tout à fait justes
  stagger: 0,         // départ décalé de chaque oscillateur (secondes) : plusieurs sonneurs qui n'attaquent pas ensemble
  shimmer: 0,         // fluctuation lente du niveau (fraction) et du timbre : la pression du sac ou du souffle n'est jamais constante
  tongue: 0,          // coup de langue (secondes) : une note programmée s'arrête ce temps avant sa fin (notes détachées de la bombarde)
  swell: 0,           // le filtre s'ouvre pendant la tenue (fraction de la coupure ajoutée en `swellTime` s) : crescendo des cuivres
  gain: 1,            // niveau du preset (multiplie celui de la voix : un preset très filtré, comme le chœur d'hommes, sonne aussi fort)
  swellTime: 1.5,
  model: null,        // 'string' : guitare (corde pincée, js/guitar.js) au lieu des oscillateurs
  string: 'rhythm',   // jeu de la corde : 'lead' | 'rhythm' | 'mute'
  amp: null,          // ampli de la guitare (réglages de js/amp.js) ; amp.per = 'voice' : un ampli par note (tierces propres),
                      // sinon un seul pour toutes les notes d'une sortie (un power chord sature ensemble)
  legato: false,      // notes liées d'un bloc : la suivante glisse depuis la précédente (glide)
  humanize: 0,        // décalage d'attaque au plus (secondes), tiré de la graine de la note (double prise)
  detuneHuman: 0,     // écart de justesse au plus (centièmes), tiré de la graine
};

// Réponse impulsionnelle tirée d'une graine fixe : deux rendus du même projet sont identiques.
function makeImpulse(ctx, seconds) {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  const r = rng(0x5eed + len);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (r() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  return buf;
}

// Hauteur des oscillateurs calculée une fois par bloc de 128 échantillons (2,9 ms) au lieu de chaque échantillon,
// quand le navigateur le permet (Chrome, Edge) : vibrato, dérive et glissés modulent la hauteur ; à chaque échantillon,
// chaque oscillateur recalculait sa fréquence (le plus gros coût des chœurs). Inaudible à ces vitesses de modulation.
function kRate(osc) {
  try { osc.frequency.automationRate = 'k-rate'; osc.detune.automationRate = 'k-rate'; } catch { /* non pris en charge */ }
}

// Vibrato fait par une ligne à retard modulée (même balancement de hauteur pour toutes les harmoniques, comme un
// effet Doppler), une seule par note, au lieu de moduler la hauteur de chacun de ses oscillateurs (jusqu'à 10) :
// un oscillateur dont la hauteur est modulée se calcule échantillon par échantillon dans Firefox. -> amplitude du
// retard (s) qui donne `cents` d'écart à la vitesse `rate` (Hz).
const vibAmp = (cents, rate) => (Math.pow(2, cents / 1200) - 1) / (2 * Math.PI * Math.max(0.1, rate));

function driveCurve(amount) {
  const k = amount * 60;
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = k ? ((1 + k) * x) / (1 + k * Math.abs(x)) : x;
  }
  return curve;
}

// Ensemble stéréo façon Solina : trois lignes à retard modulées lentement, à gauche, au centre, à droite, vers `out`.
// -> les lignes (à brancher sur la source)
function chorusLines(ctx, out) {
  return [[0.43, 5.9, -0.9], [0.61, 6.7, 0], [0.79, 6.2, 0.9]].map(([rate, fast, side]) => {
    const d = ctx.createDelay(0.05);
    d.delayTime.value = 0.012;
    for (const [f, depth] of [[rate, 0.004], [fast, 0.0003]]) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = depth;
      lfo.connect(g).connect(d.delayTime);
      lfo.start();
    }
    const pan = ctx.createStereoPanner();
    pan.pan.value = side;
    d.connect(pan).connect(out);
    return d;
  });
}

// Chaîne master : stéréo (graves en mono, largeur), compresseur, compression multibande façon OTT, écrêteur, limiteur
// (dans cet ordre, voir le constructeur). Valeurs par défaut du compresseur = l'ancien limiteur du moteur ; stéréo,
// multibande et écrêteur coupés par défaut
// (les anciens projets sonnent comme avant).
export const MASTER_PARAMS = {
  stereo: STEREO_PARAMS,
  comp: { threshold: [-40, 0, 0.5, -3], ratio: [1, 20, 0.5, 20], knee: [0, 40, 1, 30], attack: [0.5, 100, 0.5, 2], release: [20, 1000, 5, 100], makeup: [0, 12, 0.5, 0] },
  ott: OTT_PARAMS,
  clip: CLIP_PARAMS,
  limit: { gain: [0, 18, 0.5, 0], ceiling: [-6, 0, 0.1, -0.3], release: [10, 500, 5, 80] },
};
const MASTER_ON = { stereo: false, comp: true, ott: false, clip: false, limit: true };
export function defaultMasterState() {
  const pick = g => Object.fromEntries(Object.entries(MASTER_PARAMS[g]).map(([k, v]) => [k, v[3]]));
  return Object.fromEntries(Object.keys(MASTER_PARAMS).map(g => [g, { on: MASTER_ON[g], ...pick(g) }]));
}
export function mergeMasterState(saved) {
  const m = defaultMasterState();
  for (const g of Object.keys(MASTER_PARAMS)) {
    if (typeof saved?.[g]?.on === 'boolean') m[g].on = saved[g].on;
    for (const [k, [min, max]] of Object.entries(MASTER_PARAMS[g])) {
      const v = saved?.[g]?.[k];
      if (Number.isFinite(v)) m[g][k] = Math.min(max, Math.max(min, v));
    }
  }
  return m;
}

export class Engine {
  // ctx : contexte audio (par défaut celui de la carte son ; un OfflineAudioContext pour l'export rapide).
  constructor(ctx = new AudioContext({ latencyHint: 'interactive' })) {
    this.ctx = ctx;
    this.values = {};
    this.voiceCfg = { ...DEFAULT_VOICE };
    this.voices = new Map();      // note -> voix synthé ('mono' pour la voix monophonique)
    this.monoStack = [];          // notes tenues en mode mono (la dernière joue)
    this.sustained = new Set();   // notes relâchées mais tenues par la pédale
    this.sustain = false;
    this.padVoices = new Map();   // index pad -> voix sampler
    this.onPadState = () => {};
    // Départ des pads : 0 = libre, sinon calé sur une grille de `padQuant` temps (2 = deux temps, 4 = une mesure…).
    this.padQuant = 0;
    this.gridBusy = () => false;   // la timeline joue (branché par l'application) : la grille est la sienne
    this.bpm = 120;
    this.songBpm = 120;           // tempo du projet (this.bpm : tempo du moment, qui suit les points de tempo en lecture)
    // Carte de tempo de la timeline en lecture : { map (js/tempo-map.js), t0 (instant du temps 0) }. null : tempo fixe,
    // grille origin + n × 60 / bpm (tous les calculs d'avant, sans rien de plus).
    this.tempo = null;
    this.tempoHooks = [];         // (instant) -> appelé quand le tempo change (delays et LFO calés sur le tempo)
    this.origin = null;           // instant (ctx) du temps 1 de la mesure de référence
    this.seqs = new Set();        // séquenceurs en marche (TR-909, TB-303) : la grille des mesures est occupée
    this.rand = Math.random;      // tirages de la voix en cours de création (graine de la note quand elle en a une)
    this.onPadLayers = () => {};  // un pad en couches dont les couches ne sont pas encore décodées (branché par l'application)

    const gain = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const band = (type, freq, q = 1) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      return f;
    };

    this.master = gain();

    // Roll / beat-repeat : une ligne à retard qui enregistre en continu et boucle sur elle-même à l'engagement.
    this.stDry = gain(1);
    this.stIn = gain(1);
    this.stDelay = ctx.createDelay(4);
    this.stFb = gain(0);
    this.stWet = gain(0);
    this.perfIn = gain();
    this.master.connect(this.stDry).connect(this.perfIn);
    this.master.connect(this.stIn).connect(this.stDelay).connect(this.stWet).connect(this.perfIn);
    this.stDelay.connect(this.stFb).connect(this.stDelay);

    // Filtres de performance, puis égaliseur, gain, limiteur.
    this.perfLP = band('lowpass', 20000, 1.2);
    this.perfHP = band('highpass', 10, 1.2);
    this.eq = {
      eqLow: band('lowshelf', 100),
      eqLowMid: band('peaking', 350, 0.9),
      eqMid: band('peaking', 1200, 0.9),
      eqHiMid: band('peaking', 3500, 0.9),
      eqHigh: band('highshelf', 9000),
      eqLP: band('lowpass', 20000, 0.9),
      eqHP: band('highpass', 20, 0.9),
    };
    this.eqGain = gain();
    // Chaîne master : compresseur (réglé par défaut comme l'ancien limiteur : le son ne change pas), compression
    // multibande, écrêteur, puis limiteur à anticipation et compteur de sonie (js/master-worklet.js, branché par
    // initMaster ; en attendant : passage direct). Le multibande vient avant l'écrêteur : il remonte les détails et
    // tient les bandes avant que l'écrêteur rase les crêtes (des crêtes déjà rasées pomperaient dans ses détecteurs) ;
    // le limiteur, à la fin, ne rattrape plus que les quelques crêtes qui dépassent encore (suréchantillonnage).
    // La stéréo vient en premier : les graves passent en mono avant les compresseurs, qui réagissent alors au même
    // grave sur les deux canaux.
    this.stereo = buildStereo(ctx);
    this.comp = ctx.createDynamicsCompressor();
    this.compMakeup = gain();
    this.compWet = gain(1);
    this.compDry = gain(0);
    this.ott = buildOtt(ctx);
    this.clipper = buildClipper(ctx);
    this.limitIn = gain();
    this.limitOut = gain();
    this.eqGain.connect(this.stereo.input);
    this.stereo.output.connect(this.comp).connect(this.compMakeup).connect(this.compWet).connect(this.ott.input);
    this.stereo.output.connect(this.compDry).connect(this.ott.input);
    this.ott.output.connect(this.clipper.input);
    this.clipper.output.connect(this.limitIn);
    this.limitIn.connect(this.limitOut);
    this.limiterNode = null;
    this.onMeter = () => {};   // { e (énergie pondérée K de 100 ms), peak, gr } : voir js/lufs.js
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    let node = this.perfIn.connect(this.perfLP).connect(this.perfHP);
    for (const f of Object.values(this.eq)) node = node.connect(f);
    node.connect(this.eqGain);
    this.output = this.limitOut;   // point d'écoute de l'enregistreur
    // Sortie vers les haut-parleurs : la sortie de Windows, ou une autre carte son (js/cue-out.js, MasterOut).
    this.speakers = ctx.createGain();
    this.speakers.connect(ctx.destination);
    this.limitOut.connect(this.analyser).connect(this.speakers);
    // Corrélation de phase (fenêtre Mixeur) : un analyseur par canal, lu à la demande.
    this.phaseSplit = ctx.createChannelSplitter(2);
    this.phaseL = ctx.createAnalyser(); this.phaseR = ctx.createAnalyser();
    this.phaseL.fftSize = this.phaseR.fftSize = 4096;
    this.limitOut.connect(this.phaseSplit);
    this.phaseSplit.connect(this.phaseL, 0); this.phaseSplit.connect(this.phaseR, 1);
    this.masterSettings = defaultMasterState();
    this.setMaster(this.masterSettings);

    // Delay avec filtre dans la boucle de réinjection.
    this.delayIn = gain();
    this.delay = ctx.createDelay(2);
    this.delayFb = gain();
    const dTone = band('lowpass', 4500, 0.7);
    this.delayIn.connect(this.delay).connect(dTone).connect(this.delayFb).connect(this.delay);
    dTone.connect(this.master);
    this.delayOut = dTone;
    this.sendDucks = { dly: null, rev: null };

    this.reverbIn = gain();
    this.reverb = ctx.createConvolver();
    this.reverbIn.connect(this.reverb).connect(this.master);

    // Bus synthé : saturation -> volume -> pump -> sortie, départs avant le pump.
    this.synthIn = gain();
    this.shaper = ctx.createWaveShaper();
    this.shaper.oversample = '2x';
    this.synthBus = gain();
    this.pumpGain = gain();
    this.synthDSend = gain(0);
    this.synthRSend = gain(0);
    this.synthIn.connect(this.shaper);
    this.chorusDry = gain(1);
    this.chorusWet = gain(0);
    this.chorusLines = chorusLines(ctx, this.chorusWet);   // branchées seulement quand le chorus sert (voir 'chorus')
    this.chorusOn = false;
    this.shaper.connect(this.chorusDry).connect(this.synthBus);
    this.chorusWet.connect(this.synthBus);
    // Entrée après la saturation et le chorus du clavier : les notes d'un preset de bloc (qui a les siens, colorBus).
    this.synthPost = gain();
    this.synthPost.connect(this.synthBus);
    this.synthBus.connect(this.pumpGain).connect(this.master);
    // Onde en impulsion (25 %) pour les hoovers.
    const harmonics = 64;
    const real = new Float32Array(harmonics);
    for (let n = 1; n < harmonics; n++) real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * 0.25);
    this.pulseWave = ctx.createPeriodicWave(real, new Float32Array(harmonics));
    // Anches (sons bretons) : ondes données par l'amplitude de chaque harmonique.
    const spectrum = amp => { const im = new Float32Array(harmonics); for (let n = 1; n < harmonics; n++) im[n] = amp(n); return ctx.createPeriodicWave(new Float32Array(harmonics), im); };
    // Onde relevée sur des enregistrements : niveaux (dB) des premières harmoniques, puis une pente (dB par octave).
    // Le corps de l'instrument (formant, voir formant()) fait le reste : les deux ont été ajustés ensemble sur toutes
    // les notes mesurées de l'instrument (une anche donne un spectre presque plat que le corps colore).
    const measured = (db, slope) => spectrum(n => Math.pow(10, (n <= db.length ? db[n - 1] : db[db.length - 1] + slope * Math.log2(n / db.length)) / 20));
    this.waves = {
      pulse: this.pulseWave,
      reed: spectrum(n => (n === 1 ? 0.45 : Math.pow(n, -0.75)) * (n % 2 ? 1 : 0.85)),
      // Chalumeau de cornemuse écossaise (9 notes du chalumeau seul, du sol grave au la aigu).
      chanter: measured([-14.5, -16.1, -13.8, -12.6, -15.2, -16.7, -18.8, -22.8], -3.8),
      // Bombarde (pupitre de bombardes en si bémol) : spectre plat, même un peu montant ; le corps fait le nasillard.
      bombarde: measured([-9.9, -10.6, -9.5, -8.8, -9.2, -8.9, -10.6, -11.9], 2.1),
      // Biniou kozh (couple de sonneurs, notes du biniou seul) : spectre plat, très brillant.
      biniou: measured([-11.2, -10.2, -11.4, -13, -12.2, -12], -0.8),
      // Bourdon (bourdons de cornemuse) : fondamentale nette, harmoniques qui tombent vite.
      drone: measured([-13.1, -22.7, -28.2, -24.9, -41.7, -35.3], -10.5),
    };
    // Bruits des sons acoustiques : souffle (bruit blanc) et bruit lissé (±1, 25 valeurs par seconde, en boucle)
    // qui fait bouger la hauteur, lu vite pour le grain de l'anche, lentement pour la dérive d'un sonneur.
    const sr = ctx.sampleRate;
    this.breathBuf = ctx.createBuffer(1, sr * 2, sr);
    const white = this.breathBuf.getChannelData(0);
    const r = rng(0xb2ea7);   // graine fixe : le même souffle d'un rendu à l'autre
    for (let i = 0; i < white.length; i++) white[i] = r() * 2 - 1;
    const points = Array.from({ length: 100 }, () => r() * 2 - 1);
    this.wobbleBuf = ctx.createBuffer(1, sr * 4, sr);
    const smooth = this.wobbleBuf.getChannelData(0);
    const step = smooth.length / points.length;
    for (let i = 0; i < smooth.length; i++) {
      const k = Math.floor(i / step), x = (i / step) - k;
      const a = points[k], b = points[(k + 1) % points.length];
      smooth[i] = a + (b - a) * (1 - Math.cos(Math.PI * x)) / 2;
    }
    // Son intégrale (moyenne retirée) : le grain de l'anche passe par la ligne à retard de la note (effet Doppler) au lieu
    // de moduler la hauteur de chaque oscillateur (un oscillateur modulé se calcule échantillon par échantillon dans Firefox).
    // Copie gardée pour la dérive (Engine.drift) : Firefox détache les données d'un tampon dès qu'une source le lit.
    this.wobbleData = Float32Array.from(smooth);
    let mean = 0;
    for (let i = 0; i < smooth.length; i++) mean += smooth[i];
    mean /= smooth.length;
    this.wobbleMean = mean;
    this.wobbleInt = ctx.createBuffer(1, smooth.length, sr);
    const integ = this.wobbleInt.getChannelData(0);
    let acc = 0, im = 0;
    for (let i = 0; i < smooth.length; i++) { integ[i] = acc; im += acc; acc += (smooth[i] - mean) / sr; }
    im /= smooth.length;
    let reach = 0;
    for (let i = 0; i < smooth.length; i++) { integ[i] -= im; reach = Math.max(reach, Math.abs(integ[i])); }
    this.wobbleReach = reach;
    this.synthBus.connect(this.synthDSend).connect(this.delayIn);
    this.synthBus.connect(this.synthRSend).connect(this.reverbIn);

    this.padBus = gain();
    this.padBus.connect(this.master);
    this.padOut = () => this.padBus;   // bus de sortie d'un pad (le sidechain en fournit un autre)
  }

  get seqRunning() { return this.seqs.size > 0; }

  // Corrélation de phase du master sur les ~85 derniers ms : +1 = mono, 0 = canaux sans rapport, −1 = en opposition
  // (le son disparaît en mono). null dans le silence.
  phaseCorrelation() {
    const n = this.phaseL.fftSize;
    const l = this.phaseBufL ??= new Float32Array(n), r = this.phaseBufR ??= new Float32Array(n);
    this.phaseL.getFloatTimeDomainData(l); this.phaseR.getFloatTimeDomainData(r);
    let lr = 0, ll = 0, rr = 0;
    for (let i = 0; i < n; i++) { lr += l[i] * r[i]; ll += l[i] * l[i]; rr += r[i] * r[i]; }
    return ll * rr < 1e-10 ? null : lr / Math.sqrt(ll * rr);
  }

  resume() { return this.ctx.resume(); }

  // Retours delay / reverb qui s'effacent pendant le jeu : le retour baisse tant que ce qui y est envoyé joue, et
  // revient dans les silences (les échos et la queue de reverb remplissent les trous sans brouiller les notes).
  // Même processeur que la baisse par une autre piste (js/duck-worklet.js), commandé par l'entrée de l'effet.
  setSendDuck(s) {
    for (const k of ['dly', 'rev']) {
      const on = !!s?.[k], out = k === 'dly' ? this.delayOut : this.reverb, key = k === 'dly' ? this.delayIn : this.reverbIn;
      let d = this.sendDucks[k];
      if (on === !!d) continue;
      if (on) {
        try { d = new AudioWorkletNode(this.ctx, 'gk-duck', { numberOfInputs: 2, numberOfOutputs: 1, outputChannelCount: [2] }); } catch { continue; }   // module pas encore chargé
        for (const [p, v] of Object.entries(SEND_DUCK)) d.parameters.get(p).value = v;
        out.disconnect(this.master);
        out.connect(d).connect(this.master);
        key.connect(d, 0, 1);
        this.sendDucks[k] = d;
      } else {
        out.disconnect(d);
        key.disconnect(d);
        d.disconnect();
        out.connect(this.master);
        this.sendDucks[k] = null;
      }
    }
  }

  // Branche le limiteur et le compteur de sonie (module du fil audio, chargé une fois par contexte).
  async initMaster() {
    try { await loadOttWorklet(this.ctx); } catch (err) { console.warn('Compression multibande indisponible', err); }
    try { await loadDuckWorklet(this.ctx); } catch (err) { console.warn('Baisse par une autre piste indisponible', err); }
    try { await loadFxWorklet(this.ctx); } catch (err) { console.warn('Transitoires, peigne et shimmer indisponibles', err); }
    try { await loadGlitchWorklet(this.ctx); } catch (err) { console.warn('Bloc glitch indisponible', err); }
    try {
      await this.ctx.audioWorklet.addModule(MASTER_WORKLET);
      const node = new AudioWorkletNode(this.ctx, 'gk-master', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2],
        processorOptions: { k: kWeighting(this.ctx.sampleRate) } });
      node.port.onmessage = e => this.onMeter(e.data);
      this.limitIn.disconnect();
      this.limitIn.connect(node).connect(this.limitOut);
      this.limiterNode = node;
      this.setMaster(this.masterSettings);
    } catch (err) {
      console.warn('Limiteur master indisponible', err);   // le son passe sans limiteur
    }
  }

  // Réglages de la chaîne master (voir defaultMasterState).
  setMaster(m) {
    this.masterSettings = m;
    const c = m.comp, t = this.ctx.currentTime;
    this.compWet.gain.setTargetAtTime(c.on ? 1 : 0, t, 0.01);
    this.compDry.gain.setTargetAtTime(c.on ? 0 : 1, t, 0.01);
    this.comp.threshold.setTargetAtTime(c.threshold, t, 0.02);
    this.comp.ratio.setTargetAtTime(c.ratio, t, 0.02);
    this.comp.knee.setTargetAtTime(c.knee, t, 0.02);
    this.comp.attack.setTargetAtTime(c.attack / 1000, t, 0.02);
    this.comp.release.setTargetAtTime(c.release / 1000, t, 0.02);
    this.compMakeup.gain.setTargetAtTime(Math.pow(10, c.makeup / 20), t, 0.02);
    this.stereo.update(m.stereo, m.stereo.on);
    this.ott.update(m.ott, m.ott.on);
    this.clipper.update(m.clip, m.clip.on);
    this.limiterNode?.port.postMessage({ on: m.limit.on, gain: m.limit.gain, ceiling: m.limit.ceiling, release: m.limit.release });
  }

  // --- Paramètres globaux (pages Synthé, Effets, EQ) ---
  set(id, v) {
    const prev = this.values[id];
    this.values[id] = v;
    const t = this.ctx.currentTime;
    const smooth = (param, val) => param.setTargetAtTime(val, t, 0.015);
    switch (id) {
      case 'synthVol': smooth(this.synthBus.gain, v * v); break;
      case 'padVol': smooth(this.padBus.gain, v * v * 1.2); break;
      case 'master': smooth(this.master.gain, v * v); break;
      case 'dTime': this.delay.delayTime.setTargetAtTime(v, t, 0.05); break;
      case 'dFb': smooth(this.delayFb.gain, v); break;
      case 'dSend': smooth(this.synthDSend.gain, v); break;
      case 'rSend': smooth(this.synthRSend.gain, v); break;
      case 'drive':
        // À zéro, la saturation n'est plus calculée (ni courbe, ni suréchantillonnage).
        this.shaper.curve = v > 0.001 ? driveCurve(v) : null;
        this.shaper.oversample = v > 0.001 ? '2x' : 'none';
        smooth(this.synthIn.gain, 1 / (1 + v * 2));
        break;
      case 'rSize':
        // Régénérer une réponse impulsionnelle coûte cher : on attend la fin du geste.
        clearTimeout(this._irTimer);
        this._irTimer = setTimeout(() => { this.reverb.buffer = makeImpulse(this.ctx, v); }, prev === undefined ? 0 : 150);
        break;
      case 'cutoff':
        for (const voice of this.liveVoices()) for (const path of voice.paths) path.filter.frequency.setTargetAtTime(v, t, 0.02);
        break;
      case 'reso':
        for (const voice of this.liveVoices()) for (const path of voice.paths) path.filter.Q.setTargetAtTime(v, t, 0.02);
        break;
      case 'detune':
        for (const voice of this.liveVoices()) {
          for (const o of voice.oscs) if (!o.fixed) o.osc.detune.setTargetAtTime((o.cents ?? 0) * v / 12, t, 0.02);
        }
        break;
      case 'width':
        for (const voice of this.liveVoices()) for (const o of voice.oscs) o.pan?.pan.setTargetAtTime(o.spread * v, t, 0.02);
        break;
      case 'vibrato':
        for (const voice of this.liveVoices()) {
          const cents = v * (this.voiceCfg.vibRange ?? 0.5) * 100;   // guitare : en centièmes ; sinon en retard (vibAmp)
          voice.vibGain?.gain.setTargetAtTime(voice.vibCents ? cents : vibAmp(cents, voice.vibRate), t, 0.05);
        }
        break;
      case 'chorus':
        smooth(this.chorusWet.gain, v * 0.9);
        this.wireChorus(v > 0.001);
        smooth(this.chorusDry.gain, 1 - v * 0.35);
        break;
      case 'eqLow': case 'eqLowMid': case 'eqMid': case 'eqHiMid': case 'eqHigh':
        smooth(this.eq[id].gain, v);
        break;
      case 'eqLP': case 'eqHP':
        this.eq[id].frequency.setTargetAtTime(v, t, 0.02);
        break;
      case 'eqGain': smooth(this.eqGain.gain, Math.pow(10, v / 20)); break;
    }
  }

  // Voix du preset en cours (les blocs de la timeline qui ont leur propre preset n'en font pas partie).
  *liveVoices() { for (const v of this.voices.values()) if (!v.patched) yield v; }

  setVoice(cfg) {
    this.allNotesOff(true);
    this.voiceCfg = { ...DEFAULT_VOICE, ...cfg };
  }

  // --- Synthé ---
  // Formants posés après une couche : caisse de résonance des cordes, pavillon d'une anche (bombarde, chalumeau,
  // bourdon), ou voyelles d'un chœur.
  // `move` : { depth, t, srcs } fait glisser lentement les résonances fortes (fraction de leur fréquence) : le timbre d'un
  // vrai sonneur bouge sans cesse un peu, chaque harmonique à sa façon.
  formant(input, kind, move) {
    const { ctx } = this;
    const bodies = {
      strings: [[[350, 4, 1], [1100, 5, 1.2], [2700, 3, 1.5]], 6000, -4],
      // Corps des sons bretons, ajustés avec leur onde sur des enregistrements (voir this.waves) :
      // bombarde = formant vers 2 kHz, creux vers 3,5 kHz, éclat vers 5,3 kHz ; biniou = formant vers 4 kHz ;
      // chalumeau = résonances vers 1,1 et 2,7 kHz, creux vers 3,5 kHz ; bourdon = résonance vers 500 Hz.
      // Dernier nombre : gain (dB) qui rend au preset le volume qu'il avait avant ces mesures.
      bombarde: [[[207, -11.2, 0.3], [2028, 15, 1.8], [3478, -10, 4], [5289, 10.6, 1.6]], 4350, -26.8, 15],
      biniou: [[[1116, 3.3, 2.5], [4053, 15, 4], [6801, 8.2, 2.5]], 6640, -26.6, 6.5],
      pipe: [[[1128, 14.2, 4], [2698, 9.8, 4], [3489, -15, 4], [4527, 4.9, 2.7]], 8490, -10.5, 0],
      drone: [[[515, 15, 4], [1174, 15, 0.3]], 3000, 0, -11],
      // Cuivres : pavillon des trombones et trompettes (formants vers 1,2 et 2,6 kHz), cor (plus sombre, vers 450 et 950 Hz).
      brass: [[[520, 3, 1], [1250, 6, 1.1], [2600, 4, 1.4]], 5500, -6, -2],
      horn: [[[450, 5, 1.2], [950, 4, 1.4], [2100, -3, 1.5]], 3200, -9, -1],
    };
    if (bodies[kind]) {
      const [peaks, shelfF, shelfG, makeup = 0] = bodies[kind];
      let node = input;
      for (const [f, g, q] of peaks) {
        const b = ctx.createBiquadFilter();
        b.type = 'peaking';
        b.frequency.value = f;
        b.gain.value = g;
        b.Q.value = q;
        if (move && g >= 6) this.wobble(b.frequency, 0.2 + this.rand() * 0.15, f * move.depth, move.t, move.srcs);
        node = node.connect(b);
      }
      const shelf = ctx.createBiquadFilter();
      shelf.type = 'highshelf';
      shelf.frequency.value = shelfF;
      shelf.gain.value = shelfG;
      if (!makeup) return node.connect(shelf);
      const g = ctx.createGain();
      g.gain.value = Math.pow(10, makeup / 20);
      return node.connect(shelf).connect(g);
    }
    // Voyelles ; ma / mo : voix d'hommes (formants plus bas, plus serrés : un chœur grave, sans brillance « pop »).
    const vowels = { a: [[800, 1, 8], [1150, 0.6, 9], [2900, 0.25, 10]], o: [[450, 1, 8], [800, 0.5, 9], [2830, 0.15, 10]],
      ma: [[650, 1, 7], [1080, 0.55, 8], [2450, 0.12, 10]], mo: [[400, 1, 7], [750, 0.45, 8], [2400, 0.08, 10]] };
    const sum = ctx.createGain();
    for (const [f, g, q] of vowels[kind] ?? vowels.a) {
      const b = ctx.createBiquadFilter();
      b.type = 'bandpass';
      b.frequency.value = f;
      b.Q.value = q;
      const level = ctx.createGain();
      level.gain.value = g * 2.5;
      input.connect(b).connect(level).connect(sum);
    }
    return sum;
  }

  // Corps d'instrument (formant) partagé par toutes les notes qui vont vers `dest` (une piste, le synthé) : créé une
  // fois, gardé tant que la sortie existe. -> nœud d'entrée
  formantBus(dest, kind) {
    this.formantBuses ??= new WeakMap();
    let byKind = this.formantBuses.get(dest);
    if (!byKind) this.formantBuses.set(dest, byKind = new Map());
    if (!byKind.has(kind)) {
      const input = this.ctx.createGain();
      this.formant(input, kind).connect(dest);
      byKind.set(kind, input);
    }
    return byKind.get(kind);
  }

  // Saturation et chorus d'un preset de bloc (ses réglages à lui, pas ceux du clavier), partagés par toutes ses notes qui
  // vont vers `dest`. -> nœud d'entrée (`dest` lui-même si le preset n'a ni l'un ni l'autre)
  colorBus(dest, drive, chorus) {
    if (drive <= 0.001 && chorus <= 0.001) return dest;
    this.colorBuses ??= new WeakMap();
    let byKey = this.colorBuses.get(dest);
    if (!byKey) this.colorBuses.set(dest, byKey = new Map());
    const key = `${drive}|${chorus}`;
    if (!byKey.has(key)) {
      const { ctx } = this;
      const input = ctx.createGain();
      let node = input;
      if (drive > 0.001) {   // même courbe et même compensation que la saturation du clavier
        input.gain.value = 1 / (1 + drive * 2);
        const shaper = ctx.createWaveShaper();
        shaper.curve = driveCurve(drive);
        shaper.oversample = '2x';
        node = input.connect(shaper);
      }
      if (chorus > 0.001) {
        const dry = ctx.createGain(), wet = ctx.createGain();
        dry.gain.value = 1 - chorus * 0.35;
        wet.gain.value = chorus * 0.9;
        for (const d of chorusLines(ctx, wet)) node.connect(d);
        node.connect(dry).connect(dest);
        wet.connect(dest);
      } else node.connect(dest);
      byKey.set(key, input);
    }
    return byKey.get(key);
  }

  // Bruit lissé qui module un paramètre (detune) : `rate` = vitesse de lecture, `depth` = amplitude.
  wobble(param, rate, depth, t, srcs) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.wobbleBuf;
    src.loop = true;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = depth;
    src.connect(g).connect(param);
    src.start(t, this.rand() * this.wobbleBuf.duration);
    srcs.push(src);
  }

  // Dérive lente de la hauteur d'un sonneur : le même bruit lissé que `wobble`, lu à la vitesse `rate` depuis un point tiré au
  // hasard, posé en petites marches (50 ms, moins d'un centième de demi-ton chacune) au lieu d'être branché sur le
  // paramètre : un oscillateur dont la hauteur est modulée par un signal coûte six fois plus cher dans Firefox, une hauteur
  // qui change par marches presque rien. `hold` : durée à couvrir (s) ; au-delà, la hauteur reste où elle est.
  drift(param, base, rate, depth, t, hold) {
    const W = this.wobbleData, len = W.length, sr = this.wobbleBuf.sampleRate;
    const pos = this.rand() * this.wobbleBuf.duration * sr;
    const STEP = 0.05, n = Math.ceil(Math.min(120, hold) / STEP);
    for (let k = 0; k <= n; k++) {
      const q = (pos + k * STEP * rate * sr) % len, i = Math.floor(q), x = q - i;
      param.setValueAtTime(base + depth * (W[i] + (W[(i + 1) % len] - W[i]) * x), t + k * STEP);
    }
  }

  // `when` : instant (horloge audio) de départ, pour les notes programmées par la timeline.
  // `patch` : { cfg, values } d'un autre preset que celui en cours (blocs de nappes de la timeline).
  makeVoice(f, velocity, fromFreq, when, patch, out) {
    const { ctx } = this;
    const c = patch ? { ...DEFAULT_VOICE, ...patch.cfg } : this.voiceCfg;
    const p = patch ? { ...this.values, ...patch.values } : this.values;
    // Tirages de la note : de sa graine (blocs de la timeline : deux rendus identiques), sinon au hasard (clavier).
    const rnd = this.rand = Number.isFinite(patch?.seed) ? rng(patch.seed) : Math.random;
    if (c.model === 'string') return this.makeStringVoice(f, velocity, fromFreq, when, patch, out, c, p, rnd);
    const t = Math.max(ctx.currentTime, when ?? 0);
    const attack = p.attack ?? 0.005;
    const fenv = c.fenv ?? 0.4;
    velocity = 1 - (c.velSens ?? 1) * (1 - velocity);
    const srcs = [];   // sources de bruit, arrêtées avec la voix

    // out : chaîne d'effets d'une piste de la timeline. Un preset de bloc a sa saturation et son chorus à lui ; ceux du
    // clavier (synthIn) ne s'appliquent qu'aux notes du synthé en cours.
    const dest = patch ? this.colorBus(out ?? this.synthPost, patch.values?.drive ?? 0, patch.values?.chorus ?? 0) : out ?? this.synthIn;
    const peak = Math.min(18000, p.cutoff * (1 + fenv * 10 * (0.4 + velocity * 0.6)));
    const level = 0.34 * (0.25 + velocity * 0.75) * (c.gain ?? 1);   // gain : niveau du preset (voix très filtrées)
    // Chemins de la voix : un filtre et une enveloppe par sortie. Le corps d'un instrument (formant : filtres fixes) est
    // partagé par toutes les notes d'une même sortie (formantBus) au lieu d'être recopié dans chaque note ; il ne reste
    // propre à la note que s'il bouge (shimmer). Les couches sans corps ont leur chemin à elles.
    const paths = new Map();
    const pathTo = key => {
      if (paths.has(key)) return paths.get(key);
      const filter = ctx.createBiquadFilter();
      filter.type = c.filterType;
      filter.Q.value = p.reso;
      filter.frequency.setValueAtTime(peak, t);
      // Cuivres (swell) : la coupure après l'attaque suit la vélocité, puis, l'éclat de l'attaque retombé, le filtre
      // s'ouvre et le niveau monte pendant la tenue (crescendo).
      const base = c.swell ? p.cutoff * (0.5 + velocity) : p.cutoff;
      filter.frequency.setTargetAtTime(base, t + attack, 0.12 + fenv * 0.3);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(level, t + attack);
      amp.gain.setTargetAtTime(level * c.sustain, t + attack, c.decay / 3);
      if (c.swell) {
        const settle = t + attack + 3 * (0.12 + fenv * 0.3);
        filter.frequency.setTargetAtTime(Math.min(18000, base * (1 + c.swell)), settle, c.swellTime / 3);
        amp.gain.setTargetAtTime(level * c.sustain * (1 + 0.3 * c.swell), settle, c.swellTime / 3);
      }
      const path = { filter, amp, to: key ? this.formantBus(dest, key) : dest };
      paths.set(key, path);
      return path;
    };
    const { filter, amp } = pathTo('');   // chemin principal (bruit de souffle, LFO de filtre)

    // Couches d'oscillateurs : unisson désaccordé (« Désaccord ») et étalé dans la stéréo (« Largeur »).
    const layers = c.layers ?? [{ osc: WAVES[p.wave] || 'sawtooth', voices: c.unison, spread: 12 }];
    const width = p.width ?? 0.5;
    const detune = (p.detune ?? 12) / 12;
    const total = layers.reduce((sum, l) => sum + (l.level ?? 1), 0);
    const oscs = [];
    // Grain de l'anche : sa moyenne (le Doppler de la ligne à retard ne la rend pas) devient un petit écart fixe de hauteur.
    const jitOffset = c.jitter ? c.jitter * this.wobbleMean : 0;
    // Durée à couvrir par la dérive : la note (blocs de la timeline : `hold`) et sa fin, sinon 30 s (clavier).
    const hold = (patch?.hold ?? 30) + (p.release ?? 0.3) * 1.5 + 0.1;
    for (const layer of layers) {
      const n = Math.max(1, layer.voices ?? 1);
      const lg = ctx.createGain();
      lg.gain.value = (layer.level ?? 1) / Math.sqrt(n) / Math.max(1, total * 0.8);
      if (!layer.formant) lg.connect(filter);
      else if (c.shimmer) this.formant(lg, layer.formant, { depth: c.shimmer * 0.15, t, srcs }).connect(filter);
      else lg.connect(pathTo(layer.formant).filter);
      // Panoramiques : un par oscillateur jusqu'à 3, au-delà regroupés en trois positions (gauche, centre, droite).
      // Un unisson de 9 oscillateurs coûtait 9 panoramiques par note ; l'image stéréo reste large.
      const groups = new Map();
      const panFor = spread => {
        const g = n > 3 ? Math.round(spread) : spread;
        if (!groups.has(g)) {
          const pan = ctx.createStereoPanner();
          pan.pan.value = g * width;
          pan.connect(lg);
          groups.set(g, pan);
        }
        return { pan: groups.get(g), panSpread: g };
      };
      for (let k = 0; k < n; k++) {
        const osc = ctx.createOscillator();
        if (this.waves[layer.osc]) osc.setPeriodicWave(this.waves[layer.osc]); else osc.type = layer.osc ?? 'sawtooth';
        kRate(osc);
        const spread = n > 1 ? (2 * k) / (n - 1) - 1 : 0;
        const cents = spread * (layer.spread ?? 12);
        osc.detune.value = cents * detune + jitOffset;
        const { pan, panSpread } = panFor(spread);
        if (c.stagger) {   // un sonneur de plus : il attaque un peu après les autres, un peu plus ou moins fort
          const player = ctx.createGain();
          const at = t + rnd() * c.stagger;
          player.gain.setValueAtTime(0, t);
          player.gain.setValueAtTime(0, at);
          player.gain.linearRampToValueAtTime(0.75 + rnd() * 0.25, at + 0.02);
          osc.connect(player).connect(pan);
        } else osc.connect(pan);
        if (c.drift) this.drift(osc.detune, cents * detune + jitOffset, 0.02 + rnd() * 0.03, c.drift, t, hold);
        oscs.push({ osc, spread: panSpread, cents, pan, ratio: Math.pow(2, (layer.octave ?? 0) / 12) });
      }
    }
    if (c.sub) {
      const osc = ctx.createOscillator();
      osc.type = 'square';
      kRate(osc);
      const g = ctx.createGain();
      g.gain.value = c.sub * 0.6;
      osc.connect(g).connect(filter);
      oscs.push({ osc, spread: 0, cents: 0, ratio: 0.5 });
    }

    // Hauteur : glissé depuis la note précédente (mono) ou depuis un décalage (bend).
    const start = fromFreq ?? (c.bend ? f * Math.pow(2, c.bend / 12) : f);
    const time = fromFreq ? Math.max(0.005, p.glide ?? c.glide) : c.bendTime;
    for (const o of oscs) {
      o.osc.frequency.setValueAtTime(start * o.ratio, t);
      if (start !== f) o.osc.frequency.exponentialRampToValueAtTime(f * o.ratio, t + time);
    }

    // Vibrato (potentiomètre « Vibrato »), qui arrive après un instant comme sur un instrument joué : une ligne à
    // retard modulée après le filtre (voir vibAmp). Une note de la timeline sans vibrato n'en a pas besoin (au clavier,
    // le potentiomètre peut le monter pendant la note).
    const lfos = [];
    let vibGain = null, vibLine = null;
    if (!patch || (p.vibrato ?? 0) > 0) {
      const vib = ctx.createOscillator();
      vib.frequency.value = c.vibRate;
      const most = vibAmp((c.vibRange ?? 0.5) * 100, c.vibRate);   // le plus grand écart possible (potentiomètre au bout)
      vibLine = { maxTime: most * 2 + 0.01, base: most + 0.0005 };
      vibGain = ctx.createGain();
      vibGain.gain.setValueAtTime(0, t);
      vibGain.gain.linearRampToValueAtTime(vibAmp((p.vibrato ?? 0) * (c.vibRange ?? 0.5) * 100, c.vibRate), t + c.vibDelay + 0.3);
      vib.connect(vibGain);
      lfos.push(vib);
    }
    if (c.lfoRate) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = c.lfoRate;
      const depth = ctx.createGain();
      depth.gain.value = p.cutoff * c.lfoDepth;
      for (const path of paths.values()) depth.connect(path.filter.frequency);
      lfo.connect(depth);
      lfos.push(lfo);
    }

    // Grain de l'anche : la même instabilité rapide pour tous les oscillateurs, faite par la ligne à retard de chaque chemin
    // (effet Doppler) : retard = -K · intégrale du bruit, donc un écart de hauteur de `jitter` centièmes × le bruit.
    let jit = null;
    if (c.jitter) {
      const rate = 0.8 + rnd() * 0.4;
      const K = c.jitter * Math.LN2 / (1200 * rate);
      const src = ctx.createBufferSource();
      src.buffer = this.wobbleInt;
      src.loop = true;
      src.playbackRate.value = rate;
      const g = ctx.createGain();
      g.gain.value = -K;
      src.connect(g);
      src.start(t, this.rand() * this.wobbleInt.duration);
      srcs.push(src);
      jit = { gain: g, reach: K * this.wobbleReach };
    }
    if (c.breath) {   // souffle : bouffée à l'attaque puis un fond de souffle, dans le même filtre que le son
      const noise = ctx.createBufferSource();
      noise.buffer = this.breathBuf;
      noise.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = Math.min(6000, Math.max(1500, f * 3));
      hp.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(c.breath * 3, t + attack + 0.01);
      g.gain.setTargetAtTime(c.breath, t + attack + 0.01, 0.06);
      noise.connect(hp).connect(g).connect(filter);
      noise.start(t, rnd() * this.breathBuf.duration);
      srcs.push(noise);
    }

    for (const path of paths.values()) {
      let tail = path.filter;
      if (c.shimmer) {   // niveau qui bouge un peu, lentement (la pression du sac, le souffle)
        tail = ctx.createGain();
        path.filter.connect(tail);
        this.wobble(tail.gain, 0.15 + rnd() * 0.1, c.shimmer * 0.1, t, srcs);
      }
      if (vibGain || jit) {   // une ligne à retard par chemin, toutes menées par le même vibrato (et le grain de l'anche)
        const reach = jit ? jit.reach : 0;
        const line = ctx.createDelay((vibLine ? vibLine.maxTime : 0.01) + 2 * reach);
        line.delayTime.value = (vibLine ? vibLine.base : 0.0005) + reach;
        vibGain?.connect(line.delayTime);
        jit?.gain.connect(line.delayTime);
        tail = tail.connect(line);
      }
      tail.connect(path.amp).connect(path.to);
    }
    for (const o of oscs) o.osc.start(t);
    for (const l of lfos) l.start(t);
    lfos.push(...srcs);   // déjà lancées ; s'arrêtent avec les LFO
    return { oscs, lfos, filter, amp, paths: [...paths.values()], vibGain, vibRate: c.vibRate, freq: f, patched: !!patch, release: p.release, start: t, tongue: c.tongue };
  }

  // Ampli de guitare partagé par toutes les notes qui vont vers `dest` avec les mêmes réglages (un power chord passe
  // dans la même saturation, comme sur une vraie guitare). -> nœud d'entrée
  // part 'tail' : seulement la partie linéaire (égaliseur, baffle, niveau), derrière les saturations de chaque note.
  ampBus(dest, settings, part = 'all') {
    this.ampBuses ??= new WeakMap();
    let byKey = this.ampBuses.get(dest);
    if (!byKey) this.ampBuses.set(dest, byKey = new Map());
    const key = part + JSON.stringify(settings);
    if (!byKey.has(key)) {
      const amp = buildAmp(this.ctx, settings, part);
      amp.output.connect(dest);
      byKey.set(key, amp.input);
    }
    return byKey.get(key);
  }

  // Note de guitare (voir js/guitar.js) : la corde calculée de la note, lue à sa hauteur (`detune` pour le vibrato, le
  // glissé, les écarts de justesse), un filtre de tonalité qui suit la vélocité, l'enveloppe, puis l'ampli.
  makeStringVoice(f, velocity, fromFreq, when, patch, out, c, p, rnd) {
    const { ctx } = this;
    const exact = 69 + 12 * Math.log2(f / 440);
    const midi = Math.round(exact);
    const layer = velocity < 0.58 ? 0 : velocity < 0.86 ? 1 : 2;
    const variant = Math.floor(rnd() * VARIANTS);
    const t = Math.max(ctx.currentTime, when ?? 0) + rnd() * (c.humanize ?? 0);
    let cents = (exact - midi) * 100 + (rnd() * 2 - 1) * (c.detuneHuman ?? 0);
    // Piano désaccordé : chaque note du clavier a son écart, toujours le même (c.mistune centièmes au plus), et une
    // deuxième corde plus basse de c.second[0] à c.second[1] centièmes, qui bat contre la première.
    let second = 0, wowPhase = 0;
    if (c.mistune || c.second || c.wow) {
      const nr = rng(midi * 97 + 5);
      cents += (nr() * 2 - 1) * (c.mistune ?? 0);
      const s2 = nr(), ph = nr();
      if (c.second) second = c.second[0] + (c.second[1] - c.second[0]) * s2;
      wowPhase = ph * 20;
    }
    // Piano (marteau) : nuance large, du pianissimo au fortissimo ; guitare : le médiator varie moins.
    const hammer = STRING_KINDS[c.string]?.hammer;
    const level = (hammer ? 0.15 + 0.85 * velocity ** 1.5 : 0.45 + 0.55 * velocity) * (0.92 + rnd() * 0.16);
    const { buffer, loop } = stringBuffer(ctx, { midi, kind: c.string ?? 'rhythm', layer, variant });
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    if (loop) { src.loop = true; src.loopStart = loop.start / buffer.sampleRate; src.loopEnd = loop.end / buffer.sampleRate; }
    const legato = fromFreq !== undefined && fromFreq !== f && !c.wow;
    src.detune.setValueAtTime(cents + (legato ? 1200 * Math.log2(fromFreq / f) : 0), t);
    if (legato) src.detune.linearRampToValueAtTime(cents, t + Math.max(0.01, p.glide ?? c.glide ?? 0.06));
    const srcs = [[src, cents]];
    let src2 = null;
    if (second) {
      const b2 = stringBuffer(ctx, { midi, kind: c.string ?? 'rhythm', layer, variant: (variant + 1) % VARIANTS });
      src2 = ctx.createBufferSource();
      src2.buffer = b2.buffer;
      if (b2.loop) { src2.loop = true; src2.loopStart = b2.loop.start / b2.buffer.sampleRate; src2.loopEnd = b2.loop.end / b2.buffer.sampleRate; }
      src2.detune.setValueAtTime(cents - second, t);
      srcs.push([src2, cents - second]);
    }
    // La hauteur qui pleure (c.wow : centièmes) : deux ondulations lentes, posées par petits pas (une hauteur modulée par
    // un signal coûte cher), comptées depuis le début de la note avec un départ propre à la touche (même son en lecture et
    // à l'export). Durée couverte : la note (blocs : hold) et sa fin, sinon 30 s (clavier).
    if (c.wow) {
      const hold = Math.min(120, patch?.hold ?? 30) + (p.release ?? 0.3) * 1.5 + 0.1, STEP = 0.05;
      const w = x => c.wow * (Math.sin(2 * Math.PI * 0.55 * (x - t + wowPhase)) + 0.38 * Math.sin(2 * Math.PI * 3.1 * (x - t + wowPhase)));
      for (const [s, base] of srcs) {
        s.detune.setValueAtTime(base + w(t), t);
        for (let x = t + STEP; x < t + hold; x += STEP) s.detune.linearRampToValueAtTime(base + w(x), x);
      }
    }
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = Math.min(18000, (p.cutoff ?? 9000) * (0.3 + 0.7 * velocity ** 1.5));
    tone.Q.value = 0.7;
    const env = ctx.createGain();
    const attack = legato ? 0.015 : Math.max(0.001, p.attack ?? 0.002);
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(level, t + attack);
    if ((c.sustain ?? 1) < 1) env.gain.setTargetAtTime(level * c.sustain, t + attack, (c.decay ?? 0.3) / 3);
    src.connect(tone).connect(env);
    if (src2) {
      const g2 = ctx.createGain();
      g2.gain.value = 0.69;   // la deuxième corde, un peu moins forte
      src2.connect(g2).connect(tone);
      env.gain.cancelScheduledValues(t);   // deux cordes : même niveau d'ensemble qu'une seule
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(level * 0.72, t + attack);
      if ((c.sustain ?? 1) < 1) env.gain.setTargetAtTime(level * 0.72 * c.sustain, t + attack, (c.decay ?? 0.3) / 3);
    }
    const lfos = [];
    let vibGain = null;
    if (c.vibRate && (p.vibrato ?? 0) > 0) {   // vibrato qui arrive après l'attaque, en centièmes sur la lecture
      const lfo = ctx.createOscillator();
      lfo.frequency.value = c.vibRate;
      vibGain = ctx.createGain();
      vibGain.gain.setValueAtTime(0, t);
      vibGain.gain.setValueAtTime(0, t + (c.vibDelay ?? 0.3));
      vibGain.gain.linearRampToValueAtTime((p.vibrato ?? 0) * (c.vibRange ?? 0.5) * 100, t + (c.vibDelay ?? 0.3) + 0.4);
      lfo.connect(vibGain).connect(src.detune);
      lfos.push(lfo);
    }
    const dest = patch ? this.colorBus(out ?? this.synthPost, patch.values?.drive ?? 0, patch.values?.chorus ?? 0) : out ?? this.synthIn;
    const extra = [];
    if (!c.amp) env.connect(dest);
    else if (c.amp.per === 'voice') {
      // Saturation propre à la note (deux notes qui se chevauchent ne se mélangent pas dans la même lampe) ; ce qui suit
      // (égaliseur, baffle) est linéaire, donc partagé par toutes les notes sans rien changer au son.
      const head = buildAmp(ctx, c.amp, 'head');
      env.connect(head.input);
      head.output.connect(this.ampBus(dest, c.amp, 'tail'));
      extra.push(head.output);
    } else env.connect(this.ampBus(dest, c.amp));
    src.start(t);
    src2?.start(t);
    for (const l of lfos) l.start(t);
    return { oscs: [{ osc: src, fixed: true }, ...(src2 ? [{ osc: src2, fixed: true }] : [])], lfos, filter: tone, amp: env, paths: [{ filter: tone, amp: env }], extra,
      vibGain, vibCents: true, vibRate: c.vibRate, freq: f, patched: !!patch, release: p.release, start: t, tongue: 0 };
  }

  glideVoice(voice, f, when) {
    const t = Math.max(this.ctx.currentTime, when ?? 0);
    const time = Math.max(0.005, this.values.glide ?? this.voiceCfg.glide);
    for (const o of voice.oscs) {
      const param = o.osc.frequency;
      if (!param) continue;   // corde de guitare : pas d'oscillateur
      param.cancelScheduledValues(t);
      param.setTargetAtTime(f * o.ratio, t, time / 3);
    }
    voice.freq = f;
  }

  releaseVoice(voice, rel, when) {
    let t = Math.max(this.ctx.currentTime, when ?? 0);
    // Coup de langue : une fin programmée arrive un peu plus tôt (sans couper l'attaque d'une note très courte).
    if (voice.tongue && when !== undefined) t = Math.max(this.ctx.currentTime, Math.min(t, Math.max(voice.start + 0.02, t - voice.tongue)));
    for (const { amp } of voice.paths) {
      amp.gain.cancelScheduledValues(t);
      amp.gain.setTargetAtTime(0, t, rel / 4);
    }
    const end = t + rel * 1.5 + 0.05;
    for (const o of voice.oscs) o.osc.stop(end);
    for (const l of voice.lfos) l.stop(end);
    // Voix éteinte : on la débranche (le moteur n'a plus à la parcourir).
    if (voice.oscs[0]) voice.oscs[0].osc.onended = () => {
      for (const { amp, filter } of voice.paths) { try { amp.disconnect(); filter.disconnect(); } catch { /* déjà fait */ } }
      for (const n of voice.extra ?? []) { try { n.disconnect(); } catch { /* déjà fait */ } }
    };
  }

  // Chorus : ses trois lignes à retard modulées ne sont branchées (et calculées) que quand il est monté.
  wireChorus(on) {
    if (on === this.chorusOn) return;
    this.chorusOn = on;
    clearTimeout(this._chorusTimer);
    if (on) for (const d of this.chorusLines) this.shaper.connect(d);
    else this._chorusTimer = setTimeout(() => { if (!this.chorusOn) for (const d of this.chorusLines) { try { this.shaper.disconnect(d); } catch { /* déjà */ } } }, 200);
  }

  // Sortie propre pour écouter un preset (Générateur, Breizh generator) : vers le master, avec la reverb du preset,
  // sans la saturation, le chorus ni les envois du synthé en cours (ceux d'un autre preset). -> nœud d'entrée
  previewOut(values = {}) {
    const out = this.ctx.createGain();
    out.connect(this.master);
    const rev = this.ctx.createGain();
    rev.gain.value = values.rSend ?? 0;
    out.connect(rev).connect(this.reverbIn);
    return out;
  }

  // `when` : instant de départ (séquenceur) ; `key` : identifiant de la voix (le séquenceur
  // utilise ses propres clés pour ne pas couper les notes jouées à la main).
  // `from` : note précédente d'une suite de notes liées (preset de bloc `legato` : la note glisse depuis elle).
  noteOn(note, velocity, when, key = note, patch, out, from) {
    if (patch) {   // preset propre au bloc : toujours polyphonique
      this.noteOff(note, true, when, key);
      const oct = patch.cfg.octave ?? DEFAULT_VOICE.octave;
      const fromFreq = patch.cfg.legato && Number.isFinite(from) ? midiToFreq(from + oct) : undefined;
      this.voices.set(key, this.makeVoice(midiToFreq(note + oct), velocity, fromFreq, when, patch, out));
      return;
    }
    const f = midiToFreq(note + this.voiceCfg.octave);
    if (this.voiceCfg.mono) {
      this.monoStack = this.monoStack.filter(n => n !== note).concat(note);
      const voice = this.voices.get('mono');
      if (voice) this.glideVoice(voice, f, when);   // notes liées : glissé sans redéclencher
      else this.voices.set('mono', this.makeVoice(f, velocity, undefined, when));
      return;
    }
    this.noteOff(note, true, when, key);
    this.voices.set(key, this.makeVoice(f, velocity, undefined, when, undefined, out));
  }

  noteOff(note, immediate = false, when, key = note) {
    if (this.voiceCfg.mono && !immediate && !this.voices.get(key)?.patched) {
      this.monoStack = this.monoStack.filter(n => n !== note);
      const voice = this.voices.get('mono');
      if (!voice) return;
      if (this.monoStack.length) {
        this.glideVoice(voice, midiToFreq(this.monoStack[this.monoStack.length - 1] + this.voiceCfg.octave), when);
      } else {
        this.voices.delete('mono');
        this.releaseVoice(voice, this.values.release, when);
      }
      return;
    }
    const voice = this.voices.get(key);
    if (!voice) return;
    if (this.sustain && !immediate && when === undefined) { this.sustained.add(key); return; }
    this.voices.delete(key);
    this.sustained.delete(key);
    this.releaseVoice(voice, immediate ? 0.01 : voice.patched ? voice.release : this.values.release, when);
  }

  setSustain(on) {
    this.sustain = on;
    if (!on) for (const n of [...this.sustained]) this.noteOff(n);
  }

  // keepPatched : garder les notes de la timeline jouées avec leur propre preset (changement de preset).
  allNotesOff(keepPatched = false) {
    this.sustained.clear();
    this.monoStack = [];
    for (const [key, voice] of [...this.voices]) {
      if (keepPatched && voice.patched) continue;
      this.voices.delete(key);
      this.releaseVoice(voice, 0.01);
    }
  }

  // --- Tempo ---
  setBpm(bpm) {
    this.songBpm = bpm;
    const t = this.ctx.currentTime;
    // Garder la position dans la mesure pour que les boucles en cours restent calées.
    if (this.origin !== null) this.origin = t - ((t - this.origin) * this.bpm / 60) * 60 / bpm;
    this.bpm = bpm;
    for (const v of this.padVoices.values()) {
      if (v.syncBpm) { this.retrack(v, t, v.pitchRate * bpm / v.syncBpm); v.src.playbackRate.setTargetAtTime(v.track.rate, t, 0.01); }
    }
  }

  // Point de tempo atteint pendant la lecture de la timeline (programmé un peu d'avance) : le tempo du moment devient
  // `bpm` à l'instant `at`, où sonne le temps `beat` du morceau ; la grille est recalée sur ce temps.
  followTempo(bpm, at, beat) {
    if (bpm === this.bpm && this.origin !== null) return;
    this.bpm = bpm;
    this.origin = at - beat * 60 / bpm;
    for (const v of this.padVoices.values()) {
      if (v.syncBpm) { this.retrack(v, at, v.pitchRate * bpm / v.syncBpm); v.src.playbackRate.setTargetAtTime(v.track.rate, at, 0.01); }
    }
    for (const h of this.tempoHooks) h(at);
  }
  // Temps (de la grille) à l'instant t, et instant d'un temps : d'après la carte de tempo en lecture, sinon la grille fixe.
  beatAt(t) { return this.tempo ? this.tempo.map.beat(t - this.tempo.t0) : (t - this.origin) * this.bpm / 60; }
  timeAt(b) { return this.tempo ? this.tempo.t0 + this.tempo.map.sec(b) : this.origin + b * 60 / this.bpm; }
  // Tempo à l'instant t (carte de tempo en lecture, sinon le tempo du moment).
  bpmAtTime(t) { return this.tempo ? this.tempo.map.bpmAt(this.beatAt(t)) : this.bpm; }
  // Prochain multiple de `q` temps à partir de l'instant t, sur la carte de tempo (this.tempo posé).
  mapGrid(t, q) { return this.timeAt(Math.ceil(this.beatAt(t) / q - 1e-6) * q); }

  // Position d'une voix de pad dans son son (secondes) à l'instant t, d'après sa vitesse.
  padPos(v, t) {
    const { pos, rate } = v.track;
    let p = pos + (t - v.track.t) * rate;   // t peut précéder le repère (départ programmé un peu plus tard)
    if (v.src.loop) {
      const a = v.src.loopStart, b = v.src.loopEnd || v.src.buffer.duration;
      if (b > a && p >= b) p = a + ((p - a) % (b - a));   // avant le départ, p peut être sous le début : il y reviendra
    }
    return p;
  }
  retrack(v, t, rate) { v.track = { t, pos: this.padPos(v, t), rate }; }

  // Début changé pendant qu'une boucle joue : le son passe tout de suite à la nouvelle position (fondu de 8 ms).
  // Boucle calée : décalage de phase, la grille est gardée ; boucle libre : reprise à partir du nouveau début.
  movePadStart(index, pad) {
    const v = this.padVoices.get(index);
    if (!v || v.mode !== 'loop' || v.stopAt) return;
    const dur = pad.buffer.duration;
    const offset = this.padValue(pad, 'start') * dur;
    if (Math.abs(offset - v.offset) < 0.002) return;
    const { ctx } = this;
    const t = Math.max(ctx.currentTime + 0.01, v.startAt);
    let pos = v.synced ? this.padPos(v, t) + (offset - v.offset) : t > v.startAt ? Math.max(offset, this.padPos(v, t)) : offset;
    pos = v.synced ? ((pos % dur) + dur) % dur : Math.min(dur - 0.001, pos);
    const src = ctx.createBufferSource();
    src.buffer = pad.buffer;
    src.loop = true;
    src.loopStart = v.synced ? 0 : offset;
    src.loopEnd = dur;
    src.playbackRate.value = v.track.rate;
    const g = ctx.createGain();
    src.connect(g).connect(v.filter);
    const fade = 0.008;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(1, t + fade);
    const old = v.src, oldG = v.srcGain;
    old.onended = null;
    oldG.gain.setValueAtTime(1, t);
    oldG.gain.linearRampToValueAtTime(0, t + fade);
    try { old.stop(t + fade + 0.005); } catch { /* déjà arrêtée */ }
    src.onended = v.ended;
    src.start(t, pos);
    Object.assign(v, { src, srcGain: g, offset, track: { t, pos, rate: v.track.rate } });
  }

  // Début de la prochaine mesure ; sans boucle en cours, on démarre tout de suite.
  nextBar() {
    const t = this.ctx.currentTime + 0.01;
    // La grille est « occupée » si une boucle tourne ou si le séquenceur 909 joue.
    const looping = this.seqRunning || [...this.padVoices.values()].some(v => v.mode === 'loop');
    if (!looping || this.origin === null) { this.origin = t; return t; }
    if (this.tempo) return this.mapGrid(t, 4);
    const bar = 240 / this.bpm;
    return this.origin + Math.ceil((t - this.origin) / bar - 1e-6) * bar;
  }

  // Prochain multiple de `beats` temps sur la grille ; si rien ne tourne, maintenant (et la grille part de là).
  quantTime(beats) {
    const t = this.ctx.currentTime + 0.01;
    const busy = this.seqRunning || this.gridBusy() || this.padVoices.size > 0;   // un pad sonne encore (ou attend)
    if (!busy || this.origin === null) { this.origin = t; return t; }
    if (this.tempo) return this.mapGrid(t, beats);
    const q = (beats * 60) / this.bpm;
    return this.origin + Math.ceil((t - this.origin) / q - 1e-6) * q;
  }

  // Prochain instant de la grille (div = 16 pour les doubles-croches).
  gridTime(div) {
    const t = this.ctx.currentTime + 0.005;
    if (this.origin === null) { this.origin = t; return t; }
    if (this.tempo) return this.mapGrid(t, 4 / div);
    const step = 240 / this.bpm / div;
    return this.origin + Math.ceil((t - this.origin) / step - 1e-6) * step;
  }

  // --- Effets de performance ---
  rollOn(div) {
    const len = 240 / this.bpm / div;
    const t = this.gridTime(Math.max(16, div));
    const ramp = (param, v) => { param.setTargetAtTime(v, t, 0.002); };
    this.stDelay.delayTime.setValueAtTime(len, t);
    ramp(this.stIn.gain, 0);
    ramp(this.stFb.gain, 1);
    ramp(this.stWet.gain, 1);
    ramp(this.stDry.gain, 0);
  }

  rollOff() {
    const t = this.ctx.currentTime;
    for (const [g, v] of [[this.stDry, 1], [this.stWet, 0], [this.stFb, 0], [this.stIn, 1]]) {
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(v, t, 0.003);
    }
  }

  // Filtre qui se ferme (passe-bas) ou monte (passe-haut) sur une mesure tant qu'on tient.
  sweep(kind, on) {
    const t = this.ctx.currentTime;
    const f = kind === 'lp' ? this.perfLP.frequency : this.perfHP.frequency;
    const [rest, end] = kind === 'lp' ? [20000, 220] : [10, 2200];
    f.cancelScheduledValues(t);
    f.setValueAtTime(f.value, t);
    if (on) f.exponentialRampToValueAtTime(end, t + 240 / this.bpm);
    else f.setTargetAtTime(rest, t, 0.04);
  }

  // Ralentit tout jusqu'à l'arrêt, comme une platine qu'on coupe.
  tapeStop(duration = 0.9) {
    const t = this.ctx.currentTime;
    for (const v of this.padVoices.values()) {
      v.src.playbackRate.cancelScheduledValues(t);
      v.src.playbackRate.setValueAtTime(v.src.playbackRate.value, t);
      v.src.playbackRate.exponentialRampToValueAtTime(0.02, t + duration);
    }
    for (const voice of this.voices.values()) {
      for (const o of voice.oscs) {
        o.osc.frequency.cancelScheduledValues(t);
        o.osc.frequency.setValueAtTime(o.osc.frequency.value, t);
        o.osc.frequency.exponentialRampToValueAtTime(8, t + duration);
      }
    }
    setTimeout(() => { this.stopAllPads(); this.allNotesOff(); }, duration * 1000);
  }

  // Le synthé s'efface à chaque temps puis remonte (effet « sidechain »).
  setPump(on) {
    clearInterval(this._pumpTimer);
    const g = this.pumpGain.gain;
    const t0 = this.ctx.currentTime;
    g.cancelScheduledValues(t0);
    g.setTargetAtTime(1, t0, 0.02);
    if (!on) return;
    let next = this.gridTime(4);
    const schedule = () => {
      const beat = 60 / this.bpm;
      while (next < this.ctx.currentTime + 0.12) {
        g.setValueAtTime(1, next - 0.002);
        g.linearRampToValueAtTime(0.08, next + 0.004);
        g.setTargetAtTime(1, next + 0.02, beat * 0.22);
        next += beat;
      }
    };
    schedule();
    this._pumpTimer = setInterval(schedule, 25);
  }

  // --- Sampler ---
  padValue(pad, id) { return toValue(PAD_DEFS[id], pad.p[id]); }
  padMode(pad) { return MODES[this.padValue(pad, 'mode')]; }
  syncRate(pad, mode) { return mode === 'loop' && pad.bpm ? this.bpm / pad.bpm : 1; }

  // Son joué par un pad : celui du pad, ou pour un son en couches (pad.layers : [force][variante], voir js/app/sounds.js)
  // la couche de la force (vélocité) et la variante `variant` (sinon, au clavier : une sur deux, d'un coup à l'autre).
  padBuffer(index, pad, vel = 1, variant) {
    if (pad.layersFor !== pad.sampleId || !pad.layers?.length) { this.onPadLayers(pad); return pad.buffer; }
    const row = pad.layers[Math.min(pad.layers.length - 1, vel < 0.5 ? 0 : vel < 0.85 ? 1 : 2)];
    if (variant === undefined) { this.padTurn ??= new Map(); variant = this.padTurn.get(index) ?? 0; this.padTurn.set(index, variant + 1); }
    return row[variant % row.length] ?? pad.buffer;
  }

  // opts : { when, vel, oneShot, variant } — le séquenceur joue les pads à un instant précis, toujours en one-shot.
  playPad(index, pad, opts = {}) {
    if (!pad?.buffer) return;
    const mode = opts.oneShot ? 'oneshot' : this.padMode(pad);
    // Joué à la main (pas par la timeline ni le séquenceur) : départ et arrêt calés sur la grille choisie.
    const q = opts.when === undefined && !opts.oneShot ? this.padQuant : 0;
    if (mode === 'loop' && this.padVoices.has(index)) {
      const v = this.padVoices.get(index);
      if (!q) this.stopPad(index);
      else if (!(v.stopAt > this.ctx.currentTime)) this.stopPadAt(index, Math.max(this.quantTime(q), v.startAt + 0.01));
      return;
    }
    const { ctx } = this;
    const t = q ? this.quantTime(q) : Math.max(ctx.currentTime, opts.when ?? 0);
    this.stopPad(index, 0.005, t);

    const src = ctx.createBufferSource();
    const layered = pad.layersFor === pad.sampleId && !!pad.layers;
    src.buffer = this.padBuffer(index, pad, opts.vel ?? 1, opts.variant);
    const pitchRate = Math.pow(2, this.padValue(pad, 'pitch') / 12);
    src.playbackRate.value = pitchRate * this.syncRate(pad, mode);
    src.loop = mode === 'loop';
    const offset = this.padValue(pad, 'start') * src.buffer.duration;
    // Boucle calée au tempo : Début déplace le point de départ dans la boucle, qui garde toute sa longueur (elle reste
    // calée sur les mesures) ; boucle libre : elle reprend à partir de Début.
    const synced = src.loop && !!pad.bpm;
    if (src.loop) { src.loopStart = synced ? 0 : offset; src.loopEnd = src.buffer.duration; }
    const startAt = q ? t : src.loop ? this.nextBar() : t;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = this.padValue(pad, 'cutoff');
    const amp = ctx.createGain();
    // Son en couches : la force est déjà dans le son (plus doux, plus sombre) ; la vélocité n'en dose plus que la moitié.
    amp.gain.value = this.padValue(pad, 'volume') * (layered ? 0.5 + 0.5 * (opts.vel ?? 1) : opts.vel ?? 1);
    const pan = ctx.createStereoPanner();
    pan.pan.value = this.padValue(pad, 'pan');
    const dSend = ctx.createGain();
    dSend.gain.value = this.padValue(pad, 'dSend');
    const rSend = ctx.createGain();
    rSend.gain.value = this.padValue(pad, 'rSend');

    const srcGain = ctx.createGain();   // fondu de la source seule (changement de Début en cours de lecture)
    src.connect(srcGain).connect(filter).connect(amp).connect(pan).connect(opts.out ?? this.padOut(pad) ?? this.padBus);   // out : chaîne d'effets d'une piste
    pan.connect(dSend).connect(this.delayIn);
    pan.connect(rSend).connect(this.reverbIn);

    // startBeat : temps de la grille où la boucle démarre (pour placer ses kicks, voir js/sidechain.js).
    const startBeat = this.origin === null ? 0 : (startAt - this.origin) * this.bpm / 60;
    const voice = { src, srcGain, amp, filter, pan, dSend, rSend, mode, pitchRate, syncBpm: src.loop ? pad.bpm : 0, pad, startBeat, startAt,
      offset, synced, track: { t: startAt, pos: offset, rate: src.playbackRate.value } };
    voice.ended = () => {
      if (this.padVoices.get(index) === voice) {
        this.padVoices.delete(index);
        this.onPadState(index, false);
      }
    };
    src.onended = voice.ended;
    src.start(startAt, offset);
    this.padVoices.set(index, voice);
    this.onPadState(index, true, mode);
    // En attente du départ : l'affichage repasse en « joue » à l'instant où le son part.
    if (startAt > ctx.currentTime + 0.02) setTimeout(() => { if (this.padVoices.get(index) === voice) this.onPadState(index, true, mode); }, (startAt - ctx.currentTime) * 1000 + 5);
    return voice;
  }

  // Arrêt programmé à l'instant `when` (grille) : la voix reste là jusqu'à cet instant (le pad clignote en attendant).
  stopPadAt(index, when, fade = 0.01) {
    const v = this.padVoices.get(index);
    if (!v) return;
    v.stopAt = when;
    v.amp.gain.cancelScheduledValues(when);
    v.amp.gain.setValueAtTime(v.amp.gain.value, when);
    v.amp.gain.linearRampToValueAtTime(0, when + fade);
    try { v.src.stop(when + fade + 0.01); } catch { /* déjà arrêtée */ }
    this.onPadState(index, true, v.mode);
    setTimeout(() => {
      if (this.padVoices.get(index) !== v) return;
      this.padVoices.delete(index);
      this.onPadState(index, false);
    }, (when - this.ctx.currentTime) * 1000 + 5);
  }

  // Coupe une voix de pad précise, même si un coup plus récent du même pad l'a remplacée
  // (la timeline programme d'avance tous les coups d'un cycle : ils doivent tous se taire à l'arrêt).
  stopVoice(v, fade = 0.01) {
    const t = this.ctx.currentTime;
    try {
      v.amp.gain.cancelScheduledValues(t);
      v.amp.gain.setValueAtTime(v.amp.gain.value, t);
      v.amp.gain.linearRampToValueAtTime(0, t + fade);
      v.src.stop(t + fade + 0.01);
    } catch { /* déjà terminée */ }
  }

  releasePad(index) {
    const v = this.padVoices.get(index);
    if (!v || v.mode !== 'hold') return;
    // Calé : le son tenu s'arrête sur la grille, au plus tôt une division après son départ.
    if (this.padQuant) this.stopPadAt(index, Math.max(this.quantTime(this.padQuant), v.startAt + (this.padQuant * 60) / this.bpm));
    else this.stopPad(index);
  }

  stopPad(index, fade = 0.03, when) {
    const v = this.padVoices.get(index);
    if (!v) return;
    this.padVoices.delete(index);
    const t = Math.max(this.ctx.currentTime, when ?? 0);
    v.amp.gain.cancelScheduledValues(t);
    v.amp.gain.setValueAtTime(v.amp.gain.value, t);
    v.amp.gain.linearRampToValueAtTime(0, t + fade);
    v.src.stop(t + fade + 0.01);
    this.onPadState(index, false);
  }

  stopAllPads() {
    for (const i of [...this.padVoices.keys()]) this.stopPad(i);
  }

  // Met à jour en direct la voix d'un pad pendant qu'on tourne un potentiomètre.
  updatePadVoice(index, pad) {
    const v = this.padVoices.get(index);
    if (!v) return;
    const t = this.ctx.currentTime;
    v.pitchRate = Math.pow(2, this.padValue(pad, 'pitch') / 12);
    this.retrack(v, t, v.pitchRate * (v.syncBpm ? this.bpm / v.syncBpm : 1));
    v.src.playbackRate.setTargetAtTime(v.track.rate, t, 0.01);
    this.movePadStart(index, pad);
    v.filter.frequency.setTargetAtTime(this.padValue(pad, 'cutoff'), t, 0.02);
    v.amp.gain.setTargetAtTime(this.padValue(pad, 'volume'), t, 0.02);
    v.pan.pan.setTargetAtTime(this.padValue(pad, 'pan'), t, 0.02);
    v.dSend.gain.setTargetAtTime(this.padValue(pad, 'dSend'), t, 0.02);
    v.rSend.gain.setTargetAtTime(this.padValue(pad, 'rSend'), t, 0.02);
  }
}
