# ULTIMO TAGLIO

[Italiano](README.md) · **English**

**A bomb-defusal simulator, the way the movies do it.** A stock prop on the bench, a
display counting down, a bag of tools, and no colour that means anything: the right wire is
found by measuring, not by guessing.

Every seed builds a different device. You orbit it, open it, inspect it, measure it, cut
it. Everything you need to decide is on the bench and can be investigated; nothing is
written on the sleeve of a wire. *Ultimo taglio* is Italian for “last cut”.

**Play it: <https://timrouter.dns.army/ultimo-taglio/?lang=en>** (free, no account, PC browser)

![The open briefcase on the bench](docs/img/en/briefcase.jpg)

> It is a game, a tribute to movie clichés: the red wire and the blue wire, the timer that
> stops with one second to go, the accomplice on the radio, the false ending. Every part is
> a work of fiction: names, circuits and “methods” hold only inside this script. It does
> not describe real devices, how they are built, or how they are defused outside a film set.

## How to play

1. **Make the cover safe.** Two crocodile clips on the microswitch, then the screwdriver on
   the catches. The other way round, the contact closes and the scene ends right there.
2. **Investigate.** Every module can be inspected up close. The UV lamp makes a digit glow
   somewhere on the shell, the cluster flashes the second, the antenna beats out the third
   through the stethoscope, the fourth comes from counting wires.
3. **Measure.** The multimeter reads the direction and the path of every segment: battery,
   joints, diode beads, relay. The notebook draws the diagram as you uncover it.
4. **Cut.** One wire is on the path from battery to detonator, and it is a trap. One holds
   the inhibitor line closed, and that is the one. Sometimes the line splits and it takes
   two cuts.

New here? Start with the **guided rehearsal**: an easy device, no clock, nine steps.

## What's inside

- **Devices generated from a seed**: three bodies (briefcase, cylinder, console), up to 14
  wires on two disjoint nets, joints, blind branches, dead returns, diode beads and wires
  with a core broken under the sleeve, which only the multimeter gives away.
- **A real circuit simulator**, small but consistent: the role of a wire is not a label but
  a consequence of the graph. Tests check that every scene can be solved and that
  multimeter, notebook and rules tell the same story.
- **Eleven hand-held tools** modelled in 3D, each with a key of its own. Your hand shakes
  below twenty seconds.
- **The clichés, as mechanics**: the *quartz wire* that doubles the countdown instead of
  stopping it; the *hidden second timer* that wakes up when the display stops; the
  *accomplice on the radio*, who knows how many traps there are but never says which wire,
  and wakes the antenna; the *digit under the base*, to be lifted by hand after locking the
  tilt bead; the engraved plate and its lies (“CUT THE RED”).
- **Three ways to play**: *The film*, twelve scenes in three acts with a director who
  comments; the *long take*, scene after scene without a cut; the *free scene*, with three
  parts (extra, supporting, lead), an untimed rehearsal, a scene of the day that is the same
  for everyone, and nine optional rules that adjust the score.
- **Challenges**: copy your result with a link that opens the same device, under the same
  rules, for whoever receives it.
- **Log and statistics**: score sheets, critics' verdicts, career, hall of fame,
  leaderboard between performers, sixteen awards. Profiles need no password and stay in the
  browser; they can be exported as text.
- **Control room**: separate volumes for effects, set ambience, score and voice, picture
  quality, shakes you can turn off. When the game is paused the bench is covered: no studying
  while the clock is stopped.
- **Automatic quality**: the game measures its own frame rate and, if the computer struggles,
  makes the picture lighter and says so. It climbs back when it can, but only where the
  change goes unseen.
- **The sound of the set**: the air of the sound stage, humming lamps, a step far away; the
  tube of the UV lamp, the sparks of a cut, the clapperboard, debris landing on the bench
  after the blast. No recordings: everything is computed on the spot.
- **A real set around the device**: wooden bench, stitched leather mat, a sound stage out of
  focus behind, a tungsten Fresnel cutting through the dust. Ambient occlusion, depth of
  field, bloom and a film colour grade; X-ray is a radiograph, UV paint really glows, and the
  explosion is fire, sparks, smoke and a shock wave.
- **Two languages**, English and Italian, switched at any time from the header.

## Gallery

| | |
|---|---|
| ![Lobby](docs/img/en/lobby.jpg) | ![Guided rehearsal](docs/img/en/guided.jpg) |
| The **lobby**: guided rehearsal, film, long take, free scene. | The **guided rehearsal**: the right posts light up. |
| ![Notebook](docs/img/en/notebook.jpg) | ![Control room](docs/img/en/control-room.jpg) |
| The **notebook**: the diagram draws itself as you measure. | The **control room**: volumes, picture, every command. |
| ![Cylinder](docs/img/cilindro.jpg) | ![Console](docs/img/console.jpg) |
| The **cylinder** in its cradle. | The **console** with its glass hood. |
| ![X-ray](docs/img/raggi.jpg) | ![Explosion](docs/img/esplosione.jpg) |
| **X-ray**: the shell turns into a radiograph. | **End of reel**: that was the wrong wire. |

## Running it

You need Node.js 22 or later.

