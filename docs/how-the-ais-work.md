# Flowers & Felonies: How the AIs work

Last updated: 2026-12-27. This file is the current version: it changes along with the code. (The "How the AIs work" tab of the game design Claude Doc is an older copy, from before bots had personalities.)

The bots run on hand-written rules, without machine learning. The code is in `game/src/sim/`: `ai.ts` has a brain for each bot (`BotBrain`) and the director that coordinates them (`AIDirector`), `roster.ts` says who the bots are, and some skills have a file of their own: `golfer.ts`, `keepers.ts` (shops and villages), `kiter.ts`, `decorator.ts`, `raids.ts` and `manners.ts`.

## At a glance

The AI players (bots) in the prototype play by exactly the same rules as a human: same speeds, stamina, skills and keys. They only press the buttons a keyboard could press, and they find players, flowers and totems with their own eyes, ears and Sixth sense. Nothing in the world is scripted for them. This page describes their behaviour as of the prototype on main (December 2026), so you can understand a game without playing it.

- **Same body.** Each bot has a skill build (Sight, Sixth sense, Running) from the same 12-point budget as the human. A bot with poor Sight really does miss hidden flowers.
- **Limited knowledge.** A bot knows a flower only once it sees or senses it, and a totem only once it has seen it or found it with the finding spell. It knows where other players are only from sight and sound.
- **What it just knows.** A few things come straight from the game, without looking: where the keep-up fields, golf courses, shops and flocks of pigeons are, where a coin magnet was last known to be, where nobles are (everyone always sees them), how many players are at each game or on their way there, and whether anyone at all is on a devil's quest. Bots in a herding team or a gang also share what they see.
- **Hearing.** Bots hear noise within a range: a sword swing or startled pigeons from 25 m, a shot 20 m, a slingshot 15 m, drawing a bow or trampling 12 m, picking a flower 8 m. A noise tells them where someone was, even someone sneaking.
- **Memory.** A bot remembers where it last saw or heard each player for 25 seconds, then forgets.
- **Thinking rate.** A bot looks around about 5 times a second, spread out so that 100 bots do not all look in the same frame. In every step of the game it checks what comes first (see below), and steers.
- **Imperfect.** Bots misjudge where a ball lands, aim with a small random error, and get one dice roll per incoming attack to raise a shield in time.

One director runs every bot. It brings herding teams, gangs and packs of devils together, and keeps track of which shops there are too few of. Twice a second it counts how many players are at or heading for each place, and a bot that picks a new place is counted at once, so bots choosing at the same moment do not all flock to one spot. A game is full at 8 players for Coin Magnet or golf, 6 for a keep-up field and 5 for a pigeon shoot: a bot not already in it looks for something else. Before that, each player over five at a keep-up field, coin magnet or golf course counts as about 25 m of extra walking.

## Choosing what to do

A bot first checks whether something more pressing comes up, in a fixed order. Only when nothing does, it weighs its options and picks the cheapest one.

It does the first of these that applies:

1. **Lightning or a storm.** It runs from a bolt that is about to land, and walks out from under a storm cloud (see Moving around the world).
2. **A skeleton close by**, in Frozen Hell. It fights, runs, or lets itself be caught (see The bone curse). A bot that is a skeleton itself does nothing but chase people.
3. **A ritual.** It keeps still until the ritual is over, unless it sees someone who is out to kill it.
4. **It is a ghost.** It may shop on the way, or go for revenge, and otherwise heads to a revival totem.
5. **It has the coin magnet, carries a crate, or is halfway a hole of golf.** It goes on with that.
6. **It wants a weapon or boots**, and can pay for them nearby.
7. **It has a quest or a duel.** Nobility, devil, duel, revenge, angel or thief. A bot in a gang hunts nobles here.
8. **A contract or its village.** It guards what it promised to protect, goes to take a contract, hunts whom it is paid to kill, or defends its village.
9. **Someone with a crate to rob, or a crate on the ground**, then a storm to pull away with a kite, and then building, prices or decorating that it had already started on.
10. **A game with others that it is in.** A pigeon shoot under way, then its herding team.
11. **A mushroom it found that is about ripe.**
12. **Otherwise: the cheapest goal** of flower hunt, pigeon shoot, keep-up field, coin magnet, golf, or a devil, angel, thief, nobility or law totem. Between two goals it may first shop, bring a crate to another town, look after its own shops, or decorate.
    - cost = (distance + 5 m) ÷ how much its personality likes it
    - × more or less for the players already there or on the way (see below)
    - × a random whim between 0.55 and 1.8

    It keeps the chosen goal until that is done or gone, for at most 60 s.

Two things cut across this list. A bot without a quest or duel that sees a devil within 22 m may **hide** instead of what it was doing (see Bots without a quest: hiding), unless it is a ghost, guards or defends something, or hunts someone for a contract. And an **angry** lone wolf goes after whoever crowded it (see Talking to humans).

The cost makes a bot go for what earns coins closest by. Its personality makes favourite activities count as closer (see Personality). The random whim keeps them from all flocking to the same place. What others do matters too:

- **Totems.** Every other player heading for a devil, angel or law totem adds 100%, because only one player gets its quest (for the law totem so that they do not all go). Nobles being gathered, or devils who wait for each other in Frozen Hell, work the other way: the more there are, the closer it counts.
- **Pigeon shoots.** For a soloist, every other player there adds 30%. For a team player, up to three others make it count as closer.
- **Golf and Coin Magnet.** Company makes these count as closer too, up to four or five others. A coin magnet with nobody else around costs double: there is no one to rob.

A few adjustments apply on top:

- Flowers count from where it last saw them, or someone picking them. Without such a clue, going to look for them counts as a 75 m walk. Every player over four (itself included) that it sees there adds 50 m, however much it likes flowers, and in a bloom that crowded it looks every 10 s whether something else is better. A bloom has no end, so a bot gets its fill: every second of picking adds 0.7 m (up to 80 m), which wears off while it does something else.
- A flock with 3 or fewer pigeons left costs double.
- An empty keep-up field costs triple, because the game needs company.
- An angel totem is less attractive while nobody is on a devil's quest.
- Devil and angel totems give no weapon, so a bot goes for a devil totem only with a weapon that kills (or, when others wait there to go together, with the coins to buy one on the way), and for an angel totem with any weapon or shield. A law totem does give one to who has none, so a bot goes there with anything but just a shield.
- The bot's current goal gets a discount (0.6 to 0.8 times the cost), so it does not switch on a whim.
- After choosing, an armed bot that knows no totem it would like may cast the finding spell, and chooses again once the spell shows the way.

## Personality

Every bot has a personality on three axes, each a number from 0 to 1:

