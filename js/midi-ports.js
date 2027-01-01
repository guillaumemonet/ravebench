// Accès MIDI commun à tous les appareils (APC Key 25, contrôleurs DJ, claviers et autres) : un seul MIDIAccess,
// branchements et débranchements suivis de la même façon pour tous.
// - Un appareil branché alors que l'application tourne : ses ports arrivent souvent en plusieurs fois (entrée puis
//   sortie, nom définitif un peu après sous Windows). Chaque changement relance un examen groupé (80 ms), puis deux
//   examens de rattrapage (0,7 s et 2 s) ; ils ne coûtent rien quand rien n'a changé.
// - Les ports sont ouverts explicitement, et l'appareil n'est annoncé qu'une fois ses ports ouverts : ses LED et son
//   initialisation partent sur un port prêt. Un port qui refuse de s'ouvrir (occupé) est réessayé une fois.
// - Revenir sur l'onglet relance aussi un examen (un navigateur peut manquer un changement pendant la veille).
// - Firefox ne signale pas un appareil branché après coup (aucun « statechange » : seule une nouvelle demande d'accès
//   voit la nouvelle liste, d'où le rechargement de page qu'il fallait faire). Sous Firefox, la liste est donc
//   redemandée toutes les 2 s tant que l'onglet est visible ; si elle a changé, le nouvel accès remplace l'ancien.
//   Coût : une demande légère toutes les 2 s, aucun calcul audio ; rien dans les autres navigateurs.

export const APC_RE = /apc\s*key|apc\s*25|apckey/i;
/** Famille d'un port d'après son nom : 'apc' (APC Key 25) ou 'midi' (tous les autres, y compris les contrôleurs DJ). */
export const portFamily = name => (APC_RE.test(name) ? 'apc' : 'midi');

const listeners = new Set();
let access = null;
let pending = null;
let timers = [];
const serials = new WeakMap();   // objet port -> numéro : un port rebranché (nouvel objet, même id) compte comme nouveau
let serial = 0;
/** Clé d'un port (id, nom, objet) : deux examens qui donnent la même clé parlent du même port ouvert. */
export const portKey = p => { if (!serials.has(p)) serials.set(p, ++serial); return `${p.id}|${p.name}|${serials.get(p)}`; };

async function openPort(p) {
  if (p.connection === 'open') return true;
  try { await p.open(); return true; } catch {
    await new Promise(r => setTimeout(r, 400));
    try { await p.open(); return true; } catch { return false; }
  }
}

/** Ports branchés : { inputs, outputs } (état « connected »). */
export function connectedPorts() {
  if (!access) return { inputs: [], outputs: [] };
  const ok = p => p.state === 'connected';
  return { inputs: [...access.inputs.values()].filter(ok), outputs: [...access.outputs.values()].filter(ok) };
}

function notify() { for (const f of listeners) { try { f(); } catch (err) { console.error(err); } } }

// Examen groupé : ouvre les nouveaux ports, puis prévient les familles d'appareils.
function rescanSoon() {
  for (const id of timers) clearTimeout(id);
  timers = [80, 700, 2000].map(ms => setTimeout(rescan, ms));
}
let lastKey = '';
async function rescan(force = false) {
  const { inputs, outputs } = connectedPorts();
  const key = [...inputs, ...outputs].map(portKey).join();
  if (key === lastKey && !force) return;
  lastKey = key;
  await Promise.all([...inputs, ...outputs].map(openPort));
  if (key !== lastKey) return;   // un autre changement est arrivé pendant l'ouverture : son examen prévient
  notify();
}

/** Accès MIDI partagé (demandé une seule fois). Lève une erreur si le navigateur n'a pas le MIDI. */
export function midiAccess() {
  if (!navigator.requestMIDIAccess) return Promise.reject(new Error('no-webmidi'));
  pending ??= navigator.requestMIDIAccess({ sysex: false }).then(a => { useMidiAccess(a); startPoll(); return a; });
  return pending;
}

let watching = false;
/** Accès MIDI à utiliser (celui du navigateur, ou un accès simulé par les tests). */
export function useMidiAccess(a) {
  const prev = access;
  if (prev === a) return a;
  access = a;
  pending = Promise.resolve(a);
  lastKey = '';
  if (prev) {
    prev.removeEventListener('statechange', rescanSoon);
    // Les appareils passent sur les ports du nouvel accès ; les anciens sont refermés ensuite.
    setTimeout(() => { for (const p of [...prev.inputs.values(), ...prev.outputs.values()]) { p.onmidimessage = null; p.close?.().catch?.(() => {}); } }, 3000);
    rescanSoon();
  }
  a.addEventListener('statechange', rescanSoon);
  if (!watching) { watching = true; document.addEventListener('visibilitychange', () => { if (!document.hidden) rescanSoon(); }); }
  return a;
}

// Firefox : nouvelle demande d'accès toutes les 2 s (onglet visible) ; le nouvel accès n'est gardé que si la liste a changé.
export const POLL_MS = 2000;
const listOf = a => [...a.inputs.values(), ...a.outputs.values()].filter(p => p.state === 'connected').map(p => `${p.type}|${p.id}|${p.name}`).sort().join();
let polling = 0;
let busy = false;
/** Une vérification : true si la liste des appareils a changé (et le nouvel accès est en place). */
export async function pollMidi() {
  if (busy || !access || document.hidden) return false;
  busy = true;
  try {
    const a = await navigator.requestMIDIAccess({ sysex: false });
    if (a === access || listOf(a) === listOf(access)) return false;
    useMidiAccess(a);
    return true;
  } catch { return false; } finally { busy = false; }
}
function startPoll() {
  if (polling || !/firefox/i.test(navigator.userAgent)) return;
  polling = setInterval(pollMidi, POLL_MS);
}

/** Appelle `f` à chaque changement des appareils branchés (ports déjà ouverts). */
export function onPortsChange(f) { listeners.add(f); return () => listeners.delete(f); }

/** Réexamine tout de suite (après Reconnecter). */
export function rescanPorts() { return rescan(true); }
