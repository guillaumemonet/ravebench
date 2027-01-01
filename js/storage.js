// Sauvegarde locale (IndexedDB) : réglages + fichiers audio importés.

const DB_NAME = 'apc-studio';
let dbPromise;

function db() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('state');
      req.result.createObjectStore('samples');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx(store, mode, fn) {
  const d = await db();
  return new Promise((resolve, reject) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error ?? new Error('aborted'));   // disque plein : la transaction est annulée
  });
}

export const loadState = () => tx('state', 'readonly', s => s.get('main'));
export const saveState = state => tx('state', 'readwrite', s => s.put(state, 'main'));
export const loadSample = id => tx('samples', 'readonly', s => s.get(id));
export const saveSample = (id, sample) => tx('samples', 'readwrite', s => s.put(sample, id));
export const deleteSample = id => tx('samples', 'readwrite', s => s.delete(id));
export const listSampleIds = () => tx('samples', 'readonly', s => s.getAllKeys());
// Vos presets, courbes et sons (js/app/mine.js), gardés à part du projet.
// Autres valeurs rangées à part (dossier de musiques des platines : son accès et la liste de ses morceaux).
export const loadKey = key => tx('state', 'readonly', s => s.get(key));
export const saveKey = (key, value) => tx('state', 'readwrite', s => s.put(value, key));
export const loadMine = () => tx('state', 'readonly', s => s.get('mine'));
export const saveMine = mine => tx('state', 'readwrite', s => s.put(mine, 'mine'));
// Tout réinitialiser sauf ce qui est à vous : vos éléments et les sons de « keep ».
export async function clearProject(keep) {
  await tx('state', 'readwrite', s => s.delete('main'));
  const ids = await listSampleIds();
  await Promise.all(ids.filter(id => !keep.includes(id)).map(deleteSample));
}
// Démarrage impossible : la sauvegarde est mise de côté (« broken:<date> »), l'application repart d'un projet vide.
export async function setAsideState() {
  const main = await loadState();
  if (main) await tx('state', 'readwrite', s => s.put(main, `broken:${new Date().toISOString()}`));
  await tx('state', 'readwrite', s => s.delete('main'));
}
// Sauvegardes mises de côté, la plus récente d'abord : [{ key: 'broken:<date>', date, state }].
export async function listAside() {
  const keys = (await tx('state', 'readonly', s => s.getAllKeys())).filter(k => typeof k === 'string' && k.startsWith('broken:')).sort().reverse();
  return Promise.all(keys.map(async key => ({ key, date: key.slice(7), state: await tx('state', 'readonly', s => s.get(key)) })));
}
// Reprendre une sauvegarde mise de côté : elle redevient la sauvegarde courante, et la courante est mise de côté à sa place.
export async function restoreAside(key) {
  const aside = await tx('state', 'readonly', s => s.get(key));
  if (!aside) return;
  const main = await loadState();
  await tx('state', 'readwrite', s => {
    if (main) s.put(main, `broken:${new Date().toISOString()}`);
    s.put(aside, 'main');
    return s.delete(key);
  });
}
export const deleteAside = key => tx('state', 'readwrite', s => s.delete(key));
export const clearAll = () => Promise.all([
  tx('state', 'readwrite', s => s.clear()),
  tx('samples', 'readwrite', s => s.clear()),
]);
