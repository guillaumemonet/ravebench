// Autres appareils MIDI que l'APC Key 25 (claviers maîtres, contrôleurs) : notes, pédale de sustain, contrôleurs
// (potentiomètres, faders, boutons). Événements :
//   key { port, note, velocity (0..1), on }   pedal { on }   cc { port, ch, cc, value (0..127) }
//   program { port, ch, program (0..127), bank (sélection de banque CC0 / CC32 reçue avant : msb * 128 + lsb) }
//   button { port, ch, note, on }  (note assignée à une commande par le MIDI learn, ou note reçue pendant l'apprentissage)
//   realtime { port, byte, ms }  (horloge 0xF8, Start 0xFA, Continue 0xFB, Stop 0xFC)
//   raw { port, data }   connection { inputs: [noms], outputs: [noms] }
import { connectedPorts, midiAccess, onPortsChange, portFamily, rescanPorts } from './midi-ports.js';

export class MidiHub extends EventTarget {
  constructor() {
    super();
    this.access = null;
    this.inputs = [];
    this.outputs = [];   // sorties MIDI (autres que l'APC) : envoi de l'horloge
    this.learning = false;   // MIDI learn en cours : les notes servent à l'assignation, elles ne jouent pas
    this.isCommand = () => false;   // (port, canal, note) -> note assignée à une commande (elle ne joue pas) ; branché par l'application
    this.banks = new Map();   // « port:canal » -> [msb, lsb] de la dernière sélection de banque
  }

  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  async init() {
    if (!navigator.requestMIDIAccess) return;
    this.access = await midiAccess();   // accès partagé avec l'APC (js/midi-ports.js) : branchements suivis à chaud
    onPortsChange(() => this.scan());
    await rescanPorts();
    this.scan();
  }

  scan() {
    const ports = connectedPorts();
    const ins = ports.inputs.filter(p => portFamily(p.name) === 'midi');
    const outs = ports.outputs.filter(p => portFamily(p.name) === 'midi');
    const sig = list => list.map(p => `${p.id}|${p.name}`).join();
    if (sig(ins) === sig(this.inputs) && sig(outs) === sig(this.outputs)) return;
    this.outputs = outs;
    for (const p of this.inputs) p.onmidimessage = null;
    this.inputs = ins;
    for (const p of ins) {
      p.open().catch(() => {});
      p.onmidimessage = e => this.onMessage(p.name, e.data, e.timeStamp);
    }
    this.emit('connection', { inputs: ins.map(p => p.name), outputs: outs.map(p => p.name) });
  }

  // Reconnecter : ferme les ports puis les rouvre (un appareil qui ne répond plus, sans débrancher le câble).
  async reconnect() {
    if (!this.access) return;
    for (const p of [...this.inputs, ...this.outputs]) { if (p.onmidimessage) p.onmidimessage = null; try { await p.close(); } catch { /* déjà fermé */ } }
    this.inputs = [];
    this.outputs = [];
    await rescanPorts();
    this.scan();
  }

  onMessage(port, data, ms = performance.now()) {
    if (data[0] >= 0xf8) { this.emit('realtime', { port, byte: data[0], ms }); return; }   // horloge : pas dans le moniteur (24 par temps)
    this.emit('raw', { port, data: [...data] });
    const [st, d1, d2] = data;
    const type = st & 0xf0, ch = st & 0x0f;
    if (type === 0x90 || type === 0x80) {
      const on = type === 0x90 && d2 > 0;
      if (this.learning || this.isCommand(port, ch, d1)) { this.emit('button', { port, ch, note: d1, on }); return; }
      this.emit('key', { port, note: d1, velocity: on ? d2 / 127 : 0, on });
    } else if (type === 0xc0) {
      const [msb, lsb] = this.banks.get(`${port}:${ch}`) ?? [0, 0];
      this.emit('program', { port, ch, program: d1, bank: msb * 128 + lsb });
    } else if (type === 0xb0) {
      if (d1 === 64 && !this.learning) { this.emit('pedal', { on: d2 >= 64 }); return; }
      if (d1 === 0 || d1 === 32) {   // sélection de banque : gardée pour le prochain changement de son
        const b = this.banks.get(`${port}:${ch}`) ?? [0, 0];
        b[d1 === 0 ? 0 : 1] = d2;
        this.banks.set(`${port}:${ch}`, b);
      }
      this.emit('cc', { port, ch, cc: d1, value: d2 });
    }
  }
}
