// Accès MIDI commun à tous les appareils (APC Key 25, contrôleurs DJ, claviers et autres) : un seul MIDIAccess,
// branchements et débranchements suivis de la même façon pour tous.
// - Un appareil branché alors que l'application tourne : ses ports arrivent souvent en plusieurs fois (entrée puis
//   sortie, nom définitif un peu après sous Windows). Chaque changement relance un examen groupé (80 ms), puis deux
//   examens de rattrapage (0,7 s et 2 s) ; ils ne coûtent rien quand rien n'a changé.
// - Les ports sont ouverts explicitement, et l'appareil n'est annoncé qu'une fois ses ports ouverts : ses LED et son
//   initialisation partent sur un port prêt. Un port qui refuse de s'ouvrir (occupé) est réessayé une fois.
// - Revenir sur l'onglet relance aussi un examen (un navigateur peut manquer un changement pendant la veille).

export const APC_RE = /apc\s*key|apc\s*25|apckey/i;
/** Famille d'un port d'après son nom : 'apc' (APC Key 25) ou 'midi' (tous les autres, y compris les contrôleurs DJ). */
export const portFamily = name => (APC_RE.test(name) ? 'apc' : 'midi');

const listeners = new Set();
let access = null;
let pending = null;
let timers = [];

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
  const key = [...inputs, ...outputs].map(p => `${p.id}|${p.name}`).join();
  if (key === lastKey && !force) return;
  lastKey = key;
  await Promise.all([...inputs, ...outputs].map(openPort));
  if (key !== lastKey) return;   // un autre changement est arrivé pendant l'ouverture : son examen prévient
  notify();
}

/** Accès MIDI partagé (demandé une seule fois). Lève une erreur si le navigateur n'a pas le MIDI. */
export function midiAccess() {
  if (!navigator.requestMIDIAccess) return Promise.reject(new Error('no-webmidi'));
  pending ??= navigator.requestMIDIAccess({ sysex: false }).then(useMidiAccess);
  return pending;
}

let watching = false;
/** Accès MIDI à utiliser (celui du navigateur, ou un accès simulé par les tests). */
export function useMidiAccess(a) {
  access = a;
  pending = Promise.resolve(a);
  lastKey = '';
  a.addEventListener('statechange', rescanSoon);
  if (!watching) { watching = true; document.addEventListener('visibilitychange', () => { if (!document.hidden) rescanSoon(); }); }
  return a;
}

/** Appelle `f` à chaque changement des appareils branchés (ports déjà ouverts). */
export function onPortsChange(f) { listeners.add(f); return () => listeners.delete(f); }

/** Réexamine tout de suite (après Reconnecter). */
export function rescanPorts() { return rescan(true); }