- **Aggression**, from peaceful to aggressive: how much it likes fighting and taking. It drives devil quests, duels, revenge, gangs, buying weapons (and which), and stunning people with the slingshot in a fight. Peaceful bots hide from devils more.
- **Teamwork**, from soloist to team player: how much it likes playing with others, and for them. It drives keep-up, nobility, gangs, angel quests, pigeon volleys (team players shoot together at a flock, and like company there), and building shacks (a team player builds with fewer coins in hand). Soloists prefer flowers and gather mushrooms more often.
- **Creativity**, from plain to creative: whether it decorates (see Artists: decorating). It changes nothing else.

The corners of the first two axes are the four plain types of bots:

| | Soloist | Team player |
| --- | --- | --- |
| **Aggressive** | **Lone wolf**: devil quests, duels, buys a spear, great axe, crossbow, or sword and shield | **Pack hunter**: angel quests, gangs, revenge, buys a longbow, shield, or sword and shield |
| **Peaceful** | **Hermit**: flowers, mushrooms, sneaking, hides from devils, rarely buys a weapon | **Socialite**: herding deer in a team, keep-up, nobility, builds shacks, mostly stays with the slingshot |

Not every corner has a type. The only creative one is the **Artist**, solitary and peaceful: a hermit in all it does, that decorates as well. In the tables below, an artist is a hermit.

Every bot sits near a corner, at most 0.15 away on each axis, always at the same spot. All its behaviours are blends of the values at the ends, so a bot halfway would act halfway. A type forbids nothing: it makes some activities count as closer than they are. The numbers below divide the distance, so 4.2 means a devil totem 42 m away feels like 10 m to a lone wolf.

| Counts as closer | Lone wolf | Pack hunter | Hermit | Socialite |
| --- | --- | --- | --- | --- |
| Flower hunt | 1.7 | 1.7 | 2.5 | 1.9 |
| Pigeon shoot | 2 | 2 | 1.9 | 1.9 |
| Coin Magnet | 0.084 | 0.073 | 0.084 | 0.063 |
| Golf | 5.1 | 5.1 | 4.7 | 4.7 |
| Keep-up | 1.3 | 2.7 | 1.3 | 2.7 |
| Devil totem | 4.2 | 2.6 | 1.6 | 1.6 |
| Angel totem | 1.3 | 2.8 | 1.3 | 1.9 |
| Thief totem | 1.1 | 0.34 | 0.9 | 0.34 |
| Nobility totem | 1.1 | 2.4 | 1.1 | 2.4 |
| Law totem | 1.2 | 2.8 | 0.46 | 1.2 |

How the types differ is made up. How much all of them like each game was **trained on coins** (2027-01-02, `npm run train:bots`): bots tried out other likings in hundreds of games, and what those who earned more had in common became the new ones. They stand in for people who want coins, so a game they avoid pays too little for the time it takes. See *Trained bots* in `balanceGuide.md`.

| Chance that it... | Lone wolf | Pack hunter | Hermit | Socialite |
| --- | --- | --- | --- | --- |
| hides from a devil it spots | 30% | 30% | 70% | 70% |
| joins nobles being gathered | 45% | 80% | 45% | 80% |
| joins a gang against nobles | 45% | 70% | 10% | 30% |
| takes revenge when killed (never on a devil, nor as a devil on an angel) | 85% | 85% | 40% | 40% |
| buys a weapon when it has only the slingshot (per life) | 90% | 90% | 35% | 35% |
| buys a better weapon (per life) | 60% | 60% | 15% | 15% |
| cares for a mushroom it sees, and comes back when it thinks it is ripe enough | 40% | 15% | 40% | 15% |
| brings a crate of goods to another town, when it picks something new to do and one close by pays | 20% | 20% | 50% | 50% |
| takes up a wagon, when it picks something new to do and there is work for one (see below) | 10% | 10% | 40% | 40% |
| robs someone it sees with a crate (per crate; never in the safe and the cooperative zones, and only with a weapon) | 45% | 30% | 3% | 3% |
| uses its slingshot in a fight (per opponent) | 100% | 100% | 50% | 50% |

With a crate on its head a bot walks to the town that pays best for the time it takes, along a road when that is quicker. It cannot fight then: it hides from a devil like anyone, and puts the crate down for a duel (`game/src/sim/trader.ts`). A crate on the ground was lost by someone: bots that would rob for it take it, but not in the Meadows. To a bandit, the driver of a wagon with crates is someone with a crate, and the crates on a wagon with nobody on it are crates on the ground.

**Wagons** (`game/src/sim/carter.ts`). A bot may buy a wagon at a vehicle shop within 200 m when at least two crates that are worth the way wait on one square, and it keeps 100 coins after paying. There is work for one wagon for every two towns that trade; the wagons that players drive count, and so do bots on their way to one. On the wagon it does nothing else. It goes to the stop that earns most for the way: a square with crates to load, or a town that wants what it has. It loads as much as there is and fits, sells, and loads again there, but takes nothing that the wagon would not last for. It gets off when no stop earns 55 coins a minute (times what risky games pay there), when it cannot get where it wants, for a duel or a quest, and when it hides from a devil or a skeleton comes. For a minute it does something else then. Its wagon stays there, and it may come back for it later. It drives only wagons that it bought itself, and carries no guard.

Bots build until there are enough buildings, but are slow to replace a lost one. A bot builds a shack (a market, cobbler, smithy or bowyer) when all of this holds:

- There are too few. Enough for 40 players is one market, three cobblers, two smithies and two bowyers (the zones have more: up to four of each and two markets). Shacks built by humans count too.
- A shack lost in the last 3 minutes still counts as standing. An average player earns a shack in about that time, so humans slowly take over by filling a gap before a bot does.
- None of that kind built by a player stands within 60 m.
- The bot has 1.7 (soloist) to 1.1 (team player) times the cost in coins.

It builds where it happens to be. Bots build no vehicle shops or teleporters: they do not ride bikes or zeppelins or use teleporters, and the neutral vehicle shop has wagons enough. They walk along a road when that is quicker.

**In all zones bots build villages instead** (`game/src/sim/keepers.ts`); what is above goes only for playtests. A bot without a shop looks at the villages there are and at places for a new town (see below), and picks the shop and place that would earn the most: many players closer to it than to another shop of the kind. It walks there and builds around a square, with the front to the middle. A bot that has a shop only builds more in the same village. Shops of a kind stay 95 m apart; a bot on its way gives up when someone was first close by. Once a village has two shops, whoever has one there and coins to spare (600) founds a town: it puts a town square in the middle, with a name from a list, and lays roads from there. With 600 coins it also puts a map table behind the shops, at 2 coins a look; bots do not look at one themselves. First up to two to games close by. Then **the roads grow into a web**: one waypoint at a time, 34 to 48 m from one that the town already has and at least 32 m from all others, with a road to each neighbor (at most four), without crossing a road or running along one. So roads go around the town and not only out. What is closest to the square comes first, and spots with more neighbors before others, so the web grows as a circle, up to 60 m; further out than 48 m a waypoint needs at least two roads. A meter closer to another town counts for only half, so to that side it reaches up to twice as far. Where it meets the roads of another town, the two are joined. The keepers of the other town do the same from their side. If there is nowhere left to grow and a town within 180 m is still not joined, it lays a line of waypoints there, about 50 m apart, around what is in the way and over bridges. (Within 50 m of another town square it puts down a waypoint instead, and the village has no name.) New villages may also start around a town square that has lost its shops. **In every zone bots plan where towns come** (`townGap` in `zones.ts`). The first is within 45 m of the middle of the map. The others come around it, 158 to 188 m from it, and at least 158 m from every other town and from any shop that may become one, until there are five around it. A shop that stands alone counts as four times as good a place, a new town as three times, and a town with two shops or more as no better than what it earns: so a town first gets its second shop, then the next town starts, and only then do towns grow. Roads are laid to towns up to 237 m away. As long as it has a shop, it keeps up the waypoints it built, the one on its square, and those of others within 70 m that are joined to its square by road: with less than 3 minutes of upkeep left, it walks there and pays 30 coins (10 minutes). The three minutes in which a lost shop's place stays open hold here too.

