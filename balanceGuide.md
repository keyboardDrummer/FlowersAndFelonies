# Balance guide

This guide helps balance the game. It has two parts:

1. **Truths**: what should hold in the game, how to check it, and whether it held the last time.
2. **Formulas**: how the numbers depend on each other, to find out which one to change when a truth is broken.

The design behind the truths is in `designerGuide.md`. Names in `CODE` are constants in `game/src/sim/`. When a
number here differs from the code, the code is right and this guide needs an update.

## How to use it

**Checking (a playtest session).** Run the checks, fill in the result and the date, and report what is broken. Change no
balance: that is a separate decision. For a truth that is "not measured", write a check first. Play several
games with different seeds, because single games differ a lot.

**Balancing.** Pick a broken truth. Use its formula for a first estimate of the new number, change it, and run the check
again. A check decides, not the formula: bots and the map do things a formula leaves out. Then run the other
checks too, since one number often moves several truths.

**Changing the game.** A change that moves a truth updates its row here, in the same pull request.

The start zone is called Meadows in the game, the average zone Midland, and the warzone Frozen Hell. The six other zones are new (2027-01-01) and
no truth here was checked for them, unless it says so.

**Zones before the full world.** Balance each zone in its own world first, and the full world (`mixed` in the code) only after that. It puts
the nine zones next to each other, so in it they affect each other: players and bots walk from one zone into the next, and a game's pay depends on the zone it is in.
Balancing it first would mix up a zone's own numbers with what its neighbours do to it. Once each zone holds its truths on its own, what still breaks in
the full world comes from the zones meeting, and is balanced there.

Bots are the players in these checks. They show what the numbers do, not whether it is fun, and humans may play better.

# Truths

**From** says where a truth comes from: *decided* by the designer, or *proposed*: inferred from the design or the code, and
still to be confirmed or scrapped. Commands run in `game/`; `x.test.ts` means `npx vitest run test/x.test.ts`.

## Shacks and money

