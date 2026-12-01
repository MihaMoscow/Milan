# Milano da Schivare

> *Arrivare in ufficio. Vivo. Con le scarpe pulite.*
> *Get to the office. Alive. With clean shoes.*

A satirical arcade game about surviving the sidewalks of Milan as a perfectly
normal citizen: dog poo, aznaram on e-scooters, mop buckets, cars parked on
the crosswalk, and €1,400 rent. Bilingual 🇮🇹 Italian / 🇬🇧 English. Plays in
the mobile browser.

**Status:** Monday in NoLo is fully playable as a lane runner, with pixel art, chiptune music and the first boss, a race to the tram against *La Sciura con 3 cani*.

## Play locally

```bash
npm install
npm run dev
```

Open the printed "Network" URL on your phone (same Wi-Fi), or the local URL on
desktop (arrow keys).

## How to play

- You run by yourself, and faster and faster. **Swipe left/right** to change lane, **swipe up** to jump.
- Four lanes in a narrow street: shopfronts, sidewalk, parking and the road with tram tracks. Cars are parked everywhere (sidewalk, crosswalks, double-parked). You can't jump a car.
- The road has coins, oncoming cars, wrong-way riders and the tram. The sidewalk has people staring at their phones and aznaram.
- Everything that annoys you fills the **rage meter**. When it's full, tap **LAMENTELA**: *"MA VA' A LAVORARE!"* clears the street ahead. The tram does not care.
- Run through a bar's umbrella stand to steal an umbrella; it blocks the next mop bucket. Karma remembers.
- Step in poo with your **left** foot: it brings luck.
- Halfway, the **Sciura and her three dogs race you to tram 9**. Win and you ride to the office; lose and the doors close in your face.
- Keyboard: left/right arrows, up arrow or Space to jump, E to complain, P to pause.

## Contribute

Jokes, translations, hazards and levels are plain JSON files. No coding needed.
Start with [CONTRIBUTING.md](CONTRIBUTING.md) and the [content guide](docs/CONTENT_GUIDE.md).
The full design lives in [docs/GDD.md](docs/GDD.md).

```bash
npm run check   # validate content + typecheck + tests
```

## License

Code: [MIT](LICENSE). Content (art, levels, jokes, translations): [CC BY-SA 4.0](LICENSE-CONTENT.md).
