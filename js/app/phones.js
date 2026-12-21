// Sorties DJ (ligne « Casque » de la fenêtre Platines) : où sortent le casque (pré-écoute, js/cue-out.js) et le master.
// state.decks.cueSink : '' = automatique (sorties 3-4 de la sortie de Windows si c'est une carte de contrôleur DJ à
// 4 canaux et qu'un contrôleur est branché), 'off', 'same' (sorties 3-4 de la sortie de Windows), ou l'identifiant
// d'une autre carte son. state.decks.masterSink : '' = sortie de Windows, ou l'identifiant d'une autre carte.
// Montage type sous Firefox (qui ne sait envoyer que de la stéréo vers une autre carte) : la carte du contrôleur DJ est
// la sortie de Windows (casque sur ses sorties 3-4), le master part vers une autre carte (la télé en HDMI).
// L'identifiant d'une carte est propre au site et gardé ; Firefox demande de la choisir une fois (fenêtre du
// navigateur), puis la retrouve en général au premier clic dans la page.
import { t } from '../i18n.js';
import { $, decks, state } from './core.js';
import { toast } from './misc.js';
import { save } from './save.js';

let djConnected = false;
const problems = { cue: '', master: '' };   // la carte choisie n'a pas pu s'ouvrir (message affiché)
let retryArmed = false;
const md = () => navigator.mediaDevices;
const isCard = v => !!v && v !== 'off' && v !== 'same';

/** Contrôleur DJ branché ou débranché (mode automatique). */
export function phonesDj(on) {
  djConnected = on;
  if (!state.decks.cueSink) applyCue();
}

async function applyCue() {
  const co = decks?.cueOut;
  if (!co) return;
  const sink = state.decks.cueSink;
  problems.cue = '';
  if (sink === 'off' || (!sink && !djConnected)) co.stop();
  else if (!isCard(sink)) co.useSame();
  else {
    try { await co.useDevice(sink, state.decks.cuePair); } catch {
      problems.cue = t('deck.phones.lost', { name: state.decks.cueSinkLabel || '?' });
      armRetry();
    }
  }
  renderPhones();
}

async function applyMaster() {
  const mo = decks?.masterOut;
  if (!mo) return;
  const sink = state.decks.masterSink;
  problems.master = '';
  if (!sink) mo.stop();
  else {
    try { await mo.useDevice(sink); } catch {
      problems.master = t('deck.master.lost', { name: state.decks.masterSinkLabel || '?' });
      armRetry();
    }
  }
  renderPhones();
}

/** Applique les choix de sortie (casque et master). */
export async function applyPhones() {
  await applyMaster();
  await applyCue();
}

// Carte choisie lors d'une autre visite, que le navigateur ne laisse pas encore ouvrir : au premier clic dans la page,
// elle est redemandée (sans fenêtre si elle avait déjà été autorisée).
function armRetry() {
  if (retryArmed || !md()?.selectAudioOutput) return;
  retryArmed = true;
  window.addEventListener('pointerdown', async () => {
    retryArmed = false;
    for (const id of [state.decks.masterSink, state.decks.cueSink].filter(isCard)) {
      try { await md().selectAudioOutput({ deviceId: id }); } catch { /* refusé : le message reste */ }
    }
    await applyPhones();
  }, { once: true, capture: true });
}

// Liste des cartes son (celles que le navigateur montre : sous Firefox, celles déjà choisies).
async function outputs() {
  try { return (await md().enumerateDevices()).filter(d => d.kind === 'audiooutput' && d.deviceId && d.deviceId !== 'default'); } catch { return []; }
}

// Choix dans un des deux menus : which = 'cue' | 'master'.
async function choose(which, value) {
  const key = `${which}Sink`, labelKey = `${which}SinkLabel`;
  if (value === 'pick') {
    try {
      const dev = await md().selectAudioOutput();
      state.decks[key] = dev.deviceId;
      state.decks[labelKey] = dev.label.slice(0, 80);
    } catch { fillSinks(); return; }   // fenêtre fermée
  } else {
    state.decks[key] = value;
    const opt = $(`#deck-${which}-sink`).selectedOptions[0];
    if (isCard(value)) state.decks[labelKey] = opt?.textContent.slice(0, 80) ?? '';
  }
  save();
  fillSinks();
  if (which === 'master') {
    await applyMaster();
    if (decks.masterOut.active) toast(t('deck.master.ready', { name: state.decks.masterSinkLabel }), 3000);
  } else {
    await applyCue();
    const co = decks.cueOut;
    if (co.mode === 'device') toast(t('deck.phones.ready', { name: state.decks.cueSinkLabel, ch: co.sinkChannels >= 4 ? '3-4' : '1-2' }), 3000);
  }
}

export function buildPhones() {
  for (const which of ['cue', 'master']) {
    const sel = $(`#deck-${which}-sink`);
    sel.addEventListener('change', e => choose(which, e.target.value));
    sel.addEventListener('focus', fillSinks);
  }
  $('#deck-cue-pair').addEventListener('change', e => { state.decks.cuePair = e.target.value; save(); applyCue(); });
  $('#deck-cue-test').addEventListener('click', () => decks.cueOut.test());
  md()?.addEventListener?.('devicechange', fillSinks);
  fillSinks();
  applyPhones();
}

async function fillSinks() {
  const cards = await outputs();
  const fill = (which, first) => {
    const sel = $(`#deck-${which}-sink`);
    if (!sel) return;
    const cur = state.decks[`${which}Sink`] ?? '';
    const opts = [...first];
    const seen = new Set();
    for (const d of cards) { seen.add(d.deviceId); opts.push([d.deviceId, d.label || t('deck.phones.card')]); }
    if (isCard(cur) && !seen.has(cur)) opts.push([cur, state.decks[`${which}SinkLabel`] || t('deck.phones.card')]);
    if (md()?.selectAudioOutput) opts.push(['pick', t('deck.phones.pick')]);
    sel.innerHTML = '';
    for (const [v, l] of opts) sel.add(new Option(l, v));
    sel.value = cur;
  };
  fill('cue', [['', t('deck.phones.auto')], ['off', t('deck.phones.none')], ['same', t('deck.phones.same')]]);
  fill('master', [['', t('deck.master.windows')]]);
}

export function renderPhones() {
  const co = decks?.cueOut;
  const box = $('.deck-phones');
  if (!co || !box) return;
  $('#deck-cue-mix').value = state.decks.cueMix;
  $('#deck-cue-vol').value = state.decks.cueVol;
  box.classList.toggle('off', !co.active);
  $('#deck-cue-pair').value = state.decks.cuePair;
  $('#deck-cue-pair').hidden = co.mode !== 'device';
  $('#deck-cue-test').disabled = !co.active;
  const cueInfo = problems.cue
    || (co.mode === 'device' ? t('deck.phones.onDevice', { ch: co.sinkChannels >= 4 ? '3-4' : '1-2' })
      : co.mode === 'same' ? t('deck.phones.onSame')
        : state.decks.cueSink === 'same' || (!state.decks.cueSink && djConnected) ? t('deck.phones.noSame', { n: co.channels }) : '');
  $('#deck-phones-info').textContent = [problems.master, cueInfo].filter(Boolean).join(' · ');
}