| # | Truth | From | Check | Last result |
| --- | --- | --- | --- | --- |
| S1 | In the start zone with 40 players, three cobblers in good spots pay their builders back and a fourth does not | decided | `npm run tune:villages` (real play), `npm run tune:cobblers` (always 3 or 4 of them) | **A fourth still pays too** on the bigger map (2026-12-28, `tune:cobblers`, 5 games each): +214 with three, +59 with four. Before that (2026-12-27, since bots pull storms away from the nearest village, 9 to 16 games of 20 min): with up to three they make +632 each, with up to four +331, but then only 3.0 stand on average; by estimate four that all stand make some +120. `tune:cobblers` was not run again. Before that, with upkeep (2026-12-26): **holds in real play** for three: +386 each when bots build up to three (12 games of 20 min). With up to four they still make +198, but then only 2.8 stand on average; by estimate four that all stand about break even (−10). **Not in `tune:cobblers`**, which is stricter: −62 to −73 with three, −165 to −177 with four (20 games each). See *Upkeep of shops*. Before upkeep, at random places: held (2026-12-24, 10 games, with storm kites, before there were three smithies and bowyers): +107 and −41. Without kites: +32 and −53. When lightning aimed at buildings: +27 and −92. Without thieves, same games: +73 and −45. Before that **borderline** (2026-12-22, 16 games, with hide and seek): a third about breaks even (it loses 12 coins), a fourth loses 97. An earlier run, before the crown, gave +91 and −27: each cobbler earns the same as in other runs with the crown (40 a minute), but it stood only 9.6 min before it burned. It was broken by the second storm, until the builder's share went from 10% to 17%. With the vehicle shop but no crown (2026-12-23, 10 games): 36 and −68, against 93 and −15 on the same seeds without it. Cobblers burned a little sooner (10.6 against 12.2 min); whether that is chance or the extra building is not known |
| S2 | In every zone the shops that bots build pay their builders back, whatever the kind (`playersPer` in `zones.ts`: at the start 3 cobblers, 3 smithies, 3 bowyers and 2 markets; in the average zone 4, 4, 3 and 2; in Frozen Hell 4, 4, 4 and 2) | proposed (it was decided that a third smithy or bowyer does not pay; there are more now, for the sake of more villages) | `ZONE=average npm run tune:villages` (or `start`, `warzone`): the profit of a shop over its life | Holds (2026-12-31, 500 m with 60 players, 10 and 20 games of 15 min): the kind that earns least makes about +1200 in Midland (bowyers) and +290 in Frozen Hell (markets). Before that: Holds, in Frozen Hell only just (2026-12-30, with more shops there, 12 to 18 games of 20 min a zone): the kind that earns least makes +516 at the start, +344 in the average zone and +65 in Frozen Hell (6.6 shops instead of 4.6). On 12 other seeds there: +94, +32, +54 and +16 (cobbler, market, smithy, bowyer). Before that: Holds (2026-12-30, with hovels and shops in towns that take 8 hits, 10 games of 20 min a zone, 20 in Frozen Hell): the kind that earns least makes +335 at the start (smithies), +280 in the average zone and +532 in Frozen Hell (bowyers). Before that: Holds, for a bowyer in the average zone only just (2026-12-28, with the coin magnet and nobility, 10 games of 20 min a zone): a bowyer makes +341 at the start, +13 in the average zone and +195 in Frozen Hell, a market +921, +149 and +499. (One run; the average zone's bowyer was +111 on the same seeds before.) Before that: Holds (2026-12-28, less pay for hide and seek and keep-up, 10 games of 20 min a zone, 26 in Frozen Hell): a bowyer, which earns least, makes +214 at the start, +111 in the average zone and about +210 in Frozen Hell. Markets earn less than before: +867 (it was +1899) and +540 (+1425) in the first two. Before that: Holds (2026-12-27, dearer bows, 24 to 72 games of 20 min a zone): a bowyer, which earns least, makes +205 at the start, +77 in the average zone (90% sure: +39 to +118) and +269 in Frozen Hell. See *Two markets and dearer bows*. Before that, with upkeep (2026-12-25, 12 games a zone): +50, **−96** and +144. Before upkeep, with light and big storms (2026-12-24, 12 games of 20 min): holds, for a bowyer barely: see *Storms*. In the warzone it about breaks even (−7), and that was before it had five devil totems. Without storm kites: barely at the start and in the average zone (2026-12-24, bots, 12 to 16 games of 20 to 30 min). Start: cobbler +342, market +2208, smithy +211, bowyer +73. Average: +71, +682, +129, +45. Frozen Hell, with packs of devils: +297, +784, +195, +28 (with the war before that: +668, +2035, +1043, +284) With storm kites, but two smithies and two bowyers (2026-12-24, 8 games in the average zone, `shackIncome.test.ts`): 3.4 smithies and 2.4 bowyers would pay |
| S3 | When a shack is lost, players get the chance to replace it before a bot does | decided | `shacks.test.ts` | Holds (2026-12-22): bots leave its place open for 3 min |
| S4 | Wrecking a shack pays less than building one costs | proposed | `zones.test.ts` | Holds (2026-12-22): 200 against 400 |
| S5 | One player can pull a light storm, a big one takes four on the same side, and two sides of the same size hold each other | decided; the numbers behind it proposed | `kites.test.ts` | Holds (2026-12-24) |
| S8 | No building draws lightning away from another: each under a storm runs the same risk, whatever stands around it | decided | `storm.test.ts` | Holds (2026-12-24) |
| S9 | Storms destroy only shops: lightning does no harm to waypoints, teleporters, town squares and monuments | decided | `upkeep.test.ts` | Holds (2026-12-25) |
| S10 | A shop that storms are pulled away from stands for as long as its upkeep is paid (unless someone wrecks it) | decided | `upkeep.test.ts`; `SET='{"storms":[]}' npm run tune:villages` | Holds (2026-12-25): without storms in the start zone, none of 10 shops fell apart |
| S11 | Bots pull a storm away from the village nearest to it, whoever owns that, and not over another one | decided | `kites.test.ts`; `npm run tune:villages`: the shops storms come over while pulled | Holds (2026-12-27): 0.0 shops every 10 min for big storms, at the start and in the average zone (2.5 and 0.9 before) |
| S6 | Bought boots are worth their price: most of the living wear them | proposed | `npm run tune:cobblers` | Holds at the start with three cobblers (2026-12-22): 85%. Other zones: not measured by a check |
| S7 | In the warzone, a shop pays its builder back only if they have it protected (a protect contract for another player) | proposed | `JOBS=8 node scripts/contract-effects.mjs warzone` | **No longer** (2026-12-24): with villages and one devil totem every kind pays without protection (see S2), and bots did not pay for it. Since there are five devil totems they do again; whether it is worth it was not measured again. Before, yes, a little (2026-12-23): +12 and +68 coins a shop after paying for protection (9 and 8 games), against −204 and −209 without contracts (8 games each). In the average zone protection costs more than it saves |
| V1 | In the start zone there are usually three villages, spread over the map, of different owners, and no village sells nearly everything | decided (three, spread out); the rest proposed | `npm run tune:villages` | **Holds** (2026-12-31, on the island of 400 m, 8 games a zone; Frozen Hell 15 min measured, the others 30): three or more 73% (40 to 97% per game). Before that: **Three quarters of the time** (2026-12-30, 12 games of 20 min): three or more 77% (11 to 100% per game), two or more 97%, the same as on those seeds before bots laid more roads. Before that, **three quarters of the time** (2026-12-29, on the bigger start zone, 12 games of 20 min): three or more 73% (0 to 100% per game), two or more 98%. Before that, **more than half the time** (2026-12-28, with the bots that favor the zone, before the coin magnet and nobility and on a start zone of 260 m, 12 games of 20 min): three or more 59% (17 to 100% per game; 57% in the same games with the bots of before), two or more 93%; the best selling village sold 46%. Before that, **two thirds of the time** (2026-12-27, since bots pull storms away from the nearest village, 16 games of 20 min): three or more 66% (0 to 100% per game; 38% in the same games before), two or more 95%, 2.7 on average; the best selling village sold 46%. Before that, **half the time** (2026-12-27, 48 games of 20 min): three or more 49% ± 4, two or more 88%, 2.4 on average; the best selling village sold 45%. See *Two markets and dearer bows*. Before that, **not yet**. With upkeep (2026-12-25, 12 games of 20 min): three or more 25% of the time (0 to 56% per game), two or more 70% (36 to 100%), 1.9 on average; with three, the closest two are 104 m apart; the best selling village sold 58%. Before upkeep: **not yet** (2026-12-24, bots, 16 games of 30 min, without storm kites; with light and big storms, 12 games of 20 min: 34%, and two or more 79%): three or more 28% of the time (10 to 50% per game), two or more 78%; 2.0 on average. With three, the closest two are 94 m apart (random places: 66 m, the best possible: 135 m). The best selling village sold 43%. Before (two smithies and bowyers, 75 m apart), same games: three or more 12%, two or more 65% of the time (23 to 88% per game), 1.7 on average; the best selling village sold 46%; with storm kites added to that, same games: two or more 70% of the time (31 to 98%), 1.8 on average, 52%. When lightning aimed at buildings, same games: 70% (29 to 99%). Without thieves, 8 games: 83% (63 to 100%), 2.0 on average, 109 m to the next; the best selling village sold 51%. When bots built where they happened to be: 13% of the time |
| V2 | There are two villages or more most of the time in every zone | decided | `ZONE=average npm run tune:villages` (or `warzone`) | **Holds** (2026-12-31, every zone 500 m with 60 players, 10 to 20 games of 15 min): 100% in Midland, 97% in Frozen Hell. Before that: **Holds** (2026-12-31, on the island of 400 m, 8 games a zone; Frozen Hell 15 min measured, the others 30): 96% at the start, 95% in the average zone, 70% in Frozen Hell. Before that: **Holds** (2026-12-30, since bots judge better what a shop earns in Frozen Hell, 12 to 18 games of 20 min a zone): 97% of the time at the start, 94% in the average zone and 69% in Frozen Hell (25 to 99% per game; 45% on the same seeds before). Before that: **Still not in Frozen Hell** (2026-12-30, with hovels and shops in towns that take 8 hits): 40% of the time, against 36% on the same 20 seeds without both. 94% in the average zone (85% without both, 10 games) and 98% at the start. Before that: **No longer in Frozen Hell** (2026-12-29, 12 games of 20 min): two or more 32% of the time, and 37% with the bots of before, so it is not their doing. With four devil totems instead of five it was 54%, with three 63%. See *Favorite zones*. Before that: held, in Frozen Hell barely (2026-12-28, with the coin magnet and nobility, 10 games of 20 min a zone): 97% of the time at the start, 83% in the average zone and 55% in Frozen Hell (30 to 77% per game). Before that (2026-12-28, bots, games of 20 min): 94% of the time at the start, 88% in the average zone (10 games each) and 54% in Frozen Hell (26 games, 19 to 91% per game). On the same seeds before the pay changed: 94%, 85% and 59%. Before that: Holds (2026-12-27, bots, 24 to 48 games of 20 min): 88% of the time at the start, 85% in the average zone (3 or more: 49%), 62% in Frozen Hell (3 or more: 14%). With upkeep (2026-12-25, bots, 12 games of 20 min): held, in Frozen Hell barely. 70% of the time at the start, 74% in the average zone (3 or more: 35%), 54% in Frozen Hell (3 or more: 4%; 13 to 83% per game); 12 other games there, before the mixed world was merged, gave 64%. Before upkeep: held (2026-12-24, bots, 12 games of 20 min): 80% of the time in the average zone (3 or more: 29%), 66% in Frozen Hell with packs of devils (3 or more: 24%; 32 to 100% per game). It was 85% and 47% there when villages were at war and there was one devil totem. With bots building in villages but no more shops than before: 57% and 33% |
| V3 | In Frozen Hell packs of devils raid villages: most packs of bots get to one, and bring shops down. Nothing schedules a raid | decided | `ZONE=warzone npm run tune:villages` | Holds only in part (2026-12-31, 500 m with 60 players, 20 games of 15 min): half of the packs, of 2.0 devils (26% of 3 or more), get where they go; 3.1 raids on towns in 10 min (1.6 on 400 m with 40 players, where 46% of the packs got there). See *A bigger Frozen Hell*. Before that: Holds (2026-12-24, bots, 12 games of 20 min): 17 packs a game of 27 min, of 2.2 devils (35% of 3 or more); 75% get where they go; 1.2 buildings lost a minute, nearly all to devils. Only 0.5 of 9.4 kills a minute are of someone of another village. The biggest village has 20 of the 29 who belong to one |
| V4 | Towns get roads, in every zone: nearly every town that has stood for 5 minutes has one (at least 90%), and villages are joined by road: some of them at least 80% of the time that there are more than one at the start, 60% in the average zone and 45% in Frozen Hell | decided (that towns are connected by roads, also in Frozen Hell); the numbers proposed | `npm run tune:villages` (and `ZONE=average`, `warzone`), 12 games or more: its last lines say `holds` or `BROKEN`. In every test run `townRoads.test.ts`, for what broke it before. **Run it after every change to what bots spend coins on, or to what stands around a square** | Holds (2026-12-31, on the island of 400 m, 8 games a zone; Frozen Hell 15 min measured, the others 30): 100% of those towns have a road in every zone; some villages are joined 95%, 92% and 60% of the time. Before that: Holds (2026-12-30, 12 to 18 games of 20 min a zone): 99%, 97% and 100% of those towns have a road; some villages are joined 96%, 79% and 57% of the time. It had broken in Frozen Hell without anyone noticing: joined 50% of the time on 2026-12-27, 12% on 2026-12-30. See *Roads and villages in Frozen Hell* |
| V5 | In Frozen Hell too there are three villages in the course of a game: at some moment in at least three out of four games of 27 minutes | decided (three villages over time); the numbers proposed | `ZONE=warzone npm run tune:villages`, 12 games or more: its last lines | Holds, only just (2026-12-31, on the island, 8 games with 15 min measured): in 6 of 8. To be measured over 12 longer games. Before that: Holds (2026-12-30, bots, 18 games): in 16 of 18, for the first time after 13 min (median). Three or more stand 30% of the time (9% before). On 12 seeds not used while tuning: in 11 of 12, after 19 min, and 28% of the time |
| T1 | Crates of goods go from town to town in every zone, and shops, villages and incomes stay as they were | goods and robbing decided; the numbers proposed | `npm run tune:villages`, against `CRATES=off` on the same seeds (and `ZONE=average`, `warzone`) | Holds (2026-12-31, on the island of 400 m, 8 games a zone; Frozen Hell 15 min measured, the others 30), with supply and demand: 1.9 crates sold a minute at the start, 1.0 in the average zone, 0.1 in Frozen Hell, where few towns have both a road to another and hovels. Not measured again against `CRATES=off`. Before that: Holds (2026-12-27, bots, 6 to 8 games of 10 min): 1.8 crates sold a minute at the start, 1.1 in the average zone, 0.4 in Frozen Hell. See *Trade* |
| V6 | The Meadows have one town about in the middle (within 90 m of it), and three to five around it | decided; the 90 m and the share proposed: at least 75% of the time from the 4th minute on | `node scripts/density.mjs start`, 12 games or more | Holds (2026-12-31, bots, 20 games of 20 min): 79% (34 to 99% per game), in all games, for the first time after 6.5 min (median). It was 17% on 400 m with 40 players (10 games). See *Towns around a town in the Meadows* |
| V7 | From one town to the next takes at least 30 s on foot, along a road, in every zone | decided | `towns.test.ts`; `node scripts/density.mjs start` | Holds (2026-12-31): 158 m or more apart, 39 s on average and 31 at least. In Midland too (2027-01-01): 38 and 31 |
| V8 | Towns follow each other quickly in the Meadows: in half of the games the second town square stands within 3 minutes, the third within 5 and the fourth within 8 | decided (that it goes quicker); the numbers proposed | `node scripts/density.mjs start` | Holds (2026-12-31, 20 games): 1.5, 2.3, 3.6 and 6.5 min for the first to the fourth. Before: 2.1, 6.2, 12.9, and a fourth in only half of the games |
| D1 | Decorations change no game mechanics: they pay nobody, protect nobody and wall nobody in, and one hit breaks them | decided; the numbers proposed | `decorations.test.ts`; `DECOR=off npm run tune:villages` against the same seeds without it | Holds (2026-12-27): the tests pass, and in the start zone (8 games of 15 min measured, bots) players earn 81 coins a minute with artists decorating and 78 without. Shops: 7.4 against 7.1, and every kind pays its builder back both ways. Two villages or more: 84% of the time against 59%, but games differ far more than that (15 to 100%), so this says nothing about decorations |
| W1 | Nobody is safe behind walls, but a lone attacker needs long enough for the town to notice; the gate is the weakest spot | decided; the numbers proposed | `walls.test.ts` | Holds (2026-12-29): with a sword 21 s for a gate and 41 s for a wall. See *Town walls* |
| W2 | Walls shut nobody in, and customers get in as long as the gate is open | decided | `walls.test.ts`; `WALLS=open npm run tune:villages` | Holds (2026-12-29) |
| W3 | (Bots build no walls for now, decided 2026-12-30.) With walls around every town and open gates, towns, shops and incomes stay about as they were | decided | `WALLS=open npm run tune:villages` against the same seeds without it (and `ZONE=average`, `warzone`) | **Nearly** (2026-12-29, bots): towns and shops do; players earn 10 to 14% less from games in the Meadows and Midland, and fewer towns are joined by road. See *Town walls* |
| H1 | A raid usually takes only some buildings of a town, mostly hovels, and the town survives. No rule protects or forbids anything | decided; the numbers proposed | `ZONE=warzone npm run tune:villages`: the raids on towns with hovels; `HOVELS=off` on the same seeds | Holds (2026-12-31, 500 m with 60 players, 20 games of 15 min): about 0.4 hovels and 0.5 shops a raid, and 64% take nothing. Before that: Holds (2026-12-30, with more shops in Frozen Hell, 18 games, 57 raids on towns with hovels): 1.44 hovels, 0.44 shops and no squares a raid, and 91% still have a shop. Before that: Holds (2026-12-30, bots, 20 games of 20 min, 44 raids on towns with hovels): 1.75 hovels, 0.07 shops and no squares a raid, and 98% still have a shop. See *Hovels* |
| H2 | A hovel earns the shops of its town more than it costs before a raid takes it, in every zone | proposed | `npm run tune:villages` (and `ZONE=average`, `warzone`): profit of a hovel | Holds for the shops and the goods together (2026-12-31, on the island of 400 m, 8 games a zone; Frozen Hell 15 min measured, the others 30): +28 in Midland, +119 in Frozen Hell. Before that: Holds for all shops together, in Midland and Frozen Hell only just (2026-12-30, with more shops there): +8 in both. Before that: +32 in Frozen Hell, +1 in Midland, and far more in the Meadows, where hardly any is lost. **Not for a builder with one shop** where devils come |
| H3 | A big town pays only with several towns around it: more hovels than the four that any town does well with cost upkeep and bring nothing without that. Nothing forbids them | decided; the numbers proposed | `hovels.test.ts`, `crates.test.ts` | Holds by its rules (2026-12-31) |
| H4 | Big towns have more kinds of shop than small ones | decided; the numbers proposed | `npm run tune:villages` (and `ZONE=average`): its lines about big and small towns | Holds (2026-12-31, bots, 8 games of 30 min): 3.5 against 2.7 at the start, 3.4 against 3.0 in the average zone. In Frozen Hell big towns were not seen often enough. See *Big and small towns* |

## Games and pay

| # | Truth | From | Check | Last result |
| --- | --- | --- | --- | --- |
| G1 | More risk, more reward: in the same zone, a more dangerous type of game earns more a minute | decided | `node scripts/activity-share.mjs warzone` (or `average`) | **Not for risky games** (2026-12-28, 12 games of 10 min a zone, bots, without the bone curse, since the coin magnet and nobility make no new coins): dangerous, risky and safe activities leave 94, 25 and 132 coins a minute in Frozen Hell, 114, 26 and 117 in the average zone, and –, 48 and 111 at the start. This follows from G8: what is won from other players is lost by other players, so such games add nothing on average; good players win more. See *Pay by danger*. Before that: **Nearly, on average** (2026-12-28, 12 games of 10 min a zone, bots, without the bone curse): after what others take, dangerous, risky and safe activities leave 124, 186 and 131 coins a minute in Frozen Hell and 115, 108 and 119 in the average zone. On the same seeds before survivals paid more, and hide and seek and keep-up less: 65, 297 and 155, and 95, 170 and 190. See *Pay by danger*. Before that: **Broken in the warzone** (2026-12-24, 16 games of 10 min, bots): after what others take, dangerous activities leave 99 coins a minute, risky ones 334 and safe ones 150. A devil's quest itself pays well (about 590); gangs, guarding and survivals do not. **In the average zone** (16 games) dangerous ones leave 82, risky ones 146 and safe ones 74. See *The mix of activities* |
| G2 | The same game earns more in a more dangerous zone, also after what dying costs there | proposed | none yet | Not measured. (`zones.test.ts` checks only that the multipliers go up) |
| G3 | A bloom supports 4 to 5 players; with more, each earns clearly less | decided | `blooms.test.ts` | Holds (2026-12-22). Measured: 221 coins a minute each with 5 players, 140 with 8. In the average zone with 40 players, its one bloom holds 3.5 of them on average (6 games, bots); without hide and seek it was 7.0 |
| G4 | Deer take three players to surround (alone it takes sneaking up while they have their backs to you, with a bow or a spear) | decided | `herding.test.ts` | Holds (2026-12-22) |
| G5 | Several players have a chance to win a game: its outcome is not clear from the start | decided | none yet | Not measured |
| G6 | Each game is what its type says: solo, cooperative or competitive (see Measuring the type of a game in `designerGuide.md`) | decided | none yet | Broken for keep-up when last measured: cooperative only for the second player |
| G7 | Dangerous : risky : safe, in the time players spend, is 0 : 0 : 100 in the Meadows, 40 : 20 : 40 in Midland (25 : 25 : 50 until 2027-01-01) and 50 : 25 : 25 in Frozen Hell; the other zones follow from those | decided | `node scripts/activity-share.mjs start` (or `average`, `warzone`) | **Risky is short** with bots trained on coins (2027-01-01, 8 games of 8 min a zone): 0 : 12 : 88 at the start, 21 : 14 : 65 in Midland, 50 : 13 : 38 in Frozen Hell. They leave Coin Magnet alone, see *Trained bots*. Before that: Holds (2026-12-31, 500 m with 60 players, 8 games of 10 min a zone): 20 : 22 : 58 in Midland and 52 : 17 : 31 in Frozen Hell. Before that: Holds in the warzone since the bone curse is rare (2026-12-30, 8 games of 10 min): 50 : 20 : 30, it was 59 : 16 : 25 on the same seeds. Before that: Unchanged by hovels (2026-12-30, 8 games of 10 min a zone, without and with): 56 : 17 : 27 and 55 : 17 : 28 in the warzone, 22 : 22 : 56 and 20 : 24 : 56 in the average zone; 0 : 14 : 86 and 0 : 13 : 87 at the start (with the five far hovels of before). Before that: Roughly holds, a little too dangerous in the warzone (2026-12-29, with the bots that favor each zone, 12 games of 10 min, 24 in the warzone): 0 : 13 : 87 at the start, 20 : 23 : 57 in the average zone, 56 : 17 : 28 in Frozen Hell. See *Favorite zones*. Before that: dangerous is short in the average zone (2026-12-28, with Coin Magnet and nobility, 12 games of 10 min): 0 : 12 : 88 at the start (with one coin magnet; two gave 18% risky), 18 : 24 : 58 in the average zone, 45 : 18 : 36 in Frozen Hell. Before those (2026-12-28, 12 games of 10 min, without the bone curse): 0 : 7 : 93 at the start, 18 : 24 : 58 in the average zone, 49 : 17 : 35 in Frozen Hell. The pay did not cause it: 18 : 23 : 59 before it changed. Before that: Holds, roughly (2026-12-24, bots, 16 games of 10 min in each zone): 0 : 10 : 90 at the start, 25 : 25 : 50 in the average zone. Warzone, with five devil totems and one survival: 50 : 19 : 31 (10 games of 5 min); with the bone curse 58 : 15 : 27, somewhat too dangerous, without it 49 : 18 : 33 (2026-12-27, 8 games of 10 min each). See *The mix of activities* |
| G8 | Competitive elements are zero sum, so that there is no foul play: beating another player makes no new coins, and friends gain nothing by losing to each other on purpose | decided | `zeroSum.test.ts` | Holds (2026-12-28) for everything, in the sense of *Beating another player makes no coins* in `designerGuide.md`: kills, disarming, duels, Coin Magnet and nobility (`crown.test.ts` and `survival.test.ts` for the last two). It did not for hide and seek and survivals, which those two replaced. Golf and wrecking buildings pass, see *Pay by danger*. Before, kills in the warzone made about 2400 new coins a minute |
| G9 | In the bone curse, those caught early profit and those caught late lose, and most of those caught lose | decided | `node scripts/bone-curse.mjs 1,2,3,4,5,6,7,8` | Holds, less strongly (2026-12-30, bots, 32 short outbreaks): caught 1st to 3rd +54 coins on average, 4th to 7th −5, 8th to 12th −54, later −68. 23% profit, 24% break even, 54% lose. With the long outbreaks of before: +186, +77, +49 and −56. See *The bone curse* |
| G10 | The bone curse takes at most 1% of the time players spend in the warzone | decided | `node scripts/bone-curse.mjs 1,2,3,4,5,6,7,8` (its last line, at the average `BONE_GAP`) | Holds (2026-12-30, bots, 32 outbreaks): 0.7%, counting time as a skeleton and time fighting one or running from it. In whole games (8 of 10 min, `activity-share.mjs warzone`) 0.7% as a skeleton; it was 14.0%. See *The bone curse* |
| G11 | A cattle drive is hard and takes a crowd: three bots bring few cows home, ten sometimes half and sometimes far fewer, and never the whole herd | decided | `cattle.test.ts` | Holds since cows can break out (2026-12-31, bots): in 14 full games with 60 bots, one herd each, 18 of 60 on average (8 to 28); in 80 drives by ten bots with the stable 85 m away 33 (10 to 53), and by three next to none. Before that (2026-12-30, 85 m to the town): 3 bring next to none of the 60, 6 most, 10 nearly all. In 8 full games of 30 minutes with 40 bots about 55 of 60 a herd (14 herds, the worst 38), 18 to 108 coins a bot-minute of driving. The first stable stood after 5 to 15 minutes |
| G12 | Flower hunts are not crowded: at most 10% of the time that players pick is in a bloom with more than four of them | proposed | `node scripts/density.mjs start` | **No longer** with bots trained on coins, who like flowers more (2027-01-01, 8 games of 8 min): 21% (11 to 39% per game), 8% on the same seeds before. Before that: Holds (2026-12-31, 16 games of 10 min): 7% (3 to 11% per game); 9% before bots liked pigeon shoots more. It was 17% on the first island, and 4% before that. In Midland 8% (16% before the same changes) and in Frozen Hell 3% (12 games of 10 min each) |
| G13 | Few games stand unplayed in the Meadows: a bloom at most 25% of the time, golf 35%, and a pigeon shoot or keep-up field 50% | proposed | `node scripts/density.mjs start` | **Not for three of the four** with bots trained on coins (2027-01-01, 8 games of 8 min): 13% for blooms, 43% golf, 63% pigeon shoots and 57% keep-up; 17, 31, 35 and 47% on the same seeds before. See *Trained bots*. Before that: **Not for keep-up** (2026-12-31, 16 games of 10 min): 19% for blooms, 27% golf, 38% pigeon shoots (53% on the same seeds while flocks settled on the shore), 54% keep-up (47%). Herds of deer 69%. See *Player density* |
| G14 | While the gods are challenged, a cooperative game takes more players or brings in less, and still pays those who play it well more than the usual difficulty | decided; the numbers proposed | `challenge.test.ts` | Holds (2027-01-01, bots): see the table about challenges further down |
| G15 | Wolves take a group: one armed player alone loses the stable, three save it about half of the time, and eight nearly always. Without weapons it costs many lives | proposed | `wolves.test.ts` (fewer games) | Holds for a pack of 10 (2027-01-01, bots, 8 games each): alone 0 of 8 stables stand, three 5, five 8, eight 8. Five without weapons lose all 8 stables and die 7 times. With 14 wolves five armed bots keep 7 of 8 |
| G16 | A closed wall around a town stops wolves altogether, and a wall with a gap does not | decided; that open gates stop them too is proposed | `wolves.test.ts` | Holds (2027-01-01) |
| G17 | In every zone with wolves most games see a pack, and towns win more often than they lose | proposed | none yet (8 games by hand, 2027-01-01) | Holds (bots, 60 players, 2 games of 20 min a zone): packs beaten 2 of 4 in the Blooming Desert, 4 of 5 in the Fire Jungle, 3 of 3 in Midland and 1 of 1 in the Ashlands, where one game had no stable. Bots build their first stable after 4 to 14 min, so wolves come late unless a player builds one |

## Danger and death

| # | Truth | From | Check | Last result |
| --- | --- | --- | --- | --- |
| D1 | Players do not kill each other in the start zone, and often do in the warzone | decided | `zones.test.ts` | **Nearly** (2026-12-22, bots, 12 games of 3 min at the start): nobody kills on purpose, but bots that hunt deer shot 1 player by accident. `zones.test.ts` leaves the deer out |
| D2 | Bots attack only when the kill pays | decided | `payingKills.test.ts` | Holds (2026-12-22) |
| D3 | A ghost walks to one or two revival totems before it is back | proposed | `revive.test.ts` | Holds (2026-12-22) with 40 bots |
| D4 | Death costs more time the more dangerous the zone | decided | none yet | Not measured. The distance to a totem does go up: 28, 40 and 58 m |
| D5 | A devil does not have its victims after it | decided | `node scripts/activity-share.mjs warzone` | Holds (2026-12-24): with law totems, someone is out for revenge on a devil 8% of its quest in the warzone and 3% in the average zone, for an earlier kill without a quest (3 to 5% before them), against 21% when its victims could swear revenge |

## Gear

| # | Truth | From | Check | Last result |
| --- | --- | --- | --- | --- |
| E1 | No strength is permanent: whatever makes you stronger wears out or is lost on death | decided | none (a rule to check by reading) | Holds (2026-12-22): boots, bikes, zeppelins and weapons all go. Clothes and songs stay, but are only for looks |
| E2 | Sprint boots get you there sooner, but over a longer way no further than walking | proposed | `boots.test.ts` | Holds (2026-12-22) |
| E3 | Under a storm cloud only sprint boots get you out of a lightning circle in time | proposed | `storm.test.ts` | Holds (2026-12-22) |
| E5 | A zeppelin costs more than anyone earns while it lasts: it is for showing off (user) | decided | by the sums under *Zeppelin* | Holds on paper (2026-12-23) for one average player in the start zone. Not measured in the zones that pay more, nor for four aboard on devil's quests |
| E4 | Every weapon is worth buying for someone: none is best at everything | proposed | none yet | Not measured |

# Formulas

These give a first estimate, a value to start from. Each section names the test that settles its numbers, where there is one.

## The crowd and the map

- A public game has **N = 60** players (`Zone.players`), humans and bots together. Older measurements and formulas below are for 40. The number of games
  does not grow with the crowd: more players should mean a bigger map, not fuller games.
- The map is an island in the sea, and does not wrap around (decided, 2026-12-31): so one town can be more central than another. Its area is A = (2 · `halfSize`)², beach included.
  Every zone, and every square of the mixed world, is 500 m × 500 m (decided, 2026-12-31): 4200 m² a player (400 m × 400 m earlier that day, which is as empty with 40 players; 320 m × 320 m until 2026-12-31, and the start zone 260 m × 260 m until 2026-12-28; older measurements and formulas below are for those).
- The full world has the nine zones in three rows of three, each a square of 500 m × 500 m: 1500 × 1500 m. Each square has its zone's games, and 20 players
  instead of 60: 180 in all (`playersIn`). See *Nine zones*.

## Player density

How many players there are for each game. Decided: more players mean a bigger map, not fuller games. A bigger map for the same players also changes things: the same games are further
apart, so bots go less far for them and pick flowers instead, which are always a fixed walk away for them (`SEARCH_COST`). So **measure this after every change of the size of a map, its number of
players or its games** (`node scripts/density.mjs start`). Meadows, bots, 12 to 20 games of 20 min after 4 min of warming up:

| | 320 m, wraps around, 40 players | Island of 400 m, 40 players | **Island of 500 m, 60 players** (before the pigeon shoots moved, see below) |
| --- | --- | --- | --- |
| Pickers in a bloom, on average | 1.4 | 1.8 | 1.8 |
| All players in a bloom, passers-by too | 2.2 | 2.8 | 2.7 |
| Picking time in a bloom with more than four | 4% | 17% | 9% |
| Time spent on flowers | 17% | 22% | 23% |
| Unplayed: bloom | 23% | 22% | 16% |
| Pigeon shoot | 50% | 63% | 58% |
| Keep-up field | 50% | 60% | 51% |
| Golf | 27% | 29% | 27% |
| Coin magnet | 44% | 50% | 42% |
| Herd of deer | 50% | 85% | 71% |
| Mushrooms that burst unpicked | 79% | 83% | 84% |

- **Size alone does not do it.** 500 m with 60 players and more games was as crowded as 400 m with 40 (15% both). What helped is what bots do: looking for flowers counts as a walk of 75 m instead of 55, and every
  player too many in a bloom as 50 m instead of 25 (`BLOOM_CROWD_COST`). That gave 8%.
- **Deer** were hard to find: a new herd comes as far from everyone as it can, and on an island that is the shore, some 90% of the way to the edge. Now it comes at least 50 m inland (`HERD_INLAND`), 60 m from everyone is far
  enough (`HERD_FAR`), and a herd that was chased to the shore wanders back. Herding teams still spend much of their time looking.
- **Pigeon shoots** lay on the shore: a flock took the place furthest from the blooms, and that was within 60 m of the sea 70% of the time in the Meadows and nearly always in the other zones (44 and 52% of the land is). Now 30 m from
  the blooms is far enough (`FLOCK_BLOOM_ROOM`), and all of its area is on land. That took them from 51 to 43% unplayed (8 games of 10 min), and liking them more (`PREFERENCE.shoot` 1.5 and 1.6 instead of 1.1 and 1.2) to 39%. With 2 and 2.2 it
  was 35%, but then blooms stood empty 26% of the time.
  On 8 other seeds a shoot was unplayed 36% of the time instead of 55, in Midland 35 instead of 71, and in Frozen Hell 37 instead of 50. Those players come from the other games: in Frozen Hell blooms went from 38 to 46%, golf from 33 to 41, coin magnets from 9 to 23.
  About half of the bots carry a weapon or shield, and those never go for pigeons.
- **"As far as possible from ..." leads to the shore.** Whatever picks a place that way needs a distance that is enough, and room from the sea.
- **A second golf course** did not help: golf was as full, and the other games emptier.
- What is left: with 15 places to play and three herds for 60 players, of whom about 14 pick flowers and 12 herd deer, some stand empty. Fewer pigeon shoots and keep-up fields would fill the others, but they would be further away. Not tried.
- **The other zones** got the same bots. Dangerous : risky : safe is 23 : 22 : 56 in Midland and 45 : 20 : 35 in Frozen Hell (G7; 12 games of 10 min; on the island without these changes it was not measured), and
  herds of deer are left alone 73 and 76% of the time there, instead of 86 and 97%.

## Movement and stamina

Let s be a skill rank (0..8). The budget is 12 points over Sight, Sixth sense and Running.

| What | Formula | Rank 0 → 8 |
| --- | --- | --- |
| Walking speed W | 4.2 m/s | |
| Sprint speed S | 6.2 + 0.4 · running | 6.2 → 9.4 m/s |
| Stamina bar B | 3 + 0.8 · running (seconds of sprint) | 3 → 9.4 s |
| Flower sight | 20 + 4 · sight | 20 → 52 m |
| Pigeon sight | 28 + 6 · sight | 28 → 76 m |
| Totem sight | 28 + 2 · sight | |
| Sixth sense range | 16 + 5 · sixth sense | |
| Sixth sense bar | 8 + sixth sense, refilling at 0.3 + 0.05 · sixth sense per second | |

Other speeds are multipliers of W:
- Sneaking ×0.8, walking backwards ×0.95, swinging or drawing ×0.5, behind a shield ×0.45.
- A ghost moves at ×1.5.
- Uphill: ÷ (1 + 0.9 · rise). Downhill: × min(1.15, 1 − 0.1 · rise).

A jump costs no stamina. It goes v² / 2g ≈ 0.95 m high and lasts 2v / g ≈ 0.69 s.

## Boots

Every pair of boots is bought at a cobbler and lasts `BOOT_LIFE` = 300 s, or until you die. Then you are back
in free plain shoes.

| Boots | Price | Stamina |
| --- | --- | --- |
| Plain shoes | free | 0.4 · B, refilling at 0.5 s/s, only while standing still |
| Runner boots | 105 | B, refilling at 1 s/s, only while standing still |
| Sprint boots | 115 | B, refilling at R while moving too, but slowed to 0.6 · W until full |
| Skates | 125 | No sprint. On a road 2.2 · W · `ROAD_SPEED` = 11.6 m/s after 1.5 s, bends and all; off it 0.75 · W |
| Seven-league boots | 125 | No sprint. Speed builds from 0.75 · W to 2 · W in 4 s going straight; turning loses it (0.65 per radian) |
| Quiet boots | 125 | Sneak at full W for 0.5 s/s; refills at 0.3 s/s when not sneaking |

**Sprint boots' refill R.** R is set so that a sprint gets you there sooner, but never further than walking.
Sprinting for t seconds, then refilling for t / R at speed w · W, covers the same ground as walking the whole
time:

S · t + w · W · t / R = W · (t + t / R), so **R = W · (1 − w) / (S − W)**

At Running 4 that is about 0.47 s/s. The test is `boots.test.ts`.

**When skates beat walking** (proposed, not tuned). A trip of which a share r goes along a road takes r / (2.2 · 1.25) + (1 − r) / 0.75
on skates, against r / 1.25 + (1 − r) on foot. So skates are quicker when **more than 43% of the trip is road**. All of it by road,
they more than halve the time. Seven-league boots are a little slower on a straight road (10.5 m/s), and lose their speed in every bend; a bike (12.5 m/s on a road) stays faster than both.

**What one player spends on boots**, wearing them all the time: price / `BOOT_LIFE` = 105 / 5 = 21 coins a
minute.

## Weapons

Every hit kills, unless a raised shield faces it. Prices: sword 10, bow 25, spear 50, shield 50, longbow 55,
sword and shield 60, axe 70, crossbow 75. A weapon wears out after `WEAPON_LIFE` = 300 s, but not during a swing or a duel. On death a weapon drops with chance `WEAPON_SURVIVAL` = 0.5 (it lies there for 60 s, and stays as worn as it was);
otherwise it breaks.

How bots fare against an archer (bot against bot, one life each, 40 fights a pair, 2026-12-23), before and after they
learned to sneak, zigzag and raise their shield. "Unaware" archers pick flowers until they see the bot in front of them.

| Wins of | Unaware archer: before | after | Alert archer: before | after |
| --- | --- | --- | --- | --- |
| Sword, spear or axe | 21–23 | 26–33 | 1–6 | 1–6 |
| Sword and shield | 21 | 24–28 | 1–3 | 5–10 |

An archer who knows about you and backs off while shooting beats a blade; coming unseen is what wins. Bots raise a shield in time
with a chance of their reflex (0.7 on average) per attack: blocking every time, the sword and shield won 39 of 40, also against
alert archers. A human who holds the shield up in time gets close to that. Its levers: the price (60),
`SWORD_SHIELD_LOWER` and `SHIELD_SPEED`.

Arrows fly in a curve to the aimed distance d, clamped between 6 m and the bow's reach:
- flight time T = (d − 0.65) / speed
- upward speed = (target height − launch height + ½ g T²) / T

## Income

Everything a game pays is **base × zone multiplier** for its type of game (`zonePay`).

| Source | Base | Type |
| --- | --- | --- |
| Flower | 10 | solo safe |
| Pigeon: perched / in flight | 10 / 20 | solo safe |
| Keep-up catch | 4 × min(streak + 1, 3), to both the passer and the catcher | cooperative safe |
| Deer killed | 60, to every player within 22 m and every archer whose shot it dodged in the last 2 s | cooperative safe |
| Cow brought home | 50, shared by everyone who drove the herd in the last 60 s: at most 3000 a herd of 60 (bots bring in about 900), one herd every 6 to 12 minutes | cooperative safe |
| Meat of a bull | 300 a piece, to whoever cuts it: 2, 4 or 10 pieces from a small, big or giant bull (proposed) | cooperative safe |
| Cow killed | −100 for the killer (karma), or all they have; nobody gets them. More than the cow would have brought | nothing earned |
| Coin Magnet | from everyone within 20 m of the thief with the coin magnet, every 2 s: up to 20 each, less the further away they are, nothing after 8 s in one place. Whoever takes the magnet takes all it stole | competitive risky |
| Mushroom | 20 + 230 · ripe², where ripe goes from 0 to 1 in 120 s (78 halfway, 149 at three quarters, 250 at the end), to whoever finishes picking it first (5 s). After that it bursts: nothing | competitive safe |
| Golf | 200, 120, 80, then 40 for each next one in the hole before time is up. A hole takes about 1.5 minutes with bots (countdown 15 s, first ball in after 50 s, last call 30 s), so 6 players share up to 520 a hole: about 55 a minute each. In a full game a bot earns about 70 a minute of golf at the start and in the average zone, the walk to the tee included | competitive safe |
| Kill on a devil's quest | from the victim: 20% of their coins, at least 20 and at most 100 (see *Theft*) | competitive dangerous |
| Angel kills or disarms a devil | from the devil: 60 | competitive dangerous |
| Revenge kill, or for the law | from the killer: 300 in any zone, or 2 × what the crates or coins were worth that they took | competitive dangerous |
| Nobility | from everyone within 70 m of a noble, every 5 s for 300 s: up to 10 each, shared equally by the nobles. Whoever kills a noble takes twice what the taxes brought that noble, or all they have | competitive dangerous |
| Duel | from the loser: 150 | competitive dangerous |
| Lightning glass | 30 a piece, where a bolt struck | competitive safe |
| A devil brings down a shack | 200, everywhere | (not scaled) |

"From" someone means zero sum: it moves coins, never more than the loser has. The multiplier counts for the 20% too: in the warzone a devil takes 40%, at most 200.

Herding: a deer is cornered when the widest gap between the players within 22 m is under 150°, and breaks out again at 178°. *n* players leave a gap of at
least 360° / *n*, so two (180°) never corner it and three (120°) can.

In a challenge (see *Challenging the gods* in `game/README.md`) that is 112° and 119°, so three cannot and four (90°) can. Measured (2027-01-01):

| | Usual | In a challenge |
| --- | --- | --- |
| Players with bows who walk in on a deer: 3 / 4 / 5 / 6 kill it | 64 / 88 / 92 / 88% | 0 / 36 / 88 / 80% |
| Keep-up, coins a minute for each of 3 / 4 / 5 / 6 bots (6 games of 2 min) | 164 / 141 / 152 / 141 | 254 / 166 / 197 / 166 |
| Cattle that ten bots bring home (12 drives) | 53% | 33% |

So a challenge pays bots 18 to 55% more at keep-up, and about a quarter more for cattle, as long as there are enough of them.

| Multiplier | Start | Average | Warzone |
| --- | --- | --- | --- |
| Solo safe | 1 | 1.5 | 3 |
| Cooperative safe | 1 | 1.5 | 2.5 |
| Competitive safe | 1 | 1.5 | 2.5 |
| Competitive risky | 1 | 1 | 2 |
| Competitive dangerous | 1 | 1 | 2 |

Rule: the first zone where a type of game appears pays ×1; more danger pays more. A shack's wrecking pay (200)
stays below its cost (400), or friends could build shacks for each other to wreck.

Rough benchmark: an average player earns about 400 coins in three minutes (from the comment on `SHACK_COST`).
That is about 130 a minute; it has not been measured.

## The mix of activities

**In the warzone**

The aim is dangerous : risky : safe = 2 : 1 : 1, in the time players spend (ghosts and errands left out). Measured with 40 bots
(2026-12-24, games of 10 minutes; the shares vary by a few points between runs):

| | Games | Dangerous | Risky | Safe |
| --- | --- | --- | --- | --- |
| Kills zero sum, nothing else changed | 8 | 49% | 0% | 51% |
| + 4 crowns instead of 2, and risky; bots pick pockets | 8 | 45% | 20% | 35% |
| + 1 keep-up field instead of 2, and keener thieves | 8 | 50% | 21% | 29% |
| + lower pay for safe games | 16 | 50% | 20% | 30% |
| + packs of devils (2 totems instead of 6) and law totems | 12 | 54% | 18% | 28% |
| **+ 5 devil totems and 1 survival instead of 2 and 3 (now)** | 10 (of 5 min) | 50% | 19% | 31% |
| + the bone curse (2026-12-27) | 8 | 58% | 15% | 27% |
| The same 8 games without it | 8 | 49% | 18% | 33% |
| With a short and rare bone curse (2026-12-30) | 8 | 50% | 20% | 30% |
| Before that lower pay, also without the herd | 8 | 56% | 24% | 20% |

Bots chose by distance, not by pay, so the pay did not move these shares (it does now, after training: see *Trained bots*). What an activity leaves a player a
minute, after what others take: dangerous 99, risky 334, safe 150 (it was 111, none and 310). So:

- **Safe games** went from ×4 and ×3.5 to ×3 and ×2.5. Flowers now leave 224 a minute, against 215 in the average zone. At ×2.5 it was 172: too little for the danger.
- **Devils** keep about 590 a minute on their quest, or about 200 with the walk to the totem included. Gangs, guards and survivors earn little. Kills cannot simply pay more, since the coins come from other players.
- **The crown** pays best of all (about 490). It draws up to 8 players each, who share it.

**Devils against survivals.** Decided: in the warzone players spend twice as much time on devil quests as on survivals. Each counts with
all it draws: the walk to the totem and the wait there, and for survivals the gangs that hunt them, for devils who defends a village.
Measured with 40 bots (2026-12-24, games of 5 minutes, so give or take some points):

| Devil / survival totems | Games | Devils : survivals | Dangerous : risky : safe |
| --- | --- | --- | --- |
| 2 / 3 (before) | 5 | 42 : 58 | 50 : 19 : 31 |
| 4 / 2 | 5 | 49 : 51 | 58 : 14 : 28 |
| 4 / 1 | 5 | 54 : 46 | 50 : 19 : 30 |
| **5 / 1 (now)** | 10 | 68 : 32 | 50 : 19 : 31 |
| 6 / 1 | 5 | 77 : 23 | 47 : 17 : 36 |

The villages take it (5 games of 20 min each, same seeds, 2 / 3 against 5 / 1): two or more villages 52% against 55% of the time, 1.4
buildings lost a minute in both, and every kind of shop still pays (cobbler +212 against +1161, market +1198 and +1933, smithy +142 and
+609, bowyer +12 and +306; so few games say that they pay, not how much more). Packs: 19 against 33 a game; 74% against 62% get where they go.
With three devil totems or more, bots pay for protection of their shops again (`PROTECT_DEVILS` in `ai.ts`): guards take about 3% of all time.

**At the start** (called Meadows) all risky time is bots picking pockets. `thieves` 1 gives 19% risky, 0.5 gives 13% and 0.35 (now) 10%. There
are about 5 thefts a minute among 40 players. It was 0 : 0 : 100.

**In the average zone** it was 9 : 0 : 91. Crowns became risky there and bots pick pockets (`thieves` 0.5). More danger costs shops:
devils are paid to wreck them. "Pay" is how many shops of a kind pay their builders back (S2, 6 games; two should).

| Devil / angel / survival totems | Dangerous : risky : safe | Smithies that pay | Bowyers that pay |
| --- | --- | --- | --- |
| 1 / 1 / 0, crowns safe, no thieves (before) | 9 : 0 : 91 | 2.7 | 2.4 |
| 2 / 2 / 1 | 22 : 26 : 53 | 1.5 | 1.4 |
| 1 / 2 / 2 | 34 : 23 : 43 | 2.6 | 3.1 |
| 1 / 1 / 2, and more than twice as keen on duels | 43 : 22 : 36 | 3.2 | 3.1 |
| 1 / 2 / 1 | 29 : 25 : 46 | 2.6 | 1.8 |
| **1 / 1 / 1 (now)** | 25 : 25 : 50 (16 games) | 4.0 | 2.2 |

A survival brings gangs along, so one more totem adds about 9% of survivals and gangs. The crown pays ×1 there now instead of ×1.5, since that is the pay of risky games.

### Pay by danger

**Now (2026-12-28): the coin magnet instead of hide and seek, nobility instead of survivals.** Both only move coins. 40 bots, 12 games of 10 minutes,
without the bone curse. Coins a minute after what others take, and the share of the time played:

| | Dangerous | Risky | Safe |
| --- | --- | --- | --- |
| Meadows | | 48 (12%) | 111 (88%) |
| Midland | 114 (18%) | 26 (24%) | 117 (58%) |
| Frozen Hell | 94 (45%) | 25 (18%) | 132 (36%) |

- **The coin magnet** takes up to 20 every 2 s from each player within 20 m. With 10 its thief stole about 65 a minute in the Meadows, with 20 about 127, and shops did as well.
- **Nobles** collect 377 a minute in Midland and lose 502 to others; in Frozen Hell 665 and 773. Losing double means that nobility only pays for whoever keeps
  more than half of the winnings out of the hands of a killer, and that a higher tax does not change that. Decided: that is a fine property. Bots run and do not fight
  back, and gangs always know where the nobles are, so a group of people who defend each other should do better. Not playtested.
- With 3 minutes instead of 5, nobles lost less (Midland −57 a minute instead of −100, 6 to 8 games). Less eager gangs were not tried.
- **Risky games leave less than safe ones** (G1). That comes with zero sum: they add no coins, they are won from others.
- **New coins**: 3540 a minute at the start, 2738 (and 175 from wrecks) in Midland, 2063 (and 420) in Frozen Hell.

The rest of this section is from before that.

Measured 2026-12-28 with 40 bots, 12 games of 10 minutes on the same seeds, without the bone curse (`GAMES='{"curse":false}'`: it is zero sum, so it only
dilutes the average). Coins a minute after what others take. Earlier runs of `activity-share.mjs` missed what keep-up pays, so their "safe" is too low.

| | Frozen Hell: dangerous, risky, safe | Average zone: dangerous, risky, safe |
| --- | --- | --- |
| Before: survival 10 (bounty 120), crown 20, catch 10 | 65, 297, 155 | 95, 170, 190 |
| Survival 30 (360), crown 12, catch 10 | 89, 202, 162 | 117, 107, 173 |
| Survival 40 (480), crown 10, catch 10 | 103, 179, 150 | 111, 93, 199 |
| **Survival 40 (240), crown 12, catch 4 (now)** | 124, 186, 131 | 115, 108, 119 |

By game, before and now:

| | Start | Average | Frozen Hell |
| --- | --- | --- | --- |
| Survival | | 25, 94 | 47, 282 |
| Devil's quest | | 566, 568 | 253, 341 |
| Gang | | 13, 83 | 40, 138 |
| Hide and seek | 224, 142 | 234, 135 | 508, 278 |
| Keep-up | 387, 174 | 545, 203 | 351, 160 |
| Flowers | 192, 199 | 158, 153 | 240, 185 |

- **Survivals** are the one dangerous game that makes new coins (a kill only moves them), so they are the lever for danger.
- **The bounty** is what the last minute paid, not two: at 480 the killers took 170 of the 243 a minute survivors earned in the average zone.
- **Keep-up** made about 40% of all new coins in the average zone, at no risk at all. It now pays about what flowers do.
- **New coins** went from 5100 to 3520 a minute in the average zone and from 4870 to 3980 at the start; Frozen Hell stayed the same. Markets feel it most (S2).
- **Still open:** walking to a devil totem, guarding and revenge earn little and count as dangerous, which keeps that average down. Survival paid every
  living member however many there were, so a big group of people could make a lot of new coins (fixed by nobility).

**Competitive pay must be zero sum** (decided, 2026-12-28; the rule is in `designerGuide.md`, the truth is G8). To make a competitive game pay better, raise
what the winner takes from the loser, never what the game adds on top. New coins pay for work, never for beating a willing friend.
What PvP and zero sum mean exactly, with golf as the example of a game that passes, is in *Beating another player makes no coins* in `designerGuide.md`.
`zeroSum.test.ts` checks the kills, disarming and duels, `crown.test.ts` the coin magnet and `survival.test.ts` the taxes; add every new way to beat someone.

- **Golf** passes: what a hole pays in all is fixed by how many get their ball in, whoever is first.
- **Wrecking a building** passes: it pays 200 new coins, less than the building cost, so friends lose by building for each other to wreck.

Levers: the numbers of games and totems in `zones.ts`, and the multipliers. To try other numbers of games: `GAMES='{"herds":0}' node scripts/activity-share.mjs warzone`.

### Competition and danger

Every game has two scores from 0 to 10 (decided, 2027-01-01). They only count the game itself, never its surroundings, like the types in
`designerGuide.md`.

- **Competition**: 0 = everyone gains together, 5 = you play for yourself, 10 = what you win, someone else loses.
- **Danger**: 0 = you lose nothing, around 5 = you can lose coins or things, 10 = you lose your life.

**This is how we want it to be, not how it is measured**: first the intention, then the work towards it.

![Every game, and where every zone should be, by competition (across) and danger (up)](docs/images/game-scores.svg)

The danger of a zone is that of being there, so its surroundings count too: nobody attacks you in the Fire Jungle, but lightning, lava and
wolves make it as dangerous as Frozen Hell. This is how the time played there should divide over the games (without ghosts and errands):

![How the time in each zone should divide, by danger and by cooperation](docs/images/zone-time.svg)

Safe, risky and dangerous are decided for the Meadows, Midland and Frozen Hell, and the other zones follow from those (see *What players do
in each zone* in `designerGuide.md`). How cooperative a zone is, is decided too. In the Blooming Desert and the Fire Jungle the dangerous
games are fighting wolves, which bots hardly do yet (0.3% of their time in games of 8 minutes, 2027-01-01). Draw the charts with `node scripts/score-chart.mjs`, in
which the numbers are.

The same for each game (decided, 2027-01-01). An empty cell is a game that is not meant to be played there:

<!-- zone-time -->
| % | Meadows | Blooming Desert | Fire Jungle | Goldwood | Midland | Ashlands | Snowfields | Frost Canyons | Frozen Hell |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Flowers | 35 | 30 | 30 | 20 | 3 | 3 | 5 | 6 | 6 |
| Pigeons | 15 | 10 | 10 | 15 | 2 | 2 | 17 | 9 | 9 |
| Keep-up | 17 | 8 | 4 | 12 | 12 | 9 |  |  |  |
| Herding | 18 | 7 | 3 | 10 | 12 | 8 |  |  |  |
| Bull chase | 10 |  |  |  |  |  |  |  |  |
| Driving cattle | 5 | 5 | 3 |  | 6 | 5 |  |  |  |
| Golf |  |  |  | 35 | 4 | 2 | 63 | 15 | 7 |
| Mushrooms |  |  |  | 8 | 1 | 1 | 15 | 5 | 3 |
| Pickpocketing |  |  |  |  | 10 | 9 |  | 13 | 14 |
| Coin Magnet |  |  |  |  | 5 | 5 |  | 7 | 5 |
| Trade |  |  |  |  | 5 | 6 |  | 5 | 5 |
| Bone curse |  |  |  |  |  |  |  |  | 1 |
| Fighting wolves |  | 40 | 50 |  | 10 | 18 |  |  |  |
| Devil quests |  |  |  |  | 8 | 9 |  | 14 | 20 |
| Angel quests |  |  |  |  | 7 | 9 |  | 7 |  |
| Nobles and their hunters |  |  |  |  | 6 | 4 |  | 8 | 13 |
| Guarding, defending a village |  |  |  |  | 2 | 3 |  | 1 | 6 |
| Revenge, kill contracts |  |  |  |  | 3 | 2 |  | 4 | 5 |
| Duels |  |  |  |  | 2 | 2 |  | 3 | 3 |
| Robbing crates |  |  |  |  | 1 | 2 |  | 2 | 2 |
| Law |  |  |  |  | 1 | 1 |  | 1 | 1 |
<!-- /zone-time -->

What is behind it:

- In Frozen Hell devils (with guarding and defending) take twice the time of nobles and their hunters, and the bone curse at most 1%: both decided.
- How much pickpocketing there is follows from the number of thief totems, each of which makes one thief at a time for 3 minutes.
- Coin Magnet is small. Its magnet stays where it is (decided, 2027-01-01), and stealing three times as much did not make bots like it.
- The Ashlands are about angels against devils, so those are the biggest games there after the wolves.
- Flowers and pigeons both lean to cooperative, flowers the most. So the cooperative zones have more flowers than pigeons, and the competitive ones more pigeons than flowers.
- Bull chases are only in the Meadows, which have the only bulls.

The scores of the games:

| Game | Competition | Danger | Why |
| --- | --- | --- | --- |
| Fighting wolves | 0 | 8 | Only others can free you, and you can die |
| Keep-up, herding, bulls, cattle | 1 | 0 | Everyone who helps is paid |
| Flowers | 2 | 0 | You pick for yourself, but there are often enough for everyone |
| Pigeons | 3 | 0 | You shoot for yourself, at the same pigeons as the others |
| Golf | 8 | 0 | Fixed prizes, and the first takes the best |
| Mushrooms | 9 | 0 | Only one player gets each |
| Trade | 6 | 4 | Bringing crates is honest work, but you can be robbed |
| Bone curse | 8 | 4 | Costs coins, not your life |
| Pickpocketing | 10 | 4 | Pure theft |
| Coin Magnet | 10 | 5 | Pure theft, and you can lose all you stole |
| Guarding, defending a village | 6 | 8 | Protecting people by fighting others |
| Robbing crates | 9 | 8 | You take goods by force |
| Angel quest | 6 | 9 | Protecting people by fighting devils |
| Nobles, their hunters, law | 8 | 9 | Often in groups, against others |
| Revenge, kill contracts | 9 | 9 | One against one |
| Devil quest | 9 | 10 | Killing for coins, often in a pack |
| Duel | 10 | 10 | The winner takes from the loser |

Fighting wolves is the only game that is both dangerous and cooperative.

Fine as it is (decided, 2027-01-01):

- No game has a danger of 1 to 3, or 6 to 7: you risk nothing, some coins, or your life.
- Most dangerous games are also very competitive. Left like this for now.

### Trained bots

Bots go for the cheapest goal: distance ÷ how much they like the game (`PREFERENCE`). Nothing in that looks at pay, so until 2027-01-01 a game could pay far too much or too little without any bot
minding. Decided: bots stand in for people, and **coins are what they are trained on**. `npm run train:bots` tries out other likings in many games and keeps what earns more. So where trained
bots go says something about the pay, and a game they leave pays too little for the time it takes. **Train again after changing what a game pays**, and then look at the shares.

Trained over the three zones together (12 rounds of 36 games). Halfway, the crowd in a bloom stopped counting for less to who likes flowers more: trained bots had crowded into blooms, 46% of
the picking time with more than four in `blooms.test.ts`. Liking, as a multiple of what it was:

| Flowers | Pigeon shoot | Coin Magnet | Golf | Keep-up | Devil | Angel | Nobility | Law |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ×4.5 | ×0.4 | ×0.12 | ×0.45 | ×1.2 | ×1.3 | ×1.6 | ×1.5 | ×1.25 |

The last four are within what chance does. The whole game with the bots of before and the trained ones, on the same seeds (8 games of 8 min a zone, 60 bots):

| | Meadows | Midland | Frozen Hell |
| --- | --- | --- | --- |
| New coins a minute, all players | 5092 → 5294 | 3943 → 4988 | 2961 → 3724 |
| Dangerous : risky : safe | 0 : 12 : 88 → 0 : 12 : 88 | 21 : 22 : 58 → 21 : 14 : 65 | 51 : 18 : 32 → 50 : 13 : 38 |
| Time on flowers | 23% → 30% | 12% → 18% | 8% → 15% |
| Keep-up | 10% → 10% | 8% → 13% | 1% → 2% |
| Pigeon shoot | 10% → 4% | 5% → 2% | 5% → 2% |
| Coin Magnet | 2% → 0% | 11% → 2% | 7% → 1% |
| Golf | 5% → 3% | 5% → 4% | 3% → 1% |

- **Coin Magnet** is not worth the time: who goes for it wins as much as the others there lose (G8), so an average player gets nothing for the walk and the search. About 6 to 33 coins a minute in training, 177 for flowers in the Meadows.
- **Pigeon shoots and golf** pay less than flowers and keep-up once the walk counts: in the Meadows about 100 and 70 a minute, against 177 and 166.
- **Keep-up is right at 4 a catch**: its liking hardly moved.
- **Herding** pays 31 to 44 a minute and takes up to 20% of the time. Training does not touch it, nor picking pockets, mushrooms, duels or contracts: those have chances of their own.
- Bots only learn where to go, not to play better. Where people are better or worse at a game than bots, it pays them more or less than this says. Coins are counted after what others take, without what is spent (on a new weapon after dying, for example).

**Trained again** (2027-01-02, over the Meadows, Midland and Frozen Hell only, with the law and thief totems). On three new maps a zone the trained bots earned 5, 25 and 21 coins a minute more than those
before. They liked golf ×3.6 and keep-up ×2, and flowers ×0.4: golf paid too much at 400 for the winner, and is 300 now; keep-up went from 4 to 3 a pass, and theft from 10% to 20% of the coins. Training once more
with those prices brought nothing. In minutes 20 to 28 of a game (`WARMUP=1200 ROUNDS=0 TEST=1`, 2 maps a zone, so several points off by chance) golf, pickpocketing, pigeons and nobles are about right in
Midland; keep-up (28%) and flowers (10%) take too much there, and wolves nothing.

**Does crime pay?** (2027-01-02, bots, 4 maps of Frozen Hell, 14 minutes, with five law totems): of 54 crimes put on random bots 49 were punished within their 10 minutes, and took 72 to 100% of the
fine, as some had less. So stealing costs about 1.6 times what it brings, and killing about 200 coins, against 150 for a kill contract. About 2 of the 60 bots hunted for the law at a time. With two totems, and
bots that did not look at what there was to collect, 15 of 64 crimes were punished there.

**Wolves** (2027-01-02, bots, 4 games of 25 minutes in Midland): the first stable stood after 9, 17 and 24 minutes, and in one game never came. Four packs came in all, and were beaten in 17 to 55 seconds. So they
cannot take anything like the 10% of the time that we want.

## Flower blooms and crowds

Flowers only grow on the ground a bloom newly reaches, at its front edge. A bloom with radius R = 20 m that travels at
v = `BLOOM_SPEED` = 1.5 m/s reaches 2 · R · v = 60 m² a second. One flower sprouts there every `FLOWER_GROW_SECONDS` =
0.9 s, so 1 / 0.9 ≈ 1.1 a second, or one per 54 m². One player picks about 0.24 a second (`PICK_TIME` = 2 s, and the
walk to the next), so a bloom supports 1.1 / 0.24 ≈ **4.6 players**. With k players, each earns about
20 · 60 · min(0.24, 1.1 / k) coins a minute at ×1.

The speed does not change how many players a bloom supports, but how dense its flowers are. Nobody picking, a bloom
has π · R / (2 · v · 0.9) of them: 23 at 1.5 m/s, 35 at 1 m/s, 17 at 2 m/s. Too slow, and a quiet bloom is
a carpet of flowers; too fast, and pickers (who walk 4.2 m/s, and stand still 2 s for each flower) fall behind.

Measured with bots (one bloom, 6 games of 4 minutes, the last 3 counted; 2026-12-22), coins a minute for each player at ×1:

| Players | 1 | 3 | 5 | 8 | 10 | Flowers, nobody picking |
| --- | --- | --- | --- | --- | --- | --- |
| Before (0.5 m/s, grew back anywhere inside) | 307 | 273 | 237 | 160 | 131 | 16 |
| 1 m/s | 346 | 331 | 256 | 158 | 129 | 71 |
| 1.5 m/s | 309 | 297 | 241 | 154 | 127 | 48 |
| 2 m/s | 221 | 225 | 204 | 145 | 118 | 35 |
| 3 m/s | 95 | 74 | 79 | 66 | 61 | 24 |

These speeds were measured with a flower every 0.45 s, 0.8 s to pick and 10 coins each. That gave too many flowers
(the designer, 2026-12-22), so there are half as many now, each worth twice as much and taking longer to pick. A smaller
bloom would not help: the same flowers on less ground stand closer together. Measured the same way, at 1.5 m/s and 20 coins:

| Players | 1 | 3 | 5 | 8 | 10 | Flowers, nobody picking |
| --- | --- | --- | --- | --- | --- | --- |
| Every 0.9 s, 1.6 s to pick | 349 | 319 | 226 | 138 | 115 | 23 |
| **Every 0.9 s, 2 s to pick** | 274 | 294 | 221 | 140 | 112 | 23 |
| Every 0.9 s, 2.4 s to pick | 218 | 254 | 213 | 140 | 113 | 23 |
| Every 1.2 s, 2.4 s to pick | 266 | 229 | 161 | 100 | 81 | 17 |

At 1.6 s a pick, four players already share too few flowers (each earns 67% of what each of two does).

(Still earlier, flowers that grew back at once gave 236 with 10 players: crowding cost almost nothing.)

Bots avoid a bloom with more than four players, themselves included (`BLOOM_COMFORT`; it was five until 2026-12-22). In full games of 40 (6 games of 8 minutes per zone), that took
the average bloom from 3.6 to 2.5 players at the start, 7.9 to 3.7 in the average zone and 9.7 to 4.6 in the warzone.
(That was with the slow blooms. With the numbers of now, 3 games of 7 minutes: 1.8, 2.8 and 3.1 players per bloom, and
17 to 20 flowers in it.)

The test is `blooms.test.ts`.

## Theft

A pickpocket takes loot(have, t) = max(0, min(have, 50 · t, max(10 · t, round(0.1 · have · t)))). Here t is
the zone's multiplier for risky games: 1 in the start and average zones, 2 in the warzone. So it is 10% of the
victim's coins, at least 10 and at most 50, and never more than they have.

## Market prices

price = round(25 · 2^tier · 1.2^owned), where owned counts every item you own already, clothes and songs
together.

## Shacks and the cobbler economy

- A shack costs C = `SHACK_COST` = 400.
- Its builder gets f = `SHACK_SHARE` = 17% of what others spend there: breaking even takes C / f ≈ 2350 coins
  of sales. At a smithy or bowyer it is `WEAPON_SHARE` = 75%, so ≈ 530 coins.
- Its owner pays u = `SHOP_UPKEEP` = 8 coins a minute (see *Upkeep of shops*).
- It takes 3 blows or arrows to bring one down, and 8 in a town (see *Hovels*). In the start zone, one lightning bolt burns it down.

**How long a shack lasts in the start zone (L).** A storm has radius r = 20 m and sweeps at v = 1.6 m/s. A
shack it passes over is usually burned: it lands some 8 bolts under it at random, and each burns down whatever stands
within 8 m. So L is about the time m storms take to sweep the whole map:

L ≈ A / (2 r v m) = 260² / (2 · 20 · 1.6 · 2) ≈ 530 s ≈ 9 min, with m = 2

Measured in a full game (`npm run tune:cobblers`, 2026-12-22): **10 to 12 min**. With one storm, as it was before, it was
21 min (estimate: 18). With nobody around (`storm.test.ts` with `TUNE=1`) it is 12 min at the start, and 40 min in the average zone,
which has one storm. The warzone has none: there devils bring shacks down. With kites and the
lightning of now (2026-12-24): 12 min with `tune:cobblers`, 11 and 21 min with nobody around.

**What a cobbler earns.** Everyone wants to wear boots. If a share b of the N players is in bought boots, the
start zone spends

R = b · N · price / `BOOT_LIFE` coins a minute

on boots. Split evenly over n cobblers, one cobbler earns its builder

**profit(n) = (f · R / n − u) · L − C**

So the number of cobblers that still pays is n* = f · R · L / (C + u · L). The numbers below are from before upkeep, so with u = 0; for what it does, see *Upkeep of shops*. The aim is **3 < n* < 4**: three cobblers pay,
a fourth does not. Three for 40 players is therefore enough (`playersPer` in `src/buildings`). Bots build up to that number, and leave
the place of a lost one open for `REBUILD_WAIT` = 3 min, about what it takes to earn a shack, so humans can be first. They buy
runner boots as soon as they are in plain shoes, can pay and have a cobbler within 80 m.

Estimate, with b = 0.8 (measured), N = 40, price = 105 and `BOOT_LIFE` = 5 min: R = 0.8 · 40 · 105 / 5 ≈ 670 a minute.

- With one storm (L = 21 min) and a share of 10%: n* = 0.1 · 670 · 21 / 400 ≈ 3.5, as intended.
- With two storms (L = 10 to 12 min) that became 0.1 · 670 · 10 / 400 ≈ 1.7. Measured: profit(3) ≈ −153, profit(4) ≈ −208.
- **Now, with two storms and a share of 17%: n* = 0.17 · 670 · 11.5 / 400 ≈ 3.3.** Measured (2026-12-22, 16 games of 45
  minutes): 40.3 coins a minute with 3 cobblers and 31.2 with 4, L ≈ 11.5 min, so **profit(3) ≈ +65 and profit(4) ≈ −40**.
  At 20% a fourth would pay too (+24, 16 other games).

Why the share, and not the storms: milder storms are less of a reason to fly kites together. Dearer boots would be felt by everyone who plays. The share only changes what building pays.

**The other shacks.** R is the coins spent a minute at all of a kind that players built, L how long one lasts, and
n* = f · R · L / C how many would pay. Measured 2026-12-22 with `shackIncome.test.ts` (games of 30 minutes; single games
differ a lot, so use at least 8):

| 16 games a zone | Start: R, L | n* | Average: R, L | n* | Bots build |
| --- | --- | --- | --- | --- | --- |
| Cobbler | 690, 10 min | 3.0 | 611, 11 min | 2.9 | 3 |
| Market | 504, 12 min | 2.7 | 442, 9 min | 1.6 | 1 |
| Smithy | 130, 11 min | 2.6 | 127, 9 min | 2.1 | 2 (start: now 3) |
| Bowyer | 115, 12 min | 2.7 | 119, 10 min | 2.3 | 2 (start: now 3) |

(For the cobbler at the start, the longer S1 check is the better measurement.) A second run of 16 games in the average zone, after bots
changed how they use lightning rods, gave: cobbler 2.9, market 2.1, smithy 1.7, bowyer 2.4. So a second smithy there about breaks even;
if it should clearly pay, make blades slightly dearer.

**How smithies and bowyers came to pay.** With a share of 17% and weapons that did not wear out, n* was 0.2 in the average zone.
About three quarters of the players there carry a weapon, but one lasted until its owner died: about 7 minutes. Two changes did it:

- Weapons wear out after 5 minutes, which more than doubled what is spent on them.
- Their builder's share is 75%: the smith keeps most of what their weapons sell for.

Prices did not change. Dearer weapons alone would have to cost some three times more, about 30% of an armed player's income,
which would take the profit out of the dangerous games. With prices up 30% on top of the two changes, a third smithy paid too (n* 3.0 to 3.2).

In the warzone L is 2 to 3 minutes, since devils are paid to bring shacks down: n* is 0.3 to 0.8 there for every kind (8 games).
Levers for that: what a devil gets for a shack (200), and the hits it takes (3).

The measurements with one storm and a share of 10%, which set the boot prices: at runner boots for 125 (10 games of 45 minutes each, 134 cobblers burned), each builder earned 26.4
coins a minute with 3 cobblers and 21.2 with 4, with L = 20.9 min. So profit(3) ≈ +151 and profit(4) ≈ +42:
too much. The prices were lowered by about a sixth for that. At runner boots for 105 (10 games each, 136 burned):
22.3 coins a minute with 3 cobblers and 17.7 with 4, L = 20.6 min, so **profit(3) ≈ +60 and profit(4) ≈ −35**.
That puts n* at about 3.5.

The test is `npm run tune:cobblers` (`scripts/tune-cobblers.mjs`, which plays `cobblers.test.ts` games five at a
time, in about 1.5 minutes). It plays the start zone with 40 bots and 3, then 4, cobblers that are rebuilt whenever
lightning burns one, in good spots: of 10 places near games the one with the most customers, as bots choose. It measures each builder's coins a minute and the shacks' life, and checks that 3 pay and
4 do not.

Levers: the boot prices and `BOOT_LIFE` (R), the storm's speed, size and bolt rate (L), and
`SHACK_SHARE` (also for markets) and `SHACK_COST` (for every kind of shack).

**Upkeep of shops** (`rules/shops.ts`; 2026-12-25). The owner of a shop pays `SHOP_UPKEEP` = 8 coins a minute for it, straight from their pocket. Decided: shops have
upkeep, it is flat (it does not rise with time or with the number of shops), and it comes from the owner's pocket. The 8 is proposed. An owner who cannot pay is warned, and the shop
falls apart after `SHOP_GRACE` = 60 s. Neutral shops pay nothing; the shops of someone who left the game fall apart (decided).

- **What it costs.** Over the 11 minutes or so a shop lasts in the start zone that is some 90 coins on top of the 400 it costs to build.
- **Three cobblers still pay in real play** (S1; Meadows, 12 games of 20 minutes, 2026-12-26). When bots build up to 3, 2.2 stand on average and earn 76 coins a minute for 11.5 minutes: +386. Up to 4:
  2.8 stand and earn 62 for 11.1 minutes: +198. Together they earn some 170 a minute however many there are, so with n that all stand, profit(n) ≈ (170 / n − 8) · 11.3 − 400: about +150 for three
  and −10 for four (an estimate).
- **In `tune:cobblers` they do not**: −62 to −73 with three and −165 to −177 with four (20 games each). Without the upkeep that would be about +10 and −95. The spot is not the reason: at random places
  it was −54 and −157. That check is stricter than the game: a burned cobbler is back at once, so there are always 3 or 4; they ask hardly more than the usual price (1.02 times against 1.05; at 5% dearer
  an owner keeps 29% more of a sale); they are in no town (5% more); and they last 9 minutes instead of 11.
- **A bowyer in Midland no longer paid**: −96 over 6 minutes, of which 48 is upkeep. Bows are dearer since (see *Two markets and dearer bows*).
- **It does not bring shops down.** Only 0 to 0.008 shops a minute fall apart for it. In the start zone without storms there were 10 shops and none ever fell apart: a bowyer, the shop
  that earns least, still makes 27 coins a minute.
  That is as intended (decided): storms wander over the whole zone, so every shop gets its turn unless players pull them away with kites, and a shop they keep safe may stand for as
  long as its upkeep is paid.
- **Bots do not count it when they decide whether to build.** What they expect to earn is on the low side already; when they counted it, there were too few shops in Frozen Hell for two villages.

Measured with `npm run tune:villages` (40 bots, 12 games of 20 minutes, unless it says 24; before the mixed world was merged, except *now*). *Counted*: with upkeep, when bots still counted it before building.
*Now*: they do not. Profits are over a shop's life, after upkeep:

| | Two villages or more | Cobbler | Market | Smithy | Bowyer |
| --- | --- | --- | --- | --- | --- |
| Meadows, no upkeep | 74% | +532 | +1369 | +282 | +270 |
| Meadows, counted | 74% | +454 | +1444 | +364 | −23 |
| **Meadows, now** | 70% ± 6 | +386 | +1516 | +261 | +50 |
| Midland, no upkeep | 87% | +218 | +1315 | +258 | +95 |
| Midland, counted | 75% | +138 | +542 | +305 | −22 |
| **Midland, now** | 74% ± 6 | +81 | +767 | +128 | −96 |
| Frozen Hell, no upkeep (villages: 24 games; profits: seeds 1–12) | 53% ± 4 | +311 | +1062 | +214 | +154 |
| Frozen Hell, no upkeep (seeds 13–24) | | +387 | +1223 | +289 | +177 |
| Frozen Hell, counted (24 games) | 37% ± 5 | | | | |
| **Frozen Hell, now** (seeds 1–12) | 54% ± 6 | +450 | +578 | +260 | +144 |
| Frozen Hell, now, but before the mixed world (seeds 13–24) | 64% ± 5 | +372 | +1314 | +292 | +235 |

The number of villages hardly changed: only in Midland (87% to 74%) is the difference about twice its error.

**Protecting a shop.** A contract to protect pays the protector w coins a minute, and the builder a stake K if the shop goes down. With
e the coins a shop earns a minute, L how long one lasts and u the share of the time it is protected:

profit = (e − u · w) · L + K · (chance that it was protected when it fell) − C

That is for one protector, as bots want it. With n of them (the creator sets how many can take it) they share w, so each gets w / n, and K counts n times.
Without protection that is e · L − C, so protecting pays when it makes L enough longer. Measured with 40 bots, games of 30 minutes (2026-12-23,
`scripts/contract-effects.mjs`; K = 200, 3 minutes a contract):

| | L | e | Paid for protection, per shop | Profit | Coins a minute, each player | Deaths a minute, each |
| --- | --- | --- | --- | --- | --- | --- |
| Warzone, no contracts (8 games) | 2.0 min | 98 | 0 | −204 | 183 | 0.35 |
| Warzone, w = 60 (8 games) | 5.2 min | 92 | 111 | −33 | 175 | 0.34 |
| **Warzone, w = 50** (9 games) | 4.8 min | 101 | 68 | +12 | 174 | 0.34 |
| Warzone, no contracts, other seeds (8 games) | 2.1 min | 90 | 0 | −209 | 176 | 0.36 |
| **Warzone, w = 50**, other seeds (8 games) | 6.2 min | 93 | 111 | +68 | 166 | 0.33 |
| Average zone, no contracts (4 games) | 8.0 min | 75 | 0 | +202 | 72 | 0.12 |
| Average zone, w = 60 (4 games) | 11.1 min | 78 | 344 | +128 | 68 | 0.14 |

- In the warzone, a protected shop lasts 7 to 9 min and one without 3 to 4; they are protected two thirds of the time.
- In the average zone protection only costs the builder, so bots buy it only where there are three or more devil totems (`PROTECT_DEVILS`).
- **Protecting is poorly paid**: at w = 50 a protector keeps 22 to 28 coins a minute after lost stakes, while an average player in the warzone earns
  about 180. Bots take it anyway (`PROTECT_WAGE` = 20). A human would want more, or do it next to another game close by.
  The builder cannot pay much more: at w = 60 the shop already loses a little.
- Levers: w and K (`BOT_PROTECT`), what a devil gets for a shack (200), the hits it takes (3), and the builder's share.

These are transfers: coins that contracts move from one to another are not in the coins a minute.

## Prices and villages

- **Prices.** An owner asks x times the usual price P (`price`, up to `PRICE_MAX` = 2). The goods cost (1 − f) · P, with f the builder's
  share, so the owner keeps (x − 1 + f) · P of a sale: at the usual price f · P, as before. At a cobbler (f = 17%), 10% dearer means
  59% more for every pair sold, so it is worth it only while fewer than 37% of the customers stay away.
- **Customers.** To a bot a shop at x times the usual price is (x − 1) · P / `WALK_COIN` meters further away, with `WALK_COIN` = 0.5 coins
  a meter (130 coins a minute at 4.2 m/s). For boots, 10% is 21 m. Bots go at most 80 m for boots or clothes.
- **How many villages.** Bots build shops of a kind at least 95 m apart (`SAME_KIND`) and up to `playersPer`, so three cobblers are three places. Bots
  choose the place with the most customers that are not closer to another shop, and expect `COMPANY` = 3 times as much
  where other shops stand, however many. Until 2026-12-27 each shop there counted as 40% more, so the biggest village drew every next one.
- **Three villages.** With two smithies and two bowyers, the third place was usually a cobbler alone: the other shops went to the two bigger
  villages. So the start zone has three of each. The storms are not what was in the way: without them there were three villages only 33% of the
  time. The price: a smithy earned +580 over its life and now +211, a bowyer +354 and now +73 (decided: that is fine). A bot on its way gives up
  when someone else has built the same kind of shop close by. Tried and dropped: a shop that stands alone counts as 2.5 times as much earned. That
  gave three villages 44% of the time, but a village may well grow before the next one starts (decided).
- **Nothing stops one player from owning all the villages.** That is fine for now (decided): games at the village are to make owning one take time.
- **Roads** helped as long as lightning aimed at buildings (83% against 62% of the time two villages): the waypoint on the square drew bolts away from
  the shops. Now nothing does, and only 0.13 players are on a road at a time.

- **Do roads bring customers? Hardly** (2026-12-24, start zone, 12 games of 20 min). Bots do lay them: 57% of the villages have a road, and 46% of the
  trips to a shop go to a place with one. But only 1% of the trips go along a road, which then saves 4 m, and almost nobody picks another shop for it (9% of
  that 1%: a handful of trips). Shops sell about as much without roads (`ROADS=off`). A road counts for a customer (`shopDistance`), but it is worth too
  little: d meters of it save 0.2 · d, less the 3 m by which it must win (`route`), so 30 m makes up for a detour of 3 m. And they lead to one
  game, while customers come from all sides. A bot that picks a place or sets a price does not count roads at all (`takings`).
- **Roads like mold** (2026-12-27; decided that roads spread out from the villages like mold, with extra spread and branches towards other villages; the
  distances were proposed; replaced by the web below). Games of 20 min, before (roads only to games) and after, on the same seeds:

  | | Games | Some towns joined | All joined | Meters of road | Players on a road | Trips along a road | Three villages | A market's profit |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | Meadows | 24 | 0 → 93% | 0 → 82% | 47 → 1134 | 0.2 → 2.6 | 1 → 9% | 45 → 52% | +1067 → +581 |
  | Midland | 8 | 0 → 83% | 0 → 62% | 30 → 1076 | 0.1 → 2.2 | 0 → 6% | 50 → 51% | +684 → +423 |
  | Frozen Hell | 8 | 0 → 50% | 0 → 44% | 5 → 422 | 0.1 → 1.7 | 0 → 4% | 6 → 4% | +1478 → +1284 |

  (Joined: of the time that there are two villages or more.) The differences in villages are within the noise. All kinds of shop still pay, but markets earn
  less: bots buy songs and clothes with what they have to spare, and that now goes to roads too. The roads do not pay their builders back, and hardly
  bring customers (at most 0.9% of the trips go to another shop because of one). They are there for the look and use of the map.
- **Roads like a web** (2026-12-28; decided that mold does not look like normal roads, and that they should look like a web and be a little more
  spaced out; the distances are proposed: `WEB_...` in `sim/keepers.ts`). Each new waypoint gets a road to all its neighbors, not to one. Start zone, 8 games
  of 20 min on the same seeds:

  | | Some towns joined | All joined | Roads | Waypoints | Meters of road | Players on a road | Trips along a road | Three villages or more | Waypoints fallen apart a minute |
  | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
  | Mold | 89% | 73% | 44 | 43 | 1111 | 2.7 | 9% | 67% | 0.69 |
  | Web | 92% | 81% | 25 | 18 | 869 | 2.1 | 7% | 63% | 0.16 |

  The differences in towns joined and villages are within the noise. All kinds of shop still pay.

- **Roads and villages in Frozen Hell** (2026-12-30; truths V4 and V5). There were few roads left, and seldom three villages. What was in the way, and what changed (`sim/keepers.ts`):
  - *Only owners of shops with 600 coins laid roads*: in Frozen Hell owners had them one time in seven that they looked. Now anyone who belongs to a town does, and keeps up its waypoints, with 250 coins to spare (`ROAD_KEEPS`, as for hovels).
  - *Hovels came first*, and there are always more of those to build. Now roads do. But only the first two from a square (`ROADS`): for more of the web a bot wants a shop's worth of coins to spare. Without that all coins
    went to roads, and two villages or more fell from 42% to 28% of the time.
  - *Two out of three times that a bot had the coins and a shop was missing, it thought that one would not pay.* Shops in Frozen Hell earn 2.4 times what `takings` says (104 coins a minute for a cobbler, against 43), as whoever dies needs
    a weapon and boots again. Now it counts twice as much there (`WAR_SALES`). At the start and in the average zone shops earn 0.8 to 2.3 times the guess; left alone, as most shops that there can be stand there.
  - *Seven out of ten trips to build a shop came to nothing*: the time ran out while the bot bought a weapon or hid, or it saw a totem on the way. Now that time does not count (up to `KEPT` = 90 s), and totems and herds wait for the shop.

  The same 18 seeds, 20 min each (the last column with every change, and three devil totems instead of five; not chosen):

  | Frozen Hell | Before | Without walls | + roads and trips | **+ what a shop earns (now)** | Three devil totems |
  | --- | --- | --- | --- | --- | --- |
  | Two villages or more | 45% | 42% | 50% | **69%** | 72% |
  | Three or more | 9% | 7% | 9% | **30%** | 34% |
  | Some joined by road | 12% | 20% | 59% | **57%** | 62% |
  | Meters of road | 83 | 128 | 527 | **595** | 629 |
  | Shops | 4.6 | 4.4 | 5.2 | **6.6** | 7.0 |
  | Profit of a cobbler, market, smithy, bowyer | 774, 556, 541, 533 | 730, 596, 499, 454 | 470, 419, 270, 405 | **194, 215, 371, 65** | 299, 136, 359, 109 |

  (The first two columns are over 20 games.) With more shops each earns less, and more of them stand where devils come by: all still pay, but only just (S2). With three devil totems they last longer. A town square already with the first shop made no difference (68% and 16% with three devil totems, where it was 75% and 20%).
  In the Meadows, 12 games before and after: three villages or more 77% both times, some joined by road 75% and 96%. In Midland two or more 95% and 94%, some joined 70% and 79%. Every kind of shop still pays in both.
- **Town squares** (`buildings/townSquare.ts`). The 5% is decided; the cost (200), the reach (20 m) and the distance (50 m) are proposed. A village with
  one shop of each kind earns its owners about 330 coins a minute, so the 5% is 16: together they have the square back in 12 minutes, an owner of
  one shop alone much later. The 5% is new coins. Bots give 94 to 99% of the villages one. Before and after, on the same seeds (12 games at the
  start, 8 in the others, of 20 min), two villages or more: start 77% and 82% of the time, average zone 83% and 80%, Frozen Hell 59% and 56%. Three
  or more: 26% and 34%, 36% and 45%, 17% and 6% (that last one may be chance, or villages that can no longer start within 50 m of a square).

Measured with `npm run tune:villages` (2026-12-24, 8 games of 30 minutes unless it says 16, 40 bots; single games differ a lot, from 23 to 99%):

| | Two villages or more | Shops (alone) | Boots | Clothes | Smithy | Bowyer |
| --- | --- | --- | --- | --- | --- | --- |
| Price asked, against the usual | | | 1.06 | 1.01 | 1.15 | 1.14 |
| Three smithies and bowyers, 95 m apart, without storm kites (16 games) | 78% | 7.3 (2.1) | +342 | +2208 | +211 | +73 |
| Storm kites, with two of each, 75 m apart (16 games) | 70% | 6.3 (1.3) | +627 | +3320 | +802 | +468 |
| Before both: two of each, 75 m apart, no kites (16 games) | 65% | 6.0 (1.4) | +406 | +2091 | +580 | +354 |
| Lightning aims at buildings, bots pick pockets (16 games) | 70% | 6.2 (1.5) | +496 | +2439 | +565 | +450 |
| Before lightning changed and bots stole: bots build in villages | 83% | 6.7 (1.0) | +710 | +3946 | +1467 | +644 |
| ...but lay no roads (`ROADS=off`) | 62% | 6.2 (1.6) | +377 | +1715 | +564 | +588 |
| Bots build where they are (`VILLAGES=off`) | 13% | 6.4 (5.0) | +141 | +1371 | +785 | +269 |

With the light and big storms of now: see *Storms*.

The last four columns are the profit of one shop over its life (11 to 16 minutes). A second market did not bring more villages then; now it does (below).
In a new game the first village stands after 1.3 to 3.6 minutes and the second mostly after 2.4 to 8.7 (8 games; once 17).

**Two markets and dearer bows** (2026-12-27). There were shops in three places or more 95% of the time in the Meadows, but often only one in a place, which is no village. Three changes:

- `COMPANY`: a place with shops counts the same whether there is one or four. That is no preference for a shop alone (decided: a village may grow before a new one starts); it only
  takes away the lead of the biggest village.
- A second market in the Meadows (`playersPer`). One earned +1500 to +2400 over its life; two earn +1244 each.
- Bows for 25, 55 and 75 coins (were 20, 45 and 60), for the bowyers in Midland. Bots buy a cheaper one or go without more often, so 23% dearer gives a bowyer only 10% more: 66 coins a
  minute against 60.

Tried in the Meadows (24 games of 20 minutes each, seeds 1 to 24; the first line 1 to 24 before the desert, and 25 to 48):

| | Two villages or more | Three or more |
| --- | --- | --- |
| Before | 78%, 80% | 30%, 32% |
| Company counts once, 1.8 times as much | 84% | 39% |
| ...and a fourth cobbler (which should not pay: S1) | 85% | 46% |
| ...and a second market | 88% | 42% |
| ...and a second market, and an empty town square counts as company | 84% | 39% |
| Company counts 3 times, dearer bows | 88% | 40% |
| **...and a second market (now)** | 88% | 53% |
| **The same, on seeds 25 to 48** | 88% | 45% |

On the same new seeds (25 to 48), before and after:

| | Two villages or more | Three or more | Cobbler | Market | Smithy | Bowyer |
| --- | --- | --- | --- | --- | --- | --- |
| Meadows | 80%, 88% | 32%, 45% | +288, +398 | +1942, +952 | +267, +309 | +60, +169 |
| Midland | 80%, 83% | 40%, 48% | +133, +89 | +799, +821 | +85, +167 | +17, +23 |
| Frozen Hell | 58%, 62% | 13%, 14% | +449, +478 | +1025, +1018 | +296, +211 | +195, +269 |

What keeps it from more in the Meadows is mostly that lost shops leave their place open for 3 minutes (`REBUILD_WAIT`, decided): of the 11 shops there should be, 8 stand. With 1 minute there would
be three or more 66% of the time, and two or more 97% (seeds 25 to 48, with decorations).

## Villages in the other zones, and raids

**The average zone.** With villages but the usual number of shops there were two or more only 57% of the time. Each lost shop leaves its place open
for 3 minutes, so with one lost every 40 seconds several are always missing. Measured (8 to 12 games of 20 minutes):

| Cobblers, smithies, bowyers, markets | Two villages or more | Three or more | Smithy | Bowyer |
| --- | --- | --- | --- | --- |
| 3, 2, 2, 1 | 57% | 12% | +575 | +400 |
| 3, 3, 3, 1 | 58% | 11% | +110 | +28 |
| 3, 3, 3, 2 | 62% | 6% | +138 | −1 |
| 4, 4, 4, 2 | 79% | 37% | +94 | −33 |
| **4, 4, 3, 2 (now)** | 80% | 29% | +129 | +45 |

**Frozen Hell: raids** (`rules/packs.ts`, and `raids.ts` for bots). Villages were at war there at first: killing someone of another village paid, and
bots of a village were called up for a raid every 45 seconds. That was scrapped as too artificial. Now a devil totem takes everyone who stands at it when
someone presses E, and packs go where the most buildings are for the walk. Measured (12 games of 20 minutes, 2026-12-24):

| | Two villages or more | Three or more | Packs a game, size | Get there | Buildings lost a minute |
| --- | --- | --- | --- | --- | --- |
| War, scheduled raids, 1 devil totem | 85% | 47% | 10 raids | 4 of 10 | |
| Packs, called with a countdown of 25 s, 2 devil totems | 63% | 18% | 16.8, 2.6 | 80% | 1.55 |
| + law totems | 59% | 20% | 16.9, 2.3 | 79% | 1.42 |
| **No countdown: at once, with who is there (now)** | 66% | 24% | 17.0, 2.2 | 75% | 1.20 |

- A game varies a lot (32 to 100% with two villages or more), so differences of a few points between the last three mean nothing.
- **Raids cost villages.** Levers to get more of them: the number of devil totems and `PACK_TOTEM_RESPAWN` (60 s), what a building pays (200, shared), and `PACK_SECONDS` (120).
- For bigger packs: `PACK_WAIT` (20 s) and `PACK_ENOUGH` (4), how long and for how many bots wait.
- With fewer than three devil totems, bots do not pay for protection of their shops (S7).

**The law** (`rules/revenge.ts`) as it was until 2027-01-02, when a law totem was for one killer and stood where the victim came back. Not measured again since everyone who broke the law can be hunted. In the warzone 1.1 law totems a minute come up; 0.9 are taken, and 0.6 of those end with the killer dead. In the average
zone (8 games, before devil totems took groups): 0.4, 0.3 and 0.25. It pays what a revenge does (150, from the killer), so it makes no new coins.

## Favorite zones

Each bot favors a zone, and a game in one zone has only the bots that favor it (`ZONE_TYPES` in `roster.ts`). That was decided; which types favor
which zone is proposed. Of 40 bots:

| | Lone wolf | Pack hunter | Socialite | Hermit | Artist |
| --- | --- | --- | --- | --- | --- |
| Start | 5 | 5 | 15 | 5 | 10 |
| Average, and every zone before | 10 | 10 | 10 | 5 | 5 |
| Warzone (first 15, 15, 5, 5, 0) | 13 | 13 | 6 | 5 | 3 |

Measured on 2026-12-28, on a start zone of 260 m, before the coin magnet and nobility and with 15 + 15 aggressive bots in the warzone, in the same 12 worlds with the bots of before and with these (dangerous : risky : safe over 10 min; shops and villages over 20 min):

| | Start before | Start now | Average before | Average now | Warzone before | Warzone now |
| --- | --- | --- | --- | --- | --- | --- |
| Dangerous : risky : safe | 0 : 7 : 93 | 0 : 6 : 94 | 19 : 24 : 57 | 24 : 21 : 55 | 55 : 14 : 30 | 63 : 14 : 23 |
| Kills a minute | 2.0 (lightning and arrows) | 2.7 | 4.9 | 6.0 | 8.7 | 10.4 |
| Two villages or more | 93% | 93% | 90% | 87% | 51% | 56% |
| Profit of a cobbler | 912 | 453 | 267 | 285 | 700 | 840 |
| Profit of a market | 1482 | 985 | 1108 | 993 | 1377 | 1068 |
| Profit of a smithy | 690 | 133 | 401 | 364 | 383 | 617 |
| Profit of a bowyer | 345 | 192 | 301 | 65 | 562 | 522 |

- The average zone has the same types as before, only other bots. So its differences show how much chance there is in the others.
- The warzone became too dangerous, so it went from 15 lone wolves and 15 pack hunters of 40 to 13 of each (2026-12-29, decided). See below.
- Weapon shops at the start sell less to 10 aggressive bots than to 20 (a smithy takes 47 a minute, it was 61), and still pay.
- The mixed world was not measured.

**How many aggressive bots in the warzone** (2026-12-29, with the coin magnet and nobility; shares over 24 games of 10 min, villages over 12 of 20 min):

| Lone wolves + pack hunters, devil totems | Dangerous : risky : safe | Kills a minute | Two villages or more |
| --- | --- | --- | --- |
| 10 + 10, 5 (the bots of before) | 54 : 16 : 30 | 8.8 | 37% |
| 15 + 15, 5 | 60 : 15 : 25 | 10.5 | 31% |
| **13 + 13, 5 (now)** | 56 : 17 : 28 | 10.1 | 32% |
| 13 + 13, 4 | 56 : 17 : 27 | 9.8 | 54% |
| 13 + 13, 3 | 55 : 17 : 28 | 9.1 | 63% |

- The bone curse alone took some 14 to 17% of all time then (now under 1%), which is why even the bots of before give more than half. Fewer aggressive bots help a little.
- Fewer devil totems hardly change the shares, but left more villages standing. Not changed. Since bots build more shops in Frozen Hell it matters little: two villages or more 69% of the time with five, 72% with three.

## Zones of the same size

*Since 2026-12-31 every zone is 400 m, to have room for more towns around one. The numbers here are from before.*

Decided (2026-12-28): all zones are the same size, and a square of the mixed world is the same as that zone on its own. Whether the start zone grows to 320 m
or the others shrink to 260 m was settled by measuring, in the same 12 worlds, on the game of that day (15 + 15 aggressive bots in the warzone, before the coin magnet and nobility), with 40 bots and as many trees and boulders per square meter:

| | Start 260 m | **Start 320 m** | **Average 320 m** | Average 260 m | **Warzone 320 m** | Warzone 260 m |
| --- | --- | --- | --- | --- | --- | --- |
| Dangerous : risky : safe | 0 : 6 : 94 | 0 : 7 : 93 | 24 : 21 : 55 | 22 : 24 : 54 | 63 : 14 : 23 | 68 : 13 : 19 |
| Kills a minute | 2.7 | 1.9 | 6.0 | 7.3 | 10.4 | 14.0 |
| Two villages or more | 93% | 100% | 87% | 84% | 56% | 36% |
| Three or more | 59% | 77% | 50% | 43% | 4% | 5% |
| Coins a minute each, from games | 79 | 83 | 75 | 78 | 63 | 69 |
| Profit of a smithy | 133 | 690 | 364 | 206 | 617 | 343 |
| Profit of a bowyer | 192 | 797 | 65 | 194 | 522 | 189 |

- With the coin magnet and nobility (2026-12-29, the same 12 worlds) the start zone still does better at 320 m: three villages or more 73% of the time against 56%, a smithy makes +675 against +162, and
  0 : 13 : 87 at both sizes.
- So the start zone grew. Its storms pass over fewer shops, which last about twice as long.
- Shrinking makes the warzone still more dangerous, with fewer villages.
- In the mixed world with 160 bots (4 games of 10 min) the squares held 26 to 59 bots at a time: about 45 on average in the warzone, 36 to 41 in the others. Bots were in their own square 87% of the time.

## The bone curse

In Frozen Hell (`rules/bones.ts`; bots: `boneBot.ts`). Decided: the pyramid, hidden numbers, a price that is all for the catcher, no new coins. The numbers are proposed.

- Price P = 100 (`BONE_PRICE`). Someone caught who catches k others keeps k · P − P: even at k = 1, profit from k = 2. A weapon takes nothing from them (decided), it only puts them down for 6 s (`BONE_SMASHED`; decided, it was 10).
- What all skeletons take is exactly what the caught pay. Part of it goes to skeleton zero, so on average the caught lose.
- Pace: a skeleton goes 6 m/s (`BONE_SPEED`), between a walk (4.2) and a sprint (6.2 and up). If each catches one every T seconds, n(t) grows as e^(t/T) until few are left.
- It thaws once nobody has been caught for 30 to 45 s (`BONE_THAW`), and 60 to 90 s after the first catch at the latest (`BONE_LONGEST`). Before 2026-12-30 every catch kept it
  going without a limit, and that dragged on: the last minute of four went to the last few people.
- Its share of everyone's time = (seconds a player spends on one outbreak) / (time from one to the next). Decided: at most 1%. With 14 s an outbreak that takes at least 23 minutes between
  two, so it is 25 to 35 (`BONE_GAP`; it was 6 to 10). The first comes 3 to 35 minutes into a game (`BONE_FIRST`): as likely early as late, or short games would get more than their share.

Measured with 40 bots (2026-12-30; `node scripts/bone-curse.mjs` with seeds 1 to 8 before, 16 outbreaks, and 1 to 16 now, 32):

| | Before | Now |
| --- | --- | --- |
| First catch after zero rises | 43 s | 37 s (8 to 121) |
| Caught after 0, 30, 60 ... s | 1, 4, 8, 13, 21, 29, 35, 37, 38 | 1, 4, 9 |
| Over, after the first catch | 239 s (185 to 311) | 71 s (38 to 90) |
| Caught in all | 39 (38 to 40) | 12 (1 to 26) |
| Profit, even, lose | 25%, 20%, 54%; −10 coins on average | 23%, 24%, 54%; −18 coins on average |
| Of the first three, profit | 67%, +132 coins | 50%, +54 coins |
| Smashes, and touches stopped by a shield | 42 and 192 | 14 and 18 |
| Skeleton zero takes | 398 coins | 213 coins |
| Seconds a player spends as a skeleton, and fighting or running from one | not measured | 10.4 and 3.8 |
| Share of all time | 14.0% as a skeleton alone | 0.7% in all |

So a skeleton is about somewhere for some 108 s every half hour, 6% of the time, and catches a third of the players there.

The limit, and the pace (`LONGEST=60,90 node scripts/bone-curse.mjs ...`). A shorter round leaves those caught first less time to win their price back; a faster skeleton makes up for part of it:

| Speed, limit | Outbreaks | Caught | Lasts | Of the first three, profit | Seconds a player spends on it |
| --- | --- | --- | --- | --- | --- |
| 5.5 m/s, 40 to 60 s | 16 | 6 | 48 s | 20%, +4 coins | 7 |
| 5.5 m/s, 60 to 90 s | 32 | 10 | 75 s | 35%, +20 coins | 13 |
| 5.5 m/s, 90 to 120 s | 16 | 16 | 101 s | 47%, +64 coins | 25 |
| **6 m/s, 60 to 90 s (now)** | 32 | 12 | 71 s | 50%, +54 coins | 14 |
| 6 m/s, 80 to 110 s | 15 | 21 | 98 s | 56%, +90 coins | 27 |
| 6.5 m/s, 60 to 90 s | 16 | 14 | 69 s | 48%, +38 coins | 15 |

How hard it is to defend: one bot against skeletons that start 14 to 18 m away; how often it is caught within 40 s (25 fights each):

| In hand | 1 skeleton | 2 | 3 |
| --- | --- | --- | --- |
| Slingshot | 96% | 96% | 100% |
| Sword | 16% | 68% | 100% |
| Sword and shield | 12% | 68% | 100% |
| Great axe | 12% | 80% | 100% |
| Spear | 88% | 96% | 100% |
| Bow | 48% | 72% | 100% |
| Shield | 0% | 44% | 60% |

(`BONE_DEFENCE=1 npx vitest run test/boneDefence.test.ts --reporter verbose`. Measured 2026-12-30. At 5.5 m/s one skeleton caught a sword 4%, a great axe 0%, a spear 80% and a bow 28% of the time; two or three did about as well as now.)

So one skeleton is mostly no match for someone armed, and three are more than a match. A skeleton comes 1.8 m closer during a sword's wind-up, so a sword has to
start with it about 3 to 5 m away. If all skeletons had the same bone sword (2.3 m, 0.3 s), it would change next to nothing: they touch you before the swing lands.

- Not playtested. Whether people let themselves be caught is the open question: bots hardly do.
- Levers: `BONE_LONGEST` (longer: more are caught, and those caught early profit more, but it takes more time), `BONE_GAP` (its share of the time), `BONE_THAW` (longer: fewer outbreaks die out), `BONE_SPEED` (pace), `BONE_SMASHED` (shorter: harder to defend), `JOIN_WISH` for bots.

## Map tables

- Cost 200, no upkeep; a look costs 0 to 100 coins, 5 at first. That the owner sets the price and gets all of it, and that bots ask little, is decided. The numbers are proposed.
- The price only moves coins between players (no `TOWN_BOOST`: that would make new coins out of friends paying each other). The devil's pay (75) stays below the cost.
- Bots do not pay for a look, so one earns only from other people: it is a service to the town, not an investment. A bot spends 200 on one per town.
- Not measured, and not playtested.

## Watchtowers

- Whom and what a lookout sees (players, and flowers, deer, cattle, bulls and their meat, mushrooms and totems) stays on the map tables of the town for 60 s (`MARK_SECONDS`; proposed). Someone has to stay up there and look: an empty tower marks nobody. Trees block it, so the shares below hold for marks too. Enemies can read a table as well. Not measured, and not playtested.
- Cost 300 (one and a half map tables), no upkeep. It earns nothing: what it gives is time to get ready for a raid, and a view of blooms and deer. The devil's pay (100) stays below the cost. All numbers are proposed.
- Warning time: a pack that walks covers the 150 m of the binoculars (`SPY_RANGE`) in about half a minute; without a tower, bots of the village see a devil at 40 m.
- Against it: a narrow view (`SPY_HALF`, 10° to either side), sneaking (unseen beyond 60 m), the glint, and that a flare marks where the raid was, not where it is.
- Trees get in the way. Measured from 30 random spots in each zone, the share of the ground a lookout can see at 60, 90, 120 and 145 m: Meadows 65, 62, 53, 44%; Midland 70, 58, 49, 43%; Frozen Hell 32, 19, 17, 10%. So in Frozen Hell a raid shows only now and then between the trees. A higher deck (`TOWER_DECK`) helps little: 20 m instead of 11 m makes that 48, 33, 26, 22%.
- Bots do not use it, so it changes nothing in games of only bots. Not playtested.

## Challenge totems

- Cost 300 (proposed), as much as a watchtower or a revival totem; no upkeep, and challenging is free for everyone. The devil's pay (100) stays below the cost.
- What it brings in, from the table about challenges above: 25 to 90 coins a minute more for each of 3 to 6 bots at keep-up, so a group has it back within a few minutes of play. It is a present to everyone around, not an income for its builder.
- Bots do not build them, so games of only bots have no challenges. Not playtested.

## Monuments

- Cost: `MONUMENT_COST` · h² = 500 · h² for h meters (3 to 12): 4500 to 72000 coins. At the benchmark of about 400
  coins in three minutes, that is 34 minutes to 9 hours of income (coins are kept between games). Decided: monuments are very expensive. The numbers are proposed.
- Hits: `MONUMENT_HITS` · h = 10 · h: 30 to 120. Coins lost per hit go up with the size: 50 · h.
- It earns nothing but donations, which only move coins between players. The devil's pay (200) stays far below the cost.
- Not playtested.

## Decorations

- Cost: 5 (a painted stone) to 60 coins (a fountain); no upkeep, no refund, no pay. A composition of an artist costs
  about 100 to 350 coins, so 40 pieces are some 500 coins: about four minutes of income at the benchmark.
- At most 40 of one player and 600 in all stand (`DECOR_MAX`, `DECOR_TOTAL`).
- Solid ones leave 2 · `PLAYER_RADIUS` + 0.1 m between them and everything else solid, so there is always a way through.
- Half of the generated hermits are artists: 5 of 40 bots. They play like hermits, so the mix of activities stays.
- All numbers are proposed. Not playtested.

## Town walls

All numbers are proposed (2026-12-29). Not playtested.

- **Cost.** A ring stands `WALL_RING` = 22 m from the square: about 34 pieces. Wall 40, gate 150 coins, so with two gates 32 · 40 + 2 · 150 ≈ 1,600: at the benchmark of about 130 coins a
  minute that is 12 minutes for one player and 3 for four together. The amounts do not depend on how many players there are.
- **Upkeep.** 1 coin a piece every 270 s: 34 / 4.5 ≈ 8 coins a minute for a ring, as much as one shop.
- **Breaking.** `WALL_HP` = 56 and `GATE_HP` = 28; how much a strike does depends on the weapon. Seconds for one attacker, measured in the game:

  | | Sword (also with a shield) | Great axe | Spear | Bow | Longbow | Crossbow | Slingshot, shield alone |
  | --- | --- | --- | --- | --- | --- | --- | --- |
  | Gate | 21 | 39 | 31 | 51 | 68 | 110 | never |
  | Wall | 41 | 80 | 63 | 103 | 137 | more than 200 | never |

  Several attackers share that: four swords are through a gate in about 5 s. It pays nothing.

**Before and after.** Full games with bots, 15 minutes measured, 40 players, with a ring around *every* town that has room for one (`WALLS=open`; bots do not build them there themselves):

| | Meadows, none | Meadows, walls | Midland, none | Midland, walls |
| --- | --- | --- | --- | --- |
| Games | 8 | 8 | 16 | 16 |
| Villages | 2.9 | 2.8 | 2.3 | 2.4 |
| Shops | 9.7 | 8.9 | 7.6 | 7.6 |
| Coins a minute from games, each | 90 | 81 | 72 | 62 |
| Some towns joined by road, of the time | 90% | 76% | 69% | 47% |
| Crates sold a minute | 2.0 | 2.1 | 1.3 | 1.4 |
| Living in bought boots | 76% | 75% | 58% | 53% |
| Profit of a cobbler, market, smithy, bowyer | 1315, 1291, 608, 577 | 615, 694, 643, 240 | 236, 350, 227, 190 | 344, 216, 331, 175 |
| Shops burnt a minute | 0.28 | 0.43 | 0.09 | 0.16 |

- Every kind of shop still pays its builder back. In the Meadows shops last shorter, as more of them burn: who is behind a wall gets to a storm later. (Bots count 15 s more for that.)
- **Frozen Hell** (8 games each; without walls, open gates, closed gates): 1.0, 1.2 and 1.3 villages, 3.5, 3.9 and 4.3 shops, and 46, 43 and 47 coins a minute. Shops last longer behind walls
  (a cobbler 5.4, 9.0 and 8.2 minutes) and fewer buildings are lost to devils (1.36, 1.11 and 1.18 a minute). Games differ a lot there, so this is a hint, no proof.
- **Bots build no walls for now** (decided, 2026-12-30; `MasonLead.on`). In Frozen Hell a town with a wall but no roads was all there was. Walls also cost more than it seemed: on the game of that day 0.30 shops a minute
  fell apart unpaid with them, and 0.01 without (20 games each). Bots still mind the gates in walls that players build. Measure with `WALLS=bots`. What follows is from before.
- **Bots that build** (only in Frozen Hell; `sim/mason.ts`; 16 games against 16 without): 1.2 and 1.1 villages, 3.9 and 3.7 shops, 45 and 46 coins a minute, and every kind of shop pays its builder
  back both ways. 0.3 of 1.5 town squares are walled in at a time: most towns there have too few shops, or do not last the 5 minutes that bots leave to players (`PLAYERS_FIRST`). Bots start from
  `WALL_SHOPS` = 3 shops and keep 250 coins each. With 100, six times as many shops fell apart unpaid as without walls (0.20 a minute against 0.03); now it is 0.09.
- **Closing the gates in time** works 29% of the time that devils are near: only a gate's builder and the owner of the square can, and they are seldom close by. Someone of the town is, about twice in three times.
- **Closed gates** cost a town its customers, which is up to its owner: in the Meadows (6 games) shops earned about half, and 43% wore bought boots.
- A gate may stand by a tree since these games. That makes more rings and roads possible, and was not measured apart.
- **Computing** (one game at a time): with walls around every town 12 to 14% more in Frozen Hell and 23 to 24% more in the Meadows (0.7 to 0.85 s for a minute of play), and in the mixed world with
  160 players 3 to 12% more. The longest step took 30 ms. Without walls the simulation is as fast as it was, and games are the same to the last bit.

## Big and small towns

Decided (2026-12-31): there are bigger and smaller towns, and a bigger one profits only with smaller ones around it. The numbers are proposed. Not playtested by people.

- **Supply and demand.** Every town at the end of a road wants a crate every `CRATE_EVERY` = 60 s, and `HOVELS_PER_CRATE` = 4 hovels make that many. So a town has work for 4 hovels for each town it trades with, and five neighbors
  give work to all `HOVELS_COUNT` = 20.
- **What a hovel with work earns.** `CRATE_MAKERS` = 20% of a crate of about 85 coins, so 17 coins a minute for 4 hovels: 4.25 each, if someone carries every crate. The upkeep is 1. In games about a third to half of the crates
  that are wanted get carried, so 1.6 to 1.8.
- **What one without work earns.** The first four save the shops 1% each, whatever the town. The fifth and further: nothing. It loses its upkeep.
- **Why more kinds of shop.** Every `HOVELS_PER_DUE` = 3 hovels with work take a coin off the upkeep of every shop in the town: with 20 it is 2 a minute instead of 8. Shops of bots earn far more than that (46 to 76 a minute),
  so to them it matters little: they build one of each kind in a big town because they are told to (`CITY_HOVELS`). It is for players, with a shop that sells seldom.

Bots, 8 games of 30 min after 7 min of warming up:

| | Meadows: small | Meadows: big | Midland: small | Midland: big |
| --- | --- | --- | --- | --- |
| Towns at a time | 1.3 | 1.4 | 1.9 | 0.9 |
| Hovels | 3.6 | 8.2 | 2.2 | 8.3 |
| Kinds of shop | 2.7 | 3.5 | 3.0 | 3.4 |
| All shops earn a minute | 162 | 199 | 198 | 217 |
| Each | 60 | 57 | 66 | 64 |

(Big: five or more hovels with work.)

- **It takes time.** A town gets its hovels after 10 to 15 minutes. In the first quarter of an hour of a game there is hardly any difference.
- **A city with 3 to 5 villages around it is rare with bots.** With 40 players there are 2.8 villages at a time, so most towns have one or two others to trade with, and 0.1 (Meadows) to 0.4 (Midland) towns at a time have three.
  More villages need more players or cheaper villages, not only a bigger map.
- **Bots still do not choose a central place for a town.** It gets more neighbors by luck.

## Towns around a town in the Meadows

Decided (2026-12-31): one town about in the middle and three to five around it, at least 30 s on foot apart along a road, and founded sooner. A bigger map or more players are fine for that.

- **Distance.** 30 s · 4.2 m/s · 1.25 (`ROAD_SPEED`) = 157.5 m, so town squares keep `PLANNED_TOWN_GAP` = 158 m apart, by now in every zone. A road is never shorter than the straight line, so this holds for every road. It is a
  rule for players too: shops may stand anywhere, but no town square.
- **Room.** Five towns around one at 158 m stand 186 m from each other, so they fit, with some room for water and games, on an island of 500 m. On 400 m the ring is at the shore.
- **Shops.** Six towns of two shops take 12, and 40 players have work for 11. With 60 it is 18 (`playersPer`).
- **Where bots build** (`Keeper.sites`, `PLANNED`): the first town within 45 m of the middle, the others in a ring around it. A lone shop gets its second one first, then the next town starts, and then towns grow. That
  replaces, by now in every zone, that a village may well grow before the next one starts.

| Bots, from the 4th minute on | Island of before | 400 m, 40 players | 500 m, 60 players | **...and less picking of flowers (now)** |
| --- | --- | --- | --- | --- |
| Games of 20 min | 12 | 10 | 10 | 20 |
| One in the middle and 3 to 5 around it | – | 17% | 78% | **79%** |
| Towns at a time (a square and two shops) | – | 2.8 | 4.8 | **4.5** |
| Second, third, fourth town square after (min, median) | 6.2, 12.9, – | 3.8, 6.5, 13.4 | 2.1, 3.7, 5.3 | **2.3, 3.6, 6.5** |

Single batches differ: on the same ten seeds, two batches gave 93% and 64% (that one with a second golf course). The third column had 1.5 times as many trees by mistake.

The shops still pay (S2; `npm run tune:villages`, 11 games of 20 min): a cobbler makes +1592 over its life, a market +737, a smithy +920 and a bowyer +957, with 17.5 shops. There are three villages or more all the time (V1), every town
of 5 minutes has a road, and some towns are joined 97% of the time (V4). The square of the Meadows in the mixed world is the same as the Meadows on their own.

## A bigger Frozen Hell and Midland

Decided (2026-12-31): every zone is 500 m with 60 players, also in the mixed world. Games and most totems grew with the crowd (about 1.5 times as many). Bots, games of 15 min after 7 min of warming up;
a town here is two shops or more close together:

| Frozen Hell | 400 m, 40 players, 5 devil totems (before) | 500 m, 60 players, 8 devil totems | + towns planned as in the Meadows | **+ 5 devil totems (now)** |
| --- | --- | --- | --- | --- |
| Games | 20 | 12 | 12 | 20 |
| Towns at a time | 2.1 | 3.0 | 3.3 | **4.0** |
| Three or more | 28% | 66% | 74% | **90%** |
| One in the middle (within 90 m) and 3 to 5 around it | 4% | 19% | 44% | **68%** |
| Shops of the biggest town, and of the next | 3.2, 2.0 | 3.5, 2.6 | 3.3, 2.5 | **3.4, 2.8** |
| Raids on towns in 10 min | 1.6 | 2.8 | 2.3 | **3.1** |
| Devils that set out, and that arrive | 2.0, 1.5 | 1.9, 1.4 | 2.0, 1.5 | **2.0, 1.7** |
| Hovels and shops lost a raid | 0.4, 0.6 | 0.7, 0.4 | 0.4, 0.4 | **0.4, 0.5** |
| Raids that take nothing | 60% | 67% | 67% | **64%** |

- **More towns, not a bigger one.** The town in the middle has hardly more shops than the others. It has the most people, though: 23 belong to it, against 17, 13 and 9 for the next.
- **Raids stay small.** Twice as many reach a town, but two devils do little, and in only four of ten packs of two or more do all belong to the same town. For raids that matter: bigger packs (`PACK_WAIT`, `PACK_ENOUGH`, `PACK_JOIN`), not more totems.
- **Midland**: one storm was not enough for the bigger map (a lone shop lasted 99 min instead of 77), so it has a light one too: 75 min. Its towns were not planned at first, as its shops earn less that way; since 2027-01-01 they are, see below.
- **The mixed world** was three squares with 180 players (2026-12-31; now nine squares, see *Nine zones*). With four squares it took 7.6 ms a step on the main thread with 240 players, against 4.6 with 160; three were not measured. At 60 steps a second there are 16.7 ms, drawing included.

## Planned towns in Midland

Decided (2027-01-01): bots plan their towns in the same way in every zone, so in Midland too: one in the middle, others around it, squares at least 158 m apart. Before, they built near games and next to other shops, and squares stood 50 m apart
or more. Bots, 12 games of 15 min on the same seeds (`npm run tune:villages` after 7 min of warming up, `node scripts/density.mjs average` after 4):

| Midland | Before | **Planned (now)** |
| --- | --- | --- |
| Towns at a time (a square and two shops) | 2.9 | **3.8** |
| One in the middle (within 90 m) and 3 to 5 around it | 14% | **58%** (15 to 94% a game) |
| Fourth town after (min, median) | 12.6 | **8.0** |
| To the nearest town by road, on foot | 33 s, at least 21 | **38 s, at least 31** |
| Some towns joined by road, and all | 96%, 57% | **87%, 31%** |
| The best selling village sells | 41% | **31%** |
| Shops | 14.1 | **14.2** |
| A shop lasts | 30 to 34 min | **15 to 17 min** |
| Shops in towns that devils bring down in 10 min | 1.8 | **4.7** |
| Profit of a shop over its life: cobbler, market, smithy, bowyer | 1207, 1235, 1312, 1060 | **322, 334, 487, 259** |
| Profit of a hovel | 64 | **21** |
| Crates sold a minute | 1.4 | **1.0** |
| Income of each player a minute | 64 | **66** |

- **It costs the shops about three quarters of their profit**, because devils bring them down sooner, not because they sell less: a shop earns 51 to 59 coins a minute, against 51 to 64. All kinds still pay (S2), and V2, V4 and V5 hold.
  Why devils reach more of them was not looked into.
- **Fewer towns are all joined**, as roads are longer. So there is less trade, although there are more towns.

## Nine zones

Decided (2027-01-01): a zone for every combination of cooperative, mixed and competitive with safe, mixed and dangerous, and a full world of all nine (see the designer guide).
What players do in them: bots, 60 a zone, 2 games of 5 min after 4 min of warming up. That is enough to see what a zone is like, not to balance it.

| | Dangerous : risky : safe | Coins earned a minute of play | Lost to others | Ghosts |
| --- | --- | --- | --- | --- |
| Meadows | 0 : 0 : 100 | 148 | 0 | 0% |
| Goldwood | 0 : 0 : 100 | 143 | 0 | 0% |
| Snowfields | 0 : 0 : 100 | 96 | 0 | 0% |
| Blooming Desert | 0 : 0 : 100 | 202 | 0 | 1% |
| Fire Jungle | 0 : 0 : 100 | 273 | 0 | 5% |
| Frost Canyons | 32 : 33 : 35 | | 84 dangerous, 62 risky, 12 safe | 5% |
| Ashlands | 41 : 17 : 42 | | 94 dangerous, 83 risky, 14 safe | 5% |

(The first column is about the games themselves. In the Blooming Desert and the Fire Jungle the danger is the lightning around them.)

- **Changed in the three older zones.** The Meadows are quite safe now: no storms, pickpockets, coin magnet, golf or mushrooms, and more keep-up and herding instead (measured before bull chases came). Frozen Hell has no keep-up or herding, and a second golf course.
  So S1 (which counted on lightning to clear shops), S2, G7 and the village truths of these two have to be measured again. Midland's games did not change.
- **The lightning in the Fire Jungle** (five storms) kills 5 players a minute, and makes as many ghosts as the fighting in Ashlands.
- **Frost Canyons** were too rough for a zone in the middle: duels took 14% of the time. Bots now like duels as much as in Midland (`duelWish` 0.35, was 0.7). Not measured again.
- **Snowfields pay least**: golf earns bots 43 a minute, against 137 for flowers.
- **Mushrooms**: at most 8 in a zone. One lasts 120 s and they come up 15 s apart.
- **Players in the full world.** One browser plays all the bots, at 60 steps a second: 16.7 ms a step, drawing included. On the main thread, bots only:

  | | Row of three, 180 players (before) | Nine, 540 players | Nine, 180 players | Nine, 135 players |
  | --- | --- | --- | --- | --- |
  | ms a step | 5.4 | about 60 (at 30 steps a second) | 10.8 | 9.2 |

  So each square has 20 players instead of 60. More land costs time too: a walk takes bots past more totems (looked up by place since), and there are more games to choose from.
- **Loading** the full world takes about 1.5 times as long as the row of three did (headless browser, without a graphics card).

## Hovels

*From before 2026-12-31, when a hovel cost 1 coin every 4 minutes and saved the shops 0.5%, up to twenty. See* Big and small towns *for how it is now.*

All numbers are proposed (2026-12-30). Not playtested. Decided: they stand close around the square of a town, with room to walk, like the houses of a regular village, and a town has many.

- **What one earns.** The shops of a town keep `HOVEL_SAVES` = 0.5% of the usual price more of each sale, so a hovel earns them 0.005 · R together, with R what they sell a minute at the usual price. It pays for itself
  after C / (0.005 · R − u) minutes, with C = 30 and u = 1/4. A town sells some 500 to 800 coins a minute, so that is 8 to 16 minutes. All that count: 600 coins and 5 a minute, for 10% of what the shops sell.
- **For whom.** For the owners together. Someone with one shop out of three gets a third of it: too little where devils come. It is something to build together, or for who owns several shops.
- **How many.** `HOVELS_COUNT` = 20, whatever the number of players. They stand 7 to 19 m from the square, 4.5 m from middle to middle (2.2 m to walk through) and 2 m from trees and rocks. Outside the ring of shops there is room
  for 23 to 27 in most places, and for 19 or more in nine out of ten (36 places in each zone).
- **Walls.** All of them are within the usual ring (`WALL_RING` = 22 m), so walls protect them as they do the shops. In no game did a hovel stand in the way of a piece of the ring.
- **Roads.** A road arrives at one of the four sides of a square, so four streets stay free: `HOVEL_STREET` = 3.2 m from the middle of one to the middle of a hovel. That leaves room for 19 to 20 hovels on average. Bots
  also turn the square and place the shops so that those stand beside the streets. Without this, a full town let a new road in from 4 of 24 directions; now from 8.
  Towns of two shops or more after 20 minutes (bots, 6 games a zone; differences of 0.3 may be chance):

  | Roads to the square | No hovels | Hovels, no streets | **Hovels and streets (now)** |
  | --- | --- | --- | --- |
  | Meadows | 2.3 | 1.8 | 2.0 |
  | Midland | 2.0 | 1.8 | 2.1 |
  | Frozen Hell (7 towns) | 1.0 | 1.0 | 0.9 |

**Do they pay?** Games of 20 minutes with bots (10; 20 in Frozen Hell):

| | Standing | One lasts | Earns the town a minute | Paid back in | Profit for the town |
| --- | --- | --- | --- | --- | --- |
| Meadows | 45 | hardly any is lost | 2.4 | 14 min | grows as long as it stands |
| Midland | 15 | 11.4 min | 2.9 | 11 min | +1: it about breaks even |
| Frozen Hell | 9.7 | 18.0 min | 3.7 | 9 min | +32 |

**What a raid takes** (Frozen Hell, 20 games of 20 minutes, the same seeds 1 to 20):

| | No hovels, a shop takes 3 hits | No hovels, a shop in a town takes 8 | **20 close hovels, and 8 hits (now)** |
| --- | --- | --- | --- |
| Raids | 73 | 62 | 75 |
| Shops lost a raid | 0.93 | 0.55 | 0.17 |
| Hovels lost a raid | | | 1.03 |
| The town still has a shop | 81% | 90% | 96% |
| ...and two or more | 58% | 82% | 95% |
| Towns with hovels only: hovels and shops lost | | | 1.75 and 0.07 (44 raids) |
| Shops in towns that devils bring down in 10 minutes | 2.0 | 1.1 | 0.5 |

- **A strong raid**: four armed devils against a town with 15 hovels and 12 neighbours (the playtest, 6 times) took 3 to 15 hovels, 0 to 2 shops (once 7) and no square. With nobody home all 15 hovels, and then 4 to 6 shops.
- **Two out of three raids take nothing**, with hovels or without: the devils are killed on arrival, or have nothing but a slingshot. They do not get stuck between the houses.
- **Midland**, where single devils come, in 10 minutes: 12 hovels and 3.0 shops in towns, against 5.2 shops without hovels and with 3 hits.
- **Four out of ten raids find a town without hovels**: too young (bots leave the place open for `HOVEL_WAIT` = 3 min), with one shop, or not built up again yet.
- Roads, trade and what players earn from games are as before, within the noise, although houses now stand in the way of roads.
- Bots that choose what to wreck count each hit as `HIT_COST` = 3 m of walking. That is why 8 hits also send them to the hovels first.
- **Tried first** (2026-12-29): 5 hovels 25 to 34 m from the square, outside the walls, for 100 coins and 2% each. Without the 8 hits: 0.66 shops and 0.30 hovels a raid; with them 0.44 and 0.53. Dropped, as houses far from their
  town made little sense (decided). Judge raids over 20 games or more: the first 10 said that the 8 hits were not needed, and the next 30 that they were.
- `tune:cobblers` was not run again; hovels make a cobbler earn more, so S1 gets no better.

## Trade

*From before 2026-12-31, when a town put out a crate a minute for any other town. See* Big and small towns *for how it is now.*

A crate pays `COINS_PER_CRATE` = 60 for every 100 m between the two town squares, times what risky games pay where it is sold. Walking 100 m
takes 24 s, worth 52 coins at 130 a minute, and the walk to the crate comes on top: so carrying pays about as well as playing, and better if you were
going that way. A town makes a crate a minute, so all crates together are worth about 60 · towns coins a minute: what one or two players earn.

Measured with bots (`npm run tune:villages` with `MEASURE=600`, 2026-12-27; games of 10 min after 7 min of warming up):

| | Start | Average zone | Frozen Hell |
| --- | --- | --- | --- |
| Games | 6 | 8 | 6 |
| Crates sold a minute | 1.8 | 1.1 | 0.4 |
| Coins for each | 69 | 76 | 165 |
| Lost on the way, a minute | 0.1 | 0.8 | 0.2 |
| Sold by someone who took it later | 0% | 39% | 23% |
| Of the time with a crate, on a road | 30% | 21% | 26% |

- Only the average zone was measured with the numbers as they are now. The other two were measured with keener bandits (70% and 50% instead of 45% and 30%), who
  do nothing at the start.
- Against the same seeds with `CRATES=off`, the differences in villages, in the profit of shops and in income (72 and 74 coins a minute each at the start, 67 and 68 in the average
  zone, 81 and 84 in Frozen Hell) are within the noise.
- All of this is from before golf was merged. With golf (3 games of 10 min each): 1.7 crates sold a minute at the start and 1.5 in the average zone, 30% of those by someone who took it
  later. In those few games a smithy at the start (−30) and a bowyer in the average zone (−81) did not pay their builders back: to be measured again, with and without crates.
- With the walk to the crate, carrying earns bots 101 coins a minute at the start, 91 in the average zone and 164 in Frozen Hell.
- **Roads** still do not pay their builders back from this. Bots do not build them for the trade either. That is what carts are for, later: they need a complete road.
- **The mix of activities** stays (`activity-share.mjs`, 6 games of 10 min): 0 : 6 : 94 at the start, 25 : 26 : 49 in the average zone (21 : 23 : 55 without crates) and
  50 : 19 : 31 in Frozen Hell. Carrying counts as risky where bots fight and as safe at the start; it takes 1 to 3% of the time.
- **The mixed world** was not measured. A crate can go up to some 660 m there, for about 400 coins, or 800 in Frozen Hell. Bots go no further than 260 m.

## Bull chases

Proposed numbers (`game/src/sim/bull.ts`). It is meant to be the best paying cooperative game, and the one that asks the most: a pair needs a
bike (60) and a bow (25), has to find the bull within the two and a half minutes that it takes to cross the land, keep up with it, and then
stand still for 10 s to cut the meat.

One pair that gets a small bull earns 600 for 85 spent, in about three minutes: some 85 coins a minute each, and more
when the bike and the bow last for the next one too. A deer pays 60 to each of three or more people, a whole herd of cattle
at best about 200 to each of 14.

**How many pairs it takes** comes from the arrows, which fall out again after 17 shots' worth of time (31 s for a bow). So one archer never has
more than 17 in it, and a bull falls at 8, 20 or 60 at once. Bots on bikes next to where it comes past, without anything else to do
(one chase in each of 6 to 10 worlds, 2027-01-01):

| | 1 pair | 2 pairs | 3 pairs | 4 pairs | 5 pairs |
| --- | --- | --- | --- | --- | --- |
| Small (8 arrows) | 8 of 10 | | | | |
| Big (20) | 0 of 10 | 8 of 10 | | | |
| Giant (60) | | | 0 of 10 | 3 of 10 | 7 of 10 |

In full games (60 bots, 5 games of 15 minutes) the bots brought down 7 of 9 small and big bulls and neither of 2 giants: of the five pairs that set out, two to four were on a bike in time. So a giant is
where people make the difference. About 7% of the bots are busy with bulls at any time, looking for them included.

It does no harm to anyone for now: a bull that charges at the bikes is an idea for later.

## Wagons

Decided (2026-12-31): a player drives one, and all it does is bring several crates at once. The numbers are proposed. Not playtested by people. Measured with bots, which drive them since 2026-12-31.

- **Speed.** `WAGON_TOP` = `WALK_SPEED`, so a wagon brings a crate no sooner than someone on foot, and anyone who sprints catches it.
- **What it can earn.** A crate from one town to the next in the Meadows (158 m or more) pays 95 coins or more, on foot or by wagon. At most `CRATES_WAIT` = 2 wait for the same town, so on one road a wagon brings
  2 instead of 1 each way, as long as the hovels keep up. More than that takes a town with several neighbors, and a round along them.
- **Price.** `WAGON_PRICE` = 120, so it pays for itself with the second crate it brings on top of what you would carry anyway. It lasts 10 minutes, like a bike.
- **No new coins.** Towns make and want as many crates as before (`CRATE_EVERY`). In games a third to half of what is wanted is carried now; wagons can only raise that part, and what the owners of the hovels earn with it.
- **Room.** `WAGON_CRATES` = 6 is enough for three neighbors, of the 10 that fit on a square (`CRATE_STACK`).

Bots, with wagons and with `WAGONS=off` on the same seeds (`npm run tune:villages` with `MEASURE=1200`, 7 games of 20 min a zone after 7 min of warming up):

| | Meadows: without | Meadows: with | Midland: without | Midland: with |
| --- | --- | --- | --- | --- |
| Wagons bought a game | – | 5.0 | – | 0.1 |
| Bots driving one at a time | – | 1.3 | – | 0.02 |
| Crates sold a minute | 2.1 | **4.7** | 0.67 | 0.67 |
| Of those by wagon | – | 2.7 | – | 0.04 |
| A hovel earns with goods a minute | 1.0 | 2.4 | 1.7 | 1.8 |
| Income of each player a minute | 75 | 80 | 65 | 65 |

- **In the Meadows a wagon pays very well, perhaps too well.** It brings 11 crates for 1429 coins, and costs 120. That is 244 coins a minute of driving and walking to it, against 149 with a crate on the head
  (not counting the walk to it) and 75 to 80 for everyone on average. The price hardly matters at that: at 300 it would still bring in more than four times its price. What limits it is how many crates the hovels make.
- **More of what the hovels can make gets sold there**: more than twice as many crates as without wagons on the same seeds.
- **In Frozen Hell** (3 games of 10 min) no crates were sold and no wagons bought, with or without.
- **In Midland there is hardly any use for one**: 2.5 towns, and 2.7 crates waiting on all squares together. Only one was bought in 7 games, so what bandits do to a wagon there is not measured, only tested (`wagon.test.ts`).
- **The shops** still pay in both (S2). In the Meadows the profit of a cobbler over its life went from 1796 to 1380 and of a market from 1455 to 720, mostly because they stood shorter; so few are lost there that this may be chance.
  V1, V2, V4 and V5 hold with and without.

## Roads and teleporters

Estimates only: nothing here was tuned with a simulation yet.

**When a road pays off for its builder.** L meters of road cost L · `ROAD_METER_COST` + a waypoint (30) per piece. Walking them
saves t = (L / `WALK_SPEED`) · (1 − 1 / `ROAD_SPEED`) = L · 0.048 s. At about 130 coins a minute (see Income) that is worth 0.10 coins
per meter. With pieces of 40 m a road costs 1.75 coins per meter, so it pays its builder back after about **17 walks**; for everyone
together sooner.

**Upkeep.** Storms no longer burn waypoints (decided); they need upkeep instead (decided), at `UPKEEP_EVERY` = 1 coin every 20 s after the first
5 minutes (`UPKEEP_FREE`). The numbers are proposed. That is 3 coins a minute, or 30 in 10 minutes: what a waypoint costs, in about the time
it used to stand before it burned. It is 2% of the income of an average player (130 a minute), and pays off when a piece of 40 m is walked about every 80 s,
by anyone (a walk saves some 4 coins).

- The coins paid ahead are safe from devils and thieves, also for a rich player who wants to hide them. Only someone else can bring the waypoint down to
  get them out, or whoever paid by leaving the game.

**When a pair of teleporters pays off.** It costs 3000. A trip saves at most the walk across half the map, 160 m or 38 s: about 80 coins.
So it takes about **37 trips**: something for a rich player, or for a group.

**No farming.** What a devil gets stays under the price: 15 < 30 for a waypoint, 200 < 1500 for a teleporter.

## Revival totems and ghosts

- **How many totems.** count = max(1, round(0.44² · A / d²)), where d is the zone's `reviveDistance`. A ghost
  at a random spot is then about d from the nearest totem. That gives 17 at the start (d = 28), 12 in the
  average zone (d = 40) and 6 in the warzone (d = 58).
- **Charges.** A totem that moves on gets ⌈K · ghosts / totems⌉ charges, with K = 12. Here ghosts is the
  number of ghosts averaged over 45 s. By Little's law, ghosts / totems is about how many ghosts reach a totem
  during one ghost's walk. K is large because the ghosts of one fight all head for the same totem.
- The test is `npm run tune:revive`, which prints the totems walked to per revival.

## Storms

- Two kinds (`STORMS` in `sim/storm.ts`; the kites they take and where they are: decided, the rest proposed). The start zone has two light ones and a big one,
  the average zone and the warzone a big one each.

| | Kites to pull it | Radius | Speed | A bolt every | Over a building for |
| --- | --- | --- | --- | --- | --- |
| Light | 1 | 10 m | 3 m/s | 4.2 s | 7 s |
| Big | 4 | 25 m | 1 m/s | 2.6 s | 50 s |
| Before that, the only kind | 2 | 20 m | 1.6 m/s | 2.6 s | 25 s |

- Both are slower than W, so you can always walk out from under them. Legs of 50–130 m.
- A bolt is marked 1.2 s before it lands, and the next one comes 0.6–2.2 s later at a big storm, 2–4 s at a light one. When someone is under the cloud 32% of the bolts are aimed
  at one of them, the others land anywhere under it. Aimed at someone, bolts come as often as when there was one every 6 s and 70% were aimed.
- **Only shops burn** (decided, 2026-12-25): lightning does no harm to waypoints, teleporters, town squares and monuments. Waypoints have upkeep instead (see *Roads and teleporters*). Before, a bolt
  burned a waypoint, and took one hit from a town square or a monument.
- **Bolts are never aimed at a building** (decided). A shop of radius 1.3 m burns when a bolt lands within 8 m of its wall: (8 + 1.3)² / 25² = 14% of the
  bolts of a big storm over it, and most of those of a light one, each shop for itself. With the one kind of before, 8 m kept lightning as effective as when it aimed: a cobbler on its own lasts 10.1 min (9.8 before; 13.1 with 7 m,
  10.9 with 9 m, but then shops in villages last only 7 to 10 min).
- A bolt kills within 4.5 m. From the middle you get away by moving 4.5 m in 1.2 s (3.75 m/s, more after a reaction). The ground
  under the cloud is wet, and only sprint boots grip there: others do not make it in time.
- **Kites.** Each pulls with 1 towards its flier. A light storm follows a sum of 0.5: one kite, and one straight across from it holds it back. A big one follows
  3.2: four kites up to 74° apart, five against one, but not three. Pulling pays nothing (decided): the reward is the shops that are saved, 400 coins each.
- Bots come for a storm that threatens the village their shops are in, and to help others with a chance of 0.9 × their teamwork: at a big storm from 120 m. All of them pull it away
  from the village nearest to the storm (decided, 2026-12-27), and around the others.
  Before, owners looked only at their own village and helpers followed whoever flew first, so they often pulled storms over other villages. Bots, 16 games of 20 min at the start and 8 of 15 min in the average zone:

  | | Start: before, now | Average: before, now |
  | --- | --- | --- |
  | Shops a big storm comes over every 10 min, pulled | 2.5, 0.0 | 0.9, 0.0 |
  | ...and on the wind | 0.4, 1.3 | 1.4, 1.3 |
  | Shops big storms burn a minute | 0.33, 0.10 | 0.28, 0.13 |
  | A big storm is pulled | 46%, 12% of the time | 10%, 3% |
  | A cobbler lasts (min), profit | 10.7 +300, 17.8 +632 | 7.5 +44, 8.6 +96 |
  | A market | 12.8 +692, 18.7 +1162 | 8.4 +526, 11.3 +692 |
  | A smithy | 11.2 +300, 21.4 +747 | 7.3 +188, 9.3 +232 |
  | A bowyer | 12.2 +171, 24.5 +531 | 7.4 +56, 10.5 +186 |
  | Three villages or more | 38%, 66% | 40%, 55% |


Measured with `npm run tune:villages` (2026-12-24, 12 games of 20 minutes in each zone, 40 bots; before: the same games with the one kind, two in the start zone, one in the
average zone, none in the warzone). **The warzone still had two devil totems then, not five**, so there only the difference says something:

| | Start: before, now | Average: before, now | Warzone: before, now |
| --- | --- | --- | --- |
| Two villages or more | 82%, 79% | 79%, 80% | 58%, 55% |
| Three or more | 39%, 34% | 37%, 38% | 12%, 7% |
| A cobbler lasts (min), profit | 14.3 +608, 10.8 +425 | 7.6 +147, 9.7 +289 | 6.5 +253, 5.0 +153 |
| A market | 22.8 +2925, 18.9 +2148 | 8.0 +876, 9.3 +815 | 8.1 +964, 5.8 +498 |
| A smithy | 14.3 +507, 12.1 +455 | 8.8 +308, 8.7 +305 | 5.4 +180, 5.0 +120 |
| A bowyer | 14.4 +161, 11.3 +128 | 6.8 −16, 7.8 +14 | 5.3 +14, 5.2 −7 |
| Killed by lightning a minute | 1.9, 2.5 | 0.8, 1.3 | 0, 0.95 |
| Shops burned a minute, light and big | 0.36 and 0.25 | 0.25 | 0.18 |
| A big storm is pulled (by) | 35% of the time (6.3) | 13% (5.5) | 3% (4.6) |
| ...has too few kites | 22% | 17% | 8% |

- Shops in the start zone last some 20% less long than before. If that is too harsh: one light storm there instead of two.
- A light storm is pulled 8% of the time, by one bot: it is gone again before most owners get there.
- In the warzone bots seldom pull the storm.
- Measured before only shops could burn, and before upkeep: for those, see *Upkeep of shops*.
- Bots react after 0.15–0.6 s.

## Zeppelin

- Price 5000, lasts 1800 s or 20 arrows. At 400 coins in 3 minutes (what an average player earns) it takes 38 minutes to earn, and
  it lasts 30: in that time the same player earns about 4000, and being aboard does not help with most games.
- No nobles aboard: they would collect taxes out of reach of nearly everyone.
- The builder of the vehicle shop gets 17% of it: 850 coins, twice what the shop cost. The buyer and the builder together still lose 4150.
- An archer who never misses needs 20 shots: with a bow well under a minute.

## Bike

- Price 60, falls apart after 600 s.
- Top speed 10 m/s, at least 0.35 of that while turning: 10 · |move| · max(0.35, cos(off)).
- Speeds up at 4 m/s², brakes at 12, coasts down at 3.
