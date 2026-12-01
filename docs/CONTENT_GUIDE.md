# Content guide

How to add jokes, hazards and levels without touching the engine.
Your editor (VS Code etc.) autocompletes and checks these files through the
`$schema` line at the top of each one.

After every change:

```bash
npm run validate   # quick check of all content
npm run dev        # play it
```

## 1. Strings and jokes (`content/i18n/`)

Every player-facing text is a **key** that exists in both `it.json` and `en.json`:

```json
"radio.poo.3": "Il marciapiede è un campo minato. Buona fortuna.",
```
```json
"radio.poo.3": "The sidewalk is a minefield. Good luck.",
```

Key prefixes:

| Prefix | Used for |
|---|---|
| `ui.*` | menus, buttons, HUD |
| `radio.*` | Radio Lamentela narrator lines |
| `event.*` | pop-ups during play |
| `end.*` | end-of-day screen |
| `hazard.<id>.*` | hazard names and labels |
| `level.<id>.*` | level names |
| `shout.*` | things the player yells |

A narrator line only plays if a hazard or level references it (see `lines`
below). `{name}` placeholders are filled in by the game.

**Tone:** dry, deadpan, bureaucratic. Short lines read better on a phone:
aim for under 80 characters.

## 2. Hazards (`content/hazards/<id>.json`)

A hazard = a **behaviour** (how it moves and hurts) + numbers + text.

