// Casque (pré-écoute DJ). Le casque mélange la pré-écoute des decks (bouton casque) et le master : CUE MIX va de la
// pré-écoute seule (0) au master seul (1), CUE GAIN règle son volume. Deux façons de le sortir :
// - 'device' : une autre carte son que celle du master (le master reste sur la sortie de Windows), par exemple celle
//   d'un contrôleur DJ. Le son passe par un flux vers un second contexte audio ouvert sur cette carte ; si elle a 4 canaux
//   (contrôleur DJ : 1-2 master, 3-4 casque), il part sur ses sorties 3-4 (ou 1-2, au choix), sinon sur 1-2. Sans
//   setSinkId sur l'AudioContext (Firefox), un élément <audio> joue un flux à 4 canaux (le casque sur 3-4).
// - 'same' : la sortie de Windows est elle-même une carte à 4 canaux : le master reste sur 1-2, le casque sur 3-4.

// Master sur une autre carte son que la sortie de Windows (par exemple la télé en HDMI, quand la sortie de Windows est la
// carte à 4 canaux d'un contrôleur DJ, pour son casque). Firefox ne sait pas ouvrir le contexte audio sur une autre
// carte : le master y part par un flux joué par un élément <audio> (stéréo), avec un petit retard.
export class MasterOut {
  /** speakers : le nœud qui mène le master (et le métronome) aux haut-parleurs. */
  constructor(ctx, speakers) {
    this.ctx = ctx;
    this.speakers = speakers;
    this.el = null;
    this.dest = null;
  }

  get active() { return !!this.el; }

  stop() {
    if (!this.el) return;
    this.el.pause();
    this.el.srcObject = null;
    this.el = null;
    this.speakers.disconnect();
    this.speakers.connect(this.ctx.destination);
  }

  /** Lève une erreur si la carte ne peut pas s'ouvrir (le master reste alors sur la sortie de Windows). */
  async useDevice(deviceId) {
    this.stop();
    this.dest ??= this.ctx.createMediaStreamDestination();
    const el = new Audio();
    el.srcObject = this.dest.stream;
    await el.setSinkId(deviceId);
    await el.play();
    this.speakers.disconnect();
    this.speakers.connect(this.dest);
    this.el = el;
  }
}

export class CueOut {
  /** master : le signal du master (après le limiteur) ; cue : la somme des pré-écoutes. */
  constructor(ctx, master, cue) {
    this.ctx = ctx;
    this.cueG = ctx.createGain();
    this.masterG = ctx.createGain();
    this.vol = ctx.createGain();
    cue.connect(this.cueG).connect(this.vol);
    master.connect(this.masterG).connect(this.vol);
    this.mode = 'off';        // 'off' | 'same' | 'device'
    this.sinkChannels = 0;    // canaux de la carte du casque (mode 'device')
    this.route = null;        // nœuds et contexte du mode en cours
  }

  get active() { return this.mode !== 'off'; }
  /** Canaux de la sortie de Windows. */
  get channels() { return this.ctx.destination.maxChannelCount || 2; }

  stop() {
    const r = this.route;
    this.route = null;
    this.mode = 'off';
    this.sinkChannels = 0;
    if (!r) return;
    try { this.vol.disconnect(r.input); } catch { /* déjà débranché */ }
    r.merge?.disconnect();
    if (r.ctx) r.ctx.close().catch(() => {});
    if (r.el) { r.el.pause(); r.el.srcObject = null; }
    if (r.same) { const d = this.ctx.destination; d.channelCount = 2; d.channelInterpretation = 'speakers'; }
  }

  /** Casque sur les sorties 3-4 de la sortie de Windows, si elle a exactement 4 canaux (carte de contrôleur DJ). */
  useSame() {
    this.stop();
    if (this.channels !== 4) return false;
    const d = this.ctx.destination;
    d.channelCount = 4;
    d.channelCountMode = 'explicit';
    d.channelInterpretation = 'discrete';
    const split = this.ctx.createChannelSplitter(2), merge = this.ctx.createChannelMerger(4);
    this.vol.connect(split);
    split.connect(merge, 0, 2);
    split.connect(merge, 1, 3);
    merge.connect(d);
    this.route = { input: split, merge, same: true };
    this.mode = 'same';
    return true;
  }

  /** Casque sur une autre carte son (deviceId de enumerateDevices / selectAudioOutput). Lève une erreur si refusé. */
  async useDevice(deviceId, pair = '34') {
    this.stop();
    const dest = this.ctx.createMediaStreamDestination();
    const route = { input: dest };
    const quad = pair === '34' && typeof AudioContext.prototype.setSinkId !== 'function';
    if (quad) {   // élément <audio> : le flux porte déjà les 4 canaux, le casque sur 3-4
      dest.channelCount = 4;
      dest.channelCountMode = 'explicit';
      dest.channelInterpretation = 'discrete';
      const split = this.ctx.createChannelSplitter(2), merge = this.ctx.createChannelMerger(4);
      split.connect(merge, 0, 2);
      split.connect(merge, 1, 3);
      merge.connect(dest);
      route.input = split;
      route.merge = merge;
    }
    this.vol.connect(route.input);
    this.route = route;
    try {
      if (typeof AudioContext.prototype.setSinkId === 'function') {
        const ctx = route.ctx = new AudioContext({ latencyHint: 'interactive' });
        await ctx.setSinkId(deviceId);
        const src = ctx.createMediaStreamSource(dest.stream);
        const n = ctx.destination.maxChannelCount || 2;
        if (n >= 4 && pair === '34') {
          ctx.destination.channelCount = 4;
          ctx.destination.channelCountMode = 'explicit';
          ctx.destination.channelInterpretation = 'discrete';
          const split = ctx.createChannelSplitter(2), merge = ctx.createChannelMerger(4);
          src.connect(split);
          split.connect(merge, 0, 2);
          split.connect(merge, 1, 3);
          merge.connect(ctx.destination);
        } else src.connect(ctx.destination);
        await ctx.resume();
        this.sinkChannels = n >= 4 && pair === '34' ? 4 : 2;
      } else {
        const el = route.el = new Audio();
        el.srcObject = dest.stream;
        await el.setSinkId(deviceId);
        await el.play();
        this.sinkChannels = quad ? 4 : 2;
      }
    } catch (err) {
      this.stop();
      throw err;
    }
    this.mode = 'device';
    return true;
  }

  /** Deux bips dans le casque seulement (pour vérifier la sortie). */
  test() {
    const c = this.ctx, now = c.currentTime;
    for (const [at, f] of [[0, 880], [0.35, 1320]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0, now + at);
      g.gain.linearRampToValueAtTime(0.3, now + at + 0.01);
      g.gain.setTargetAtTime(0, now + at + 0.2, 0.03);
      o.connect(g).connect(this.vol);
      o.start(now + at);
      o.stop(now + at + 0.4);
    }
  }

  /** mix 0..1 (pré-écoute -> master), vol 0..1. */
  set(mix, vol) {
    const now = this.ctx.currentTime;
    this.cueG.gain.setTargetAtTime(Math.cos(mix * Math.PI / 2), now, 0.02);
    this.masterG.gain.setTargetAtTime(Math.sin(mix * Math.PI / 2), now, 0.02);
    this.vol.gain.setTargetAtTime(vol * vol, now, 0.02);
  }
}
