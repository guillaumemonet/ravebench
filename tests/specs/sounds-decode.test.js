// mp3 précédé d'octets parasites (bourrage de zéros) : le début du son est retrouvé (Firefox ne le lit pas sinon).
import { mp3Start } from '/js/decode.js';

export const start = false;
export default async function (t) {
  const frame = () => { const f = new Uint8Array(417); f.set([0xff, 0xfb, 0x90, 0x00]); return f; };   // MPEG-1 couche 3, 128 kbit/s, 44,1 kHz
  const build = pad => { const b = new Uint8Array(pad + 417 * 4); for (let k = 0; k < 4; k++) b.set(frame(), pad + 417 * k); return b.buffer; };
  t.eq(mp3Start(build(1044)), 1044, 'bourrage de 1044 octets sauté');
  t.eq(mp3Start(build(0)), -1, 'son déjà au début : rien à sauter');
  const fake = new Uint8Array(3000); fake.set([0xff, 0xfb, 0x90, 0x00], 500);
  t.eq(mp3Start(fake.buffer), -1, 'en-tête isolé (pas de trame suivante) : ignoré');
}
