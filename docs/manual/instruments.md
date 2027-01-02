# Instruments

← [Timeline, library and piano roll](timeline.md) · [Contents](README.md) · [Generator: chords and melody](generator.md) →

TR-909, TR-808, step sequencer, TB-303, layered synth, oscillator synth and kick designer.

## TR-909

[![TR-909 window: 16-step sequencer, and the knobs with per-instrument distortion](../screenshots/tr-en.png)](../screenshots/tr-en.png)

A Roland TR-909 emulation with its 11 instruments (bass drum, snare, 3 toms, rim shot, clap, closed / open hi-hat, crash, ride). Each one is synthesised live, like the analogue circuits of the original.

**Knobs** (under the grid of the TR-909 window; also on the APC knobs when the window is active, or with Shift + PLAY):

| K1-K4 | K5 | K6 | K7 | K8 |
|---|---|---|---|---|
| Parameters of the selected instrument (e.g. BD: Tune, Attack, Decay, Level) | **Drive**: distortion amount | **Shape**: Soft, Hard, Tube, Fold (wavefolder), Crush (bitcrusher) | Shuffle | 909 volume |

Every instrument has its own distortion. The bass drum starts with a "Tube" drive for the gabber sound. The accent amount is set with the slider on screen.

**Random** writes a new groove into the displayed pattern, in a style picked at random (gabber, hardcore, techno, rave, breakbeat, hardstyle): the skeleton of the style (bass drum, clap, hi-hats), then sometimes ghost notes, a fill on the last beat and a crash. On the TR-808 the styles are electro, house, trap, Miami bass and hip-hop. Ctrl+Z brings the previous pattern back.

**Sound kits** (menu above the grid): the settings of the 11 instruments at once, distortion included: **Hardcore** (Gabber, Rotterdam, Early hardcore, Doef, Clipped, Terror, Industrial), **Classic** (Clean 909, House, Techno) and **FX** (Lo-fi crush, Folded). Turning a knob makes the sound custom; type a name, choose a category and **Keep** to keep your own (★ in the menu); the **⋯** menu renames, duplicates, exports or deletes it (see [Files](files.md)). The patterns are not part of a kit.

**Sequencer**: 16 steps, 8 patterns, 4 of them preset (gabber, rave, breakbeat, kick roll). It runs on the same tempo and bar grid as the loops, so it stays in sync with them. A pattern change waits for the next bar. On screen, click a step to cycle note → accent → off, and click an instrument name to play and select it.

**APC grid in 909 mode** (Shift + PLAY):

| Row | Pads |
|---|---|
| 1-2 | The 16 steps of the selected instrument (red = playhead, green = note, yellow = accent) |
| 3 | BD, SD, LT, MT, HT, RS, HC, CH: play and select |
| 4 | OH, CR, RD, then **Accent** (new steps are accented), **Clear** (erases the instrument), **Mute** |
| 5 | Patterns 1-8 |

Pressing a SCENE LAUNCH button brings the grid back to the sampler pads.

## TR-808

[![TR-808 window: the 13 instruments on the 16-step sequencer, and their knobs](../screenshots/tr8-en.png)](../screenshots/tr8-en.png)

An emulation of the Roland TR-808 with its 13 instruments: bass drum (a long resonator, from a dry hit to the "boom"), two-oscillator snare, 3 toms, rim shot, clap, closed and open hi-hat, cymbal (the hi-hats and the cymbal are made of six square oscillators, as on the machine), cowbell, claves and maracas.

The window works exactly like the TR-909's (the same code builds both): 16 steps, 8 patterns, accent, shuffle, sound kits, a distortion per instrument (Drive, Shape) and the same knobs.

| K1-K4 | K5 | K6 | K7 | K8 |
|---|---|---|---|---|
| Parameters of the selected instrument (e.g. BD: Tune, Tone, Decay, Level) | **Drive** | **Shape** | Shuffle | 808 volume |

