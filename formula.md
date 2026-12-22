# Formulas

How the game's numbers depend on each other. The formulas here are for **first estimates**: they give a value
to start from. A test that plays the game with bots then decides the actual value, because bots and the map do
things a formula leaves out. Each section names the test that settles its numbers, where there is one.

Names in `CODE` are the constants in `game/src/sim/`. Numbers are as of this writing; the code is the truth.

## The crowd and the map

- A public game has **N = 40** players (`PUBLIC_PLAYERS`), humans and bots together. The number of games
  does not grow with the crowd: more players should mean a bigger map, not fuller games.
- The map wraps around: its area is A = (2 · `halfSize`)². Start zone: 260 m × 260 m. Average and warzone:
  320 m × 320 m.
- Shops (for ghosts): 4 + ⌊bots / 30⌋.

## Movement and stamina

Let s be a skill rank (0..8). The budget is 12 points over Sight, Sixth sense and Running.

| What | Formula | Rank 0 → 8 |
| --- | --- | --- |
| Walking speed W | 4.2 m/s | |
| Sprint speed S | 6.2 + 0.4 · running | 6.2 → 9.4 m/s |
| Stamina bar B | 3 + 0.8 · running (seconds of sprint) | 3 → 9.4 s |
| Flower sight | 9 + 2.5 · sight | 9 → 29 m |
| Pigeon sight | 14 + 3 · sight | |
| Totem sight | 28 + 2 · sight | |
| Sixth sense range | 16 + 5 · sixth sense | |
| Sixth sense bar | 8 + sixth sense, refilling at 0.3 + 0.05 · sixth sense per second | |

Other speeds are multipliers of W:
- Sneaking ×0.8, walking backwards ×0.95, swinging or drawing ×0.5, behind a shield ×0.45.
- A ghost moves at ×1.5.
- Uphill: ÷ (1 + 0.9 · rise). Downhill: × min(1.15, 1 − 0.1 · rise).

A jump costs 0.35 s of stamina. It goes v² / 2g ≈ 0.95 m high and lasts 2v / g ≈ 0.69 s.

## Boots

Every pair of boots is bought at a cobbler and lasts `BOOT_LIFE` = 300 s, or until you die. Then you are back
in free plain shoes.

| Boots | Price | Stamina |
| --- | --- | --- |
| Plain shoes | free | 0.4 · B, refilling at 0.5 s/s, only while standing still |
| Runner boots | 105 | B, refilling at 1 s/s, only while standing still |
| Sprint boots | 115 | B, refilling at R while moving too, but slowed to 0.6 · W until full |
| Skates | 125 | No sprint. Speed builds from 0.75 · W to 2 · W in 4 s going straight; turning loses it (0.65 per radian) |
| Quiet boots | 125 | Sneak at full W for 0.5 s/s; refills at 0.3 s/s when not sneaking |

**Sprint boots' refill R.** R is set so that a sprint gets you there sooner, but never further than walking.
Sprinting for t seconds, then refilling for t / R at speed w · W, covers the same ground as walking the whole
time:

S · t + w · W · t / R = W · (t + t / R), so **R = W · (1 − w) / (S − W)**

At Running 4 that is about 0.47 s/s. The test is `boots.test.ts`.

**What one player spends on boots**, wearing them all the time: price / `BOOT_LIFE` = 105 / 5 = 21 coins a
minute.

## Weapons

Every hit kills, unless a raised shield faces it. Prices: sword 10, bow 20, longbow 45, spear 50, shield 50,
crossbow 60, axe 70. On death a weapon drops with chance `WEAPON_SURVIVAL` = 0.5 (it lies there for 60 s);
otherwise it breaks.

Arrows fly in a curve to the aimed distance d, clamped between 6 m and the bow's reach:
- flight time T = (d − 0.65) / speed
- upward speed = (target height − launch height + ½ g T²) / T

## Income

Everything a game pays is **base × zone multiplier** for its type of game (`zonePay`).