**Hovels** (`game/src/sim/hovels.ts`). A town with two shops or more gets hovels around its square from bots that belong to it (whoever has a shop there or built the square, and in Frozen Hell everyone who sides with it). They build as many as it has work for: four, or four for each town it trades with if that is more, up to twenty. They leave the places open for 3 minutes, and the place of each hovel that is lost too, so that players can do it first. A bot comes from up to 80 m, keeps 250 coins for itself, and builds in rows around the square, the inner one first, next to a hovel that is there already. The places right around the square it leaves to shops, and the four streets to it to roads. Bots help with that: they turn a town square so that few shops stand in its streets, and put new shops at the corners between them, two at each. A keeper counts the hovels of its town when it sets its prices. A town where five or more hovels work for other towns (so with two towns to trade with) gets one of every kind of shop from bots, also when there are enough of that kind elsewhere, or one close by.

**Raids in Frozen Hell** (`game/src/sim/rules/packs.ts`, and `raids.ts` for bots). Nothing schedules a raid. They come from devil totems, which take a group there: who gets coins together for killing and wrecking goes where the people and the buildings are.

- **They wait for each other.** Whoever presses E at a devil totem sets out at once, with all who stand there. A bot that likes devil quests goes to one it knows, with a weapon that kills, and waits there for up to 20 seconds, or until there are 4. Then it presses, alone if need be.
- **They join.** A bot that sees others wait (from three times as far as a totem without them) rolls once whether to go there: from 15% (hermits) to 95% (pack hunters). Only if none of them is of another village, and with a weapon, or 100 coins to buy one on the way.
- **They go together** to the buildings that are the most worth the walk: another village, or a shop by itself when that is much closer. Not to their own village, or where a member has a building. Whoever is ahead waits. On the way they only fight who comes within 15 m.
- **They wreck.** There, a devil brings down the building that takes the least time, unless a victim is within 10 m: the walk to it, and 3 m more for every hit it still takes. So hovels, which stand around the shops and take one hit, often go before the shops, which take 8 in a town. They are there within 18 m of the square, or once a hovel of the town is within 12 m. On the way there they also bring down what stands within 12 m. When nothing is left, the pack moves on to the next place.
- **The village defends itself.** An armed bot without a quest goes for a devil it sees within 40 m that is within 45 m of a shop or hovel of its village: 50% of the peaceful and all of the aggressive ones. They give up after 15 seconds without a fresh look.
- **Its village** is the one where it has a shop, or else where it last bought something. In Frozen Hell bots are in the guild that owns that village's town. A bot that builds a town makes a guild of it, if none owns it yet. Bots do not join other guilds.
- **They keep their own coins.** The bank of a guild (see `src/sim/rules/guildMoney.ts`) is only for its people: bots neither pay in nor get anything out, and a guild that a bot founds shares nothing.
- **One acts as the guild's captain.** This is no role in the game, only something a bot does. The bot whom it suits best does it: 90% of the peaceful and 60% of the aggressive team players want to, fewer the less they like company, and never a pure loner. It welcomes players who join. When a watchtower warned of devils, or it sees two or more of them within 45 m of a town of the guild, it says in the guild chat which way they are and where to gather: 12 m from the square, on their side. It does so once in 90 seconds at most. It first waits 4 seconds: when a player near that town says something in the guild chat then, or did just before, it stays silent, and the bots gather around that player and stay with them.
- **It comes when the captain calls**: an armed bot without a quest within 100 m goes there, with the same chance as it defends its village, and waits there for up to 45 seconds. A devil it sees near its village comes first.
- **It answers the horn.** When someone blows the horn of a watchtower within 45 m of a shop of its village, such a bot that hears it (170 m) goes to the flare, with the same chance, until it is within 10 m or the flare goes out after 25 seconds. A devil it sees on the way comes first. Bots do not build or climb watchtowers themselves.
- **In a melee** a bot with a friend in the way walks around the enemy until it can strike. A devil does the same around a building, when one of its pack stands before it.

**Prices.** Every two and a half minutes, between two games, a bot passes by its shops and sets the prices to what would earn the most from the players around, given what other shops ask: at most 10% up or down at a time (a new shop: anything). As customers, bots count a dearer shop as further away: 1 coin is 2 meters. The 8 coins a minute of upkeep for each of their shops go from their pocket by themselves; bots do not think about them, also not when they decide whether to build.

On top of its type, a bot has three traits:

- **Reflex** (0.5 to 0.85, default 0.7): the chance to raise a shield in time, against a swing or a shot. Quick reflexes also mean a keep-up jump with a little more time to spare.
- **Careless** (about 15% of bots): sprints close to flowers and tramples some, guesses keep-up landings worse, and passes less accurately.
- **Caution**: its own chance to hide when it spots a devil, instead of the one its aggression gives. No bot has one set for now.

The first six bots are hand-made characters. The rest are generated, with a skill build that leans toward what the type needs: hermits, artists and socialites toward Sight and Sixth sense, lone wolves and pack hunters toward Running.

| Bot | Type | Sight | Sixth sense | Running | Character |
| --- | --- | --- | --- | --- | --- |
| Bram | Pack hunter | 5 | 2 | 5 | Steady all-rounder, reflex 0.75 |
| Ilse | Lone wolf | 2 | 2 | 8 | Very fast |
| Joost | Socialite | 3 | 7 | 2 | Sixth-sense specialist, reflex 0.85 |
| Noor | Hermit | 7 | 3 | 2 | Sharp eyes, slow legs |
| Fenna | Socialite | 5 | 5 | 2 | Careful searcher |
| Tijs | Lone wolf | 3 | 2 | 7 | Careless, reflex 0.5, sprints over flowers |

### Favorite zones

Every bot has a favorite zone, and is only in games there and in the full world. Which types favor a zone differs (`ZONE_TYPES` in `game/src/sim/roster.ts`). Of every 40 bots there:

