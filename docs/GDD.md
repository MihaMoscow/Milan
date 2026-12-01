# MILANO DA SCHIVARE — Game Design Document

> *Arrivare in ufficio. Vivo. Con le scarpe pulite.*
> *Get to the office. Alive. With clean shoes.*

- **UI mockup:** https://claude.ai/artifact/6PTDrys12TEvjX3SuoBzUy (title, week map, gameplay HUD, game over, share card). It's private: share it from its Share menu if you want others to see it.
- **Status:** M0 ✅ · M1 ✅ · M2 ✅ · **M2.5: lane-runner rework ✅** (after the first playtest: free movement felt slow) · next: M3 content

---

## 1. Locked decisions

| Topic | Decision |
|---|---|
| Languages | **Bilingual from day one: Italian + English.** Player picks the main language; the other can be shown as subtitles. Every string lives in `content/i18n/{it,en}.json`; CI fails if one is missing. |
| Dev language | English (code, docs, issues). |
| Platform | Mobile browser first (portrait, 390×844 logical), desktop browser supported. |
| Mode | Fixed levels (campaign: one week) first; endless mode later. |
| Tech | Phaser 3 + TypeScript + Vite. Deterministic simulation separate from rendering. |
| Art | 16-bit-ish pixel art, grey Milan palette with spritz-orange and tram-yellow accents. Fonts: Press Start 2P + VT323. |
| Licenses | Code **MIT**, content (art, levels, jokes, translations) **CC BY-SA 4.0**. |
| Open source | Data-driven so people can contribute levels, characters, art and jokes without touching the engine. |

## 2. Pitch

You are a perfectly normal Milanese citizen paying 1.400 €/month for 38 m² in
NoLo. Every morning you walk to the office. The city is the enemy.

**Tone:** deadpan and bureaucratic, voiced by a sarcastic narrator (*Radio
Lamentela*). Satire targets **behaviours and the system**, never ethnic groups.

## 3. Core loop and controls (lane runner, since M2.5)

The first playtest showed that free movement on an open street felt slow and
aimless. The game is now a **lane runner**: you run by yourself, and faster
over time (170 → 290 px/s), and you only decide which lane to be in and when
to jump.

**Four lanes in a narrow street**, with buildings on both sides (it should feel
cramped, like the real thing):

| Lane | Trouble |
|---|---|
| Shopfronts | mop buckets from doorways, umbrella stands, café tables, people on their phones |
| Sidewalk | poo, cars parked on the sidewalk, people on their phones, wrong-way riders, aznaram |
| Parking | full of parked cars, double-parked SUVs ("2 MINUTI!"), cars parked across two lanes |
| Road + tram tracks | oncoming cars, slow cars to overtake, wrong-way riders, the tram, and coins |

There's no bike lane: in Milan it's a rare find (playtest feedback). The road is
optional and dangerous; chunks only guarantee a way through the first three lanes.

**Traffic timers** keep the street alive: oncoming cars every 1.5–3 s, riders,
people on their phones and aznaram every 6–10 s, independent of chunks.

| Input (touch) | Keyboard | Action |
|---|---|---|
| Swipe left / right (anywhere) | ← → / A D | Change lane (snaps in 0.13 s) |
| Swipe up | ↑ / W / Space | Jump: clears ground hazards (poo, scooters, leashes, dogs). Not cars. |
| **LAMENTELA** button (the only button) | E / Enter | With a full **rage meter**: *"MA VA' A LAVORARE!"* clears the street ahead (cars drive off, aznaram flee, poo vanishes). The tram ignores you. |
| Pause | P / Esc | Pause |

**Rage meter:** fills when the city hurts you (poo, crashes, splashes, near
misses, shoves) and slowly by itself, because Milan annoys you constantly.

**Umbrellas are automatic:** run through a stand to steal one (30% chance of
getting caught); it opens by itself against the next mop bucket.

**Coins:** one euro each. The end screen does the rent maths:
*"Affitto: 1.400 €. Raccolti oggi: 23 €. Ne mancano 1.377 €."*

**Left-foot rule:** step in poo on a left-foot frame and it's *porta fortuna*.

## 4. Meters and failure

| Meter | Drains from | At zero |
|---|---|---|
| TEMPO | the clock; every crash and stun costs time | **SEI IN RITARDO**: the boss writes "tutto ok?" |
| SCARPE | poo, mop water | **SCARPE DISTRUTTE**: you can't walk into the meeting like that |
| NERVI | getting hit, near misses, hurrying, complaining | **CROLLO NERVOSO**: you move to Bergamo |

Reach the office before the deadline to win. Leftover time becomes bonus points.

## 5. Umbrella theft & karma ☂️

Bars have umbrella stands on the shopfront lane. Run through one to steal an umbrella.

- Success: +1 umbrella (it automatically blocks the next mop bucket) and **+1 karma**.
- Caught (30% by default): nerves damage, rage up, no umbrella. *"Ehi! Quello è mio!"*
- **Karma:** at the end of the day, each stolen umbrella adds a 35% chance (max
  90%) that *your* umbrella got stolen while you were at work.

