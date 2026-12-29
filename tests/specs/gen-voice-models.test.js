// Voix neuronales : « Gilles » vient de la version medium (la low n'est plus en ligne), mais une copie low déjà dans le
// cache du navigateur reste utilisée (elle n'est jamais effacée) ; un téléchargement raté donne un message clair.
export default async function (t, A) {
  const g = A.VOICE_MODELS['fr-gilles'];
  t.eq(g.path, 'fr/fr_FR/gilles/medium/fr_FR-gilles-medium', 'Gilles : version medium');
  t.eq(g.legacy, ['fr/fr_FR/gilles/low/fr_FR-gilles-low'], 'ancienne version low gardée comme ancienne adresse');
  t.eq(g.mb, 61, 'taille annoncée : 61 Mo');

  const cache = await caches.open(A.VOICE_CACHE);
  const low = `${A.VOICES_URL}${g.legacy[0]}`;
  await cache.delete(`${low}.onnx`); await cache.delete(`${low}.onnx.json`);
  t.eq(await A.voicePath('fr-gilles'), g.path, 'sans copie en cache : la version medium');
  t.ok(!(await A.voiceCached('fr-gilles')), 'pas encore téléchargée');
  await cache.put(`${low}.onnx`, new Response(new Uint8Array([1, 2, 3])));
  t.eq(await A.voicePath('fr-gilles'), g.path, 'modèle low sans ses réglages : pas utilisé');
  await cache.put(`${low}.onnx.json`, new Response('{}'));
  t.eq(await A.voicePath('fr-gilles'), g.legacy[0], 'copie low complète en cache : elle est utilisée');
  t.ok(await A.voiceCached('fr-gilles'), 'et la voix est prête sans téléchargement');
  t.eq(await A.voicePath('fr-siwis'), A.VOICE_MODELS['fr-siwis'].path, 'les autres voix ne changent pas');
  t.ok(await cache.match(`${low}.onnx`), 'la copie low n’est pas effacée');
  await cache.delete(`${low}.onnx`); await cache.delete(`${low}.onnx.json`);

  // Téléchargement raté : statut connu (404, pas de réseau), message clair.
  const orig = window.fetch;
  try {
    window.fetch = async () => new Response('', { status: 404 });
    const e404 = await A.fetchCached('https://example.invalid/voix-404.onnx').catch(e => e);
    t.eq(e404.download?.status, 404, 'adresse disparue : erreur 404 reconnue');
    window.fetch = async () => { throw new TypeError('NetworkError'); };
    const eNet = await A.fetchCached('https://example.invalid/voix-net.onnx').catch(e => e);
    t.eq(eNet.download?.status, 0, 'pas de réseau reconnu');
  } finally { window.fetch = orig; }
  t.ok(/Gilles/.test(A.t('voice.dlGone', { name: 'Gilles' })) && /404/.test(A.t('voice.dlGone', { name: 'Gilles' })), 'message : la voix et l’erreur, en clair');
}
