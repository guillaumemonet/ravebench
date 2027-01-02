// Ravebench : point d'entrée. Crée les moteurs audio au clic sur « Démarrer » et construit l'interface ;
// le reste de l'application est dans js/app/ (un module par domaine).
import { Acid303 } from './acid.js';
import { APC } from './apc.js';
import { Engine } from './audio.js';
import { Decks } from './decks.js';
import { CueOut, MasterOut } from './cue-out.js';
import { lang, t } from './i18n.js';
import { renderDefaultKit } from './kit.js';
import { Mixer, setInsertBpm, setInsertIr, setInsertOrigin } from './mixer.js';
import { OscSynth, oscValues } from './osc.js';
import { KickSynth } from './kicksynth.js';
import { Patch } from './patch.js';
import { Performer } from './performer.js';
import { presetById } from './presets.js';
import { Recorder, download } from './recorder.js';
import { Sidechain } from './sidechain.js';
import { Timeline } from './timeline.js';
import { StepSeq } from './stepseq.js';
import { TR808 } from './tr808.js';
import { TR909 } from './tr909.js';
import { WindowManager } from './windows.js';
import { buildAcid } from './app/acid-ui.js';
import { onPadState, setPage } from './app/actions.js';
import { bindController, renderLeds, setStatus } from './app/controller.js';
import {
  $, acid, acidSt, apc, decks, drumSt, seqSt, drum, drum808, engine, kickSynth, libAdded, mixer, oscSynth, padKey, patch, performer, provide, sidechain, state, stepSeq, timeline,
  viz, wm
} from './app/core.js';
import { buildCurve } from './app/curve-ui.js';
import { buildDecks } from './app/decks-ui.js';
import { buildProjectName } from './app/project-name.js';
import { FILE_TOOLS, bindFiles, bindKits, openFile, kitExportBank, kitImport, sampleIdsOf, saveFile } from './app/files.js';
import { FILE_EXT, packFile } from './project.js';
import { buildFreeze } from './app/freeze.js';
import { buildMidiOut } from './app/midi-out-ui.js';
import { buildBreizh } from './app/breizh-ui.js';
import { buildBankMgr, mgrBank } from './app/banks-ui.js';
import { buildBuildup } from './app/buildup-ui.js';
import { buildStart } from './app/start-ui.js';
import { buildToolPresets } from './app/tool-presets.js';
import { buildVoiceWin } from './app/voice-ui.js';
import { buildTextureWin } from './app/texture-ui.js';
import { buildGrainWin } from './app/grain-ui.js';
import { buildMotifButtons } from './app/motifs-ui.js';
import { buildTuneWin } from './app/tune-ui.js';
import { buildGen, presetPatch } from './app/gen.js';
import { buildKick } from './app/kick-ui.js';
import { applyGlobals, buildKnobRow, pageForWindow, renderPages } from './app/knobs.js';
import { APC_DEVICE, buildDevices, deviceInst } from './app/devices.js';
import { buildLibrary } from './app/library-ui.js';
import { buildCpu, buildMetro } from './app/metro-ui.js';
import { drawMeter, renderAll, toast } from './app/misc.js';
import { buildBuses } from './app/buses-ui.js';
import { buildMasking } from './app/masking-ui.js';
import { buildInput } from './app/audio-input.js';
import { buildLauncher } from './app/launcher.js';
import { buildMarkers } from './app/markers.js';
import { buildTempoPoints } from './app/tempo-points.js';
import { buildMaster } from './app/master-ui.js';
import { exportMidi } from './app/midi-files.js';
import { initMidi } from './app/midi-ui.js';
import { buildMixer } from './app/mixer-ui.js';
import { buildOsc, oscFor, setKeys } from './app/osc-ui.js';
import { buildBanks, buildEditor, buildPads } from './app/pads.js';
import { buildPatch } from './app/patch-ui.js';
import { buildPerf } from './app/perf-fx.js';
import { bindComputerKeyboard, buildPiano } from './app/piano.js';
import { buildPluginBar, onWindowToggle } from './app/plugins.js';
import { buildDrumPresets, buildKickPresets } from './app/presets-bar.js';
import { buildRoll } from './app/roll-ui.js';
import { bindSaveFlush, restore, save } from './app/save.js';
import { buildScenes } from './app/scenes.js';
import { bufferCache, loadPad, loadSound, padLayers, rowKey, rowPad } from './app/sounds.js';
import { needsWarp, warpedBuffer } from './app/warp.js';
import { buildSidechain, clipKicks, isDuckedSound, padCat, padLoopKicks, soundKicks } from './app/sidechain-ui.js';
import { buildPresets } from './app/synth-ui.js';
import { bindTempo } from './app/tempo.js';
import { buildTl, clipBuffer, loadTlBuffers, tlRec } from './app/tl.js';
import { tlRecordArpNote, tlRecordNote } from './app/tl-record.js';
import { buildDrum, onDrumStep, renderTr } from './app/drum-ui.js';
import { buildSeq, onSeqStep, renderSeq, seqHit } from './app/seq-ui.js';
import { buildSlicer } from './app/slicer-ui.js';
import { cleanRecordings, initHistory } from './app/undo.js';
import { buildViz } from './app/viz-ui.js';
import * as store from './storage.js';