## 6. Hazards

| Hazard | Behaviour | Warning | Defence | Twist |
|---|---|---|---|---|
| Cacca di cane ✅ | `mine` | stink lines | jump / change lane | left foot = luck |
| Parked car ✅ | `block` | — | change lane (can't jump) | everywhere: sidewalk, crosswalks, parking |
| Double-parked SUV ✅ | `block` | hazard lights | change lane | "2 MINUTI!" |
| Car parked sideways ✅ | `block`, 2 lanes | — | change lane | blocks two lanes |
| **Aznaram** in monopattino ✅ | `charger` | flashing red lane + bass thumps | change lane / complain | — |
| Tram ✅ | `charger` (tram lane) | flashing yellow lane + bell | get off the tracks | the complaint does nothing |
| Monopattino abbandonato ✅ | `mine` | — | jump | — |
| Secchio d'acqua sporca ✅ | `splash` | dashed zone + "!" | change lane / umbrella | the portinaia glares at YOU |
| Portaombrelli ✅ | `stand` | — | run through it | steal one |
| Coins ✅ | `coin` | — | — | towards the rent |
| Car door opening | block that appears | door ajar | change lane | M3 |
| Cane che piscia | splash variant | dog stops at a lamppost | change lane | "Tranquillo, non fa niente!" (M3) |
| Rider contromano ✅ | `mover` (sidewalk or road) | — | change lane | smiles; you can't even be angry |
| Pedone col telefono ✅ | `mover`, slow | — | overtake | stops dead for a voice note |
| Oncoming / slow cars ✅ | `mover` (road) | headlights | change lane | — |
| Tavolino del bar ✅ | `block` (shopfronts) | — | change lane | the spritz has right of way |
| Cantiere eterno | moving blocks | "Fine lavori: 2019" | — | M3 |

✅ = playable in M1.

### Aznaram, visual spec
Meme-accurate outfit with no real logos: black tracksuit with a white side
stripe, black cap, gold chain, crossbody bag worn across the chest, bright white
sneakers, e-scooter, portable speaker blasting. The caricature is behaviour and
outfit only; every human NPC uses the same skin-tone palette.

## 7. Power-ups (M3)
Caffè al banco (speed; price rises each level: 1,30 → 1,50 → …), Brioche (+Nervi),
Biglietto ATM (warp a lane), Nebbia (global slow-mo, you included), Ombrello.

## 8. Bosses

Bosses are **chase/race set pieces inside the runner**, not separate arenas:
the street keeps scrolling, the boss attacks through the lanes, and the rage
complaint is your one weapon. Losing a boss costs time, not the run. The table
below lists the original ideas for the other days; they'll be reworked into the
lane format in M3.

| Day | Boss | Attacks | How to win |
|---|---|---|---|
| LUN · NoLo | **La Sciura con 3 cani: race to tram 9** ✅ | She runs beside you and cuts into your lane (bump = shoved). Her dogs make trouble ahead: leash barriers across 3–5 lanes (jump), poo trails, a dog charging down your lane. Three phases, more attacks each time. She runs at 91% of your pace with rubber-banding | First to the tram stop. A full rage meter makes her stumble. **Win**: board and ride to the office. **Lose**: the doors close, +2 minutes, run the rest |
| MAR · Navigli | **Il Muro dello Spritz** | A crowd wall advances; gaps open and close to the beat; spilled spritz = orange slippery puddles | Rhythm: pass through gaps on the beat. Each "permesso, permesso" damages the wall |
| MER · Porta Venezia | **La Gang degli Aznaram** | Scooter formations; the leader's speaker sets the beat, every bass drop is a charge | Survive 3 songs and the speaker battery dies. In the silence the gang is defenceless |
| GIO · Centrale | **Il Cantiere Eterno** | The arena shrinks; an excavator arm sweeps; drills send shockwaves; the "Fine lavori" date goes up each phase | Reach the gap before it closes; LAMENTELA the foreman's office |
| VEN · Corso Como | **Influencer con ring light** | A camera field-of-view cone sweeps; the ring light blinds; in frame = "hai rovinato la storia" (Nervi drain) | Stay out of shot for 3 takes and she gives up |
| SAB · Design Week | **Il PR con la lista** | Crowd dodging + timed excuse picking ("Sono con Marco", "Sono dello studio") | The right excuses get you in. Excuses are community content. |
| DOM · Casa tua | **Il Padrone di Casa** (final) | P1: flying contract clauses; P2: "Aumento ISTAT", the rent counter climbs while you grab coins; P3: everything | You win… and the end screen says *"Contratto rinnovato. +5%."* |

## 9. Campaign — La Settimana

One level per weekday (zones as in the boss table). At the end of each day, an
earnings-vs-rent screen: *"Ne mancano 1.372,30. Domani si riparte."*

## 10. Screens

1. **Title**: language (IT/EN), subtitles toggle, start, daily seed, news ticker. *(M1 ✅)*
2. **La Settimana**: bank balance, days until rent, 7 day cards. *(M3)*
3. **Gameplay**: HUD (day, clock, score, 3 meters, home→office progress), street,
   narrator toasts, controls. *(M1 ✅, grey boxes)*
4. **Fine giornata**: cause, stats, karma outcome, retry/menu. *(M1 ✅)*
5. **Referto**: 9:16 shareable "medical report" image of the run. *(M4)*

## 11. Narrator — Radio Lamentela (samples)
- "Aznaram da Via Padova. Si consiglia di esistere meno."
- "Il marciapiede è temporaneamente un parcheggio. Ci scusiamo per il disagio."
- "Oggi nebbia. Domani pure."
- "Il caffè al banco è aumentato di 10 centesimi. Per la vostra serenità."

## 12. Architecture

```
content/ (JSON, CC BY-SA)  ──►  src/content/registry.ts (auto-discovers files)
  hazards, levels, bosses, i18n, sprites (text pixel art), music (tracker text)
                                        │
                     seed + inputs ──►  src/sim/world.ts  (pure, deterministic, fixed 60 Hz step)
                                        │  state + events
                                        ▼
                                src/scenes/*  (Phaser: draws, plays sounds, reads touch)
                                src/audio/    (WebAudio chiptune synth + step sequencer, no audio files)
```

- **Art pipeline:** sprites are text grids over a shared palette, turned into
  textures at boot, with palette-swap variants (dirty shoes, dog colours,
  the Sciura turning red with anger).
- **Audio:** sound effects are synthesised; songs are tracker patterns in JSON.
  The aznaram's speaker thumps bass while he lines up.

- **Determinism:** `World` uses only its seeded `Rng`, fixed time steps and the
  input frames, and it records every input frame. Same seed + same inputs =
  same run (enforced by tests). This gives us for almost nothing:
  daily challenges, replays, ghosts, cheat-checking leaderboard runs (re-simulate
  on the server) and lockstep multiplayer.
- **Data-driven:** hazards are a behaviour (`mine`, `charger`, `splash`,
  `stand`, …) plus numbers and text. New content = new JSON files, validated
  by `schemas/` in CI.

## 13. Contribution model

See [CONTRIBUTING.md](../CONTRIBUTING.md) and [CONTENT_GUIDE.md](CONTENT_GUIDE.md).

- Entry points for non-coders: joke, hazard and level issue forms; translation edits.
- JSON Schemas give editor autocompletion; `npm run validate` checks
  cross-references and IT/EN parity.
- CI on every pull request (validate, typecheck, test, build); main deploys to GitHub Pages.
- `authors` field in every content file → auto-generated credits (M4).
- Later: per-pull-request playable previews, an in-browser level editor that exports JSON,
  city packs ("Roma da schivare").

## 14. Multiplayer roadmap

| Option | What | Backend | When |
|---|---|---|---|
| Pass the phone | Party mode: everyone plays the same seed, compare reports | none | M4 |
| Challenge links & ghosts | "Beat my Monday" link replays your run as a ghost | none (input log in the link or a tiny store) | M4 |
| Daily challenge | Same day for everyone (`dailySeed` already in M1), leaderboard | small serverless + KV; server re-simulates submitted inputs | M5 |
| Real-time co-op / versus | 2–4 players, room code. Co-op: everyone must make it ("aspettami!"). Versus: race, kick poo onto friends' path | lockstep over WebRTC (sync inputs only) or a small relay server | 2.0 |
| **"La Città" (asymmetric)** | One player, or an audience on their phones, *is the city* and spends energy placing aznaram, buckets and SUVs in front of the walker | relay server | 2.0 headliner |

## 15. Milestones

| # | Scope | Status |
|---|---|---|
| M0 | Concept, GDD, UI mockup | ✅ |
| M1 | Grey-box prototype: scrolling street, floating joystick + hop, 3 meters, poo / aznaram / bucket, umbrella theft + karma, stare, complain, bilingual UI, daily seed, game over. Data-driven content, deterministic sim, tests, CI | ✅ |
| M2 | Vertical slice: Monday/NoLo with pixel art (text sprites), chiptune sound + music, idle narrator lines, Sciura boss fight, `?start=` test URL | ✅ |
| M2.5 | Lane-runner rework after the playtest: 5 lanes incl. tram tracks, swipes + one rage button, parked cars everywhere, coins, chunk-built streets with path validation, Sciura tram race | ✅ |
| M2.6 | Playtest 2: 4 lanes in a narrow street (no bike lane), road traffic (oncoming/slow cars, riders), people on phones, café tables, aznaram on a timer, shop signs, buildings on both sides, one action per swipe | ✅ |
| M3 | Remaining days, more hazards (car doors opening, peeing dogs), power-ups, week map, final boss | next |
| M4 | Share card, pass-the-phone, ghosts, credits screen, left-handed mode, balancing, PWA, adaptive aspect ratio (less letterboxing on short phones) | |
| M5 | Launch (itch.io + GitHub Pages), daily leaderboard, social push | |
