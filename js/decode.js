// Décodage d'un fichier audio. Un mp3 précédé d'octets parasites (bourrage de zéros, reste d'étiquette) n'est pas
// reconnu par Firefox : en cas d'échec, le décodage reprend à la première trame mp3 valide (deux trames qui se suivent).

const BITRATES = {   // kbit/s : [MPEG-1][couche], [MPEG-2/2.5][couche] (couches 1, 2, 3)
  1: [[0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448], [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384], [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]],
  2: [[0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160], [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]],
};
const RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };

// Longueur (octets) de la trame mp3 qui commence en i, ou 0 si ce n'est pas un en-tête valide.
function frameLen(b, i) {
  if (i + 4 > b.length || b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return 0;
  const ver = (b[i + 1] >> 3) & 3, layer = (b[i + 1] >> 1) & 3;
  const br = b[i + 2] >> 4, sr = (b[i + 2] >> 2) & 3, pad = (b[i + 2] >> 1) & 1;
  if (ver === 1 || layer === 0 || br === 0 || br === 15 || sr === 3) return 0;
  const l = 4 - layer;   // 1, 2 ou 3
  const kbps = BITRATES[ver === 3 ? 1 : 2][l - 1][br], rate = RATES[ver][sr];
  if (l === 1) return Math.floor((12 * kbps * 1000) / rate + pad) * 4;
  const k = l === 3 && ver !== 3 ? 72 : 144;
  return Math.floor((k * kbps * 1000) / rate) + pad;
}

/** Début du son mp3 (après des octets parasites), ou -1 si rien trouvé (ou déjà au début). */
export function mp3Start(buf, limit = 1 << 20) {
  const b = new Uint8Array(buf);
  const end = Math.min(b.length - 4, limit);
  const n0 = frameLen(b, 0);
  if (n0 && frameLen(b, n0)) return -1;   // le son commence déjà au début
  for (let i = 1; i < end; i++) {
    const n = frameLen(b, i);
    if (n && frameLen(b, i + n) && frameLen(b, i + n + frameLen(b, i + n))) return i;
  }
  return -1;
}

/** Décode un fichier (ArrayBuffer, laissé intact) ; lève une erreur s'il est illisible. */
export async function decodeAudio(ctx, data) {
  try {
    return await ctx.decodeAudioData(data.slice(0));
  } catch (err) {
    const at = mp3Start(data);
    if (at <= 0) throw err;
    return ctx.decodeAudioData(data.slice(at));
  }
}