// ---------- Démarrage ----------

$('#start-btn').addEventListener('click', () => start().catch(err => {
  console.error(err);
  $('#start-msg').textContent = t('start.error', { msg: err.message });
  startRescue();
}));

// Démarrage en échec (sauvegarde abîmée, par exemple) : récupérer la sauvegarde telle quelle dans un fichier,
// ou repartir d'un projet vide en gardant l'ancienne de côté dans le navigateur.
async function startRescue() {
  if ($('#start-rescue')) return;
  const [main, mine] = await Promise.all([store.loadState(), store.loadMine()]).catch(() => [null, null]);
  const box = document.createElement('div');
  box.id = 'start-rescue';
  const exp = Object.assign(document.createElement('button'), { textContent: t('start.rescueExport'), title: t('start.rescueExport.title') });
  exp.dataset.icon = 'download';
  exp.disabled = !main && !mine;
  exp.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify({ format: 'ravebench-raw-save', saved: new Date().toISOString(), main, mine })], { type: 'application/json' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `ravebench-${t('start.rescueSlug')}.json` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  });
  const fresh = Object.assign(document.createElement('button'), { textContent: t('start.rescueFresh'), title: t('start.rescueFresh.title') });
  fresh.dataset.icon = 'reset';
  fresh.addEventListener('click', async () => {
    if (!confirm(t('start.rescueFresh.confirm'))) return;
    await store.setAsideState();
    location.reload();
  });
  box.append(exp, fresh);
  $('#start-msg').after(box);
}

// Sauvegarde mise de côté (« Démarrer avec un projet vide ») : la reprendre (la sauvegarde courante est mise de côté à
// sa place), l'exporter en fichier projet avec ses sons, ou la supprimer. Ses sons restent gardés tant qu'elle existe.
async function showAside() {
  $('#start-aside')?.remove();
  const [aside] = await store.listAside().catch(() => []);
  if (!aside) return;
  const box = document.createElement('div');
  box.id = 'start-aside';
  const when = new Date(aside.date);
  const info = Object.assign(document.createElement('p'), { className: 'hint',
    textContent: t('start.aside', { date: Number.isNaN(+when) ? aside.date : when.toLocaleString(lang) }) });
  const mk = (key, icon, fn) => {
    const b = Object.assign(document.createElement('button'), { textContent: t(key), title: t(`${key}.title`) });
    b.dataset.icon = icon;
    b.addEventListener('click', fn);
    return b;
  };
  const back = mk('start.asideRestore', 'undo', async () => {
    if (!confirm(t('start.asideRestore.confirm'))) return;
    await store.restoreAside(aside.key);
    location.reload();
  });
  const exp = mk('start.asideExport', 'download', async () => {
    const blob = await packFile('project', aside.state, sampleIdsOf(aside.state), id => store.loadSample(id));
    download(blob, `ravebench-${t('start.asideSlug')}${FILE_EXT}`);
  });
  const del = mk('start.asideDelete', 'trash', async () => {
    if (!confirm(t('start.asideDelete.confirm'))) return;
    await store.deleteAside(aside.key);
    showAside();
  });
  box.append(info, back, exp, del);
  $('#start-msg').after(box);
}
showAside();

