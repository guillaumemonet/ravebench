// Bloc d'effet « glitch », dans le fil audio : le son passe dans une mémoire de 4 s ; à chaque tranche, une action tirée
// d'avance (fil principal, d'après la graine) : laisser passer, rejouer la tranche d'avant, la jouer à l'envers, une octave
// plus haut (deux fois, en boucle) ou plus bas (sa première moitié), ou la sauter (silence).
// Paramètres (programmés à l'échantillon près, même calcul en direct et à l'export) : `tick` change de valeur au début de
// chaque tranche (le processeur note où la tranche commence) ; `mode` = l'action de la tranche (0 passer, 1 rejouer,
// 2 envers, 3 octave haut, 4 octave bas, 5 sauter) ; `len` = longueur d'une tranche (s). Changement de tranche : fondu de
// 3 ms entre l'ancienne action et la nouvelle (pas de clic). Coût : quelques opérations par échantillon.

const MEM = 4, FADE = 0.003;

class GlitchProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: 'tick', defaultValue: 0, minValue: 0, maxValue: 1e6, automationRate: 'a-rate' },
      { name: 'mode', defaultValue: 0, minValue: 0, maxValue: 5, automationRate: 'a-rate' },
      { name: 'len', defaultValue: 0.125, minValue: 0.005, maxValue: 1.9, automationRate: 'k-rate' },
    ];
  }

  constructor() {
    super();
    this.size = Math.ceil(MEM * sampleRate);
    this.buf = [new Float32Array(this.size), new Float32Array(this.size)];
    this.w = 0;              // écriture (échantillons écrits depuis le début)
    this.tick = -1;
    this.mode = 0; this.start = 0;          // tranche en cours : action, échantillon de son début
    this.pmode = 0; this.pstart = 0;        // tranche d'avant (pour le fondu)
    this.fade = Math.max(1, Math.round(FADE * sampleRate));
  }

  // Échantillon du canal c pour l'action `mode` d'une tranche commencée à l'échantillon `start`, `pos` échantillons après
  // son début ; n = longueur d'une tranche. La tranche d'avant occupe les échantillons [start - n, start[ (déjà écrits).
  sample(c, mode, start, pos, n, x) {
    if (mode === 0) return x;
    if (mode === 5) return 0;
    let s;
    if (mode === 1) s = start - n + (pos % n);                     // rejouée, en boucle
    else if (mode === 2) s = start - 1 - (pos % n);                // à l'envers
    else if (mode === 3) s = start - n + ((2 * pos) % n);          // octave haut : deux fois plus vite, en boucle
    else s = start - n + (Math.floor(pos / 2) % n);                // octave bas : deux fois moins vite
    return this.buf[c][((s % this.size) + this.size) % this.size];
  }

  process(inputs, outputs, params) {
    const inp = inputs[0], out = outputs[0];
    const frames = out[0].length, ch = Math.min(2, out.length);
    const tick = params.tick, mode = params.mode;
    const n = Math.max(1, Math.min(this.size >> 1, Math.round(params.len[0] * sampleRate)));
    for (let i = 0; i < frames; i++) {
      const tk = tick.length > 1 ? tick[i] : tick[0];
      if (tk !== this.tick) {   // nouvelle tranche
        this.tick = tk;
        this.pmode = this.mode; this.pstart = this.start;
        this.mode = Math.round(mode.length > 1 ? mode[i] : mode[0]);
        this.start = this.w;
      }
      const pos = this.w - this.start, ppos = this.w - this.pstart, f = pos < this.fade ? pos / this.fade : 1;
      for (let c = 0; c < 2; c++) {
        const x = inp[Math.min(c, inp.length - 1)]?.[i] ?? 0;
        this.buf[c][this.w % this.size] = x;
        let y = this.sample(c, this.mode, this.start, pos, n, x);
        if (f < 1) y = y * f + this.sample(c, this.pmode, this.pstart, ppos, n, x) * (1 - f);
        if (c < ch) out[c][i] = y;
      }
      this.w++;
    }
    return true;
  }
}

registerProcessor('glitch', GlitchProcessor);