| behaviour | What it does | Useful `params` |
|---|---|---|
| `mine` | On the ground; hurts when you run over it. **Jump** to clear it | `luck` (poo: left foot = luck) |
| `block` | Solid, like parked cars. **Change lane**, you can't jump it | `hazardLights`, `rotate` (90 = parked sideways) |
| `charger` | Warns with a flashing lane, then rushes down it at you | `speed`, `telegraph` (s), `triggerAhead` (px), `unblastable` (the complaint can't stop it: the tram) |
| `splash` | A zone in its lane that activates as you arrive | `telegraph`, `duration`, `zoneLanes`, `zoneH` |
| `stand` | Run through it to steal an umbrella | `noticeChance` (0–1) |
| `coin` | One euro. Pick it up | — |
| `mover` | Moves by itself at a constant speed: oncoming cars, riders, people on phones. Solid | `speed` (negative = towards you, positive = same way but slower), `rotate`, `car` |

`damageType`: `ground` (jumping avoids it), `water` (a stolen umbrella blocks it),
`body` (only changing lane helps), `none`.

`effects` are applied on hit: `shoes`, `nerves` (negative = damage),
`time` (game minutes lost), `stun` (seconds stopped), `rage` (fills the rage meter).

Other fields: `sprite`, `anim` (frames to cycle), `variants` (sprite palette
variants, one per spawned copy, e.g. car colours), `showLabel` (show the label
on the street, like the SUV's *"2 MINUTI!"*).

Example: a café table someone left on the sidewalk.

```json
{
  "$schema": "../../schemas/hazard.schema.json",
  "id": "cafeTable",
  "name": "hazard.cafeTable.name",
  "label": "hazard.cafeTable.label",
  "behaviour": "block",
  "damageType": "body",
  "size": { "w": 30, "h": 30 },
  "color": "#9A6B3F",
  "effects": { "nerves": -10, "stun": 0.4, "rage": 15 },
  "authors": ["your-handle"]
}
```

Then add its strings to both language files, and give it a character in
`content/chunk-legend.json` so chunks can use it.

## 3. Chunks and levels

### Chunks (`content/chunks/<id>.json`)

The street is built from **chunks**: short stretches drawn as text, one
character per lane. The first row is the farthest ahead and the last row is the
nearest, just like on screen.

```json
{
  "$schema": "../../schemas/chunk.schema.json",
  "id": "crosswalk-parking",
  "difficulty": 1,
  "weight": 3,
  "rows": [
    "..C..",
    "=.CC.o",
    ".....",
    "o...o"
  ],
  "authors": ["your-handle"]
}
```

Lanes, left to right: **shopfronts · sidewalk · parking · road (with tram tracks)**.
The road is optional and dangerous, so only the first three lanes must leave a
way through. Characters (from [`content/chunk-legend.json`](../content/chunk-legend.json)):

| | | | |
|---|---|---|---|
| `.` empty | `o` coin | `C` parked car | `S` double-parked SUV |
| `X` car parked across 2 lanes | `F` café table (shopfronts) | `W` person on their phone (sidewalks) | `P` poo |
| `K` dumped e-scooter | `A` aznaram | `R` wrong-way rider (sidewalk or road) | `V` oncoming car (road) |
| `L` slow car (road) | `D` running dog | `T` tram (road) | `B` mop bucket / `U` umbrella stand (shopfronts) |

Start a row with `=` to put it on a **zebra crossing** (then the row has 5
characters: `=` plus 4 lanes). Cars on zebra crossings are encouraged.

`difficulty` 0–3: harder chunks start appearing further along the walk.
`weight`: how often it's picked. `npm run validate` checks that **every chunk
has a way through** (you can move one lane per row), so you can't accidentally
build a wall.

### Levels (`content/levels/<id>.json`)

- Distances are in pixels (**20 px ≈ 1 m**). Clock values are minutes after
  midnight: `510` = 08:30, `540` = 09:00.
- `speed`: running speed starts at `start`, grows by `accel` per second up to `max`.
- `chunks.start`: chunks always placed first; `chunks.pool`: `"all"` or a list.
- `chunks.fillers`: things sprinkled into the gaps between chunks, like parked
  cars filling the parking lane or coins on the tram tracks.
- `ragePerSecond`: Milan annoys you constantly; the meter fills by itself.
- `traffic`: things that keep turning up on a timer, e.g.
  `{ "hazard": "movingCar", "lanes": [3], "every": [1.4, 3.0], "ahead": 760 }`.
  The game never lets traffic wall off the sidewalk.
- `shops`: the shop signs painted on the buildings (BAR, TABACCHI, POKE…).
- `boss`: `{ "id": "sciura", "at": 7600 }` starts the tram race there.

To test a spot in a level without running there, add `?start=<distance>` to
the URL, e.g. `http://localhost:5173/?start=7400` to begin just before the race.

Balance tips: a good run is around 50–60 seconds and arrives a few minutes
early. Leave about a second between big threats at full speed.

## 4. Sprites (`content/sprites/<id>.json`)

Pixel art is **text**: each frame is a list of rows, and each character is a
colour from [`content/palette.json`](../content/palette.json). `.` is
transparent. All rows of a frame must be the same width. This makes art
reviewable in a normal GitHub diff, and you can draw in any text editor.

```json
{
  "$schema": "../../schemas/sprite.schema.json",
  "id": "poo",
  "scale": 2,
  "frames": {
    "idle": [
      "....b.....",
      "...bbbb...",
      "..bbbubbb.",
      ".BBBBBBBB."
    ]
  },
  "authors": ["your-handle"]
}
```

- `scale`: logical pixels per sprite pixel (default 2). The screen is 390 wide.
- `palette`: optional extra colours just for this sprite, e.g. `{ "z": "#FF00FF" }`.
- `variants`: palette swaps that the game can pick, e.g. the player's shoes
  getting dirty or the Sciura's white and black dogs:
  `"variants": { "white": { "l": "#EDE8DC" } }`.
- Hook a sprite to a hazard with `"sprite": "<id>"` in the hazard file.
- Frame names the engine looks for: hazards `idle` (mines also `squashed`),
  chargers `ride1`/`ride2`, stands `full`/`empty`; the player `walkA`, `walkB`,
  `hop`; dogs `walk1`, `walk2`, `sit`; the Sciura `idle`, `chat`.

Prefer drawing in Aseprite or Piskel? Export a 1× PNG and open an issue: we'll
convert it (a PNG importer is on the roadmap).

**Art rules:** caricature **behaviour and outfit**, never ethnicity. Every human
uses the same skin colours from the palette (`s`, `S`). No real logos.

## 5. Music (`content/music/<id>.json`)

Songs are tracker patterns: each channel is a list of steps separated by spaces.

```json
"channels": [
  { "wave": "triangle", "volume": 0.5, "notes": "A2 . A3 . F2 . F3 ." },
  { "wave": "drums",    "volume": 0.35, "notes": "x . h . s . h ." }
]
```

- Notes: `C4`, `F#3`, `A#2` (sharps only). `.` = keep ringing. `-` = silence.
- Waves: `square`, `triangle`, `sawtooth`, `sine`, `drums`.
- Drums: `x` kick, `s` snare, `h` hi-hat.
- All channels need the same number of steps; the pattern loops.
- Pick a level's song with `"music": "<id>"` in the level file.

## 6. Bosses (`content/bosses/<id>.json`)

A boss is behaviour code in `src/sim/bosses/` plus a JSON file for everything
tunable. The Sciura is a **race to the tram**: `params` hold the race length,
her pace and rubber-banding, how far ahead her attacks appear, the stumble time
after a complaint, the shove damage, and the penalty for missing the tram.
`phases` (by race progress, 0 to 1) pick how often she attacks and with what:
`poo`, `leash` (a barrier across `leashSpan` lanes) or `dog`.

Rebalancing her or writing new lines (`intro`, `taunt`, `attack`, `hurt`,
`win`, `lose`) needs no code. A brand-new boss needs a new script: open an issue
with the design first.
