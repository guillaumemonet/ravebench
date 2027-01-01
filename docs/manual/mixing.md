# Mixing and effects

← [Generator: chords and melody](generator.md) · [Contents](README.md) · [Live: turntables, scenes, visualizer](live.md) →

Effect designer, mixer and sidechain, patching effect boxes.

## Effect designer

[![Effect designer: starting shapes, the curve editor with its grid, depth and smoothing](../screenshots/curve-en.png)](../screenshots/curve-en.png)

Draw how a setting of a track moves over **1, 2 or 4 beats**: the shape repeats in a loop, locked to the tempo, for as long as its block lasts on the timeline (a sidechain pump made by hand, a trance gate, a filter wobble, a pan swing…).

- **Setting driven**: volume, low-pass filter, high-pass filter, pan, saturation, reverb send or delay send.
- **Editing**: click to add a point and drag it (snapped to the grid: 1/4, 1/8, 1/16, 1/32 and triplets; **Shift** = free), double-click or right-click a point to delete it. The **diamond** between two points bends the line (drag it up or down); double-click it for a **step**: the value holds until the next point.
- **Depth** brings the curve back towards "no effect" (shown dotted), **Smoothing** rounds off the steps so they never click. For the filters, the extreme cutoff and the resonance.
- **Listen** plays a library loop (drums, bass, strings or hoover) through the curve, with a playhead: every change is heard right away.
- **14 starting shapes**: sidechain pump, double pump, trance gate, 3-3-2 gate, stutter 1/32, breath, filter wobble, filter saw, high-pass sweep, ping-pong, pan swing, drive pulse, reverb tail, offbeat echo. Change one, then **Save to the library**: it becomes your curve.
- **On the timeline**: your curves are in the library, **Effects › Curves**. Drag one onto a track like any track effect, or click **On the timeline** (at the playhead, on the selected block's track). The block shows the shape. Changing your curve changes all its blocks at once, even while the song plays; double-click a curve block to open it in the designer.
- Your curves are saved with the project, travel inside song files and are in the WAV export and the stems.

## Mixer

[![Mixer: channels, insert effects, sidechain and the master chain with the LUFS loudness](../screenshots/mixer-en.png)](../screenshots/mixer-en.png)

One channel per tool: **Pads**, **Synth**, **TR-909**, **Timeline**, **TB-303**, **Decks**, **Oscillator synth** and **TR-808**, then the master (performance effects, master EQ and limiter). The level of each sound stays in its tool (pad volume, 909 instrument levels); the mixer balances the tools.

Each channel has insert effects (**+ FX**, up to 4, applied in order), reverb and delay sends, pan, a fader (0 dB at three quarters), **M**ute, **S**olo and a meter. Available effects:
- **Distortion**: drive and the 5 shapes of the 909. **Mix** (0 to 100 %, 100 % by default) makes it a parallel distortion: the dry sound stays and the distorted one is added, exactly in time with it (no need to double the track). **Asymmetry** (−100 to +100 %, 0 by default) tilts the curve: one side of the wave saturates before the other (even harmonics, a warmer, rougher grain); the offset it creates is removed afterwards. At 100 % and 0 nothing more is wired (existing distortions unchanged); Mix can be automated.
- **Multiband distortion**: the sound cut into 3 bands (**Low / mid** and **Mid / high** crossovers, Linkwitz-Riley filters whose sum stays flat), and for each band a **shape** (soft, hard, tube, fold, crush), an **amount** and a **level**. A kick body in *tube* under a *folded* grain on one track, for example. With the three amounts at zero and the levels at 0 dB the sound passes untouched (nothing is computed); the three levels can be automated. **Mix** and **Asymmetry** work as on the distortion; in parallel the dry sound goes through the same filters as the three bands, so dry and distorted stay in phase.
- **Transients**: shapes the attack and the body of each hit, whatever its level. **Attack** (−12 to +12 dB) raises or softens the first milliseconds, over the **Attack length** (1 to 50 ms): +3 dB on 8 ms gives a kick more punch without touching its tail. **Body** (−12 to +12 dB) raises or lowers what follows (the tail, the room). **Band**: the whole sound, or only the frequencies **From** … **To** (the rest passes untouched). At 0 dB and 0 dB nothing is wired (no cost); Attack and Body can be automated.
- **Comb**: a very short delay fed back into itself, which makes the sound ring at a pitch: metal, tube, robot voice. **Pitch** (30 Hz to 2 kHz, shown with its note), **Feedback** (−95 to +95 %: negative sounds hollow, an octave lower), **Damping** (the ringing gets duller as it repeats), **Mix**. **Pitch from**: *The Pitch setting*, or *The notes played* (on a timeline track, the comb follows each note of the note blocks). Mix at zero: the sound is untouched and nothing is wired. Pitch, Feedback and Mix can be automated.
- **Filter**: low-pass or high-pass, cutoff and resonance.
- **Compressor**: threshold, ratio and gain.
- **Reverb**: size and mix, and **Gate**: *Cut short* gives a gated reverb: each sound keeps its reverb for a **length** (50 to 800 ms) or a fraction of a beat (**Cut after**: 1/16, 1/8, dotted 1/8, 1/4, 1/2 note, at the song's tempo), then it closes in **Close** ms. The reverb's response itself is cut, so it is the same in playback and in the export and costs no more than an ordinary reverb. Off by default (existing reverbs unchanged). In a song with tempo points, the fractions of a beat use the song's base tempo. **Shimmer** (0 to 100 %, 0 by default) sends the reverb back into itself shifted by an **Interval** (octave up +12, fifth +7, octave down −12): the tail rises into a shining halo (or sinks for −12); the **Loop high cut** (1 to 16 kHz) keeps it from getting shrill. **Size** goes up to 10 s for long halls (automation keeps its former range, 0.3 to 6 s). At 0 % nothing is added (existing reverbs unchanged); Shimmer can be automated. **Place**: **Hall** (the reverb as before), **Dolmen** (stone, short, with clear first reflections), **Cave** (dark, with late echoes from far walls), **Nave** (a pre-delay, then long and smooth), **Plate** (bright and dense, no pre-delay); the size stays relative to the place. **Loaded response**: **Load a response (WAV)…** takes the recording of a real place (an impulse response); it is kept with your sounds and saved with the project (without the file, the hall is used).
- **EQ (3 bands)**: low, mid and high.
- **Moving notch**: a dip at one **Frequency**, its **Width** (0.1 to 4 octaves) and **Depth** (down to −60 dB, much deeper than the EQ). **LFO**: off, or a sweep over 1/4 to 32 bars locked to the song (same place in the bar when playing, looping or exporting), its **LFO sweep** in octaves. At 0 dB nothing is wired; Frequency, Width and Depth can be automated.
- **Formants**: the sound shaped like a vowel (three resonances of a voice): **Vowel** from A to E, I, O, U (or anywhere between two), **Resonance**, **Mouth** (man, woman, giant), **LFO** over 1/4 to 32 bars to move from vowel to vowel, **LFO sweep**, **Mix**. On tracks and buses. Mix at zero: nothing is wired; Vowel, Resonance and Mix can be automated.
- **Short echo**: a delay of the track itself, in **milliseconds** (10 to 500 ms; the delay of the mixer is a shared send locked to the tempo): **Feedback** (0 to 95 %), **Low cut** and **High cut** of the echo, **Mix**, **Ping-pong** (the repeats go left, right, left…). A vocal slapback: 80 to 120 ms, no feedback. Mix at zero: nothing is wired; Time, Feedback and Mix can be automated.
- **Parametric EQ**: to cut or raise a precise range (300 Hz in a bass, 3 kHz in a guitar that masks the vocal). A **low cut** and a **high cut** (frequency, slope of 12 or 24 dB per octave; fully left or right = off), then **4 bands**: **frequency** (20 Hz to 20 kHz), **gain** (±15 dB), **width (Q)** (0.3 = wide, 10 = very narrow) and **shape** (*bell*, *low shelf*, *high shelf*; the width only acts on the bell). The **curve** shows the EQ response, with the **spectrum** of the sound in grey behind it while it plays. Drag a point (frequency and gain), turn the wheel over it (width), double-click to flatten it; the **Low**, **1** to **4** and **High** buttons show the settings of that stage. A new EQ is flat and changes nothing (its filters are only wired when they act). The 3-band EQ stays, unchanged.
- **Amp**: a guitar amp, the same as in the guitar presets. **Gain** (from an almost clean guitar to metal distortion), **Bass**, **Mid**, **Treble**, **Presence** (the bite around 4 kHz), **Level**, and the **Cabinet**: *tight modern* (firm low end, steep cut around 5.5 kHz), *wide* (more open and rounder, cut around 4.8 kHz) or *no cabinet* (direct out). The distortion is computed at 4× the sample rate (no aliasing) and the cabinet cuts the fizz above 5 to 6 kHz; the level stays about the same when you raise the gain. It also works on a gabber bass or a synth.
- **Multiband (OTT)**, **Clipper** and **Stereo (mono bass)**: the same as in the master chain (see below), with the same settings. A clipper on the kick bus or on the kick track gives a louder kick without touching the rest; a stereo at 0 % width makes a track mono.

Double-click a control to reset it. On the APC, **Shift + track button 1 / 2 / 3 / 4** turns the knobs into the mixer's volumes / pans / delay sends / reverb sends: K1 = Pads, K2 = Synth, K3 = TR-909, K4 = Timeline, K5 = TB-303, K6 = Decks, K7 = Oscillator synth, K8 = master volume. The mixer settings are saved and included in session exports.

**Returns that step back while playing**: under the global effect knobs, **Delay steps back while playing** and **Reverb steps back while playing**. The effect return goes down by 10 dB while what is sent to it plays, and comes back in about 0.4 s in the gaps: the echoes and the reverb tail fill the holes without blurring the notes (the delay and reverb stay present without drowning a fast lead). Off by default; saved with the project and rendered in the export. In a stem, the return steps back on what the track itself sends (in the mix, on the sum of all sends).

### Sidechain

At the top of the mixer window. When it is **On**, every kick ducks the **synth** and the **oscillator synth** (keyboard, note and chord blocks), the **TB-303** and the **melodic sounds** (pads and timeline blocks in the Bass, Leads, Stabs / keys, Pads / strings and Voices categories), which then come back up smoothly: the track breathes with the kick. Kicks and drums are never ducked.

- **Triggered by**:
  - **Kicks**: the TR-909 bass drum, the kick pads and blocks, and the kicks of the Ravebench loops (their exact positions are stored in the library: a gallop, a roll or a build-up ducks on each of its kicks). A recording of the 909 in the timeline keeps the position of its kicks too.
  - **Every beat**: on each beat of the grid, for loops whose kicks are unknown (Sonic Pi loops, your own loops).
- **Depth** (how far the sound goes down) and **Release** (how long it takes to come back up); double-click to reset.
- **Ducks**: choose the synth, the melodic sounds, or both. The meter shows the ducking in real time.
- The ducking is scheduled at the exact time of each kick (on the audio clock), not detected afterwards: no delay, and it stays in time at any tempo.
- **Track by track**: the **Sidechain** knob of a timeline track sets how much of the ducking it gets: 100 % (default) = the full depth, 50 % = half as much, 0 % = the track no longer pumps (a pad that should stay put while the bass breathes).

### Ducking by another track

The **Ducking (by another track)** insert effect, on a timeline track or bus, lowers that sound when another track plays: the guitar steps back when the vocal sings, the pad makes room for the bass. The level of the source is followed continuously: the ducking starts around −40 dBFS and reaches the chosen depth as soon as the source plays clearly (−20 dBFS).

- **Source**: another track, or a bus (the sum of its tracks). The source is taken after its volume, before its mute button: a muted source still drives the ducking, and the stem of a ducked track holds the same ducking as the mix.
- **Depth** (0 to 24 dB), **Attack** (1 to 200 ms, how fast it goes down) and **Release** (10 ms to 1 s, how fast it comes back).
- **Lowered**: **Whole sound**, or **One band**: only the range **From** … **To** goes down (for example 200 Hz – 2 kHz: the guitar keeps its lows and its sparkle, only the part that masks the vocal steps back).
- With no source chosen, the effect does nothing. It is rendered in the export, the stems, the freeze and the render to audio of a track (the source tracks play there, muted).

### Buses

[![Buses window: buses with their insert effects, volume and tracks](../screenshots/buses-en.png)](../screenshots/buses-en.png)

The **Buses** window (plugin bar, Studio group) groups tracks of the timeline so you can process them together: all the drums through one compressor, all the leads through one reverb…

- **Send a track to a bus**: in the track's panel (dial button in its header), choose the **Bus** (A to H). The bus letter shows in the track header, and the bus lists its tracks.
- **Eight buses**: A to D are always shown; E to H appear as soon as they are used (a track, a name, an effect, a setting), or all at once with **Show the other buses**. A project saved with four buses opens unchanged, with E to H empty.
- Each bus has a **name**, up to 4 **insert effects** (EQ, compressor, distortion, filter, reverb, multiband, clipper, stereo), **pan**, **volume** and a meter; double-click a setting to reset it.
- **M** mutes every track of the bus, **S** solos it: only its tracks are heard (with the soloed tracks).
- A bus keeps sending each sound where its tracks sent it (synth, pads, sidechain path…): putting a track in a bus changes neither its level nor its sidechain, it only adds the bus processing.
- Sending a track to a bus can be undone with Ctrl+Z; buses are saved with the project and in song files, and the WAV export goes through them.

### Master chain and loudness

Below the mixer channels, the **master chain** processes everything that goes out, in this order:

- **Stereo**: puts the **bass in mono** and sets the **width** of the rest. In a club, the sound system is often mono in the low end: a slightly stereo kick or bass loses power there, and the compressors react better to the same low end on both channels. **Off by default.**
  - **Mono below** (20 to 300 Hz, 120 Hz by default): below this frequency the sound becomes mono (24 dB per octave slope). Above it, the stereo image does not move.
  - **Width** (0 to 200 %, 100 % by default): 0 % = all mono, 100 % = original width, 200 % = wider. Beyond about 130 %, keep an eye on the **phase**.
- **Master compressor**: threshold, ratio, knee, attack, release, makeup. Its starting settings are those of Ravebench's old limiter: an existing song sounds exactly the same. Lower the ratio (2 to 4) and raise the threshold for a gentler "glue" compressor.
- **Multiband (OTT-style)**: OTT-style multiband compression, the "everything loud and detailed" sound of hardcore and hardstyle. The sound is split into three bands (below 88 Hz, 88 Hz to 2.5 kHz, above 2.5 kHz); in each band, the parts above a threshold are pushed down and the quiet parts below another threshold are brought up (tails, reverbs, details), then the processed bands are blended with the untouched ones. **Off by default.**
  - **Depth** (0 to 100 %, 30 % when you turn it on): how much of the processed sound is blended in. At 0 % the sound passes untouched.
  - **Time** (×0.10 to ×5): scales the attack and release of the three bands together (shorter = more aggressive, longer = smoother).
  - **Up** / **Down** (0 to 100 %): how much upward and downward compression is applied. Down at 0 % = it only brings up the quiet parts.
  - **Output** (−12 to +12 dB): level after the multiband.
  - Very quiet sound (below about −70 dB: noise, silence) is never brought up.
- **Clipper**: shaves the peaks at the **ceiling**, before the limiter. A kick's peaks are very short: cutting them costs little to the ear and leaves the limiter much less to do, so the song gets louder and cleaner than by pushing the limiter alone. The clipping is computed at 4× the sample rate (less aliasing). **Off by default.**
  - **Drive** (0 to +12 dB, +3 dB by default): pushes the sound into the ceiling.
  - **Ceiling** (−12 to 0 dB, −0.5 dB by default): no peak goes beyond it.
  - **Softness** (0 to 100 %, 30 % by default): 0 % = hard clipping (cleanest on a kick), 100 % = round saturation that starts well below the ceiling.
  - Order: the multiband comes before the clipper (it shapes the bands, then the clipper shaves what sticks out), and the limiter last only catches what is left.
- **Limiter**: it looks 5 ms ahead so that **no sample goes over the ceiling** (−0.3 dB by default), without clipping. **Input gain** pushes the sound against the ceiling: it is the setting that makes the song louder. **Release**: how fast the gain comes back after a peak (longer = smoother, shorter = louder but more "pumping").
- **Loudness**: measured in **LUFS** (EBU R128), as streaming platforms do. **Momentary** (400 ms), **short term** (3 s), **integrated** (since the last **reset**), **peak** and the limiter's **gain reduction**. The bar shows the short-term loudness; the green zone is the target.
- **Phase**: the correlation between the two channels. +1 = mono, around +0.5 = a wide, healthy stereo, 0 = two unrelated channels; **below 0 (in red)**, parts of the sound cancel out when played in mono (club sound system, phone). Then lower the width or look for the effect that is too wide.
- **Target for hardcore**: about **−8 to −6 LUFS integrated**, peak at the ceiling. Raise the limiter input gain until you reach the zone, keeping an eye on the gain reduction: beyond 6 to 8 dB of constant reduction, the sound gets squashed. To go further cleanly, turn on the clipper (drive 3 to 6 dB) and let the limiter catch only a few dB; add some multiband (Depth 20 to 40 %) for density.
- Each **On / Off** button bypasses its stage; double-click a setting to reset it. The chain is saved with the project and in the mixer settings file, and the **WAV export** goes through it.

### Masking

The **Masking** window (plugin bar, Studio group): where the mix gets cluttered. For a passage, it measures the level of each track in 6 bands: **sub** (30–90 Hz), **low** (90–250), **low mid** (250–600), **mid** (600–2000), **presence** (2000–6000) and **high** (6000–16000 Hz).

- Choose the passage: **From bar … to …** (by default, 8 bars from the playhead), or a passage between two markers. Click **Analyse**: each track playing in the passage is rendered offline, like its stem (its volume, effects, buses, the sidechain), one after the other; the window shows the progress and **Stop** ends the analysis. One bar before the passage is rendered too (tails, held notes) without being measured.
- In the table, a cell is **coloured** when several tracks are within **6 dB** of the loudest in that band: orange for 2 or 3 tracks, red for 4 or more; the loudest is in bold. These tracks mask each other: none stands out. Cut one of them there (**parametric EQ**), make it step back when the other plays (**ducking by another track**, on one band), or move it to another register.
- A track below −50 dB in every band is greyed; a level below −48 dB does not count in the groups. The measure is a classic analyser's: mono sound, frames of 8192 samples (one in two), Hann window, average power per band.
- The analysis plays nothing and changes nothing in the project.

## Patch

The **Patch** window wires the tools and **effect boxes** freely, like a rack of hardware. By default every tool goes straight to the master: nothing changes until you touch it.

[![Patch window: tools on the left, effect boxes in the middle, the master on the right](../screenshots/patch-en.png)](../screenshots/patch-en.png)

- On the left, one block per **tool**: pads, synth, TR-909, timeline, TB-303, turntables, oscillator synth, TR-808. Each tool keeps its **mixer channel** (volume, pan, mute, solo, insert effects, sends); the patch decides where that channel goes. On the right, the **Master**.
- **Effect boxes**: **Distortion** (drive, the 909's 5 shapes, tone, mix), **PCF** (rhythmic LP / BP filter restarted by a 16-step pattern, always on the tempo grid), **Filter** (LP, HP or BP with a tempo-synced LFO), **Delay** (in note values: 1/4, 1/8, dotted 1/8, 1/16, quarter-note triplet), **Reverb**, **Compressor**, **Bitcrusher**. Double-click a box for its settings, ✕ removes it.
- **Wire**: drag from an output (right-hand socket) onto a box or the master. An output can feed several destinations, a box can receive several sources, and boxes can be chained. A cable that would create a loop is refused. **Click a cable** to unplug it. A tool that goes nowhere is silent: the mixer shows where each channel goes, under its name.
- **All to master** wires every tool straight to the master again. The fast WAV export and the stems rebuild exactly the same wiring.

---

← [Generator: chords and melody](generator.md) · [Contents](README.md) · [Live: turntables, scenes, visualizer](live.md) →
