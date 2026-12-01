# MILANO DA SCHIVARE — Game Design Document

> *Arrivare in ufficio. Vivo. Con le scarpe pulite.*
> *Get to the office. Alive. With clean shoes.*

UI mockup: https://claude.ai/artifact/6PTDrys12TEvjX3SuoBzUy

## 1. Locked decisions

| Topic | Decision |
|---|---|
| Language | Italian first, English subtitles (toggle) |
| Platform | Mobile browser first (portrait 390×844 reference), desktop browser works too |
| Mode | Fixed levels (campaign: one week) first; endless mode later |
| Tech | Phaser 3 + TypeScript + Vite, deploy to GitHub Pages / itch.io |
| Art | 16-bit-ish pixel art, grey Milan palette with spritz-orange & tram-yellow accents |
| Fonts | Press Start 2P (display), VT323 (body / subtitles) |

## 2. Pitch

You are a perfectly normal Milanese citizen paying 1.400 €/month for 38 m² in NoLo.
Every day you walk to the office. The city is the enemy. Satire targets behaviours
and the system — never ethnic groups.

## 3. Core loop

Vertical auto-scrolling sidewalk (top-down). Drag to move left/right (lane-free,
analog), drag up to hurry. Reach the office before 09:00 without any meter hitting zero.

### Meters
| Meter | Drains from | At zero |
|---|---|---|
| TEMPO | detours, slow walkers, crowds | "SEI IN RITARDO" — boss writes "tutto ok?" |
| SCARPE | poo, mop water, puddles | can't enter the meeting like that |
| NERVI | near misses, noise, injustice, using LAMENTELA | breakdown: you move to Bergamo |

### Actions
- **Move** — drag pad (bottom-left).
- **SGUARDO** (milanese death stare) — freezes one NPC 2 s; cooldown ring.
- **LAMENTELA** — "Ma va' a lavorare!" clears a small radius; costs 10 Nervi.
- **OMBRELLO** — consumable shield vs water/butts from above.

### Street lanes (left → right)
Building wall (doors, balconies) · sidewalk · curb · parking strip · red bike lane · road with tram tracks. Crosswalks cross the right-hand lanes.

## 4. Hazards

| Hazard | Behaviour | Telegraph | Twist |
|---|---|---|---|
| Cacca di cane | static mine, −Scarpe, short skid | stink lines | stepped with LEFT foot = luck bonus |
| Cane che piscia | dog stops at lamppost / your leg | owner bubble | "Tranquillo, non fa niente!" |
| **Aznaram** in monopattino | fast charge down a sidewalk column | red striped lane + trap music fade-in + "♪" | sometimes two per scooter (×2 speed) |
| Auto sulle strisce | blocks crosswalk → forced detour into road | hazard lights | "2 MINUTI!" bubble, timer shows 47 min |
| Mozziconi | arc from balconies / bar tables | ground shadow target | accumulate into slippery layer |
| Secchio d'acqua sporca | door opens, splash zone on sidewalk | dashed zone + "!" | portinaia glares at YOU |
| Monopattini abbandonati | static walls across sidewalk | — | domino-fall when passed |
| Muro dello spritz | slow crowd wall | — | dodge = free olive |
| Rider | wrong-way in bike lane | bell | smiles; you can't even be angry |
| Cantiere eterno | fences shift each level | sign "Fine lavori: 2019" | — |

### Aznaram — visual spec
Meme-accurate look, no real brand logos: black tracksuit with white side stripe,
black cap, gold chain, crossbody bag (borsello) worn across the chest, bright
white sneakers, rental-style e-scooter, portable speaker blasting. Behaviour-based
caricature only; skin tone uses the same palette as every other NPC.

## 5. Power-ups
Caffè al banco (speed; price rises per level: 1,30 → 1,50 → …), Brioche (+Nervi),
Biglietto ATM (warp one lane), Nebbia (global slow-mo, you included), Ombrello.

## 6. Campaign — La Settimana

| Day | Zone | Featured hazards | Boss |
|---|---|---|---|
| LUN | NoLo | poo, dogs, buckets | La Sciura con 3 cani |
| MAR | Navigli | spritz crowds, butts, mosquitoes | Il Muro dello Spritz |
| MER | Porta Venezia | aznaram, riders | La Gang degli Aznaram |
| GIO | Centrale | roadworks, double parking, taxis | Il Cantiere Eterno |
| VEN | Corso Como | nightlife, influencers | Influencer con ring light |
| SAB | Design Week | everything + crowds | Il PR con la lista |
| DOM | Casa tua | — | Il Padrone di Casa (raises rent mid-fight) |

End of each day: earnings vs rent screen ("Ne mancano 1.372,30. Domani si riparte.").

## 7. Screens (see mockup)
1. Title — IT/SUB EN toggle, Start week, Endless (locked), Options, Leaderboard, news ticker.
2. La Settimana — bank balance, days until rent, 7 day cards, "ESCI DI CASA".
3. Gameplay — HUD (day, clock, €, 3 meters, home→office progress), playfield, Radio Lamentela narrator toasts, controls (drag pad, SGUARDO, LAMENTELA, OMBRELLO).
4. Fine giornata — cause of "social death", boss chat, daily budget, stats, share/retry/menu.
5. Referto — 9:16 shareable "medical report" image of the run (viral loop).

## 8. Narrator — Radio Lamentela (sample lines)
- "Aznaram da Via Padova. Si consiglia di esistere meno."
- "Il marciapiede è temporaneamente un parcheggio. Ci scusiamo per il disagio."
- "Oggi nebbia. Domani pure. Dopodomani, chissà."
- "Il caffè è aumentato di 10 centesimi. Per la tua serenità."

## 9. Milestones

| # | Scope | Status |
|---|---|---|
| M0 | Concept, GDD, UI mockup | ✅ |
| M1 | Grey-box prototype: scroll, drag movement, 3 hazards (poo, aznaram, bucket), meters, game over | next |
| M2 | Vertical slice: Monday/NoLo with art, audio, narrator, boss | |
| M3 | Remaining days, all hazards, power-ups, final boss | |
| M4 | Share card export, leaderboard, balancing, PWA polish | |
| M5 | Launch (itch.io + GitHub Pages), social push | |