| Source | Base | Type |
| --- | --- | --- |
| Flower | 10 | solo safe |
| Pigeon: perched / in flight | 10 / 20 | solo safe |
| Keep-up catch | 10 × min(streak + 1, 3), to both the passer and the catcher | cooperative safe |
| Deer killed | 60, to every player within 22 m and every archer whose shot it dodged in the last 2 s | cooperative safe |
| Heist loot | 10 per piece in your stash at the end (45 pieces a heist) | competitive safe |
| Kill on a devil's quest | 40 | competitive dangerous |
| Angel kills or disarms a devil | 60 | competitive dangerous |
| Revenge kill | 250 | competitive dangerous |
| Survival | 10 every 10 s per living member (300 s), and a bounty of 120 on each member | competitive dangerous |
| Duel | ±150, zero sum | competitive dangerous |
| A devil brings down a shack | 200, everywhere | (not scaled) |

Herding: a deer is cornered when the widest gap between the players within 22 m is under 150°, and breaks out again at 178°. *n* players leave a gap of at
least 360° / *n*, so two (180°) never corner it and three (120°) can.

| Multiplier | Start | Average | Warzone |
| --- | --- | --- | --- |
| Solo safe | 1 | 1.5 | 4 |
| Cooperative safe | 1 | 1.5 | 3.5 |
| Competitive safe | 1 | 1.5 | 3.5 |
| Competitive risky | 1 | 1 | 2 |
| Competitive dangerous | 1 | 1 | 2 |

Rule: the first zone where a type of game appears pays ×1; more danger pays more. A shack's wrecking pay (200)
stays below its cost (400), or friends could build shacks for each other to wreck.

Rough benchmark: an average player earns about 400 coins in three minutes (from the comment on `SHACK_COST`).
That is about 130 a minute; it has not been measured.

## Flower blooms and crowds

A bloom has 16 flowers and grows back one every `FLOWER_REGROW_SECONDS` = 0.45 s, so 1 / 0.45 ≈ 2.2 a second. One
player in a full bloom picks about 0.5 a second, so a bloom supports 2.2 / 0.5 ≈ **4.4 players**. With k players, each
earns about 10 · 60 · min(0.5, 2.2 / k) coins a minute at ×1.

Measured with bots (one bloom, 6 games of 4 minutes, the last 3 counted), coins a minute for each player at ×1:

| Players | 1 | 3 | 5 | 6 | 8 | 10 | 15 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Before (replaced at once) | 303 | 279 | 261 | 251 | 247 | 236 | 196 |
| One every 0.4 s | 304 | 271 | 247 | 206 | 167 | 135 | 91 |
| **One every 0.45 s** | 307 | 276 | 228 | 198 | 154 | 127 | 83 |
| One every 0.6 s | 304 | 273 | 183 | 156 | 116 | 94 | 62 |

Bots avoid a bloom where they see more than five players. In full games of 40 (6 games of 8 minutes per zone), that took
the average bloom from 3.6 to 2.5 players at the start, 7.9 to 3.7 in the average zone and 9.7 to 4.6 in the warzone.

The test is `blooms.test.ts`.

## Theft

A pickpocket takes loot(have, t) = max(0, min(have, 50 · t, max(10 · t, round(0.1 · have · t)))). Here t is
the zone's multiplier for risky games: 1 in the start and average zones, 2 in the warzone. So it is 10% of the
victim's coins, at least 10 and at most 50, and never more than they have.

## Shops (for ghosts)

price = round(25 · 2^tier · 1.2^owned), where owned counts every item you own already, clothes and songs
together.

## Shacks and the cobbler economy

- A shack costs C = `SHACK_COST` = 400.
- Its builder gets f = `SHACK_SHARE` = 10% of what others spend there. Breaking even takes C / f = 4000 coins
  of sales.
- It takes 3 blows or arrows to bring one down. In the start zone, one lightning bolt burns it down.

**How long a shack lasts in the start zone (L).** The storm has radius r = 20 m and sweeps at v = 1.6 m/s. A
shack it passes over is almost always burned: it aims about 5 bolts at whatever is under it, and each kills
within 4.5 m. So L is about the time the cloud takes to sweep the whole map:

