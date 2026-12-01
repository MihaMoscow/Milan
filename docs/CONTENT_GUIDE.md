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
| `mine` | Sits still and hurts when you step on it | — |
| `charger` | Warns with a red lane, then rushes at you | `speed`, `telegraph` (s), `triggerAhead` (px), `nearMiss` (px) |
| `splash` | A zone next to it activates when you get close | `triggerAhead`, `telegraph`, `duration`, `zoneW`, `zoneH` |
| `stand` | Something you can steal from (umbrellas) | `noticeChance` (0–1), `reach` (px) |

`damageType` decides how you defend: `ground` (hop over it), `water`
(open an umbrella), `body` (only dodging helps), `none`.

`effects` are applied on hit: `shoes`, `nerves` (negative = damage),
`time` (game minutes lost), `stun` (seconds frozen), `skid` (slide).

Example — a cigarette butt you can hop over:

```json
{
  "$schema": "../../schemas/hazard.schema.json",
  "id": "cigaretteButt",
  "name": "hazard.cigaretteButt.name",
  "label": "hazard.cigaretteButt.label",
  "behaviour": "mine",
  "damageType": "ground",
  "size": { "w": 8, "h": 4 },
  "color": "#EDE6D6",
  "effects": { "nerves": -2 },
  "lines": { "onHit": ["radio.butt.1"] },
  "authors": ["your-handle"]
}
```

Then add `hazard.cigaretteButt.name`, `hazard.cigaretteButt.label` and
`radio.butt.1` to both language files.

Need a behaviour that doesn't exist yet, like "falls from a balcony"? Open an
issue: new behaviours are TypeScript in `src/sim/world.ts`.

## 3. Levels (`content/levels/<id>.json`)

- Distances are in pixels (**20 px ≈ 1 m**). `d = 0` is your front door.
- Clock values are minutes after midnight: `510` = 08:30, `540` = 09:00.
- `lanes` describe the street from left (building wall, x = 0) to right (x = 390).
- `spawns` place hazards by hand: `at` (distance) plus `x` or `lane`.
- `random` sprinkles hazards with the level's seed: one every `[min, max]` px.
  The same seed always produces the same street.

To test a spot in a level without walking there, add `?start=<distance>` to
the URL, e.g. `http://localhost:5173/?start=4400` to begin just before the boss.

Balance tips: at base speed you walk 70 px/s. A level should be finishable at
normal pace with a couple of minutes to spare, and give the player around 1.5
seconds between big threats.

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
tunable: patience, phases (speed, amplitude, how often the dogs poo), leash
length, chat time, damage, sprites and all lines (`intro`, `taunt`, `chat`,
`hurt`, `defeat`). Put it in a level with
`"boss": { "id": "sciura", "at": 4500 }`: when the player reaches `at`, the
street stops scrolling until she's beaten.

Rebalancing the Sciura or writing her new gossip lines needs no code at all.
A brand-new boss needs a new script: open an issue with the design first.