async function start() {
  $('#start-btn').disabled = true;
  $('#start-msg').textContent = t('start.generating');
  provide({ engine: new Engine() });
  await engine.resume();
  await engine.initMaster();   // limiteur et compteur de sonie
  provide({ kit: await renderDefaultKit() });
  await restore();
  setInsertBpm(() => state.bpm);   // réverbes coupées net calées sur une fraction de temps
  setInsertOrigin(() => engine.origin ?? 0);   // LFO des inserts des voies du mixeur
  setInsertIr(id => bufferCache.get(id) ?? null, loadSound);   // réverbe : réponse chargée (son de l'utilisateur)
  bindSaveFlush();
  applyGlobals();
  engine.setBpm(state.bpm);
  engine.setMaster(state.master);
  engine.setVoice(presetById(state.preset).voice);
  engine.onPadState = onPadState;
  provide({ recorder: new Recorder(engine.ctx, engine.output) });
  provide({ drum: new TR909(engine, () => drumSt('tr')) });   // (ses motifs, ou le bloc TR ouvert dans sa fenêtre)
  drum.setVolume(state.tr.globals.volume);
  drum.onStep = step => onDrumStep('tr', step);
  drum.onPattern = () => { renderTr(); renderLeds(); save(); };
  provide({ drum808: new TR808(engine, () => drumSt('tr8')) });
  drum808.setVolume(state.tr8.globals.volume);
  drum808.onStep = step => onDrumStep('tr8', step);
  drum808.onPattern = () => { renderTr(); renderLeds(); save(); };
  provide({ stepSeq: new StepSeq(engine, () => seqSt()) });   // (ses motifs, ou le bloc séquenceur ouvert dans sa fenêtre)
  stepSeq.onHit = seqHit;
  stepSeq.onStep = onSeqStep;
  stepSeq.onPattern = () => { renderSeq(); save(); };
  stepSeq.onStop = () => renderSeq();   // bouton Lecture à jour (Panique, fin d'enregistrement, scène)
  // Toutes les sources passent par la table de mixage avant le master.
  provide({ mixer: new Mixer(engine, () => state.mix) });
  engine.padBus.disconnect();
  engine.padBus.connect(mixer.input('pads'));
  // Sidechain : le synthé et les sons mélodiques passent par des bus que les kicks font baisser.
  provide({ sidechain: new Sidechain(engine, () => state.sc) });
  engine.pumpGain.disconnect();
  engine.pumpGain.connect(sidechain.synth).connect(mixer.input('synth'));
  sidechain.pads.connect(engine.padBus);
  engine.padOut = pad => (isDuckedSound(pad.sampleId, padCat(pad)) ? sidechain.pads : engine.padBus);
  sidechain.onKick = time => viz?.kick(time);   // flash du visualiseur sur chaque kick
  drum.onKick = time => { sidechain.kick(time); tlRec?.audio.find(r => r.source === 'tr')?.kicks.push(time); };
  drum808.onKick = time => { sidechain.kick(time); tlRec?.audio.find(r => r.source === 'tr8')?.kicks.push(time); };
  sidechain.isRunning = () => timeline?.playing || drum.running || drum808.running || stepSeq.running || [...engine.padVoices.values()].some(v => v.mode === 'loop');
  sidechain.loopKicks = padLoopKicks;
  provide({ acid: new Acid303(engine, () => acidSt()) });   // (ses motifs, ou le bloc 303 ouvert dans sa fenêtre)
  acid.out.connect(sidechain.acid).connect(mixer.input('acid'));
  provide({ oscSynth: new OscSynth(engine.ctx, t => engine.bpmAtTime(t)) });
  oscSynth.setValues(oscValues(state.osc.params));
  oscSynth.out.connect(sidechain.osc).connect(mixer.input('osc'));
  await Decks.load(engine.ctx);
  provide({ decks: new Decks(engine, () => state.decks) });
  decks.out.connect(mixer.input('decks'));
  decks.cueOut = new CueOut(engine.ctx, engine.output, decks.cueIn);   // casque : sorties 3-4 d'une carte 4 canaux
  decks.updateXfade();
  decks.masterOut = new MasterOut(engine.ctx, engine.speakers);   // master sur une autre carte (casque sur la sortie de Windows)
  provide({ patch: new Patch(engine, mixer, () => state.patch) });   // sorties des voies -> master ou boîtes à effets
  engine.tempoHooks.push(at => patch.tempoChanged(at));   // points de tempo en lecture : delays et LFO des boîtes suivent
  drum.setDestinations(Object.fromEntries(['bd', 'snare', 'toms', 'hats', 'cym'].map(g => [g, mixer.input('tr')])));
  drum808.setDestinations({ all: mixer.input('tr8') });
  provide({ timeline: new Timeline(engine, () => state.tl, clipBuffer, mixer.input('tl')) });
  engine.gridBusy = () => timeline.playing;
  timeline.getPad = (b, i) => state.banks[b]?.[i];
  Object.assign(timeline, { rowPad, rowKey });   // lignes du séquenceur : leur propre son
  timeline.loadPad = loadPad;
  engine.onPadLayers = pad => { if (padLayers.has(pad.sampleId)) loadPad(pad); };   // couches d'un son (forces, variantes)
  timeline.padKey = padKey;
  timeline.getPatch = presetPatch;
  timeline.getOsc = clip => oscFor(clip, oscSynth);
  provide({ kickSynth: new KickSynth(engine.ctx, engine.padBus) });   // mélodies de kick : avec les pads
  timeline.getKick = clip => ({ synth: kickSynth, values: clip.kick });
  timeline.warpOf = (clip, buf, rate) => (needsWarp(clip, rate) ? warpedBuffer(clip, buf, rate) : null);   // « Garder la hauteur »
  sidechain.tl.connect(mixer.input('tl'));
  timeline.duckOutput = sidechain.tl;
  // Bus baissés par les kicks, pour la part du sidechain propre à chaque piste.
  for (const n of [engine.synthIn, engine.synthPost, oscSynth.out]) sidechain.register(n, 'synth');
  for (const n of [sidechain.tl, sidechain.pads]) sidechain.register(n, 'sample');
  timeline.sidechain = sidechain;
  timeline.isDucked = clip => isDuckedSound(clip.sampleId, clip.cat) && !clip.kickBeats;
  timeline.isKickPad = pad => padCat(pad) === 'kick' && !soundKicks(pad.sampleId);
  timeline.kicksOf = clipKicks;
  timeline.getDrumOut = id => mixer.input(id === 'tr8' ? 'tr8' : 'tr');   // blocs TR : voie TR-909 / TR-808 (comme les machines)
  timeline.getAcidOut = () => sidechain.acid;   // blocs 303 : voie TB-303 (après le volume de la 303 de la fenêtre)
  timeline.onKick = time => sidechain.kick(time);
  timeline.onHalt = () => sidechain.clear();
  // Le clavier passe par le mode accords / l'arpégiateur ; les notes produites s'enregistrent dans la timeline.
  provide({ performer: new Performer(engine, () => state.play) });
  performer.synth = () => (state.keys === 'osc' ? oscSynth : engine);
  performer.onNote = (note, vel, on) => tlRecordNote(note, on, vel);
  performer.onNoteAt = tlRecordArpNote;
  await loadTlBuffers();
  cleanRecordings();
  bindTempo();

  buildPads();
  buildBanks();
  buildEditor();
  buildKnobRow($('#pad-knobs'), 'pad');
  buildKnobRow($('#tr-knobs'), 'tr');
  buildKnobRow($('#tr8-knobs'), 'tr8');
  buildKnobRow($('#master-eq'), 'eq');
  buildKnobRow($('#master-fx'), 'fx');
  buildPiano();
  buildPresets();
  buildPerf();
  buildDrum('tr');
  buildDrum('tr8');
  buildSeq();
  buildSlicer();
  buildDrumPresets('tr');
  buildDrumPresets('tr8');
  buildAcid();
  buildKick();
  buildKickPresets();
  buildCurve();
  buildDecks();
  buildProjectName();
  buildOsc();
  buildViz();
  buildMetro();
  buildCpu();
  buildPatch();
  buildMixer();
  buildBuses();
  buildMasking();
  buildLauncher();
  buildInput();
  buildMaster();
  buildSidechain();
  buildTl();
  buildFreeze();
  buildMidiOut();
  buildMarkers();
  buildTempoPoints();
  $('#tl-midi').addEventListener('click', exportMidi);   // blocs de notes -> fichier .mid
  buildRoll();
  initHistory();
  buildGen();
  buildBreizh();
  buildBankMgr();
  buildBuildup();
  buildStart();
  buildToolPresets();
  buildVoiceWin();
  buildTextureWin();
  buildGrainWin();
  buildTuneWin();
  buildScenes();
  bindKits();
  bindFiles();
  bindComputerKeyboard();
  drawMeter();
  renderAll();
  // Fenêtres des outils : boutons enregistrer / ouvrir leurs réglages dans la barre de titre.
  // Barre de titre : 📂 / 💾 ouvrent et enregistrent les réglages de l'outil (fichier .ravebench) ; pour Pads et Banques, la banque (.apckit).
  const kitWin = id => id === 'pads' || id === 'banks';
  const kitBank = id => (id === 'banks' ? mgrBank() : state.bank);
  provide({ wm: new WindowManager(() => state.windows, save, onWindowToggle, {
    ids: new Set([...FILE_TOOLS, 'pads', 'banks']),
    save: id => (kitWin(id) ? kitExportBank(kitBank(id)) : saveFile(id)),
    open: id => (kitWin(id) ? kitImport(kitBank(id)) : openFile()),
    title: (id, kind) => (kitWin(id) ? t(kind === 'save' ? 'kit.exportBank.title' : 'kit.import.title') : null),
  }) });
  wm.onActive = id => {
    const page = pageForWindow(id);
    if (page && page !== state.page && deviceInst(APC_DEVICE) === 'auto') setPage(page);   // un APC associé à un instrument garde sa page
    if (id === 'piano' || id === 'osc') setKeys(id === 'osc' ? 'osc' : 'synth');   // le clavier joue le synthé de la fenêtre active
  };
  renderPages();
  $('#layout-reset').addEventListener('click', () => wm.reset());
  buildPluginBar();
  buildLibrary();
  buildMotifButtons();
  if (wm.isOpen('viz')) viz.addOutput($('#viz-canvas'), { preview: true });
  $('#start').classList.add('hidden');
  if (libAdded.length) toast(libAdded.map(a => t('lib.added', { name: a.name, n: a.bank })).join(' · '), 6000);

  provide({ apc: new APC() });
  bindController();
  buildDevices();
  initMidi();   // autres claviers et contrôleurs MIDI, MIDI learn (sans attendre l'APC)
  try {
    await apc.init();
  } catch (err) {
    setStatus(false, /permission|denied|not allowed/i.test(err.message) ? t('status.denied') : err.message);
  }
}