| | Lone wolf | Pack hunter | Socialite | Hermit | Artist |
| --- | --- | --- | --- | --- | --- |
| Meadows | 5 | 5 | 15 | 5 | 10 |
| Midland | 10 | 10 | 10 | 5 | 5 |
| Frozen Hell | 13 | 13 | 6 | 5 | 3 |
| Goldwood | 5 | 5 | 10 | 10 | 10 |
| Snowfields | 10 | 5 | 0 | 15 | 10 |
| Blooming Desert | 5 | 10 | 15 | 5 | 5 |
| Frost Canyons | 15 | 10 | 0 | 10 | 5 |
| Fire Jungle | 0 | 15 | 15 | 5 | 5 |
| Ashlands | 9 | 14 | 9 | 4 | 4 |

Joost and Noor favor the Meadows, Bram and Fenna Midland, and Ilse and Tijs Frozen Hell. The full world has the bots of its nine squares, 20 each. Each starts in its favorite zone, and in the square where it starts it stays: it looks for games, flowers, deer and totems only there. Shops, duels, chases, gangs and storms may take it across a border, after which it goes back. Bots spend about 87% of their time in their own square, so they spread evenly over the squares (measured when there were three).

## Talking to humans

Bots show human players what they want with an emoji over their head, for 3 seconds. They turn to whom they mean, and only show it when that player can see them (within 30 m, in view). They do not address each other this way.

- **Socialites invite** (👋🦌). A member of a herding team asks a human within 20 m, with their hands free, to come along: at most once a minute per human. A human who then walks up to them within 20 s is welcomed (👍) and counts as part of the team until they are 35 m away. Two socialites, one short of a team, ask a human to be the third, and give up after 20 s. If none of them has a bow or a blade, they only ask a human who does.
- **Socialites look for someone to play keep-up with** (👋🏐). One alone at a post, where it takes two to play, invites a human within 30 m and waits 20 s for them instead of giving up after 8 s. With a human near an empty field to ask, that field does not count as three times further away for it. A human gets at most one invitation a minute, whichever game it is for.
- **Pack hunters get angry** (😠) at a human who walks into a place that is full already: four others in a bloom, five at a pigeon shoot, six at keep-up, eight at Coin Magnet. It starts after 2 s, so walking through is fine, and repeats every 8 s. The emoji says "Too crowded here!", and a red line on the human's screen tells which full place it is about.
- **Lone wolves warn first**, the same way. If the human is still there 3 s after the first warning, they **shoot a stone** at them, together at most one every 6 s. One that carries a blade or a bow shows 😠 and goes to **kill** them instead, although that pays nothing: for up to 20 s, as long as it sees them within 35 m, and holding back while anyone else is in the way. With a shield it only looks angry.
- **In the safe and the cooperative zones fighting pays nothing** (`Sim.fightingPays`): no duel, kill contract or devil's kill brings a coin, so bots leave them alone. An angry lone wolf uses only its slingshot there; one that carries another weapon only looks angry. There are no thief totems either, and bots steal only on the quest of one. Revenge and the law pay everywhere. What would still pay there is killing someone for the crates they bring along: a bot does that, in any zone, only if they bring more than the 55% chance to be caught costs it, when the law takes up to 300 coins, or twice what the crates are worth if that is more (`game/src/sim/trader.ts`).

The anger stops when the human leaves or the place is no longer full, except for one that is out to kill already. Whoever it kills reads as a ghost what for. Someone who was there before the crowd, or whom a drifting bloom reaches, is left in peace. Hermits keep to themselves.

## Behaviour in each game

### Flower hunt

Bots do not know where the blooms are either. A bot remembers for 40 s where it last saw flowers, or saw someone pick within 40 m, and heads there.

1. **Pick a flower.** Of the flowers it knows, it takes the nearest one. A flower someone else is already picking counts as 30 m further away, and one with another player standing within 3 m counts 8 m further. Its current target gets a 2 m bonus, so it does not dither between two flowers.
2. **Walk, then pick.** It sprints when far away, but walks the last 7 m so it does not trample anything. A careless bot only slows down at 2.5 m. In range, it holds E to pick.
3. **Search when it knows no flower.** It walks to random spots around its clue, and performs the flower finding ritual if its Sixth sense allows: it keeps still for 3 s and then senses the nearest flower. Without a clue it wanders across the map, 35 to 75 m at a time, and performs the ritual only when the bar is nearly full.

### Pigeon shoot

Only a bot with nothing but its slingshot goes for a pigeon shoot, and only to a spot where a flock is now (not one flying off). It walks into the area; it walks the last stretch, because sprinting near the flock scatters it.

- **Choosing a pigeon.** It waits for the pigeons to sit in a tree, and prefers a visible one about 10 m away. Only once in ten landings does it try one still coming down (a worse choice, and never one more than 18 m off), and then its aim is wild, so it nearly always misses. A pigeon someone with a slingshot is closer to counts 4 m worse, and one another bot aims at 12 m worse, so in a volley each bot has its own pigeon.
- **Finding a place to shoot from.** For a perched pigeon it tests 24 spots on rings 9 m and 12 m around the tree, and walks to the nearest one with open ground and no trunk in the way. If there is none, it ignores that pigeon for 8 seconds.
- **Aiming.** It aims where the pigeon will be when the stone arrives, plus a fresh random error each shot. The error is smaller for a sitting bird than a flying one. After each shot it takes up to 0.8 s extra to line up the next one, so a quick human can outshoot it. It holds its shot while someone stands in the line of fire, up to 12 m beyond the pigeon. If the flock goes up while it draws (someone else shot first), it lowers the slingshot instead of shooting at the sky, unless its stone goes with that first shot.
- **Someone in the way.** It does not shoot with someone in its line of fire. If they stay there for a second, it leaves that pigeon alone for 8 seconds, and goes for another one or moves on.
- **Volleys.** A team player (teamwork 0.5 or more: pack hunters and socialites) does not shoot when ready: the first one ready calls a volley 1 s ahead, and every team player at that flock draws so its stone goes with the others. Soloists shoot whenever they are ready, and so scatter the flock on the others.
- **Company.** For a soloist every other player at the hunt makes it count as further away; for a team player, up to three others make it count as closer.
- **No pigeon in sight.** It goes to the flock it hears (within 45 m), and waits at shooting distance while the flock circles in the sky. Hearing nothing, it walks among the hunt's trees, stopping 8 m short of each so it does not scatter what sits there.

### Keep-up

Keep-up needs company. An empty field with no ball counts as three times further away, and a bot alone at a field for 8 seconds gives up and leaves.

