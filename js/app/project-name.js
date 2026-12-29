// Nom du projet (en haut de la page) : il est enregistré avec le projet et préfixe tous les fichiers exportés,
// par exemple « monprojet.20261229-153012.ravebench », « monprojet.morceau.20261229-153012.ravebench »,
// « monprojet.20261229-153012.wav ». Sans nom : « ravebench.… ».
import { stamp } from '../recorder.js';
import { $, state } from './core.js';
import { saveSettings } from './save.js';

/** Nom tel qu'il est gardé : sans caractères interdits dans un nom de fichier, 60 caractères au plus. */
export const cleanProjectName = v => String(v ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);

// Partie d'un nom de fichier : espaces en tirets, sans point (le point sépare les parties).
const filePart = v => cleanProjectName(v).replace(/\./g, '').replace(/\s+/g, '-').replace(/^-+|-+$/g, '');

/** Nom d'un fichier exporté : nom du projet, parties facultatives (type de fichier…), date et heure, extension. */
export function exportName(ext, ...parts) {
  return [filePart(state.projectName) || 'ravebench', ...parts.map(filePart).filter(Boolean), stamp()].join('.') + ext;
}

/** Projet ouvert sans nom enregistré : le nom vient du fichier (« monprojet.2026….ravebench » -> « monprojet »). */
export function nameFromFile(fileName) {
  const first = String(fileName).split('.')[0];
  return /^ravebench(-|$)/i.test(first) ? '' : cleanProjectName(first);
}

export function buildProjectName() {
  const input = $('#project-name');
  input.value = state.projectName;
  input.addEventListener('input', () => { state.projectName = cleanProjectName(input.value); saveSettings(); });
  input.addEventListener('change', () => { input.value = state.projectName; });
  input.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') input.blur(); });
}
