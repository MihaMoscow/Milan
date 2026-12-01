# MILANO DA SCHIVARE — Game Design Document

> *Arrivare in ufficio. Vivo. Con le scarpe pulite.*
> *Get to the office. Alive. With clean shoes.*

- **UI mockup:** https://claude.ai/artifact/6PTDrys12TEvjX3SuoBzUy (title, week map, gameplay HUD, game over, share card). It's private: share it from its Share menu if you want others to see it.
- **Status:** M0 (design) ✅ · M1 (grey-box prototype) ✅ · M2 (vertical slice: Monday/NoLo) ✅ · next: M3 content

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

## 3. Controls

The street scrolls by itself at walking pace. The clock is always running.

| Input (touch) | Keyboard | Action |
|---|---|---|
| Left thumb drag anywhere in the lower-left (floating joystick) | Arrows / WASD | Move. Left/right = sidestep; **up = hurry** (drains Nervi); **down = slow down / wait** |
| Quick flick up with the left thumb | Space | **Hop** (saltello): clears ground hazards (poo, butts). Short cooldown. |
| SGUARDO button | Q | **Milanese death stare**: auto-targets the nearest incoming threat and freezes it for 2 s. 6 s cooldown. |
| LAMENTELA button | E | **Complaint shockwave** ("Ma va' a lavorare!"): deflects aznaram and cancels buckets within ~6 m. Costs 10 Nervi. |
| OMBRELLO / RUBA! button | R | Contextual: **steal** an umbrella when next to a stand, otherwise **open** one (3 s shield vs water). |
| Pause button | P / Esc | Pause |

Planned: left-handed mirrored layout, vibration on hit (Android).

**Left-foot rule:** the walk cycle alternates feet. Step in poo on a left-foot
frame and it's *porta fortuna*: +200 points and +5 Nervi.

## 4. Meters and failure

| Meter | Drains from | At zero |
|---|---|---|
| TEMPO | the clock, stuns, detours, waiting | **SEI IN RITARDO**: the boss writes "tutto ok?" |
| SCARPE | poo, mop water | **SCARPE DISTRUTTE**: you can't walk into the meeting like that |
| NERVI | getting hit, near misses, hurrying, complaining | **CROLLO NERVOSO**: you move to Bergamo |

Reach the office before the deadline to win. Leftover time becomes bonus points.

## 5. Umbrella theft & karma ☂️

Bars have **umbrella stands** outside. Walk next to one and the umbrella button
becomes **RUBA!** (STEAL!).

- Success: +1 umbrella (a 3 s shield against water) and **+1 karma**.
  Narrator: *"Ombrello rubato. Benvenuto, adesso sei milanese."*
- Caught (chance set per stand, 30% by default): −15 Nervi, no umbrella.
  *"Ehi! Quello è mio!" — un signore col loden.*
- **Karma:** at the end of the day, each stolen umbrella adds a 35% chance (max 90%)
  that *your* umbrella got stolen while you were at work. *"Il cerchio della vita."*
- Later: karma carries across the week. Higher karma = more pickpockets and
  more umbrella thieves targeting you; at zero karma the Sciura greets you.

## 6. Hazards

| Hazard | Behaviour | Warning | Defence | Twist |
|---|---|---|---|---|
| Cacca di cane ✅ | `mine` | stink lines | hop / dodge | left foot = luck |
| **Aznaram** in monopattino ✅ | `charger` | red striped lane + trap music | dodge / stare / complain | two per scooter later (×2 speed) |
| Secchio d'acqua sporca ✅ | `splash` | dashed zone + "!" | step away / slow down / umbrella / complain | the portinaia glares at YOU |
| Portaombrelli ✅ | `stand` | highlight when in reach | — | steal it |
| Cane che piscia | splash variant | dog stops at a lamppost | dodge | "Tranquillo, non fa niente!" |
| Auto sulle strisce | wall | hazard lights | detour into the road | "2 MINUTI!", the timer says 47 |
| Mozziconi | arc projectile + mine | ground shadow | umbrella / dodge | pile up into a slippery layer |
| Monopattini abbandonati | wall | — | hop / dodge | domino-fall |
| Muro dello spritz | slow crowd | — | find the gap | dodge = free olive |
| Rider | charger in bike lane | bell | dodge | smiles; you can't even be angry |
| Cantiere eterno | moving walls | "Fine lavori: 2019" | — | moves a little every level |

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

Implemented as an **arena**: when the player reaches the boss's distance the
street stops scrolling and the player can move freely in a box until the boss
is beaten. The clock keeps running.

Shared rule: **the boss has a Nervi bar too.** Every boss follows the loop
**warning → attack → weak moment**. During the weak moment, LAMENTELA and
SGUARDO wear down the boss's patience. Three phases, each faster. The player
never shoots: they dodge, endure and complain at the right moment.

| Day | Boss | Attacks | How to win |
|---|---|---|---|
| LUN · NoLo | **La Sciura con 3 cani** ✅ | Leashes sweep the sidewalk like tripwires (hop over them); dogs leave poo; phase 3: leashes stretch and shrink into a web. She holds the first 30% of each leash up, so only the outer part trips you | SGUARDO → she stops to gossip (leashes go slack, a ring shows the complaint range) → get close and LAMENTELA. 3 hits |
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
| M3 | Remaining days, all hazards, power-ups, week map, final boss | next |
| M4 | Share card, pass-the-phone, ghosts, credits screen, left-handed mode, balancing, PWA, adaptive aspect ratio (less letterboxing on short phones) | |
| M5 | Launch (itch.io + GitHub Pages), daily leaderboard, social push | |