- **Starting patterns**: electro, boom bap, hardcore on the 808, percussion (cowbell, claves, toms, maracas).
- **Kits**: **Classic** (Clean 808, Electro, Hip-hop, Long bass), **Hardcore** (Saturated boom, Gabber 808, Distorted) and **FX** (Lo-fi crush, Folded). Your kits (★) are saved like the 909's.
- **APC grid** (Shift + PLAY): it drives the drum machine whose window you used last. For the 808: rows 1-2 = the 16 steps, rows 3-4 = the 13 instruments then **Accent**, **Clear**, **Mute**, row 5 = patterns.
- The 808 has its **mixer channel** (in the Mixer window; the APC mixer pages keep the first seven channels), is **recorded as audio** on a track (source TR-808), plays from a **MIDI device** (General MIDI drum map) and its patterns are part of the **scenes**. Its bass drum triggers the sidechain.

### Drum blocks on the timeline (TR-909 and TR-808)

- **To the timeline** (in the TR-909 or TR-808 window) puts the pattern shown and its kit on the timeline as a **drum block** of 4 bars, at the playhead bar, on the armed track or the first free one. It is played by the same drum machine (same voices, accent, shuffle, volume), on the TR-909 or TR-808 mixer channel, repeats when lengthened, follows the tempo track, and sounds the same in playback, in the WAV export and in the stems; its bass drum triggers the sidechain.
- **Double-click** the block (or **Open in the TR-909 / TR-808** in its menu) to edit it in the machine's window: the grid, the accent, the knobs and the kits then change the block, not the 8 patterns (**Confirm changes** keeps them, as one step for Undo; **Cancel** puts the block back as it was). A change during playback is heard on the next pass. A copy is independent; a cut keeps the pattern going from the right step.
- **Change into a TR-909 / TR-808 block** (menu of a note block): the notes become a 16-step pattern on the General MIDI drum map (kick 36, snare 38, clap 39, closed hat 42, open hat 46, crash 49, ride 51…; close notes go to the nearest instrument, loud notes = accent). A message says how many notes were lost or moved. **Change into a note block** and **Export as a MIDI file** (channel 10) give the same notes back; a round trip gives the same pattern.
- **Recording** (source TR-909 or TR-808): **Rec: audio** records the sound, **Rec: pattern** turns the steps played into drum blocks.

## Step sequencer

[![Step sequencer: one row per pad sound, 16 steps, patterns and length](../screenshots/seq-en.png)](../screenshots/seq-en.png)

A sequencer for **any sound**: one row per sound, taken from a pad (from any bank) or from the library, 16, 32 or 64 steps, 8 patterns. It uses the same clock as the drum machines: same tempo, same bar grid, same shuffle, and a pattern change waits for the end of the current pattern. Each row plays with the settings of the pad it comes from (volume, pitch, filter, sends, track effects) and the kicks drive the sidechain.

**A row keeps its sound.** It takes the sound and settings of its pad when you create it, then keeps them: if you change that pad later, the row (and the sequencer block placed on the timeline, and the pattern filed in the library) still sounds the same. Its name then shows **≠**; pick the pad again (**pad** button) to take its new sound and settings. Rows of older projects take the sound of their pad when opened: they sound as before.

