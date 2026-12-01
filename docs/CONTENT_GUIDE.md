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

Balance tips: at base speed you walk 70 px/s. A level should be finishable at
normal pace with a couple of minutes to spare, and give the player around 1.5
seconds between big threats.

## 4. Art (from M2)

- Sprites: PNG, 16×16 or 16×24 base grid, drawn at 1× and scaled by the game.
- Use the shared palette (coming as `content/palette.png`). No anti-aliasing.
- Characters are caricatures of **behaviour and outfit**, not of ethnicity:
  every human NPC uses the same skin-tone palette.
- No real logos. Make it generic but recognisable.
