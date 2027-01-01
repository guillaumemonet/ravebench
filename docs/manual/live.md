# Live: turntables, scenes, visualizer

← [Mixing and effects](mixing.md) · [Contents](README.md) · [Files and recording](files.md) →

The tools for playing live: turntables, scenes, visualizer and plugin windows.

## Turntables

[![Turntables: a deck on each side with its record, pitch, pads and their modes; in the middle the music library, the mixer and the crossfader](../screenshots/decks-en.png)](../screenshots/decks-en.png)

Two decks to mix and scratch your tracks and any sound: library loops, your recordings, your audio files. The window is laid out like a DJ controller: a deck on each side (waveform, record, pitch, transport, 4 pads), and in the middle the music library, the mixer and the crossfader.

- **Load**: in the **music library** (in the middle), choose a track then **◀ Load A** or **Load B ▶**, double-click it (it goes to the deck that is not playing) or drag it onto a deck. You can also drag a sound from the sound library, or an audio file, onto a deck (or right-click a sound › **Load into…** › **Deck A / B**).
- **▶ / ❚❚** play / pause. **Cue**: while playing, back to the cue point and pause; when stopped, sets the cue point. Click the waveform to jump. **Loop** (at the top of the deck) plays the whole sound in a loop; a track from the music library does not loop: it stops at its end.
- **Sync**: the deck follows the global tempo (when the sound's tempo is known: library loops, or guessed from the length for other files), keeps following it when you change the tempo, and starts on the next bar. Without Sync, the **Pitch** (vertical slider next to the record) changes the speed by ±8 %; double-click to go back to 0.
- **Scratch**: hold the record with the mouse and move it, forwards or backwards; release it to let it play again. Like on a real turntable, the record follows the **position** of the hand (not its speed), with a little inertia that smooths the mouse out; when you let go, it keeps the hand's momentum and the motor brings it back to speed in a tenth of a second. The sound is read by a dedicated audio processor (4-point interpolation, anti-aliasing when it goes fast): it really plays backwards and follows the hand.
- **Display**: a zoomed waveform that scrolls past the playhead, 4 bars with the beat grid and the bars numbered, bass in orange (to line up the kicks by eye); the whole sound underneath (click to jump); the platter with its strobe dots, the record and its label, and the tone arm.
- **Auto transition** (next to the crossfader): mixes from the deck that plays to the other one, choosing the best way. The incoming deck starts exactly on the next **phrase** of the playing one (8 bars, or 4 if 8 would make you wait too long), phase-aligned. The transition lasts **16 bars** when the incoming sound starts calm (an intro), **8** otherwise, less if the outgoing sound ends before. The incoming deck comes in without bass and slightly filtered, the crossfader moves to the middle, the **basses swap** sharply on the middle bar, then the outgoing deck fades away (high-pass filter, treble down) and stops; its settings go back to neutral. You see the knobs move. Without a known tempo: an 8-second fade. Touching the decks (crossfader, a knob, the record, ▶) takes over; clicking the button again stops it.
  The menu under the button chooses the transition **style** (saved with the project): **Automatic** (the above), **Long blend** (32 bars, basses swapped halfway, for long intros), **Quick** (4 bars), **Filter** (8 bars: the incoming track opens from a closed low-pass while the outgoing one rises in high-pass, basses swapped at three quarters), **Clean cut** (switches in one go, exactly on the next phrase) and **Brake** (on the next phrase, the outgoing deck slows down to a stop while the incoming one starts). Without a known tempo, the cut and the brake happen at once, the blends last a few seconds.
- **Mixer** (in the middle): for each deck, **Treble**, **Mid**, **Bass** (all the way left = cut), a DJ **Filter** (left = low-pass, right = high-pass), the **Phones** button (pre-listen) and the volume **fader**; between them, the **headphones** (mix and volume) and **Auto transition**; underneath, a constant-power **crossfader** between A and B.
- The **tempo** shown is the one the deck plays. For a full track it is guessed from the length (assuming a whole number of bars): it can be wrong if the track has a free intro or ending; then turn **Sync** off and adjust with the **Pitch** and the jog.

#### Music library

The list in the middle of the turntables shows the tracks of a folder of your computer (sub-folders included): MP3, WAV, FLAC, OGG, M4A…

- **Open a folder…**: choose the folder where your tracks are, or drag it onto the list from the file explorer. The browser only reads them: nothing is copied, neither into the browser nor into your project files (only the track's path is kept).
- **Next visit**: the list comes back. In **Firefox**, the browser does not keep the access to the folder: click **Reopen the folder** (one click) and choose it again. In **Chrome** and **Edge**, the access is kept: one click allows it again. A deck that had a track gets it back as soon as the folder is reopened.
- **Search a track…** filters the list (name or sub-folder). The letter **A** or **B** before a track shows the deck it is loaded on; its length shows once it has been loaded.
- **DJ controller**: the **BROWSE** knob scrolls this list, **LOAD A** / **LOAD B** load the chosen track. Without an open folder, it browses the sound library.

#### Pads and their modes

Each deck has **4 pads**. The 4 buttons above them choose what they do; the help under the pads recalls the current mode. The mode is chosen on screen or with the DJ controller's mode buttons: both stay in step, each deck has its own.

| Mode | The pads |
|---|---|
| **Hot cue** | An unlit pad remembers where the track is; a lit pad jumps there at once and plays. Right-click clears it. Hot cues show in colour on both waveforms and are saved with the project; loading another sound clears them. |
| **Loop** | 1, 2, 4 or 8 bars, repeated from the current beat, on the sound's grid (its tempo must be known). The repeated part is lit in green. Press again to leave the loop; a hot cue also leaves it. |
| **Sampler** | Plays the sounds of a pad bank over the music: pads 1-4 of the bank on deck A, 5-8 on deck B. A sound in Hold mode plays as long as the pad is held. The bank is chosen under the pads (bank 2 by default); it is the same on screen and on the DJ controller, separate from the APC's. |
| **Effects** | While the pad is held: 1 cuts the bass, 2 high-pass filter, 3 low-pass filter. 4 brakes the deck to a stop, like a turntable switched off. Changing mode gives the settings back. |

- On the APC, **Shift + REC** twice opens the turntable knob page (K1-K3 = deck A volume, bass, filter; K4-K6 = deck B; K7 = crossfader; K8 = master). The decks have their own mixer channel (K6 on the mixer pages) and can be recorded into the timeline (source Decks).

### DJ controller

A USB DJ controller drives the decks. Firefox asks for MIDI permission the first time it is plugged in.

**Recognized controller**: the **Party Mix** works as soon as it is plugged in, with no setup, LEDs included. A message confirms it.

| Control | Effect |
|---|---|
| **PLAY**, **CUE**, **SYNC** | Like the deck buttons; their LEDs follow the decks. |
| **Channel fader**, **TREBLE**, **BASS** | Deck volume, treble and bass. |
| **GAIN** | Deck filter: left low-pass, right high-pass, centre neutral. |
| **Pitch** | Speed ±8 %, when Sync is off (with Sync, the speed follows the global tempo). |
| **Jog wheel** | Stopped: moves through the sound (the cue point follows). Playing: speeds up or slows down for a moment, to match by ear. |
| **SCRATCH** then jog wheel | The jog holds the record and scratches; it lets go as soon as the jog stops turning. |
| **BROWSE**, **LOAD A / B** | Moves through the music library (without an open folder: the sound library), loads the chosen track on the deck. |
| **Headphone button** (deck), **CUE MIX**, **CUE GAIN** | Pre-listen of the deck, cue / master mix and headphone volume (see **Headphones** below). |
| **Crossfader**, **MASTER GAIN** | Crossfader and master volume. |
| Mode buttons **CUE**, **LOOP**, **SAMPLER**, **EFFECT** | The deck's pad mode, like the buttons above the pads on screen (see **Pads and their modes** above). |
| **Pads**, **CUE** mode | Hot cues 1-4. |
| **Pads**, **LOOP** mode | Loops of 1, 2, 4, 8 bars. |
| **Pads**, **SAMPLER** mode | Pads 1-4 (deck A) and 5-8 (deck B) of the deck sampler bank, chosen under the pads or in the device list (click the indicator at the top left, **Sampler** line). It is separate from the APC's bank; bank 2 by default. |
| **Pads**, **EFFECT** mode | While held: 1 cuts the bass, 2 high-pass filter, 3 low-pass filter; 4 brakes the deck to a stop. |

The light show is set in the device list (click the indicator in the header), **Lights** menu: **Tempo** (default) flashes on the beats of the deck you hear, one colour per bar (with no deck playing: on the project beats, when the timeline, a drum machine or the sequencer plays); **Music** beats with the sound of the main output: light 1 with the bass, light 2 with the mids, light 3 with the treble. Each one lights up when its band rises above its recent level (a kick, a snare, a hi-hat) then falls back, instead of staying on during a loud track; **Off** turns them off. The choice is kept. The controller's buttons never play notes.

**Other controllers**: in the **MIDI** window, **MIDI learn** offers every deck command: play, cue, sync, load, scratch mode, hot cues, volume, EQ, filter, pitch, jog wheel, crossfader and library browsing. Jog wheels and encoders send relative steps, in both common encodings. A learned command takes priority over a built-in profile.

### Headphones

Pre-listening lets you hear a deck in the headphones without the room hearing it, to prepare the next track.

- **Phones** on the deck's channel, in the mixer (or the controller's headphone button): the deck goes to the headphones, even with its fader closed, before the crossfader.
- **Cue mix**, from Cue to Master (CUE MIX): what the headphones play, from the pre-listened decks only to the master only.
- **Headphone volume** (CUE GAIN).

Under the turntables, **Audio outputs (master, headphones)** opens two menus that choose the outputs: **Master** (the master and the metronome) and **Headphones**.

**Setup with a DJ controller** (headphones plugged into the controller, speakers or TV on another card):

1. In Windows, choose the controller's sound card as the **default output**. Its headphone jack must be on its outputs 3-4, and Windows must be able to set it up as **quadraphonic** (Control Panel > Sound > Configure).
2. Reload RaveBench. The headphones go to outputs 3-4 by themselves (**Automatic**).
3. In **Master**, choose **Other sound card…** then the card of the speakers or the TV (HDMI).

Firefox can only send stereo to a card that is not the Windows output: the headphone jack of a DJ controller (outputs 3-4) must therefore be the Windows output. The master on another card has a slight delay.

**Card shown as 3.1 by Windows** (for example the Party Mix: its headphone jack is the centre and subwoofer): browsers send 4 channels as quadraphonic, and Windows folds channels 3-4 onto outputs 1-2. The controller's headphone jack then stays silent. Plug the headphones into **the computer's headphone jack** instead: leave the Windows output on the speakers or the TV, and choose the computer's card in **Headphones** (**Other sound card…**).

| Choice | Headphone output |
|---|---|
| **Automatic** | When a DJ controller is plugged in and the Windows output is its 4-channel sound card: its outputs 3-4. |
| **Windows output, channels 3-4** | Outputs 3-4 of the Windows output, if it has 4 channels. |
| **Other sound card…** | Another card than the Windows output, chosen in a browser window and kept for the next visits. In Firefox, stereo only (outputs 1-2). |
| **No headphones** | Pre-listening off. |

For another sound card, the menu next to it chooses its **outputs 3-4** (headphone jack of a DJ controller, 1-2 being its master output) or its **outputs 1-2**. **Test** plays two beeps in the headphones only: if you hear nothing, try the other outputs.

Headphones on another card have a slight delay (a few hundredths of a second): it does not get in the way of matching a track by ear.

## Clip launcher

[![Clip launcher: 8 columns (the tracks of demo 3) and 5 rows of clips, the first row playing](../screenshots/launcher-en.png)](../screenshots/launcher-en.png)

Play the song live, clip by clip, like on stage. The **Launcher** window (plugin bar, Studio group) has **8 columns**, the first 8 timeline tracks, and **5 rows** of slots.

- **Fill a slot**: drop a library sound on it, or right-click a timeline block › **Send to…** › **Launcher**, then click the slot you want in the grid (occupied slots show their sound). Right-click a slot to empty it.
- **Launch**: clicking a slot makes it **loop from the next bar**, in place of the clip playing in its column (a slot waiting for its bar blinks). It goes through its track knobs and insert effects.
- **Row N** launches a whole row; a column's ■ stops it; **Stop all** stops every clip at the next bar. **Panic** cuts everything at once.
- Clips follow the timeline bars when it plays (and the TR-909 grid); otherwise the first launched clip starts at once and sets the bars.
- **APC grid = launcher**: the APC's **40 pads** become the slots (top row = row 1), **SCENE LAUNCH 1-5** launch the rows, **STOP ALL** stops all clips, **Shift + pad** stops its column. The LEDs show full slots, the playing one (pulsing) and the waiting one (fast blink).
- Slots are saved with the project and can be undone with Ctrl+Z.

## Scenes

[![Scenes window with stored scenes, and the performance effects](../screenshots/scenes-en.png)](../screenshots/scenes-en.png)

40 scenes laid out like the APC grid (1-8 at the bottom). A scene stores:
- the loops that are playing;
- the TR-909 pattern and its muted instruments;
- the mixer levels, pans, sends, mutes and solos;
- the synth preset, the tempo, and whether the transport is playing.

- **Launch**: click a scene. Everything switches **on the next bar**: new loops start, the others stop, patterns change and the mixer follows.
- **Store** the current state: Shift + click, or turn on **Store mode**. Right-click clears a scene.
- **APC**: **Shift + STOP ALL CLIPS** turns the pad grid into the 40 scenes. Pad = launch, Shift + pad = save, Shift + STOP ALL CLIPS again (or a SCENE LAUNCH button) to exit. LEDs: green = stored, red = current, blinking = waiting for the next bar.

## Visualizer

[![Visualizer, 3D landscape mode: a synthwave grid whose relief is the spectrum, under a striped sun](../screenshots/viz3d-en.png)](../screenshots/viz3d-en.png)

A nod to Winamp, in the **Studio** group: music visualizations that follow the master output, made to be projected in **full screen** during a live set.

- **Spectrum**: LED bars from bass to treble (green, yellow, red) with peaks that fall back slowly, and their reflection.
- **Oscilloscope**: the glowing waveform with its trail, and a stereo figure in the corner.
- **Milk**: each image is fed back, zoomed and rotated, under a circle made of the waveform and spinning shapes: swirls and trails that punch on every kick.
- **VU meters**: two hi-fi needle meters (left / right, with peak lights) and an LED bar per mixer channel and for the master.
- **Text slam**: your own words (separated by commas), one per bar, slammed on every kick with colour splits.
- **3D (WebGL)**: a neon **tunnel** that flies by at the tempo, a synthwave **landscape** whose relief is the spectrum of the last two bars, a **blob** (a sphere deformed by the sound), **hyperspace** (stars flying at you, warp jump on every kick), a **3D fractal** (a flight inside an endless Menger sponge) and **lasers** sweeping the smoke above a jumping crowd.
- **Particles** (a sphere of points that bursts on every kick), **Amiga bars** with a sine scroller, **spectrogram**, and more 3D / GPU modes: **spectrum city** (neon towers made of the spectrum history), **LED wall**, **metaballs**, **plasma**, **rotozoomer**, **fluid** and **reaction-diffusion**.
- **Stackable filters** over any mode: **CRT**, **kaleidoscope**, **glitch** and **strobe** (at most 3 flashes per second). Changing mode makes a transition (fade, zoom or slices).
- **Knobs** (on screen, and on the APC while the window is active): speed, hue, flash strength, sensitivity and the amount of each filter.
- **Drop detection**: when the bass comes back after a break, the image explodes (and changes mode in Auto).
- **Projector**: the visuals alone in a **second window**, to drag to the projector screen and put in full screen (double-click) while you keep playing in the main window.
- Colours move on with the tempo and every **kick** makes a flash. **Auto** changes mode every 8 bars. **Full screen** (or F, or a double-click): a click shows the next mode, Esc leaves. Keys 1-9 and 0 choose the mode. Nothing is drawn while the window is closed.

## Plugin windows

The bar under the header opens and closes the plugins, in four groups: **Instruments** (Pads, TR-909, TB-303, Synth, Oscillator synth, Decks), **Tools** (Piano roll, Pad editor, Kick designer, Effect designer, Generator, Breizh generator), **Studio** (Mixer, Buses, Patch, Launcher, Scenes, Performance, Visualizer) and **System** (MIDI: keyboards, MIDI learn, monitor). Each one opens in a window above the timeline:
- Each window has a title bar: the **title** on the left, **?** and **✕** on the right.
- The **active window** (in front) is highlighted; windows open and close with a 3D transition.
- **Move** it by its title bar, **resize** it by its bottom-right corner; it **snaps** to the screen edges and to the other windows.
- **?** opens the **help** for the window's content, next to it (**?** again, ✕ or Esc closes it).
- **✕** closes it; the windows you use are remembered with their position.
- An instrument that keeps playing while its window is closed (TR-909, TR-808, TB-303, step sequencer, decks, pads, launcher) makes its **button blink** in the bar: click it to get the window back.
- The tools whose settings can be saved (instruments, generators, designers, mixer, patch, scenes, decks, launcher, buses, visualizer, MIDI; the bank for Pads and Banks) also have **⤒ Import / ⤓ Export** buttons in their title bar (see [Files](files.md)).
- The **Reset windows** button (four squares, in the header) puts them back in their default place and size.

---

← [Mixing and effects](mixing.md) · [Contents](README.md) · [Files and recording](files.md) →
