# Getting started

[Contents](README.md) · [The APC Key 25 controller](controller.md) →

What you need, installation, starting the app, a first song in seconds and the interface language.

## Requirements

- An **Akai APC Key 25**, mk1 or mk2. It is optional: everything also works with mouse and computer keyboard.
- **Google Chrome**, **Microsoft Edge** or **Firefox** (108 or later). Safari does not support Web MIDI.
- **Python 3**, only for the local version (Web MIDI requires `localhost` or HTTPS). The online version does not need it.
- **WebGL** (in every recent browser) for the 3D modes and the filters of the visualizer; without it, the 2D modes still work.

## Online

Open **[https://guillaumemonet.github.io/ravebench/](https://guillaumemonet.github.io/ravebench/)**: nothing to install, the site follows the latest version of the project. Your projects, imported sounds and settings stay in your browser, separately for the online and the local version: to move a project from one to the other, save it to a file and open it in the other. Then go straight to step 3 of **Starting**.

## Installation (local version)

```bash
git clone https://github.com/guillaumemonet/ravebench.git
cd ravebench
```

Or download the ZIP from GitHub and unzip it.

## Starting

1. Plug in the APC Key 25.
2. Start the local server:
   - **Windows**: double-click `start.bat`.
   - **macOS / Linux**: run `./start.sh`.
   - **Anywhere**: run `python tools/serve.py`, then open http://localhost:8025.
3. In the browser, click **Start**, then **allow MIDI devices** when the browser asks.

The header shows **1 device connected** with a green dot once the controller is detected; click it to see the device list (APC Key 25 mk1 or mk2, other MIDI devices).

## Production and Live

The left of the plugin bar has two workspaces for the same project: **Production** (dark grey, orange accents) and **Live** (dark night blue, magenta accents and a magenta line under the plugin bar, so you always know which one you are in). Switching does not stop the sound, and everything stays in the project.

- **Production** shows the windows you use to compose, edit, mix and export: the instruments, the piano roll, the pad editor, the slicer, the designers and generators, the mixer, the buses, the masking window and the patch bay.
- **Live** shows the windows you use on stage: the instruments and pads, the decks, the launcher, the scenes, the performance effects, the visualizer and the mixer.
- Each mode remembers its **layout**: which windows are open, where they are and their size. The first time you go to Live, the windows already open that are useful there stay in place.
- **Other windows** (right of the bar) also shows the windows of the other mode; an open window always keeps its button. **This mode only** hides them again.

## New song: start from a style

**New song…** (header, or the plugin bar, Tools group) starts a song in a few seconds.

[![New song window: style, tempo, progression, the parts of the Club plan and what is filled in](../screenshots/start-en.png)](../screenshots/start-en.png)

1. **Style**: it sets the tempo, the chord progression, the kick (kick designer preset), the drum pattern, the bass line, the chord and lead sounds. The **tempo** and the **chord progression** can be changed before creating.

   | Style | Tempo | Kick | Bass | Melody |
   |---|---|---|---|---|
   | Early hardcore | 175 | Early | the kick | riff, early hoover |
   | Gabber (Rotterdam) | 185 | Rotterdam | the kick | riff, hoover |
   | Anthem / mainstream | 190 | Mainstream | held sub in breaks | anthem, hardstyle lead |
   | Frenchcore | 200 | Frenchcore | offbeat | riff, screech |
   | Uptempo | 210 | Uptempo | the kick | dense riff, screech |
   | Industrial | 160 | Industrial | the kick | sparse riff, alarm |
   | Terror | 240 | Terror | the kick | dense riff, screech |
   | Happy hardcore | 175 (major key) | 909 | octaves | dense anthem, supersaw |
   | Rave | 145 | 909 | walk (reese) | riff, mentasm |
   | Hardstyle | 150 | Raw | reverse bass | anthem, hardstyle lead |
   | Breizhcore | 190 | Mainstream | offbeat | the tune of the Breizh generator |
   | Dark hardcore | 170 (F minor, G♭ and E) | Dark (long tail on F) | the kick | riff, hoover, from the intro |

2. **Plan**: **Club** (intro 16, build-up 16, drop 32, break 32, build-up 16, drop 32, outro 16: about 3:30 at 190 BPM), **Short** (a sketch of about 1:20) **DJ** (32-bar intro and outro, kick and drums only, for mixing) or **Chained drops** (melodic intro without kick, drops relaunched by cuts, a single short break: the plan of Dark hardcore, offered when it is picked). Each part (Intro, Build-up, Drop, Break, Cut, Outro) has its length (1 to 32 bars; a **Cut** of 1 or 2 bars stops the kick, drums and bass to relaunch the next drop); ↑ / ↓ move it, ✕ removes it, **Add a part** adds one. The total length is shown.
3. **Fill in** (all ticked by default):
   - **Kick**: a kick melody (one kick per beat, on the roots of the chords) in the intro, drops and outro;
   - **Drums**: hats and claps from the "Anthem drums" or "Early hardcore" banks, a crash at the start of each drop;
   - **Bass**: the bass generator line in the drops (the anthem sub in the breaks); for the styles where the kick tail is the bass, the box is unticked: tick it to add an offbeat bass in the drops anyway;
   - **Chords**: build-ups, drops and breaks;
   - **Lead**: drops, and a sparser version in the breaks;
   - **Build-ups**: the **build-up designer** right before each drop (rising noise and tone, snare and kick rolls, sub drop, impact, rising filter on the other tracks, silence before the drop).
4. **Create the song** replaces the timeline (after a confirmation; **Ctrl+Z** brings it back in one go): one named track per element, one block per part, a **marker** at the start of each part. The **Generator**, the **kick designer** and the **keyboard synth** take the settings of the style: regenerate a melody or a bass line, change the kick, everything is then edited as usual.

[![The song created in the timeline: named tracks, kick melody, drums, chords, lead, build-up elements before the drop, markers for each part](../screenshots/start-song-en.png)](../screenshots/start-song-en.png)

## Language

The interface follows the browser language: French if the browser is set to French, English otherwise. To force a language, add `?lang=en` or `?lang=fr` to the address.

## Hardware compatibility

Ravebench is developed and tested with an **Akai APC Key 25 mk1**. The **mk2** is supported from Akai Professional's MIDI documentation, but has not been tested on a real unit yet. Everything also works with the mouse and the computer keyboard.

---

[Contents](README.md) · [The APC Key 25 controller](controller.md) →