- **Who goes for which ball.** Balls are shared out the same way for every bot: the ball coming down first goes to the nearest bot, the next ball to the nearest remaining bot. With more than two bots, a bot without a ball races another for one it can reach in time, half the time. Bots never wait for a human.
- **Judging the landing.** A bot guesses the landing spot with an error of up to 1.6 m, less with good Sight and more when careless. The guess improves as the ball drops, down to 60% of the error. A ball just tossed by the post is easy to judge. A bad guess misses the ball.
- **Jumping.** It jumps at about the last moment that still meets the ball, so it touches it low. A human who jumps earlier meets the ball higher and steals the catch.
- **Passing.** It faces a teammate about one pass away from where it will catch, with a small error.
- **Serving.** The bot nearest the post with no ball to chase fetches a new one, until there is one ball for every two players.
- **Without a ball.** It stands about a pass away from where the nearest ball will be caught, or waits on a ring around the post.

### Golf

- **Joining.** A bot goes to a tee it can still reach in time. At a tee where nobody took a ball yet it waits up to 25 s for others who are on their way, since the first ball starts the countdown. After a hole it stays for the next one four times out of five.
- **Choosing a shot.** At its ball it tries out up to 45 shots in its head, with the same ball physics as the real one: three heights, a few powers and directions, and putts close to the hole. It picks the one that ends closest to the flag, and stays out of the water.
- **Missing.** Then it swings, but not quite as it meant to. Every bot has its own golf skill. The best is off by about 3.5° and 9% of the power, the worst by about 10° and 25% (standard deviations), so a bot chips past the hole and hits trees like anyone.
- **Taking its time.** It lines up for 1.5 to 4.5 s, and runs to its ball after each hit.
- **Sabotage.** An aggressive bot that has nothing to hit right now may sling a stone at someone it sees swing within 15 m: up to 30% of the time. This also happens in the Meadows, where a stone is all bots use.

### Coin Magnet

One player sneaks around with a coin magnet that pulls coins out of the pockets of everyone within 20 m, and the others look for them. (In the code the magnet is still called a crown.)

- **Seeking.** It runs to where the magnet last glinted or where it last saw its carrier, a little further on if they were running. From there it goes from bush to bush, and to trees, close to that trail and away from where others look. It circles each one while it looks into it, for about 2 s. When it sees the carrier, it runs to them and takes the magnet, with all that was stolen with it.
- **Stealing.** While nobody can see it, right after it takes the magnet and after each glint, it dashes to a bush up to 32 m away, far from the others. Otherwise it sneaks from bush to bush, at best to one about 6 m from someone with coins, and stays 1 to 4 s in each. When someone who sees it comes within 11 m, it runs.
- **Alone.** With nobody around there is nothing to steal, so it sneaks back toward where they look for it.

### Mushrooms

A mushroom is worth more the riper it is, until it bursts. How bots pick them is in `game/src/sim/forager.ts`.

- **Finding.** A bot that sees a mushroom rolls once whether it cares for it (40% for soloists, 15% for team players), and how ripe it lets it get: between 45% and 98% of its two minutes. Then it goes on with what it was doing.
- **Coming back.** It drops that in time to pick the mushroom when it is that ripe, from up to 90 m away, and holds E for 5 s. It does not leave a keep-up field for it, or anything higher in the list above, such as a quest or a herding team.
- **Rivals.** When it sees someone else within 7 m of the mushroom, it goes for it right away. Whether its mushroom is still there, it only finds out when it is back.

### Herding

Only socialites herd deer, and never alone. The director brings them together, like a gang that hunts nobles:

1. **Form a team.** When at least three socialites with nothing on their hands are within 130 m of one of them, they form a team of three to five. At least one of them must have a bow or a blade, since a slingshot kills no deer. When too few socialites have one (two for every herd), one with the coins goes to buy a bow first. There are never more teams than herds. They gather first; who is not there after 45 seconds is left behind.
2. **Search.** They walk side by side, 22 m apart, to a place they have not searched yet, until one of them sees deer. What one sees, all know.
3. **Make a circle.** They spread evenly around the herd at 19 m, just too far for it to see them, walking around it rather than through it. A human close to the herd counts as part of the circle: the bots take the other sides.
4. **Close in.** When no gap in the circle is wider than about 140°, they all walk in at once. Around a cornered deer they draw the circle in together, evenly spread; once everyone is within 5 m the nearest one with a bow or a blade pounces. Each uses its bow or blade on a deer within 4.5 m (or a blade's reach), too close for it to dodge, but not with anyone in the way. One with a shield or a slingshot only holds the circle. When the herd breaks out, they make a new circle.

A team that kills nothing for two minutes breaks up, and its members play other games for a minute. A team that drops below three recruits, or breaks up. Bots do not shoot at deer from afar, and do not sneak up on them alone.

**Challenges.** Bots never build a challenge totem, nor challenge the gods at one: that is up to people. They know where a challenge goes on, and play along. At a keep-up post there they wait until they are three, and pass the ball to someone who may touch it. A herding team of three leaves the deer there alone, and a bigger one makes its circle tighter (106°) before it closes in. Cattle they drive as always, and lose more cows.


## Wolves

`game/src/sim/wolfGuard.ts`. The rules are under *Wolves* in `game/README.md`.

- **Close by.** A bot with a blade or a bow fights wolves within 16 m, and holds back when a friend would be hit. One without slings a stone at the wolf that comes for it, and then runs to the nearest player with a weapon.
- **A friend in need** comes first: a bot goes for a wolf that holds someone, with whatever it has.
- **The howl.** When a pack is after a stable within 130 m, each bot rolls once whether it comes: 90 to 100% of the bots that like teams, 35 to 50% of the loners. It buys a weapon on the way if it has none. When the stable is behind closed walls they do not bother.
- **Their own stables** go inside the ring where the walls of the town would stand, in zones with wolves. But bots build no walls, so a town needs players for that.

## Driving cattle

A drive is something a guild does together (`src/sim/drover.ts`).

- **Who calls.** A person who blows the horn at the herd, or who writes *cattle*, *cows* or *herd* in the guild chat. If nobody does, the first bot of a guild that sees the herd gives people 4 s and then says it in the chat. A person's call goes before that of a bot. Bots of other guilds leave the herd to the guild that called first.
- **Who comes.** Of that guild 95% of the bots leave the game they are in, wherever they are in the zone, but not a quest, a fight, a crate or a shop they are building. Bots in no guild who see the herd may lend a hand (95% of the peaceful team players, 45% of the peaceful soloists, 50% and 10% of the aggressive ones). At most 14 together, people included.
- **First they gather.** Fewer than six only scatter the herd, so until then they walk along at a distance, for up to 75 s. If a person starts, so do they.
- **The line.** They spread around the back of the herd and along both sides, seen from the way to the stable by a town of the guild, or else the nearest one. People in the line keep their place, and the bots take the others. Up to 40% of them fetch cows that stray. When the herd breaks up, they drive the biggest group that is still together home first, and then the next. They walk when they are close.
- **They press too close.** Their line stands 3 m from the herd, where it crowds the cows, so the nervous ones break out (see *Cattle drives* in `game/README.md`). Bots leave those be. So they never bring a whole herd home: in full games 13 to 47% of it. That is on purpose: a line of people who keep their distance does better.
- **They put up no fences**, and do not go up a watchtower to look out.
- **They spare cows.** No bot shoots or strikes with a cow in the way, whatever it is after.
- **They build a stable** (`src/sim/stables.ts`), as no herd comes without one: one for the whole zone, for a town with two shops or more, by a bot that belongs to it and keeps 150 coins for itself. They leave it to players for 3 minutes first, also when one was lost. It stands 28 to 40 m from the square, where there are the fewest trees, houses and water around it.

In zones without war, a bot in no guild joins the guild that owns the town where it first does something at a shop.

## Hunting bulls

AI players hunt bulls in pairs (`src/sim/hunter.ts`): one rides a bike, the other shoots from the back.

- **They get ready.** 75 s before a bull is due, up to five pairs form out of bots that are free and feel like it (70 to 80% of the team players, 10 to 20% of the soloists). One fetches a bike: one that a bot left standing, or from a vehicle shop. The other has a bow or buys one. Who cannot pay or has no shop near stays out.
- **They look for it.** They ride about until one of them sees the bull; then all know. They do not go up a watchtower themselves.
- **They come when called**: when a person blows the horn at the bull, or writes *bull* in the guild chat. If nobody does, the first bot that sees it says so to its guild after 3 s. Then free bots of that guild, and those within 90 m of it, still form pairs.
- **As many as it takes.** Once they see how big it is, pairs of bots beyond one more than it needs go and do something else.
- **Beside it.** Each pair has a place of its own around the bull, 5 to 7 m off. Where a tree or a house is in the way they follow where the bull went.
- **They share.** Each takes one piece of meat, a different one, and leaves the rest alone for 25 s.
- **With people.** Someone alone on a bike gets a bot with a bow on the back if one is within 35 m, and someone with a bow on the back of a bike gets a rider, from 75 s before a bull is due until it is gone.

## Devils, angels and ghosts

A devil's quest pays for killing players and bringing down buildings, an angel's quest for killing or disarming devils. Neither gives a weapon: everyone brings their own. Whoever is killed becomes a ghost until they reach a revival totem. A slingshot only stuns, for 0.7 s.

**Bots attack only when it pays**: a devil anyone with coins, an angel a devil, and anyone a duel opponent, the target of a revenge or contract, a noble of another group, someone with a crate worth robbing, or whoever endangers what they protect. The exceptions are an angry lone wolf, a bot that defends its village, and one that keeps a skeleton off. In the Meadows they attack nobody but a duel opponent, apart from the stones of angry lone wolves.

### Finding totems

A bot only goes for a totem it has found. When it knows no totem it would like, and carries a weapon or shield, it casts the finding spell (T): a lone wolf looks for a devil totem, a pack hunter for an angel totem once there are devils, and a peaceful bot for any totem, half of the time. It does not cast the spell while it knows of flowers, because there the Sixth sense is for flowers.

### Getting a weapon

Everyone starts with only a slingshot, and has only that again after dying.

- **When.** A bot with only the slingshot rolls once per life whether it wants a weapon (90% of the aggressive bots, 35% of the peaceful ones). One that lost its weapon to a shield, or has a quest, always wants one. An armed bot without a quest may want a better one (60% and 15%), if it has three times the price in coins.
- **From the ground.** A weapon that someone dropped within 30 m is free, so a bot with only the slingshot takes that first, unless it is on its way to a pigeon shoot.
- **From a shop.** It walks up to 120 m to a smithy or bowyer, 60 m for a better weapon, and any distance with a quest to kill. It picks one its type likes (see the table under Personality), or else the cheapest it can pay for.
- **Not now.** It does not go during a duel or a pigeon shoot, or on its way to nobility or a pack of devils that is getting together.

### Devil bots: hunting players

1. **Choose a victim.** It scores every player with coins that it can see, or saw or heard recently, by distance. A lost trail counts 8 m further, plus 1.5 m for every second since. An angel counts 15 m further (they fight back), a just-revived player 30 m further, and someone with few coins up to 20 m further. A noble counts 30 m closer, for the bounty. Its current victim gets a 6 m bonus, and players over 80 m away are ignored.
2. **Blade.** It runs in and swings in range. Against someone with a bow or crossbow, a bot without a shield sneaks from 32 m, around their line of sight and toward their back, and rushes the last 4.5 m. Once they have looked at it for 1.5 seconds, or draw at it, it zigzags toward them instead, and it runs straight while they reload. After 25 seconds of sneaking it just goes for them. A gang attacking nobles does not sneak.
3. **Bow.** It keeps at least 7 m away, and at most 20 m with a bow, 32 m with a longbow and 16 m with a crossbow. With a clear line it steps sideways while drawing, and leads the target by its speed.
4. **Buildings.** It brings down a building within 60 m, the one that takes the least time (3 m of walking for each hit), unless it sees a victim within 10 m. It spares its own buildings, those of its village and pack, and waypoints and monuments.
5. **Nobody around.** It gathers flowers, where players will come.

### Searching for a sneaker

When its victim slips out of sight, a devil searches from the last place it saw or heard them. Open ground it walks past counts as checked, but at a bush or tree it stops within 8 m and stares for 3.5 seconds, because it takes 3 seconds to spot someone who hides. It picks the next spot to check by weighing:

- the spot where the victim vanished (checked first),
- points ahead along the way they were moving,
- bushes and the near side of tree trunks, the places a sneaker hides,
- a ring of open ground for someone standing still in the open.

The search covers the distance a sneaker could have crept since, up to 26 m. Closer spots, spots ahead of the victim's direction, and good cover come first, with a little randomness so not every devil searches in the same order. When every spot is checked, the trail is cold and the devil forgets that player.

### Bots without a quest: hiding

A bot without a quest or duel, armed or not, that sees a devil within 22 m (or someone out for revenge on it) rolls once per quest whether to hide, by its caution (about 70% for hermits and socialites, 30% for lone wolves and pack hunters). If it hides, it sneaks to the nearest bush away from the threat. If there is none, it goes behind a tree, or else just away. It stays still until the devil is 32 m away or out of sight for 6 seconds. If the devil walks openly (not sneaking) within 3.5 m, the bot gives up hiding and sprints away for 3 seconds.

### Angel bots: hunting devils

An angel bot goes after the nearest devil it can see, or saw in the last 10 seconds, within 90 m. With a shield, it raises it within 4 m and walks into them behind it, which disarms them on contact (but not another shield). With any other weapon, it fights to kill. A disarmed devil stops being a devil, so the angel looks for the next one. With no devil in sight it performs the devil finding ritual (at most every 20 seconds, when its Sixth sense allows): it keeps still for 3 seconds, then follows the compass to the nearest devil. With nothing to go on, it gathers flowers and keeps watch.

A bot in a fight with a shield, alone or with a sword, defends itself. For each swing or shot aimed at it, it rolls its reflex once. On a success it raises the shield 0.2 seconds after the swing or draw starts, and keeps it up until the blow or arrow has landed. If it is too late for a shot, it zigzags.

### Nobles: sticking together

Nobles tax everyone around them for as long as they live. They cannot sneak, and everyone always sees where they are.

- **Joining.** A bot that notices nobles being gathered (the call is heard from 70 m) rolls once whether to join, if it can be there in time: 45% for soloists, 80% for team players, less when it knows of flowers.
- **Following.** The group follows one leader, a human if there is one. The others stay within 3.5 m, and pick flowers close to the leader.
- **Not fighting.** Killing gains a noble nothing. It runs from anyone outside the group who comes within 12 m, and steps out of the way of a friend's swings and arrows.
- **Leading.** A bot that leads runs with the group when it sees more others within 30 m than there are members. With fewer than four people around to tax, it walks to the nearest shop, up to 40 m from it. Otherwise it gathers flowers where it is.

### Gangs: hunting nobles

The director brings a gang together against each group of nobles. It asks the nearest free bots within 100 m, devils included, until the gang has one more than the group. Each rolls once whether to come. They gather 28 m from the nobles, and attack together once they are with more than the nobles, or with as many after a wait of 90 s. They back off when they are outnumbered.

### Revenge: after the killer

A ghost that was killed, but not by a devil, in a duel, or as a devil by an angel, rolls once whether it wants revenge (85% of the aggressive bots, 40% of the peaceful ones). Then it goes to a judge totem, which only ghosts can see, instead of a revival totem. If it knows none, it casts the finding spell for one, once. Back to life, it hunts its killer for up to 5 minutes, like a duel opponent, but it senses them with Q. If it has no weapon, the totem gives it a random one that kills. Ghosts in the Meadows take no revenge.

### Duel bots: one opponent

A duel starts with a ritual instead of a totem: the player keeps still for 3 seconds and is then matched with anyone else looking for a duel. Both fight with the weapon they carry (a sword is lent to one who has none) for 10 minutes, and the winner takes 150 coins from the loser, or all they have.

- **Calling for a duel.** Bots never do: what one wins the other loses, so on average a duel only costs time. Only when a human calls for one may a bot answer.
- **Answering.** While someone has an open call (not friends-only), a free bot answers now and then. Per second that is about 7% for a lone wolf, 4% for a pack hunter and 1.5% for a hermit or socialite. Outside Frozen Hell that is less, by the same shares, and in the safe and the cooperative zones none, but a human who calls gets the full chance in every zone.
- **Keeping still.** During a ritual the bot stands still and does nothing else. If it spots someone nearby who is out to kill it, it breaks the ritual off and carries on as usual.
- **Fighting.** In a duel only the opponent counts. A bot fights them like a devil, with whatever it holds, when they are within 60 m and in sight. Otherwise it walks to where it last saw or sensed them, for up to 25 seconds. When that trail is cold, it keeps still for the compass ritual to sense them again, or gathers flowers until its Sixth sense allows the ritual.

### The bone curse: skeletons and those who meet them

In Frozen Hell a skeleton rises now and then (`rules/bones.ts`), and whoever it touches is one too. How bots play it is in `boneBot.ts`. Skeleton zero is played by the same code as any other skeleton, so nobody can tell it apart.

- **As a skeleton** a bot goes after the nearest person it sees. Someone who faces it with a weapon counts as further away, and someone who holds a shield up to it much further. With nobody in sight it wanders from one shop or game to the next.
- **With a weapon** a bot fights a skeleton that comes close, but does not go after one, since that pays nothing. With a blade it stands ready and swings early, because the skeleton covers some meters during the wind-up. It misjudges that a little each time, so sometimes it is caught. With more than three around it runs.
- **Without one** it sprints away, slings a stone if there is only one skeleton and still some way off, or holds up its shield.
- **Letting itself be caught**: a few bots, mostly aggressive ones, let the skeleton come if they think it is early. They judge that only by what they saw: never more than one skeleton together, and the first of them less than 25 seconds ago. So they can be wrong, as players can.

### Thieves: someone else's pocket

Only where bots fight, and how often differs (`Zone.thieves`): most in Frozen Hell, 80% as often in the Frost Canyons, and half as often in Midland and the Ashlands. A free bot that is not playing keep-up or on its way to nobility looks every 5 seconds for a pocket to pick within 24 m: the closest player who stands still or moves slowly, does not sneak, is no threat, and has at least 20 coins. Then it rolls whether it wants to. In Frozen Hell lone wolves always do, hermits 80% of the time, pack hunters and socialites 30%; elsewhere those chances are lower by the zone's share. It walks up, sneaks the last 14 m around them to their blind spot, and holds E for 2 seconds. It gives up after 25 seconds, or when it finds they were robbed just before, and then leaves pockets alone for 10 seconds.

### Contracts bots make for each other

- **Protecting shops.** Where many devils roam (3 or more devil totems: Frozen Hell), a bot that owns a shop offers 50 coins a minute for 3 minutes to whoever protects it, against 200 coins if it goes down. It makes a new contract when one ends, as long as it has the coins. It wants one protector: more would share the same pay, and find it too little.
- **The law.** Who kills someone that may take revenge, or steals without a thief's quest, is wanted for 10 minutes. When someone is, and has coins to pay with, a bot that knows a law totem may take its quest and hunt the nearest outlaw it sees or senses: team players who like to fight most, hermits least. Bots steal only on a thief's quest. Who is wanted hides from or fights who hunts for the law, like a devil.
- **Rewards on a killer.** A bot that comes back to life without swearing revenge, though it could have (so not after a devil, a duel, or an angel who stopped it), puts 150 coins on its killer now and then, for any number of hunters (peaceful bots 25% of the time, aggressive ones 10%).
- **Taking a contract.** An armed bot with nothing else on its hands notices a contract within 50 m, and judges the price, also of contracts humans make. Protecting must leave at least 20 coins a minute after what it expects to lose, even with every place taken (protectors share the pay); a kill must pay at least 60. Then it rolls once per contract: team players like to protect, aggressive bots like to kill.
- **Standing guard.** A protector stays within 16 m, picks flowers that grow there, and fights devils that come within 35 m and anyone who just hit the building.
- **Hunting.** On a kill contract it goes on with what it does, and goes after the target when it sees them or can spare the Sixth sense to find them.

### Living bots: shopping

A living bot goes to the market when it is a little idle: it has just picked another game to play, or it is looking for flowers and knows of none. The market must be within 80 m. It buys random clothes or a song it does not own, for at most a third of its coins, and keeps enough for boots. It prefers an empty clothing slot or its first song. Of each radio station it considers only the cheapest song it does not have, so that the many songs do not crowd out clothes. After a visit it does not go again for 2 minutes. It does not go while on a quest, in a duel or on its way to a totem.

### Artists: decorating

A creative bot (creativity 0.5 or more) spends coins on decorations, which only change how the land looks (`game/src/sim/decorator.ts`).

1. **Style.** Each artist has three favourite compositions out of eighteen (a garden around a fountain, a lane between two flower arches, a spiral of painted stones, a heart of flower boxes, a parliament of gnomes, a fair with flags and pinwheels, a sun, a star, a rainbow, a smiling face, a peace sign, a butterfly, a sundial, a parade of gnomes, a flower patch with a scarecrow, dancing snowmen, waves of pinwheels, a picnic) and three favourite colours. They stay the same for the whole game.
2. **When.** Every 8 seconds, if it has 160 coins or more and is between two things (from 250 coins on: whenever it is free, so not on a quest, in a duel or in a game). It keeps 40 coins.
3. **Where.** It tries 8 places near itself, the keep-up fields and the shops within 70 m, and takes one where at least 80% of the pieces fit, away from other decorations.
4. **How.** It walks from piece to piece, the middle first, then the closest each time, and looks at each for 0.7 s. If it runs out of coins it earns some and comes back, for at most 10 minutes.

It stops at 40 pieces standing. It does not mend what others break, but makes something new once there is room.

### Ghost bots: shopping and reviving

- **Shopping.** Once per death, a ghost with coins goes to the nearest market (a shack, neutral or player-built) if the detour on the way to a revival totem is at most 30 m. It buys a random affordable item (clothes or a song) it does not own, preferring an empty clothing slot or its first song, and gives up after 20 seconds.
- **Revenge.** It may go to a judge totem instead (see Revenge: after the killer).
- **Reviving.** It picks a known revival totem at random, weighted toward near ones (1 / distance²) and away from totems other ghosts already head for. If it knows none, or only ones over 40 m away, it senses the way with Q. Meanwhile it roams 30 to 60 m at a time.
- **Totems that players built.** Within 80 m it goes to one instead if it may use it and has the coins, when that is a shorter walk than to the nearest one it knows in the wild; each coin it costs counts as 2 m. Bots do not build them.

## Moving around the world

Bots cross the landscape with a path finder on a 1 m grid. It avoids boulders, trees and streams, and uses bridges. Steep ground costs more, so paths go around a hill rather than over it.

- **Short and clear: straight.** Within 8 m and with a clear line, a bot walks straight at its target. Otherwise it follows a planned path, which it replans every 5 seconds or when the target moves more than 2.5 m. It skips ahead along the path whenever it can see a later point.
- **Dodging.** While walking, it steers around tree trunks, game totems and markers in the next 3.5 m.
- **Town walls** (`WallNet` in `game/src/sim/walls.ts`). Walls and gates lie as a layer over the grid, and the land they close off is worked out once, each time a piece comes or goes. So a bot knows at once whether it can get somewhere: it needs no search for that. Gates that open for it (open for everyone, or its own town's) are part of its path; it walks around to the nearest one, or through a gap where a piece came down. In a town that is closed to it, it leaves the shops, flowers, crates and people alone, and if a gate closes while it is on its way, it thinks of something else to do. Anyone inside can always walk out through a gate.
- **Breaking in.** A devil with a blade or a bow whose target is behind a closed gate walks up to the gate and breaks it. In choosing a shop to bring down, one behind a closed gate counts as 60 m further away.
- **Building walls** (`game/src/sim/mason.ts`). Only in Frozen Hell, where villages are at war. Players get to do it first: a town must have stood for 5 minutes, and each time a player builds a piece or takes
  one down those 5 minutes start again. Then its bots begin if it has three shops or more, if together they can pay for everything that is missing (each keeps 250 coins), and if that would close the ring: where
  a game or a rock is in the way, they build nothing. Each takes the nearest piece that nobody else is on their way to, from up to 80 m away and only when free for an errand, and pays for it. Gates go where
  roads go through, and otherwise spread around the ring, three in all. Pieces that break later are replaced in the same way.
- **Minding the gates.** Gates stay open for customers. When someone of the town sees a devil from elsewhere within 45 m of the square, the bots who decide about a gate (its builder, or the owner of the square)
  hurry to it from up to 80 m and close it, before they shop or run errands, and nobody builds. After 20 s without a devil they open it again. They leave gates alone that a player built, or in a town whose square is a player's.
- **Getting unstuck.** If it tries to move but has moved less than 15 cm for 0.8 seconds, it steps 3 m in a random direction and then replans.
- **Sprinting.** It sprints on long stretches when it has stamina to spare, and keeps a sprint going for at least 0.35 seconds so its speed does not flicker. Bots start in plain shoes, with a small stamina bar. When they can pay, are not on a quest, and a cobbler is within 80 m, they walk there and buy runner boots; they do not buy other boots yet. In both, stamina comes back only while they stand still.
- **Storm kites** (`game/src/sim/kiter.ts`). A bot with a shop in a village that a storm will pass over soon (a light one within a minute, a big one within 90 seconds) goes there, from up to 120 m. Bots also come to help whoever flies a kite and needs more of them, human or bot, the more teamwork the likelier: at a big storm from 120 m until there are five on that side, at a light one from 60 m and only when someone else holds it back. Once there they all do the same, whoever owns the shops: they pull the storm away from the village nearest to it (a shop on its own counts as one), and around any other shops behind that. So when someone pulls a storm towards the nearest village, the bots who come pull the other way. A bot gives up when the storm has not followed for a while (35 seconds, at a big storm a minute).
- **Storms.** When a lightning circle shows near it, a bot runs from it after a reaction of 0.15 to 0.6 seconds (fixed for each bot). The ground under the cloud is wet and only sprint boots grip there, so a bot in any other boots walks out from under the cloud. A bot in sprint boots stays and goes for lightning glass within 15 m, as long as no bolt is marked on it. Since bots buy only runner boots, only a bot put in sprint boots (in a test, say) farms the glass.

## Where bots come from

- **Solo game.** The start screen offers up to 100 bots (in the full world, that many for each of its nine squares, but at most 180 in all). They start at random places on dry land across the map, in the full world within their favorite zone. The size of the map and the zone set how many revival totems there are; the more ghosts, the more often each can be used before it moves.
- **Public game.** A public game always holds 60 players, and one of the full world 180: 20 for each of its squares. Bots fill the places humans do not take: each human who joins replaces one bot, and each human who leaves brings one back.
- **Savings.** When a new game starts, about one in five bots, picked at random (always at least one), has 700 to 1800 coins; the others have none. So some build a shop in the first minutes, and a town may follow. Bots that come in later, for a human who left, have no savings (`SAVERS` and `SAVINGS` in `game/src/sim/roster.ts`).
- **Which bot leaves.** In the full world one from the fullest square. The one furthest from any human, preferring bots that are not in a game or on a quest.
- **Where a new bot appears.** Of six random spots (in the full world, in the emptiest square), the one furthest from any human, so nobody sees it pop up.
- **Host changes.** The bots run on the hosting player's computer. When the host leaves and another player takes over, the bots carry on with the same personalities. A bot whose personality was lost gets a type by its player number and a reflex of 0.7.
