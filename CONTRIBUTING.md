# Contributing to Milano da Schivare

Grazie! Thanks for wanting to make Milan's sidewalks even worse. 🙏

You **don't need to be a programmer** to contribute. Most of the game is
plain data files under [`content/`](content/): jokes, hazards, levels and
translations. The engine reads them automatically.

The project language is **English** (code, issues, docs). The game itself is
**bilingual Italian + English**, and every player-facing line must exist in both.
Can't write one of the two? Write the one you know and say so in the pull
request: someone will translate it.

## Ways to contribute

| I want to… | Difficulty | Where |
|---|---|---|
| Suggest a joke or narrator line | 🟢 no code | [Open a "Joke" issue](../../issues/new?template=joke.yml) or edit `content/i18n/*.json` |
| Fix or improve a translation | 🟢 no code | `content/i18n/it.json`, `content/i18n/en.json` |
| Propose a new hazard or character | 🟢 no code | [Open a "Hazard" issue](../../issues/new?template=hazard.yml) |
| Add a hazard that uses an existing behaviour | 🟡 JSON | `content/hazards/` — see [docs/CONTENT_GUIDE.md](docs/CONTENT_GUIDE.md) |
| Design a stretch of street (a chunk) | 🟢 text grid | `content/chunks/` — see the guide |
| Add or tune a level | 🟡 JSON | `content/levels/` — see the guide |
| Draw or fix sprites | 🟡 text pixel art | `content/sprites/` — see the guide |
| Compose music | 🟡 tracker text | `content/music/` |
| Rebalance a boss or write boss lines | 🟡 JSON | `content/bosses/` |
| Write a new behaviour, fix bugs, improve the engine | 🔴 TypeScript | `src/` |

## Getting started

You need [Node.js](https://nodejs.org) 20 or newer.

```bash
npm install
npm run dev      # opens a dev server; open the "Network" URL on your phone
npm run check    # validates content + typechecks + runs tests (CI runs this too)
```

## The golden rules

1. **Punch at behaviour, not at people.** The satire targets things people *do*
   (parking on the crosswalk, riding a scooter on the sidewalk) and the system
   (rent, roadworks). Never ethnicity, religion, nationality, gender, sexuality,
   disability or body.
2. **No real private individuals.** Public figures only in obviously satirical,
   non-defamatory ways, and preferably not at all.
3. **No real brand logos or trademarks** in art. Generic tracksuit, yes. Three
   stripes, no.
4. **Bilingual always.** Every new i18n key goes in `it.json` *and* `en.json`.
   `npm run validate` fails otherwise.
5. **Deterministic simulation.** Code under `src/sim/` must not use
   `Math.random`, `Date`, timers or anything from Phaser/DOM. Use `world.rng`.
   This is what makes daily challenges, replays and multiplayer possible.
6. **Credit yourself.** Add your name or handle to the `authors` array of any
   content file you create. It appears in the game credits.

## Pull requests

- One topic per pull request (one level, one hazard, a batch of jokes, …).
- Run `npm run check` before pushing.
- Every pull request gets checked by CI. Once GitHub Pages previews are set up,
  maintainers will play-test your change from the preview link.
- By contributing you agree that code is released under [MIT](LICENSE) and
  content under [CC BY-SA 4.0](LICENSE-CONTENT.md).

## Project layout

```
content/         ← game data (CC BY-SA). Contributors mostly work here.
  hazards/       one JSON per hazard/character
  chunks/        stretches of street drawn as text grids (chunk-legend.json maps characters)
  levels/        one JSON per day
  bosses/        boss tuning and lines
  sprites/       pixel art as text (palette.json holds the colours)
  music/         tracker-style songs
  i18n/          it.json + en.json — every player-facing string
schemas/         JSON Schemas (your editor autocompletes content files from these)
src/sim/         deterministic game rules — no Phaser here (bosses/ too)
src/audio/       chiptune synth + music sequencer
src/scenes/      Phaser screens (title, game, game over)
src/ui/          controls, HUD helpers, look & feel
tests/           vitest tests
scripts/         content validator
docs/            design docs and guides
```