```bash
npm install
npm run dev        # development server
npm test           # 72 tests: generation, circuit, rules, guide, balance, statistics, languages, quality
npm run build      # type check + static site in dist/
```

The build is a static site with a relative base: serve it from any folder. It is designed
**for PCs only**: mouse, keyboard and a wide screen. At runtime it loads nothing from
outside, fonts included.

### Commands

| Key | Action |
|---|---|
| Drag / wheel | Orbit and zoom |
| Double click on a module | Close-up (Esc to go back) |
| `O` `G` `Z` · `M` `S` `N` · `C` `V` `B` `K` `L` | Tools: eye, handling, tweezers · multimeter, stethoscope, tape · cutters, screwdriver, Allen key, clips, spare battery |
| `Q` | Back to the previous tool |
| `T` | Notebook |
| `U` `X` `E` | UV lamp, X-ray, exploded view |
| `F` `R` | Frame the selection, camera home |
| `0`–`9` `Enter` `Backspace` | Keypad |
| `P` | Pause |
| `Esc` | Close, or open the stage archive |

With **handling** in hand the left button lifts and tilts the device and the right one
orbits the camera.

## How it is made

Vite 8, React 19, TypeScript, three.js with React Three Fiber and drei, postprocessing,
zustand, Tailwind 4, vitest. The rules are a pure reducer that knows nothing about the 3D
scene: the tests play it from start to finish over hundreds of seeds.

| Path | Contents |
|---|---|
| `src/game/generate.ts`, `circuit.ts` | From seed to wiring; the circuit simulator |
| `src/game/logic.ts` | The rules: tools, guards, clock, endings |
| `src/game/guide.ts`, `campaign.ts`, `sequence.ts` | Guided rehearsal, film, long take |
| `src/game/autoQuality.ts` | Automatic quality: when to step down, when to try again |
| `src/game/synth.ts`, `audio.ts` | The recipes of the sounds; the desk that plays them, score and radio voice |
| `src/game/i18n.ts`, `en.ts` | The two languages |
| `src/game/scene/` | 3D scene: shells, modules, wires, tools, finale |
| `src/game/scene/Stage.tsx`, `surfaces.ts` | The set; wood, leather and concrete computed on the graphics card |
| `src/game/scene/grade.ts`, `pyro.tsx`, `accents.tsx` | Colour grade and shock wave; fire, sparks, smoke; passing lights |
| `src/game/ui/` | Interface |
| `public/models/` | 3D models (GLB) |

**Automatic quality.** Every three seconds a window of frames becomes a rate, leaving out the
few worst. Below 42 per second twice in a row, or below 24 once, the picture goes down a
level. To climb back it waits for the lobby or the opening slate, and a level that has
already failed is tried again after ten minutes, then forty, and so on. If going down gains
nothing, the picture is not to blame: the starting level is given back and left alone. The
judge is a pure function, and the tests put it through whole evenings on imaginary computers.

**Sound.** Filtered noise and oscillators, with Web Audio. Each sound is a recipe that is
handed the desk to play on: the same one plays in the game and, offline, ends up in a file
that can be measured. A compressor and a ceiling at the end of the chain keep the blast from
crackling.

**Languages.** Sentences are written in Italian where they are used, inside `t("…")`, and
looked up in `en.ts`. A test reads the source code and fails if a sentence has no English,
if one is no longer used, or if any Italian is left outside the dictionary; another plays
the same scenes in both languages and requires the same outcome, move by move.

## Credits

- It began as a prototype in Grok App Builder and was then rewritten and extended.
- The 3D models of shells and modules were generated with [Thrixel](https://thrixel.com)
  from text descriptions. The tools are procedural.
- Typefaces: IBM Plex Mono, Literata and Oswald (SIL Open Font License), via Fontsource.
- Developed with [Claude Code](https://claude.com/claude-code).

## Licence

Free software under the [GNU General Public License, version 3](LICENSE). Use it, study it,
change it and share it under the same terms, with no warranty of any kind.

## Known limits

- Not meant for phones.
- **High** quality asks for a dedicated graphics card. On an integrated one the game steps
  down by itself, as far as **Low**: no occlusion, no blur, no dust.
- When the level changes in the middle of a scene the picture stops for a moment. The clock
  of the scene does not charge you for all of it.
- The accomplice's voice is the browser's own speech synthesis and speaks only where a voice
  for the chosen language is installed; elsewhere you get the static and the text.
- Statistics and profiles live in the browser's `localStorage`: export them from the
  dressing room to take them elsewhere.
- Changing language in the middle of a scene translates everything on screen except what the
  log and your notes had already written down.

## What's new

**0.5.1** — the notice that the picture has been made lighter stays up for seven full seconds
even when the change stalls the screen, and always comes back when it is due.

**0.5.0** — automatic picture quality, with a ceiling on pixels for very dense screens; new
sound for the blast, the cut and its sparks, the clapperboard, the cover and the happy
ending; an ambience for the set, with its own fader.

**0.4.0** — new graphics from top to bottom: rebuilt set, physical lights and materials,
ambient occlusion, light in the dust, film colour grade; X-ray, UV, sparks and explosion
redone; a new interface, with the lobby as a poster over the living set.

**0.3.0** — the game in two languages.
