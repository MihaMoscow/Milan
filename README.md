# Milano da Schivare

> *Arrivare in ufficio. Vivo. Con le scarpe pulite.*
> *Get to the office. Alive. With clean shoes.*

A satirical arcade game about surviving the sidewalks of Milan as a perfectly
normal citizen: dog poo, aznaram on e-scooters, mop buckets, cars parked on
the crosswalk, and €1,400 rent. Bilingual 🇮🇹 Italian / 🇬🇧 English. Plays in
the mobile browser.

**Status:** vertical slice (milestone M2): Monday in NoLo is fully playable with pixel art, chiptune music and the first boss, *La Sciura con 3 cani*.

## Play locally

```bash
npm install
npm run dev
```

Open the printed "Network" URL on your phone (same Wi-Fi), or the local URL on
desktop (arrows/WASD to move, Space hop, Q stare, E complain, R umbrella).

## How to play

- **Left thumb:** drag anywhere bottom-left to move. Up = hurry, down = slow down. Flick up = hop.
- **SGUARDO:** freeze the nearest threat with a Milanese death stare.
- **LAMENTELA:** "Ma va' a lavorare!" pushes threats away. Costs nerves.
- **OMBRELLO / RUBA!:** open an umbrella, or steal one from a bar's stand. Karma remembers.
- Reach the office before 09:00 with your shoes and nerves intact.
- Step in poo with your **left** foot: it brings luck.
- Before the office, the Sciura and her three dogs block the way. Hop the leashes, STARE to make her gossip, then get close and COMPLAIN.

## Contribute

Jokes, translations, hazards and levels are plain JSON files. No coding needed.
Start with [CONTRIBUTING.md](CONTRIBUTING.md) and the [content guide](docs/CONTENT_GUIDE.md).
The full design lives in [docs/GDD.md](docs/GDD.md).

```bash
npm run check   # validate content + typecheck + tests
```

## License

Code: [MIT](LICENSE). Content (art, levels, jokes, translations): [CC BY-SA 4.0](LICENSE-CONTENT.md).
