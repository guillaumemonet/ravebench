# Ravebench

<p align="center"><a href="https://guillaumemonet.github.io/ravebench/"><img src="img/banner-en.png" alt="Ravebench, a complete music studio in your browser. Play it live at guillaumemonet.github.io/ravebench. Plays with the Akai APC Key 25 mk1 and mk2, the Numark Party Mix, any MIDI keyboard, or the mouse and keyboard" width="100%"></a></p>

**The sound workbench: a complete music studio in your browser, for the studio and the stage, born in hardcore and open to every style.**

*By Guillaume Monet* · [Version française](README.fr.md) · <sub>[☕ Support the project](https://paypal.me/holythunderblade)</sub>

> **▶ Play it live, right now: [guillaumemonet.github.io/ravebench](https://guillaumemonet.github.io/ravebench/)**. Free and open source, nothing to install: open the link in Chrome, Edge or Firefox and click **Start**.

## Hardware

Ravebench is not tied to one controller. It plays with the **mouse and the computer keyboard**, with **any MIDI keyboard** (synth, settings through MIDI learn), and it recognises these controllers as soon as they are plugged in, LEDs included:

| Controller | What it drives | Status |
|---|---|---|
| **Akai APC Key 25 mk1** | pads, clip launcher, knobs, keyboard, performance effects | ✅ supported, tested on the device |
| **Akai APC Key 25 mk2** | the same, with RGB pads | ✅ supported (from Akai's MIDI protocol) |
| **Numark Party Mix** | the turntables: jog wheels, play / cue / sync, pads, EQ, filter, crossfader, headphones | ✅ supported, tested on the device |

<p align="center"><a href="https://github.com/guillaumemonet/ravebench/issues"><img src="img/hardware-en.png" alt="Call for hardware: help Ravebench play with your gear. Lend or send a controller, open an issue" width="100%"></a></p>

> **Call for hardware** 🙏 Ravebench is free and built on the only two controllers I own. If you make, sell or simply own **pad controllers, DJ controllers, MIDI keyboards or grooveboxes** and would like them to work with Ravebench, I would be truly delighted to add them, and to share the result freely with everyone who plays them. If you would be kind enough to lend or send a unit, please get in touch by [opening an issue](https://github.com/guillaumemonet/ravebench/issues). Thank you very much!

## What's inside

Ravebench is built around a **timeline**: drag sounds from a library sorted by category onto tracks, the blocks snap to the bar and everything plays at the same tempo. The other tools (sampler pads, TR-909, synth, mixer, effects…) are **plugins** that open in windows, and you play them live with the mouse, the computer keyboard, a MIDI keyboard or one of the [supported controllers](#hardware). Nothing to install except a web browser:

- **Timeline**: 16 tracks to start (up to 64), each with its own knobs (volume, pan, filters, sends); drag, lengthen (loops repeat), copy and move blocks; play the pads or the keyboard while recording and every hit becomes a block, live, and the synth notes one note block; edit the notes in a **piano roll**; change tempo along the song with **tempo points** (jumps or ramps, 40 to 400 BPM); cut a track into **glitch** slices (replayed, reversed, an octave up or down, skipped, from a seed); record the TR-909 as audio; select several blocks and copy / paste them.
- **Freeze a track / render to audio**: a heavy track is rendered once and played as audio (lighter playback), its volume, pan, sends and bus staying live; or it becomes an audio block on a new track.
- **Sound library**: 989 sounds in a tree **family › type** (Drums › Kicks, Snares, Claps…, Bass, Leads, Keys, Pads & Strings, Vocals, FX, Guitars), with one-shot / loop filters and a search by name, note or style, starting with the new **Anthem** banks (200 sounds made to build a hardcore anthem) the **Anthem hooks** and **Lead riffs** banks and the **Basslines** and **Hardcore supersaw** sounds (102 melodies, lead riffs, basslines and supersaw variations of 2 or 4 bars, from hardcore to trance, acid, hardstyle, techno, house, drum'n'bass, dubstep and trap) the **War drums** bank (taikos, timpani, march snare, cymbals, impacts, each in 3 strengths and 2 variations) and the **Early hardcore** bank (40 sounds in the style of the mid-90s Rotterdam parties: distorted 909 kicks with long booming tails, big reverby claps, hoovers, mentasm stabs, sirens, beats from 170 to 200 BPM) and the **Forge** bank (synthesised metal: anvils, sheet metal, iron door, rail, chain, church bell and knell that play in tune as notes), plus your own sounds and recordings, and your **patterns** (a TR-909, TR-808 or TB-303 pattern, a sequencer grid or a block of notes saved with its instrument, found again in every project); click to listen, drag to place.
  - nine **synthesised hardcore / gabber / hardstyle banks** (no duplicates), including two banks of **80 melodies**: distorted Rotterdam and terror kicks, hoovers, rave stabs, screeches, hardcore basses, dramatic strings, oldschool rave pianos, breakbeats, dark mainstream kicks and leads, modern uptempo kicks with raw tails, supersaws, shouts, FX and loops at 190 BPM;
  - five banks of **public-domain (CC0)** samples.
- **Plugins** in movable, magnetic windows:
  - **40-pad sampler** with 25 banks (a bank's sounds load when you show it, so startup is fast), pad LEDs synced to the screen, and drag & drop of your own sounds;
  - **TR-909 emulation**: the 11 instruments synthesised live, per-instrument **distortion (drive + 5 shapes)**, 16-step sequencer with 8 patterns; TR-909 and TR-808 patterns go on the timeline as drum blocks you open again in their window, and note blocks or MIDI files change into drum patterns (General MIDI drum map);
  - **TR-808 emulation**: its 13 instruments (long booming bass drum, cowbell, claves, maracas…), with the same sequencer, kits and distortion as the 909;
  - **Step sequencer**: any pad sound on 16 to 64 steps, 8 patterns, laid on the timeline as a sequencer block you open again in the sequencer (or as pad blocks), or recorded live;
  - **Break slicer**: a break cut on its hits (or into equal parts), one pad per slice and the original pattern in the step sequencer, to play it at any tempo without changing pitch;
  - **Piano roll**: edit the notes of the synth blocks (pitch, length, velocity, copy / paste, quantize, step input from the APC keyboard);
  - **Kick designer**: build your own distorted kick from 12 knobs and 12 presets, or in expert mode layer by layer (click, body, tail with deboom and saturation in two bands), tune its tail to the key of the song, make it play a kick melody in the piano roll, then send it to a pad or the library;
  - **Effect designer**: draw the curve of an effect (volume, filters, pan, saturation, sends) over 1, 2 or 4 beats and put it on any track;
  - **Generator**: anthem chords, melody and bass line (offbeat, rolling, hardstyle reverse bass, acid…) from a chord progression, with suggestions that learn your taste;
  - **Breizh generator**: tunes in the style of Breton pipers (an dro, gavotte, march, gwerz) played by the bombarde, the biniou, the bagpipe, a pair of pipers or a bagad, with grace notes, drones and pipe band drums (solo snare or section, tenors, bass drum: frisés, flams, rolls; **Bagad** bank, synthesised);
  - **Pitch correction**: a vocal take put in tune on a key (the Generator one) or on the melody of a lead, from the robotic effect to natural correction (retune speed, humanize, formant, mix), consonants and breaths untouched;
  - **Build-up designer**: the build-up before a drop in one click: noise riser, uplifter, snare roll and hi-hats getting tighter, reverse cymbal on the drop, kick roll, sub drop and impact, rising filter and silence before the drop;
  - **Voice generator**: type a text, a neural voice sings it, raps it, whispers it or says it like a robot on the notes of a lead or a pad (rapped and whispered can also follow a natural speech pace), with several voices (French and English), choir and harmony, a **crowd** of up to 60 people (from men to imps, spread in time and space, distance, saturation) and a take fitted into n beats;
  - **Organic textures**: synthesised mud bubbles, stirred water, drops, monstrous breathing, creaking wood, distant animal cries and insects, plus horror textures (bones, earth on a coffin, scraping stone, chains, wind, distant thunder, throat) and little creatures (cackles, a crowd of little steps on the tempo), surf on a pebble shore and wind in the foliage, drawn from a seed, placed as an audio block;
  - **Granular cloud**: a pad, a take or a rendered block turned into a cloud of grains (size, density, position and drift, pitch and spread, direction, width, seed), placed as an audio block that keeps its settings and can be changed;
  - **Turntables**: laid out like a DJ controller, two decks with scratchable records (forwards and backwards), sync, cue, 4 pads per deck (hot cue, loop, sampler, effects), a music library from a folder of your computer in the middle, EQ, DJ filter and crossfader;
  - **TB-303-style acid bass line**: 1 to 64-step sequencer with accent and slide, resonant filter with envelope, distortion, step entry from the APC keyboard, in sync with the 909; its patterns go on the timeline as 303 blocks you open again in the 303, with automation of the filter and drive, and note blocks or MIDI files change into 303 patterns;
  - **Oscillator synth**: 3 oscillators with unison, FM, ring modulation, noise, 12 / 24 dB filter, 2 envelopes, tempo-synced LFO, poly / mono / legato, 15 presets and your own;
  - **Layered synth** on the keyboard: 56 presets in 13 families (strings, pads, choirs, supersaw, hoovers, leads, basses, stabs, keys, Breizh, guitars, brass, FX) with ensemble, stereo width, vibrato and 8 expression knobs, chord mode and a tempo-synced arpeggiator;
  - **Mixer**: one channel per tool with pan, delay and reverb sends, mute / solo, meters, up to 4 insert effects (among them a **parametric EQ** with the spectrum behind its curve, a **ducking by another track**, whole or on one band, a **multiband distortion** with a shape per band, a **gated reverb** cut short after a length or a fraction of a beat, a **shimmer** reverb with **places** (hall, dolmen, cave, nave, plate, or your own impulse response), a **transient shaper**, a **comb filter** that can follow the notes, a **moving notch**, a **formant filter**, a **short echo** in milliseconds and **parallel distortion**), a **sidechain** triggered by the kicks and dosed track by track, a **masking** view (which tracks fight over the same frequencies in a passage), delay and reverb returns that step back while playing, **8 buses** to process tracks together, and a **master chain** (mono bass and stereo width, compressor, OTT-style multiband compression, clipper, limiter, LUFS loudness, phase correlation); every timeline track also has its own solo and insert effects;
  - **Patch**: wire the tools and **effect boxes** (distortion, PCF, filter, delay, reverb, compressor, bitcrusher) freely, everything in sync with the tempo;
  - **Visualizer** in the Winamp spirit: 21 modes (LED spectrum, oscilloscope, Milk swirls, hi-fi VU meters, text slam, particles, Amiga bars, spectrogram, and 3D / GPU modes: tunnel, synthwave landscape, blob, hyperspace, fractal, lasers, spectrum city, LED wall, metaballs, plasma, rotozoomer, fluid, reaction-diffusion), stackable filters (CRT, kaleidoscope, glitch, strobe), and a projector window for a second screen;
  - **Performance effects** (rolls, filter sweeps, tape stop, pump), **master EQ**, **scenes** recalled on the next bar, **clip launcher** (also on the APC's 40 pads), **MIDI clock**, **MIDI learn** for any other MIDI keyboard or controller, with a MIDI monitor.
- **Production and Live**: two workspaces on the same project, each with its own windows and layout (Production dark grey with orange accents, Live dark night blue with magenta accents); switching does not stop the sound.
- **New song**: pick a style (early hardcore, gabber, anthem, frenchcore, uptempo, industrial, terror, happy hardcore, rave, hardstyle, breizhcore, dark hardcore) and a song plan, and the song is laid out in seconds: tempo, kick, drums, bass, chords, lead, build-ups before the drops and markers.
- **Save and open** the whole project, the song or the settings of each tool (`.ravebench` files), **fast WAV export and stems**, **WAV recording** of your session and **kit export / import**; **MIDI files** and **tracker modules** (.mod, .xm: samples on the pads, one track per channel and one block per pattern) are imported too.
- Interface in **English or French**, following the browser language.

> 🚧 **Ravebench is constantly evolving.** New features land regularly, and plenty more is on the way. Star or watch the repository to follow what's coming (see the [roadmap](#roadmap))!

---

## Screenshots

![Ravebench: sound library, timeline with the demo song, and the pads window](docs/screenshots/overview-en.png)

| | |
|---|---|
| **Sampler pads and pad editor**<br>[![The 40 pads of the Anthem drums bank and the pad editor](docs/screenshots/pads-en.png)](docs/screenshots/pads-en.png) | **Synth**<br>[![Synth window: families, presets, expression knobs, chords and arpeggiator](docs/screenshots/synth-en.png)](docs/screenshots/synth-en.png) |
| **TR-909**<br>[![TR-909 window: 16-step sequencer, and the knobs with per-instrument distortion](docs/screenshots/tr-en.png)](docs/screenshots/tr-en.png) | **TB-303**<br>[![TB-303 window: grid with octaves, accents and slides, and its knobs](docs/screenshots/acid-en.png)](docs/screenshots/acid-en.png) |
| **Kick designer**<br>[![Kick designer: presets, 12 knobs and the waveform](docs/screenshots/kick-en.png)](docs/screenshots/kick-en.png) | **Turntables**<br>[![Turntables: a deck on each side, the music library and the mixer in the middle](docs/screenshots/decks-en.png)](docs/screenshots/decks-en.png) |
| **Mixer and master chain**<br>[![Mixer: channels, insert effects, sidechain and the master chain with the LUFS loudness](docs/screenshots/mixer-en.png)](docs/screenshots/mixer-en.png) | **Patch**<br>[![Patch window: tools on the left, effect boxes in the middle, the master on the right](docs/screenshots/patch-en.png)](docs/screenshots/patch-en.png) |
| **Track effects**<br>[![Timeline of demo 2 with an effects line under each track and the Effects tab of the library](docs/screenshots/tlfx-en.png)](docs/screenshots/tlfx-en.png) | **Scenes and performance**<br>[![Scenes window with stored scenes, and the performance effects](docs/screenshots/scenes-en.png)](docs/screenshots/scenes-en.png) |
| **Piano roll**<br>[![Piano roll: the hoover hook of demo 2, with the velocity lane](docs/screenshots/roll-en.png)](docs/screenshots/roll-en.png) | **Oscillator synth**<br>[![Oscillator synth: three oscillators, filter, envelopes, LFO and presets](docs/screenshots/osc-en.png)](docs/screenshots/osc-en.png) |
| **Visualizer: fractal + kaleidoscope + glitch**<br>[![Visualizer, 3D fractal with the kaleidoscope and glitch filters stacked](docs/screenshots/viz-en.png)](docs/screenshots/viz-en.png) | **Visualizer: 3D landscape**<br>[![Visualizer, 3D landscape: synthwave grid shaped by the spectrum](docs/screenshots/viz3d-en.png)](docs/screenshots/viz3d-en.png) |
| **Generator: chords and melody**<br>[![Generator window, Melody tab: the melody settings and its draft in the piano roll](docs/screenshots/gen-en.png)](docs/screenshots/gen-en.png) | **Effect designer**<br>[![Effect designer: a volume curve drawn over one beat](docs/screenshots/curve-en.png)](docs/screenshots/curve-en.png) |
| **Step sequencer**<br>[![Step sequencer: one row per pad sound, 16 steps, patterns and length](docs/screenshots/seq-en.png)](docs/screenshots/seq-en.png) | **Break slicer**<br>[![Break slicer: a break cut on its hits, numbered slices](docs/screenshots/slicer-en.png)](docs/screenshots/slicer-en.png) |

## Quick start

**Online**: open **[https://guillaumemonet.github.io/ravebench/](https://guillaumemonet.github.io/ravebench/)** in Chrome, Edge or Firefox, click **Start** and allow MIDI devices. Nothing to install; the site follows the latest version of the project.

Your projects, imported sounds and settings stay in your browser, separately for each address: what you made in the local version is not on the online one (and the other way round). To move a project, save it (**Save** in the header) and open the file on the other one.

**Locally** (works offline):

1. Get the project: `git clone https://github.com/guillaumemonet/ravebench.git`, or the ZIP from GitHub.
2. Run `start.bat` (Windows) or `./start.sh` (macOS / Linux), then open http://localhost:8025 in Chrome, Edge or Firefox.
3. Click **Start** and allow MIDI devices. A controller is optional: everything also works with the mouse and the computer keyboard.

All you need is Python 3, for the small local server. Details: [Getting started](docs/manual/getting-started.md).

## Manual

The complete guide is in [docs/manual](docs/manual/README.md); every window in the app also has its own help (**?** button).

1. **[Getting started](docs/manual/getting-started.md)**: Requirements, Installation, Starting, Production and Live, New song, Language, Hardware compatibility
2. **[The APC Key 25 controller](docs/manual/controller.md)**: Controls on the APC, Knobs, Performance effects, Other MIDI keyboards and MIDI learn
3. **[Pads and banks](docs/manual/pads.md)**: Banks, Tempo and loops, Break slicer
4. **[Timeline, library and piano roll](docs/manual/timeline.md)**: Timeline and sound library, Sound information, Editing a sound made by a tool, Patterns in the library, Automation, Tempo points, Markers, Track effects, Freeze a track, Piano roll, Demo
5. **[Instruments](docs/manual/instruments.md)**: TR-909, TR-808, Step sequencer, TB-303, Synth, Oscillator synth, Kick designer
6. **[Generator: chords, melody and bass](docs/manual/generator.md)**
7. **[Mixing and effects](docs/manual/mixing.md)**: Effect designer, Mixer, Buses, Master chain and loudness, Patch
8. **[Live: turntables, scenes, visualizer](docs/manual/live.md)**: Turntables, Clip launcher, Scenes, Visualizer, Plugin windows
9. **[Files and recording](docs/manual/files.md)**: Saving and opening, Recording and kits, MIDI files, Tracker modules, Audio input (microphone, sound card)
10. **[Troubleshooting](docs/manual/troubleshooting.md)**: Troubleshooting, Rebuilding the sound banks (optional)

## Roadmap

Goal: make Ravebench a professional tool, in the studio and on stage, step by step.

1. **Foundations**: automated tests, code split into modules, sounds loaded on demand, complete manual. *(done)*
2. **Pro mixing**: insert effects on every track, buses, a master chain (compressor, limiter, LUFS meter), solo. *(done)*
3. **Editing**: split a block, fades, gain, reverse, transpose, context menu, markers, undo / redo everywhere. *(done)*
4. **Automation**: setting curves drawn on the timeline, for track settings, insert effect settings and bus volume. *(done)*
5. **Live**: clip launcher, MIDI learn for other controllers, MIDI clock. *(done)*
6. **Key and stretching**: time-stretching that keeps the pitch and transposition of timeline and launcher sounds. *(done; pad loops will follow)*
7. **Inputs**: audio recording (microphone, sound card), MIDI files and tracker modules (.mod, .xm). *(done)*

Ideas kept for later: a **vocal sampler and vocoder**, **several instances** of the TB-303 and TR-909, and an **AI loop generator** (an open-source music model running on your own computer).

Ideas and suggestions are welcome in the [issues](https://github.com/guillaumemonet/ravebench/issues).

## Hardware compatibility

See [Hardware](#hardware) at the top: the Akai APC Key 25 mk1 and mk2 and the Numark Party Mix are recognised as soon as they are plugged in, any other MIDI keyboard or controller works through MIDI learn, and everything also works with the mouse and the computer keyboard. Details: [The APC Key 25 controller](docs/manual/controller.md) and [Turntables](docs/manual/live.md).

## For developers

Ravebench is a web page with no build step and no dependencies: audio engines (`js/*.js`) and the app, one module per area (`js/app/`). Code layout, conventions and project structure: [docs/dev](docs/dev/README.md) (in French).

`npm test` checks the code (syntax, translations, help pages, sound files) and then runs about 125 tests in Firefox (headless), each checking one area of the app: pads, instruments, timeline, effects, files, decks, visualizer, library. They also run on GitHub on every push, in four groups on four machines at once; when they pass on `main`, the site is published on GitHub Pages ([online version](https://guillaumemonet.github.io/ravebench/)) by the same workflow (`.github/workflows/tests.yml`). Requirements: Node.js 18+ and Firefox, nothing to install. Details and how to write a test: [docs/dev/tests.md](docs/dev/tests.md) (in French).

## Credits

- Design and development: **Guillaume Monet**
- Banks 2-6: [Sonic Pi](https://github.com/sonic-pi-net/sonic-pi) samples, public domain (CC0). See `sounds/CREDITS.md`.
- Gabber banks and starter kit: synthesised by Ravebench's own code.
- APC Key 25 mk2 MIDI protocol: Akai Professional documentation.

## License

Code released under the [MIT License](LICENSE) © 2026 Guillaume Monet. The Sonic Pi samples in banks 2-6 remain public domain (CC0).

Akai Professional, APC, Numark and Party Mix are trademarks of inMusic Brands, Inc. Roland, TR-909 and TB-303 are trademarks of Roland Corporation. Ravebench is an independent project, not affiliated with or endorsed by these companies.