L ≈ A / (2 r v) = 260² / (2 · 20 · 1.6) ≈ 1060 s ≈ 18 min

Measured in a full game (`npm run tune:cobblers`): **about 21 min**. Players under the cloud draw some of the
bolts away. Lightning rods (which guard the buildings around them for one storm) are not in that measurement.

**What a cobbler earns.** Everyone wants to wear boots. If a share b of the N players is in bought boots, the
start zone spends

R = b · N · price / `BOOT_LIFE` coins a minute

on boots. Split evenly over n cobblers, one cobbler earns its builder

**profit(n) = f · R · L / n − C**

So the number of cobblers that still pays is n* = f · R · L / C. The aim is **3 < n* < 4**: three cobblers pay,
a fourth does not. Three for 40 players is therefore enough (`PLAYERS_PER_SHACK`). Bots build only while there are fewer than half of that, and only
after `BUILD_WAIT` = 6 min with none built or lost: twice the three minutes it takes to earn a shack, so humans can be first and the third
is left to them. They buy
runner boots as soon as they are in plain shoes, can pay and have a cobbler within 80 m.

Estimate, with b = 0.8 (measured), N = 40, price = 105, `BOOT_LIFE` = 5 min and L = 21 min:

R = 0.8 · 40 · 105 / 5 ≈ 670 a minute, so n* = 0.1 · 670 · 21 / 400 ≈ 3.5

Measured at runner boots for 125 (10 games of 45 minutes each, 134 cobblers burned): each builder earned 26.4
coins a minute with 3 cobblers and 21.2 with 4, with L = 20.9 min. So profit(3) ≈ +151 and profit(4) ≈ +42:
too much. The prices were lowered by about a sixth for that. At runner boots for 105 (10 games each, 136 burned):
22.3 coins a minute with 3 cobblers and 17.7 with 4, L = 20.6 min, so **profit(3) ≈ +60 and profit(4) ≈ −35**.
That puts n* at about 3.5.

The test is `npm run tune:cobblers` (`scripts/tune-cobblers.mjs`, which plays `cobblers.test.ts` games five at a
time, in about 1.5 minutes). It plays the start zone with 40 bots and 3, then 4, cobblers that are rebuilt whenever
lightning burns one. It measures each builder's coins a minute and the shacks' life, and checks that 3 pay and
4 do not.

Levers, if it drifts: the boot prices and `BOOT_LIFE` (R), the storm's speed, size and bolt rate (L), and
`SHACK_SHARE` and `SHACK_COST` (but those two hold for every kind of shack).

## Revival totems and ghosts

- **How many totems.** count = max(1, round(0.44² · A / d²)), where d is the zone's `reviveDistance`. A ghost
  at a random spot is then about d from the nearest totem. That gives 17 at the start (d = 28), 12 in the
  average zone (d = 40) and 6 in the warzone (d = 58).
- **Charges.** A totem that moves on gets ⌈K · ghosts / totems⌉ charges, with K = 12. Here ghosts is the
  number of ghosts averaged over 45 s. By Little's law, ghosts / totems is about how many ghosts reach a totem
  during one ghost's walk. K is large because the ghosts of one fight all head for the same totem.
- The test is `npm run tune:revive`, which prints the totems walked to per revival.

## Storm (start zone)

- Radius 20 m, speed 1.6 m/s (below W, so you can always walk out from under it), legs of 50–130 m.
- A bolt every 3–7 s, so 5 s on average. It is marked 1.2 s before it lands, and lands on a player or shack
  under the cloud 70% of the time.
- It kills within 2.5 m. You get away by moving 2.5 m in 1.2 s (2.1 m/s), which a walk does.
- Bots react after 0.2–0.9 s.

## Bike

- Price 60, falls apart after 600 s.
- Top speed 10 m/s, at least 0.35 of that while turning: 10 · |move| · max(0.35, cos(off)).
- Speeds up at 4 m/s², brakes at 12, coasts down at 3.