- **Steps**: a click cycles note → accent → off; **drag** to paint the same value over several steps. A click on a **row name** plays its sound.
- **Rows**: **Add a row** uses the selected pad; the **pad** button of a row opens the pad grid (the one of "Send to…") to choose its sound in any bank; **mute** and **remove**. A library sound too: right-click it › **Step sequencer (a new row)** (settings of a new pad). Each pattern has its own rows (up to 32).
- **Steps 16 / 32 / 64** (1, 2 or 4 bars): lengthening a pattern repeats what is written; the **Bar 1-4** buttons show each part.
- **Put on the timeline**: the pattern becomes one **sequencer block** at the playhead bar, on the armed track or the first free one, repeated 1 to 8 times (**Repeat**). It plays the pads (their settings and outputs) through the track, with the pattern's accent and shuffle; the kick pads trigger the sidechain. **Double-click** it (or **Open in the step sequencer** in its menu) to edit it in the sequencer window: the grid, the rows, the length, the accent and the shuffle then change the block, not the 8 patterns (**Confirm changes** keeps them, as one step for Undo; **Cancel** puts the block back as it was); a change during playback is heard on the next pass. A copy is independent, a cut keeps the pattern going. **Change into pad blocks** (menu of the block) gives the former layout: one pad block per hit, one track per row, each stopping at the next hit of the same pad.
- **Record by playing**: choose the **Step sequencer** source on an armed track; it starts with the recording and its hits become pad blocks, with their velocity (an audio block for a row whose sound is no longer its pad's).
- **Scenes** remember its pattern and whether it plays; its patterns are undone with Ctrl+Z and exported to a file (⤒ / ⤓).
- The [break slicer](pads.md#break-slicer) fills a pattern with the hits of a break.

## TB-303

[![TB-303 window: grid with octaves, accents and slides, and its knobs](../screenshots/acid-en.png)](../screenshots/acid-en.png)

An acid bass line in the style of the Roland TB-303, synthesised live: oscillator (saw or square), resonant 24 dB low-pass filter driven by an envelope, accent, slide, then distortion with the 909's 5 shapes.

- **Grid**: 16 steps (16th notes; **Steps** sets the length of the pattern, from 1 to 64) × one octave from F to high F. Click a cell to place a note, again for a rest. The **Oct + / Oct −** rows shift a step by an octave, **Accent** makes it louder with a snappier filter, **Slide** glides into the next note without retriggering the envelope (the famous "squelch").
- **Sound presets**: 18 ready-made sounds in 4 categories: **Acid** (classic, squelch, screamer, Rotterdam, early acid, hoover), **Bass** (rubber, sub, dark roller, doef bass), **Lead** (saw lead, squeal, gabber lead, alarm) and **FX** (laser, siren, crushed, zap). Turning a knob makes the sound custom; give it a name and a category and **Keep** it to keep your own presets (★); they stay yours, and the **⋯** menu renames, duplicates, exports or deletes them.
- **Knobs**: tune, cutoff, resonance, envelope amount, decay, accent, **slide** (glide time between linked notes), drive, shape, volume. On the APC, **Shift + REC** opens the TB-303 knob page (K1 cutoff … K8 volume).
- **8 patterns**, 4 of them ready-made in F minor (acid gabber, rolling 16ths, squelchy slides, minimal offbeat). A pattern change waits for the next bar. **Random** writes a new acid line in F minor that sounds like one: a short motif that comes back, varies and resolves on the root, in one of four shapes (pedal on the root with answering notes and octave jumps, riff, arpeggio of a chord, call and response), on a classic acid rhythm, in natural minor, phrygian or harmonic minor, with accents mostly on the offbeats and slides between close notes; **Clear** empties the pattern.
- **Follow 909** (on by default): the 303 plays on the TR-909's clock, shuffle included, and ▶ starts both. Turn it off to play the 303 on its own, on the loops' bar grid.
- **Step entry**: turn on **Step entry** and play the line on the APC keyboard (or the computer keyboard). Each note goes into the selected step and the cursor moves on; a strong hit adds an accent, **Rest** leaves a step empty, clicking a step number moves the cursor.
- The 303 has its own **mixer channel** (K5 on the mixer knob pages), is ducked by the **sidechain** with the melodic sounds, is stored in **scenes** (pattern and transport), and can be **recorded** into the timeline (choose TB-303 as the source): **Rec: audio** records the sound, **Rec: pattern** turns the steps played into 303 blocks you can edit again.

### 303 blocks on the timeline

- **To the timeline** puts the pattern shown and the 303's sound on the timeline as a **303 block**: 4 bars at the playhead bar (or a whole number of patterns when they don't fit), on the armed track or the first free one. It is played by the same 303 engine, on the TB-303 mixer channel, and repeats when you lengthen it. It follows the tempo track, and sounds the same in playback, in the WAV export and in the stems.
- **Double-click** the block (or **Open in the TB-303** in its menu) to edit it in the 303 window: a band shows which block you are editing; the grid, the length, the knobs and the sound presets then change the block, not your 8 patterns. **Confirm changes** keeps them, as one step for Undo; **Cancel** puts the block back as it was when it was opened. Opening another block confirms the changes of the first one; closing the window keeps the editing open. During playback the song picks up the change. A copy of a block is independent; cutting a block in two keeps the pattern going from the right step.
- **Automation**: the track's automation menu has a **TB-303** group (cutoff, resonance, envelope, decay, drive) as soon as the track holds a 303 block. The curve is read at each step (drive: at the start of each phrase); without a curve, each block keeps its own settings.
- **Change into a 303 block** (menu of a note block): the notes become a 303 pattern on a 16th-note grid, one note per step (the loudest, then the highest), overlapping or tied notes = slide, loud notes (velocity above 85 %) = accent, notes outside F1–F4 moved by an octave. A message says how many notes were lost or moved. **Change into a note block** does the reverse (the same notes, played by the synth and edited in the piano roll), and **Export as a MIDI file** writes the block's notes; brought back and changed into a 303 block, they give the same pattern.

## Synth

[![Synth window: families, presets, expression knobs, chords and arpeggiator](../screenshots/synth-en.png)](../screenshots/synth-en.png)

The keyboard plays a layered synth built for hardcore: every preset stacks up to 3 **layers** of oscillators (saw, square, triangle, sine or pulse, each with its own unison, octave and level), with **formants** (string body resonance, "a" / "o" choir vowels), a stereo **ensemble**, unison spread across the stereo field, and a vibrato that comes in after a moment.

**56 presets in 13 families** (Synth window, or **Shift + white key** on the APC = preset of the family, **Shift + C# / D#** = previous / next family):

| Family | Presets |
|---|---|
| Strings | Epic, Dark, Staccato, Vintage, High |
| Pads | Arena, Dark, Warm, Glass, Sweep |
| Choirs | Rave, Ooh, Dark, Male choir |
| Supersaw | Uplifting, Hardstyle lead, Pad, Stab |
| Hoovers | Hoover, Mentasm, Early hoover |
| Leads | Init, Acid 303, Screech, Horn, Gabber lead, Detuned lead, Alarm lead |
| Basses | Distorted, Reese, Sub |
| Stabs | Rave, Belgian, Orchestra hit, Hardcore stab |
| Keys | Rave piano, Organ, Dark piano, Muted piano, Underwater piano, Out-of-tune piano |
| Breizh | Bombarde, Bombarde section, Biniou kozh, Bagpipe, Pipe band, Drone |
| Guitars | Lead guitar, Rhythm guitar, Palm-muted guitar |
| Brass | Brass section, French horns, War horn |
| FX | Tuned kick, Siren, Laser, Rave siren |

**Guitars**: a plucked string computed note by note (pick noise, pick position, playing strength), then an amp (drive, EQ, cabinet): the same as the **Amp** insert effect (see [Mixing](mixing.md)).
- **Lead guitar** (D3 to D6): a held note sings, the vibrato comes in after the attack, two tied notes in a block slide from one to the other; each note has its own amp, so thirds stay clean.
- **Rhythm guitar** (D2 to D4): open power chords, firm attack, full mids, clean note ends; the notes of a track go through the same amp, like a real distorted chord.
- **Palm-muted guitar** (D2 to D4): palm-muted playing, dry and percussive, for fast riffs and gallops.

**Dark pianos** (struck strings, note by note, velocity-sensitive: louder and brighter when struck hard; low notes last longer than high ones):
- **Dark piano**: felt hammers, two slightly detuned strings per note;
- **Muted piano**: a felt between hammers and strings, short and dull;
- **Underwater piano**: very dull, the pitch wavers slowly, lots of reverb.
- **Out-of-tune piano**: an old abandoned piano. Each note is off in its own way (up to ±15 cents, always the same offset for the same key), a second string 9 to 22 cents lower beats against the first, and the pitch slowly wavers. Same sound in playback and export.

**Brass and male choir** (polyphonic, made to be held):
- **Brass section** (trombones and trumpets) and **French horns**: the tone opens with the velocity, then during the hold (crescendo: the sound opens and swells);
- **War horn**: low and long, it starts below its note and rises to it (a key plays an octave lower);
- **Male choir** (D2 to D4): men's "o" and "a" vowels, several singers who do not start together and are never quite in tune, without a "pop" sheen.

Velocity changes the attack and the brightness. Each note of a block has its small differences (attack, tuning, take), always the same on every playback and in the export: the same riff copied on two tracks, one left, one right, sounds like two takes.

**8 expression knobs**, adapted to the family (in the Synth window and on the APC's Synth page):
- strings, pads, choirs, supersaw, stabs, keys, guitars, brass: Brightness, Resonance, Attack, Release, **Width**, **Vibrato**, **Ensemble**, Reverb;
- hoovers, leads, basses, FX: Brightness, Resonance, Attack, Release, Drive, **Glide**, Detune, Reverb.

Double-click a knob in the Synth window to go back to the preset's value.

**Your presets**: the menu under the presets lists them all by family. Turning a knob makes the sound custom; type a name, choose a category and **Keep** to keep your own (★ in the menu); the **⋯** menu renames, duplicates, exports or deletes it (see [Files](files.md)). A preset of yours keeps its starting sound and your 8 knobs.

### Chords and arpeggiator

Below the knobs of the Synth window:
- **Chords**: one key plays a whole chord: minor, major, sus2, sus4, minor 7th, fifth or octave. **In key (F minor)** builds the right chord of the scale on each key (F → Fm, G# → Ab, C# → Db, D# → Eb…), so everything stays in tune with the banks.
- **Arpeggio**: the held notes (or the chord) are played one after another, in time with the tempo and on the same grid as the loops. Speed 1/8, 1/16 or 1/32; order up, down, up-down, random or as played; range 1 to 3 octaves; note length; **Hold** keeps the arpeggio going after the keys are released (the next key starts a new one).
- On the APC: **Shift + F#** = next chord type, **Shift + G#** = arpeggio on / off, **Shift + A#** = arpeggio speed.

When the timeline records the synth, the chords and the arpeggio notes are recorded too, in the note block of the take.

## Oscillator synth

[![Oscillator synth: preset list, three oscillators, noise / ring / FM / pitch envelope, filter, two envelopes, tempo-synced LFO, voice settings and the keyboard](../screenshots/osc-en.png)](../screenshots/osc-en.png)

An analogue-style synth to build your own sounds, next to the layered synth.

- **Which synth the keyboard plays**: the APC keyboard (and the computer keyboard) plays the synth of the **active window**. Click the Oscillator synth window to play it, click the Synth window to go back ("Active window (here)" shows which one is played). Chord mode and arpeggiator work with both.
- **MIDI keyboard** (at the top of the Synth and Oscillator synth windows): **Active window**, or a connected device, which then plays this synth wherever you are (the same association as in the [device list](controller.md#connected-devices)). The synth's **on-screen keyboard** gets that device's number of keys (25, 32, 37, 49, 61, 76 or 88: guessed from its name, set in the device list); without a device, 25 keys.
- **3 oscillators**: saw, pulse (with its **width**), triangle or sine; octave, semitone, fine tune, level, **unison** (up to 7 detuned copies spread in stereo) and their detune.
- **Noise, ring modulation** (osc 1 × osc 2), **FM** (osc 3 modulates osc 1, for screeches and bells) and a **pitch envelope** (each note starts higher or lower and slides to its pitch: lasers, hoovers).
- **Filter**: low-pass, high-pass or band-pass, **12 or 24 dB**, cutoff, resonance, envelope amount (negative closes it), key tracking, drive before the filter.
- **Two ADSR envelopes** (filter and volume), drawn above their knobs.
- **Tempo-synced LFO**: sine, triangle, saw or square, from 1/1 to 1/32 with triplets, on the pitch, the filter, the pulse width or the volume.
- **Voice**: polyphonic (8 notes), mono or legato (no new attack between linked notes), glide, stereo width, volume.
- **46 presets in 6 categories**, in the list on the left of the window (**All**, one category, or **★ Yours**) and in the menu above it:

| Category | Presets |
|---|---|
| Lead | Init, Hoover, FM screech, Gabber lead, Early hoover, Trance lead, Square lead, Hardstyle screech, Dark hoover, 8-bit lead, Whistle |
| Bass | Reese, Acid bass, Sub, Wobble, Distorted bass, Analog bass, FM bass, Rolling bass, Techno rumble, Electro bass |
| Stab | Brass stab, Mentasm stab, Rave stab, Minor chord stab, Hardcore stab |
| Pad | Supersaw, Pad, String pad, Dark pad, Glass pad, Choir, Sweep pad |
| Keys | Pluck, House organ, Bell, Electric piano, Trance pluck, Marimba |
| FX | Laser, Alarm, Riser, Siren, Zap, Noise sweep, Downlifter |

  Turning a knob makes the sound custom; type a name, choose a category and **Keep** to keep your own (★ in the list and the menu); the **⋯** menu renames, duplicates, exports or deletes it (see [Files](files.md)).
- **On-screen keyboard** at the bottom of the window: click a key to play the synth; **+** / **−** shift it by one octave (the Synth window's keyboard follows).
- **APC knobs**: K1-K8 = cutoff, resonance, filter envelope, filter decay, drive, LFO depth, release, volume (marked on screen) while the window is active.
- It has its own **mixer channel** (K7 on the mixer pages), is wired in the **Patch** window and ducked by the **sidechain** like the synth. What you record on it becomes a note block with its sound, and in the **piano roll** any note block can use one of its presets.

## Kick designer

[![Kick designer: presets, 12 knobs and the waveform](../screenshots/kick-en.png)](../screenshots/kick-en.png)

Build your own gabber / hardcore kick, computed by the browser in a few milliseconds. In **Simple** mode, 12 knobs:

- **Presets**: Rotterdam, Mainstream, Uptempo, Raw, Terror, Industrial, Early, Frenchcore, 909, Hall, Doef, Clipped 909 (buttons; the last three in the style of the mid-90s Rotterdam parties: a 909 pushed into distortion with a long booming tail, tuned to A#1, D#2 and F2), also in a menu by category (Gabber, Hardcore, Mainstream / uptempo) with your own kicks. Turning a knob makes the sound custom; type a name, choose a category and **Keep** to keep your own (★ in the menu); the **⋯** menu renames, duplicates, exports or deletes it (see [Files](files.md)).
- **Direction** (next to Simple / Expert): **Normal**, **Reversed** (the whole kick backwards: it swells and ends on the attack) or **Reverse tail** (the hardstyle reverse kick: the tail backwards rising into the punch of the kick, to put on the offbeat). The direction is saved with the kick (your ★ kicks, kick melodies).
- **Tail**: **Tune** (note of the tail, in tune with the banks), **Punch** and **Sweep** (how high the pitch starts and how fast it drops), **Tail drop** (how far it keeps falling), **Length**, **Zaag** (sawtooth for the raw, buzzing tail of uptempo kicks).
- **Distortion**: **Drive** and **Shape** (the 909's 5 shapes), then **Formant** and **Bite**, which make the tail "talk".
- **Attack**: **Click** (noise) and **Attack** (short punchy layer).
- **Auto-listen** plays the kick each time you release a knob; the waveform and the length are shown.
- **Send to…** puts it on the pad of your choice (the pad grid, any bank), **→ Library** adds it to the **Kicks** category of the library (drag it onto the timeline; right-click it there to load it elsewhere or remove it), **⤓ WAV** downloads it. Your kicks trigger the sidechain like any other kick. A sent kick keeps its settings: **Edit in: Kick designer…** (right-click it) reopens the designer with them (see [Editing a sound made by a tool](timeline.md#editing-a-sound-made-by-a-tool)).

### Expert mode: click, body and tail

[![Kick designer in expert mode: the three layers and the waveform of each layer](../screenshots/kick-expert-en.png)](../screenshots/kick-expert-en.png)

The **Expert** button replaces the 12 knobs with the three layers of the kick, each set apart. The waveform shows each layer in its color. **Solo** on a layer plays it alone (**Play** and auto-listen); click again for the whole kick. Nothing is lost when switching modes: the 12 knobs of the simple mode are also in the layers, and the expert-only settings have a neutral value (a kick made in simple mode sounds the same).

- **Click**: **Click** (noise level), **Tone** (higher = thinner, sharper), **Decay**; **Attack** (the blip that drops very fast) and its **Attack pitch**.
- **Body**: a clean sine that dives down to an octave under the tail note, the "punch" you add under a heavily distorted tail. **Body** (level, off in the factory kicks), starting **Pitch**, **Drop**, **Decay**, **Drive**.
- **Tail**: **Tail** (level), the tail and distortion settings of the simple mode, and:
  - **Split**, **Top drive**, **Top shape**: saturation in two bands. Under **Split** (60 to 900 Hz) the low end of the tail keeps **Drive** and **Shape**; above it, the top has its own amount and shape: a *tube* body under a *folded* grain, for example. **—** (fully left) = one saturation for the whole tail, as before;
  - **Deboom**: cuts the low end of the tail under the chosen frequency, to leave room for the bass or a separate sub;
  - **Comb**, **Comb pitch**, **Comb feedback**: a comb filter on the tail (a short delay fed back into itself) which makes it ring like metal. **Comb** is its mix (**—** fully left = off, the tail unchanged), **Comb pitch** its pitch from the tail's note (−12 to +24 semitones), **Comb feedback** how long it rings (−95 to +95 %, negative sounds hollow);
  - **Tail start**: the tail fades in, the click and the body make the attack alone.

### Tail note and kick melody

The tail note is shown above the knobs (for example "Tail: F2 (87 Hz)").

- **Tune to the key** tunes the tail to the key of the song: the root of the first chord of the **Generator**, the closest to the current note.
- **Kick melody** lays on the timeline a note block played by this kick, one kick per beat, and opens it in the **piano roll**. Each note retunes the tail: change the notes to make the kick sing, as in frenchcore or uptempo. If there is a chord progression in the Generator, the melody follows the root of each chord; otherwise it stays on the tail note.
  - Each kick cuts the previous one, and a short note gives a short tail.
  - The block follows the designer: each setting you change in the designer is heard at once in the melody. In the sound list of the piano roll, **Kick of the designer (current)** also turns any note block into a kick melody.
  - The same list offers the **designer presets** (Rotterdam, 909…) and **your saved kicks** (★): the block then keeps that kick, without following the designer. Several melodies can play different kicks this way. Saving a kick again updates the melodies that play it.
  - The kicks of the melody trigger the sidechain.

---

← [Timeline, library and piano roll](timeline.md) · [Contents](README.md) · [Generator: chords and melody](generator.md) →
