# Flower hunt and Pigeon shoot prototype

A playable 3D prototype of the first two sport games in the [design doc](../docs/game-design.md#sport-games):

- **Flower hunt**. Flowers grow in blooms that travel over the map. Nothing marks a bloom but its flowers:
  find one, for instance by watching where others pick, and stay with it.
- **Pigeon shoot**. A flock of pigeons sits in the trees of a large wooded area; a hit or a near miss scatters it, so hunt together and let go at the same moment
  before the timer runs out, without scaring them all off. With a melee weapon (a blade or the shield) you cannot play.

After every flock its area appears somewhere else in a generated landscape of hills, streams, bridges, boulders
and woods.

Built with [three.js](https://threejs.org/), TypeScript and Vite. It runs in the browser; there is no server.

## Play

```sh
cd game
npm install
npm run dev      # open the printed URL
```

`npm run build` writes a static site to `game/dist/` that can be hosted anywhere. The `Flower hunt` GitHub
workflow tests every pull request and, on `main`, publishes the game to GitHub Pages (turn Pages on in the
repository settings with **GitHub Actions** as the source).

## Multiplayer

Multiplayer is hosted in a browser, so there is no game server to run. The start screen offers two kinds of game.

Both are played in a **zone** (see [Zones](#zones)): one of nine, or the full world that has them all. Each is a separate world with
its own public games.

**Public game** (the default). Everyone who picks the same zone plays together in its public game 1, which always has 40
players: AI players fill the places humans do not take, so each human who joins replaces an AI player, and
each human who leaves is replaced by one. When 40 humans play, newcomers go to public game 2, and so on.
Players only meet players on the same build of the game: after an update, whoever loads the page plays the
new version with the others who did, while games on the old version play on until their players leave. (Pull
request previews are separate builds too.)

**Private game**: alone, or with friends.

1. Start a game and click **Invite friends** (bottom right). Copy the link.
2. Friends open the link, pick a name and skills, and click **Join game**.

The host's browser runs the game, including the AI players. Guests connect to the host peer to peer over
WebRTC ([PeerJS](https://peerjs.com/)), send their input 30 times a second, and receive the game state: all of
it when they join, then only what changed, 20 times a second (10 with more than 30 players, fewer when the
host's upload cannot keep up). The landscape is not sent: every browser generates it from the same seed. Up
to 12 players fit in a private game; if its host closes the tab, the game ends, unless it is a saved world.
While the host's tab is in the background the game stands still, and the guests see that it is paused.

### Saved worlds

The host of a private game can click **Save this world** and give it a name. From then on it saves itself, every 15
seconds and when the tab closes, and the start screen lists it under **Your worlds**. It stands still while nobody hosts it.

- A save (`src/save.ts`) holds the state that guests are sent, with the numbers in full, the id counters, the bots'
  personalities, and the fields that the rules list in `kept`. The landscape comes from the seed.
- It survives updates of the game. Opening one starts a new game in the same landscape and puts the save over it: what the save
  lacks stays as in the new game, and what no longer exists is left out (`mends` in the rules). If the generator now
  makes another landscape, the games, totems and flowers start afresh, what players built stays where it is, and
  everyone is put on dry land. A save from another version is played for a moment on the side first.
- Every format there ever was has an example in `test/saves`, which must always load. **If you change what a save holds**: something
  new with a sensible default needs nothing; anything else needs a `mends`, or a new `SAVE_FORMAT` with a step in `UPDATES`.
- Worlds are kept in the browser, in IndexedDB (`src/worldStore.ts`): 70 to 130 kB each, 320 kB for the full world. A closing tab has no
  time for that, so it leaves its last state in localStorage, which is moved to IndexedDB the next time. The save that a world was last
  opened from is kept too, and one that cannot be opened is never overwritten. Only one tab can have a world open. Browsers can clear all this (Safari after a week without a visit), so the game asks them not to,
  and a world can be downloaded as a file and loaded on another computer. Previews of pull requests have worlds of their own.
- Coins and clothes stay in their world: from the first save on, they do not go to your other games, and whoever joins later starts with 0 coins.
- The invite link stays the same. Once friends were invited, the world opens for them by itself whenever its host continues it.
- Friends come back as the same players. The host gives each a random secret for that world (`src/secrets.ts`), sent to nobody else; their browser
  keeps it, and the save has only a hash. The client id and the friend tag prove nothing, as all guests see them.
- A member who is not there (`src/sim/rules/members.ts`) is out of the game, but the host keeps them as they were. What they did with others (a duel, contracts,
  goods they carried, a quest) ends as for anyone who leaves. Their buildings stay; upkeep comes out of their coins, and what their shops earn goes to them. Use
  `account(id)` for whoever pays or earns, and `belongs(id)` to ask whether an owner is still around; `player(id)` is only for who is there.

### Who hosts a public game

A public game is a well-known PeerJS id per build, zone and game number; whoever holds the id hosts the game. The
first player to find it free takes it. Every guest reports its frame rate, whether its tab is visible, its
cores, device and connection type, and the host measures its round trip; from that the host ranks who would
host best next, and every guest knows that order. Then:

- The host hands over to the best guest when that guest has been clearly better (1.5 times the score) for
  about 15 seconds, at most once every 90 seconds; when the host's tab goes into the background (a hidden tab
  stops running the game, which would freeze it for everyone); and when the host closes the page.
- If the host disappears without handing over, the guest first in line takes over from its copy of the game,
  which holds everything needed to carry on (ids, AI personalities, who is who); the next in line waits a few
  seconds longer, in case the first is gone too. The others reconnect to the same id and keep their players,
  coins included.
- A guest that drops out keeps its place for 20 seconds, to come back.

Handing over pauses the game for about a second; taking over after a crash takes about 5 seconds (longer if
the signaling server has not yet noticed that the old host is gone).

The host sends every guest the changes: about 4 kB, 10 times a second, with 40 players. With many human guests
that needs a good upload (about 1.7 MB/s for 39 guests), which is why the host is chosen and replaced by how well
it keeps up.

### Signaling server

A signaling server introduces the browsers to each other; after that, traffic goes directly between them. By
default the free public PeerJS server is used. To use your own, run
[peerjs-server](https://github.com/peers/peerjs-server) (`npx peerjs --port 9000`) and either build with
`VITE_PEER_HOST`, `VITE_PEER_PORT`, `VITE_PEER_PATH`, `VITE_PEER_SECURE` and `VITE_PEER_KEY`, or add
`?peerHost=…&peerPort=…&peerPath=…&peerSecure=…` to the page URL. Invite links keep these settings. For trying
out public games with few browsers, add `?publicSize=3` (2 to 100 players): such games are separate from the
normal ones.

PeerJS relays connections through its public TURN servers when two browsers cannot reach each other directly.

### Zones

The nine zones of the [designer guide](../designerGuide.md#zones) are every combination of how players relate (cooperative, mixed, competitive) and what they can lose (safe, mixed, dangerous).
Each is a game of its own, and the full world (`mixed`) has all nine in three rows of three. `src/sim/zones.ts` holds everything that differs in the rules, `src/render/zoneLooks.ts` what it looks like:

| | Safe: water | Mixed: canyons | Dangerous: lava |
| --- | --- | --- | --- |
| Competitive: winter | `snowfields`, Snowfields | `frostcanyons`, Frost Canyons | `warzone`, Frozen Hell |
| Mixed: autumn | `goldwood`, Goldwood | `average`, Midland | `ashlands`, Ashlands |
| Cooperative: spring | `start`, Meadows | `oasis`, Blooming Desert | `jungle`, Fire Jungle |

| Zone | Blooms / pigeon shoots / keep-up fields / herds of deer | Golf / mushrooms / coin magnets | Devil / angel / nobility totems | Storms | Bots pick pockets (`thieves`) | Bots attack |
| --- | --- | --- | --- | --- | --- | --- |
| Meadows | 5 / 4 / 5 / 4 | 0 / 0 / 0 | 0 / 0 / 0 | none | 0 | no |
| Midland | 2 / 2 / 4 / 3 | 1 / 8 / 6 | 2 / 2 / 1 | 1 light, 1 big | 0.5 | yes |
| Frozen Hell | 2 / 2 / 0 / 0 | 2 / 8 / 6 | 5 / 0 / 2 | 0 light, 1 big | 1 | yes |
| Goldwood | 4 / 3 / 3 / 2 | 1 / 5 / 0 | 0 / 0 / 0 | none | 0 | no |
| Snowfields | 3 / 3 / 0 / 0 | 3 / 8 / 0 | 0 / 0 / 0 | none | 0 | no |
| Blooming Desert | 4 / 3 / 4 / 4 | 0 / 0 / 0 | 0 / 0 / 0 | 2 light, 1 big | 0 | no |
| Frost Canyons | 2 / 2 / 0 / 0 | 2 / 8 / 8 | 2 / 1 / 1 | 1 light, 0 big | 0.8 | yes |
| Fire Jungle | 3 / 3 / 4 / 4 | 0 / 0 / 0 | 0 / 0 / 0 | 2 light, 3 big | 0 | no |
| Ashlands | 2 / 2 / 3 / 2 | 1 / 5 / 4 | 3 / 3 / 1 | 1 light, 1 big | 0.5 | yes |

Cattle drives and bull chases are only in the Meadows.

What goes by danger alone:

| | Safe | Mixed | Dangerous |
| --- | --- | --- | --- |
| Solo safe games pay (flower hunt, pigeon shoot) | ×1 | ×1.5 | ×3 |
| Cooperative and competitive safe games pay (keep-up, herding, golf, mushrooms) | ×1 | ×1.5 | ×2.5 |
| A pickpocket and a coin magnet take | ×1 | ×1 | ×2 |
| Dangerous games pay | ×1 | ×1 | ×2 |
| Nearest revival totem (on average) | 28 m | 40 m | 58 m |

The zone is part of the world (`World.zone`), and the host tells its guests which one it is, so everyone generates the same
landscape. Attacks, stealing and duels work the same in every zone. A neutral shack stands somewhere
of each kind that no player or bot has built; it goes once one is built, and comes back when the last of those is brought down.
Every zone is 500 × 500 m with 60 players (`BIG` in `src/sim/zones.ts`): for a town in the middle and three to five around it, which bots plan that way in every zone. Every square of the full world is the same as that zone on its own, but with 20 players.

### Controls

| Key | Action |
| --- | --- |
| WASD | Move (arrow keys also turn the camera) |
| Mouse | Look around: click to lock the mouse, or drag. Wheel zooms |
| Shift | Sprint (Running skill), costs stamina |
| Space | Jump, about a meter high; costs no stamina. On a keep-up field, the only way to touch a ball |
| E (hold) | Start a shoot at its totem; get a ball at a keep-up post; take a totem's quest; revive as a ghost (or take revenge at a judge totem); pick a flower; while sneaking right behind someone, pick their pocket; open or close a shack, or a shop as a ghost |
| I | Put up a piece of fence in front of you, or take down the one there: see *Cattle drives* |
| X | Get on the bike or wagon next to you (or on its back or bench, if someone drives it), or up the ladder of a zeppelin; or off it |
| F or click | Attack with what you carry, raise the shield (hold to keep it up), or sling a stone (the slingshot), toward where the camera looks |
| Right mouse button (hold) | Hold up the shield: the only way with a sword and shield |
| Mouse up, or R / V | Look up (and down). Past level the camera stops sinking and tilts up, so you can aim up into the trees |
| Q | Sixth sense: a light beam marks the nearest flower. On a revenge: a compass to your killer. As a ghost: sense the way to a revival totem |
| T | Totem finding spell: pick any totem (cheaper) or a devil, angel or nobility totem (1/2/3/5; 4 is friends), and a compass leads you to the nearest one for a while. As a ghost who can take revenge: the way to a judge totem |
| G | Sense your friends: whether they are in this game, and a compass to each of them (also T, then 4) |
| B | Rituals (keep still): call for a duel with anyone or friends only (1/2), or during a duel sense your opponent; find the nearest devil, or the nearest bloom |
| Y | Close to a storm: your kite up or down. One pulls a light storm along, a big storm takes four on one side |
| Enter | Talk to everyone in your guild |
| U | Your guild: who is in it, join one that is around, found one, or leave |
| J | Contracts: take one that hangs here, or make one to protect or kill |
| Z | Build (1 to 9: shacks, a waypoint, a teleporter, a monument, a town square; 0: decorations; -: a map table; =: a watchtower; O: town walls; R: a revival totem; I: a hovel; Y: a stable; C: a challenge totem): then F or click places it, the wheel or Z turns it, X cancels |
| M | Music on or off |
| N | Radio: the next station (Shift+N: the next song on this station) |
| K | Debug mode on or off (only in your own private game or a playtest): shows the middle and the edge of each flower bloom (and on the map also where it is headed), every deer with a beam above it, red when it is cornered, every mushroom with a purple beam above it, every coin magnet with a red beam (pink while someone wears it), and every pigeon, Sight or not, with a marker over it that shows through the leaves (yellow sitting, orange landing, blue up in the sky), also on the map. Only in debug mode the maps show the other players too, and holding Tab shows a map of everything, whether you are dead or alive |
| H / P | Manual (abilities, keys, the games and scoring; also on the start screen) / pause (pause only works when playing alone) |

## How the design doc rules map to the game

| Rule | In the prototype |
| --- | --- |
| Blooms | Flower hunt has no arena, totem or timer. Flowers grow in blooms (six on the usual map): circles of 20 m radius that travel at 1.5 m/s from one dry place with bushes to the next, 60 to 140 m away. They repel each other: one that comes within 45 m of another (between their middles) turns away, so they never overlap. They are not on the map and have no ring: only their flowers show where they are |
| Flowers | Flowers only grow on the ground the front edge of a bloom has just reached: one every 0.9 s, in a bush whenever the edge reaches one (about a third of them), however many players are in it. Picked and trampled flowers do not grow back, and flowers the bloom leaves behind wither. A bloom nobody picks in has about 23 flowers |
| Watching others pays | Whoever is picking shows where a bloom is. Following them earns you flowers, and costs them little while there are at most four or five of you |
| Crowded blooms | A bloom grows enough for four to five players. More of them share the same flowers: with bots, each earns about 220 coins a minute with 5 players, 140 with 8 and 110 with 10 (×1) |
| An island | The land ends at a beach, and the sea is all around it: nobody walks into it. Streams run down to the sea, with bridges, also to any piece of land that would be cut off. So a town can be in the middle or at the edge. Around the zones with canyons there is no sea but a canyon, 26 m wide, with more desert on its far side where nobody can come; in the full world the sea of its neighbours falls into it |
| A mountain | One in each safe and each dangerous zone, about as wide as a flower hunt (32 m from top to foot) and 25 m high, a third of the way from the middle to the shore. All streams of its zone spring on its sides and flow north, south, east and west; in the full world one or two of them flow into the next zone, and joins a stream there. Anyone can walk over it, slowly, and so around the springs without a bridge. Bare rock with snow in the Meadows, a volcano in Frozen Hell. Midland has none: its canyons cross in one spot and run from edge to edge |
| Bloom finding ritual | B, then the last number: keep still for 3 s (6 Sixth sense), and a compass points to the middle of the nearest bloom for 10 s, following it as it moves. Anyone can do it, any time. Bots do not use it |
| Flower finding ritual | B, then the number after Find a bloom: keep still for 3 s (5 Sixth sense); for 15 s a compass and a beam lead to the nearest flower, however far, and on to the next when it is gone. Bots do not use it |
| Open to all | Anyone can pick, with nothing to start. Sprinting over a flower in the open tramples it |
| Rewards | 20 coins per flower you pick, which takes 2 s |
| No killing in sports | Picking flowers has no contact between players. Fighting happens through the quest totems instead |
| Main skills: Sight, Sixth sense: quests, Running | 12 skill points to spend before playing. Sight sets how far you see flowers (and bush-hidden ones) and notice totems, Sixth sense the size and refill speed of the Sixth sense bar and the reach of its spells, Running sprint speed and stamina |
| Coins visible on every player | Shown on name tags and the leaderboard |
| Death and the ghost walk | Anyone hit by a sword or an arrow becomes a ghost where they fell. Ghosts drift through the living, cannot pick or fight, and find their way (Sixth sense helps) to one of the revival totems (twelve on the usual map, so the nearest is about 40 m away); each has a few charges, and moves elsewhere when they run out. A revived player cannot be hit for 3 s |

## Telekleptomania

| Topic | What it does |
| --- | --- |
| Idea | One player sneaks around with a coin magnet on their head, which pulls the coins out of everyone's pockets from a distance. The others try to catch them, anywhere on the map. The rules and numbers are in `src/sim/crown.ts` (the code still calls the magnet a crown) |
| Taking it | E at the magnet, on the ground or on the head of someone you see. For 8 s nobody can see you: a head start |
| Stealing | Every 2 s it takes coins from everyone alive within 20 m, more the closer they are: up to 20 each (`COINS_PER_CROWN`, times what risky games pay in the zone) from right beside them, evenly down to nothing at 20 m, and never more than they have. Bystanders too. It makes no new coins. Nothing during the head start |
| Being robbed | Coins fly out of your pockets, and a warning says how fast: that tells how close the thief is. Who sees the thief sees the coins fly to them; for others they just go up |
| Loot | Whoever takes the magnet off the thief's head also takes all they stole with it, in every zone. If the magnet disappears or falls, the thief keeps the loot |
| Glint and dash | After 8 s, and then sooner each time (down to every 4 s), everyone sees the wearer for 1.5 s, and the map and compass keep showing where that was. Then nobody sees them for 1.5 s: time to dash somewhere else |
| Moving | There is no area to stay in: the wearer can go anywhere. They sneak at 90% of walking speed (others: 80%) and otherwise go at 85% of the usual speeds. More than 8 s within 5 m of one place steals nothing until they move on |
| Finding | The usual sneaking rules, but quicker: keep looking right at where they are for 1.5 s |
| Losing it | Getting on a bike or dying drops it. From when it is first taken it lasts 5 minutes, however often it is stolen. Then it disappears, and 8 s later a new one comes up elsewhere, at least 50 m from every living player if there is room |
| Bots | Know only what they see. Seekers fan out and circle bush after bush, always moving, and run to a glint. With the magnet they dash far away while unseen, run from whoever sees them, and otherwise slip from bush to bush, to about 6 m from someone with coins |
| Playtest | `Telekleptomania` in the Playtests menu starts you about 30 m from a coin magnet, with seven bots with 500 coins each further off on all sides |

## Golf

Cross-country golf: everyone hits their own ball at the same time towards the same flag, and the first in the hole wins. The rules and numbers
are in `src/sim/rules/golf.ts`, the bots in `src/sim/golfer.ts`, the keys and texts in `src/golfing.ts` and the looks in `src/render/golf.ts`.

| Topic | What it does |
| --- | --- |
| Course | One in each zone: a tee and a flag 100 to 150 m apart, on dry, flat and open ground. Both have a light that is seen from afar: the tee's stands out until you have a ball, then the flag's does |
| Joining | E at the tee gives you a ball, next to the others and as far from the flag. The first one starts a countdown of 15 s; then everyone tees off. Latecomers can until the first ball is in |
| Swinging | At your ball, hold F or the left mouse button to swing back (full power after 1.1 s, then down again) and let go to hit. The camera sets the direction and the height; tilted down at the ball it is a putt. A full shot flies about 34 m and ends about 50 m on |
| The ball | Bounces, rolls, slows down in grass and leaves, and comes off trees, boulders, buildings and players. In water, lava or a canyon it is gone, and after 3 s it lies where it was hit from. Within about a meter of the hole a slow ball drops in |
| Sabotage | Balls knock each other away. A stone from the slingshot breaks off a swing. Players in the way stop a ball |
| Pay | 200, 120 and 80 coins for the first three, and 40 for everyone else who finishes: fixed amounts, whatever the number of players (competitive safe, so times the zone's pay). Nobody loses coins |
| The end | 30 s after the first ball is in, or when all of them are. A hole nobody finishes ends after 4 minutes. A ball that is not hit for 75 s is taken away |
| Moving on | The flag is the next tee, with a new flag 100 to 150 m on. After 3 holes, a hole nobody finishes, or 2 minutes without anyone at the tee, it moves at least 80 m away |
| Map and screen | The map shows the start (a big ball on a tee, faded once you can no longer join), the finish (a smaller flag) and your own ball, never the balls of others: those would show where they are. Arrows point to your ball and the flag |
| Playtest | `Golf` in the Playtests menu starts you at a tee, with five bots on their way |

## Pigeon shoot

| Rule | In the prototype |
| --- | --- |
| Flocks | Three flocks of pigeons at a time on the usual map (zones set their own number), each in a large wooded area: a radius of 34 to 42 m, against 20 for a bloom, because you shoot from a distance. No totem and no start: a flock lands by itself, and the area shows on the map only while a flock is there, and nothing on the ground marks it |
| Coming and going | A flock stays about 3 minutes (`FLOCK_STAY`, give or take a quarter), then flies off. Once it is gone, or wiped out, the next one lands 20 s later (`FLOCK_GAP`) in trees at least 120 m away (`FLOCK_MOVE_MIN`), 30 m clear of the blooms if it can (`FLOCK_BLOOM_ROOM`; no further, since the furthest place is nearly always on the shore), with its whole area on land |
| Pigeons | 48 pigeons (`PIGEONS_PER_SHOOT`) sit on top of the tree crowns, spread over the trees within 16 m (`FLOCK_SPREAD`) of a middle one, at most two per tree (`PIGEONS_PER_TREE`; three where a spot has too few trees). Next to the 6 m spook range that leaves room for at least three spooks that don't overlap: while the pigeons around one shot are up, players shoot at others. Three good shooters who shoot together need about a minute to clear a flock |
| Scatter | A stone or arrow that hits a pigeon, or passes within 1.8 m of one (`NEAR_MISS`), scatters the pigeons within 6 m of it (`SPOOK_RADIUS`; not the whole flock) into the sky for 4 s (`SKY_SECONDS`), where nothing can hit them; one that goes wider leaves them be. Then each lands in a tree with room within 10 m of where it sat (`LAND_NEAR`), so the flock stays spread out. Sprinting within 10 m or walking within 3.5 m of a pigeon scatters it and those within 6 m of it too |
| Volley | Shots let go within 0.25 s (`VOLLEY_WINDOW`) of the scattering shot (that one too) still hit the pigeons that shot sent up, as they take off (they rise slowly at first; a volley stone counts within 1.8 times the usual hit radius). Alone you get at most one pigeon per scatter; a group shooting together gets one each |
| Slingshot | Everyone holds one when they carry nothing else. Quick to draw (0.45 s, a shot a second). The stone flies in an arc and is at the height you aim for when it gets there. Stones kill nobody, but stun a player they hit for 0.7 s (`STUN_SECONDS`): no moving, attacking or picking, and whatever they were doing breaks off. Then 2 s (`STUN_IMMUNE`) before the next stun works. A raised shield stops stones. A bow can shoot pigeons too (bots hunt only with the slingshot). With a melee weapon (a blade or the shield, which take the slingshot's place) you cannot hunt |
| Aiming | The heading is yours; look up to tilt the shot (a crosshair shows where it goes). When a pigeon is close to your line of aim, the shot goes to its height (where a flying one will be by then) |
| Rewards | 10 coins for a pigeon in a tree (or taking off in a volley), 20 for one landing, to whoever hits it |
| Main skills: Ranged attack, Sneaking, Sight | **Sight** sets how far away you can make out a pigeon among the leaves (28 m plus 6 m per rank; one in flight is always easy to see). There are no Ranged attack or Sneaking skills yet: aiming is up to you, and sneaking means walking slowly instead of sprinting |
| Interference | Shoot first and the flock is up before the others let go; sprint through the trees to scatter it |

## Herding

Herds of five deer hop and graze on the land. There is no totem: whoever finds a herd can play. The rules live in `src/sim/herding.ts`.

| | |
| --- | --- |
| Noticing | Within 10 m a deer hears anyone who does not sneak. Within 15 m it sees anyone move, sneaking or not, except in the 60° right behind it; it runs once it saw 0.6 s of movement since it last had nobody in view, so there is time to freeze when it turns. It does not see who keeps still while sneaking. At 4 m it notices anyone: too far for a sword (3.3 m with its lunge) or an axe (3.5 m), but not for a spear (4.8 m). It warns the herd within 12 m. A herd faces about the same way and turns every 8-16 s. Surrounded, deer stay until someone is within 10 m. While you sneak within 15 m, a deer that looks your way has its head up, the others have theirs down. Alone, a careful simulated player who moves only behind their backs gets a deer about 80% of the time within a minute with a bow, 25% with a spear and never with a sword; from anywhere else, or walking, never |
| Running | A deer runs from any player it notices, 35 m far at 14 m/s: faster than a sprint or a bike. It takes the middle of the widest gap between the players within 22 m |
| Cornered | When no gap is wider than 150° it darts about, up to 2.5 m at a time at 5 m/s, to where it has the most room. It breaks out once a gap reaches 178°. Two players always leave 180°, so this takes three |
| Killing | Any blade or bow, but no shield. A slingshot's stone makes the herd run away from the slinger; deer do not dodge stones. A shot is lobbed to come down at the deer (or player) closest to the line of aim. An arrow from within 5 m (10 m at a deer that did not notice anyone yet) flies right at it (when aimed within 1 m of its middle) and it cannot dodge it. Players with bows who just walk in from all sides never get it with one or two, 56% of the time with three, 84% with four, 92% with five. Missed arrows kill whoever is behind the deer |
| From afar | It hops 1.6 m aside for the arrow that would hit it first, then cannot dodge for 0.3 s. A lone archer practically never hits; three shooting together from different sides hit about 70% of the time |
| Pay | 60 coins (×1) to every player within 22 m of the killed deer, and to archers whose arrows it dodged in the last 2 s |
| Bots | Socialites form teams of three to five (`HerdTeam` in `src/sim/ai.ts`), with at least one who has a bow or a blade. With fewer than two such socialites a herd, one with the coins buys a bow (`armHunter`). They invite humans, whose bow or blade counts too (see Emojis) |
| Playtest | `Herding deer` in the Playtests menu |
| Measuring | `TUNE=1 TUNE_ZONE=start npx vitest run test/herding.test.ts -t measure` prints what 40 bots kill and earn |

## Wolves

Wolves come for a town with a stable, in a zone with `games.wolves` in `src/sim/zones.ts`: how many there are in a pack, 4 in Midland, 6 in the Blooming Desert, 7 in the Ashlands and 10 in the Fire Jungle. The zone needs `droves` too, or no stable can stand there. The numbers are in `src/sim/wolves.ts`, the rules in `src/sim/rules/wolves.ts`.

| What | How |
| --- | --- |
| When | The first pack 150 s after there is a stable, the next 300 s after the last is gone. It stays 150 s, and runs off after that, or as soon as there is no stable |
| Howl | The owner of the stable and everyone within 130 m hear and read that they come |
| The stable | Every 60 s of gnawing (by all wolves together) takes one of its 3 hits |
| Players | A wolf goes for anyone it sees within 14 m (6 m if they sneak), two wolves at most for one player. It runs 7.4 m/s: faster than a sprint |
| A bite | Holds someone for 3.5 s and kills them then, unless someone else hits the wolf. Blows and arrows do no harm to who it holds. A raised shield keeps it off |
| A stone | Makes it let go, and run for 3 s. For the next 12 s it minds stones only when it has hold of someone |
| Pay | 50 coins for each wolf, times the zone, to everyone alive within 22 m of it |
| Walls | No wolf passes a wall or a gate, open or not. They find any gap. Around a closed ring they prowl until they leave |
| Bots | `src/sim/wolfGuard.ts`. See *Wolves* in `docs/how-the-ais-work.md` |
| Playtest | `Wolf attack` in the Playtests menu |

## Cattle drives

As long as a stable stands in the Meadows, the Blooming Desert, the Fire Jungle, Midland or the Ashlands, every few minutes a herd of 60 cows crosses that zone from one side to the other, and a guild can drive it to the stable. The numbers are in `src/sim/cattle.ts`, the rules in `src/sim/rules/cattle.ts`.

| | |
| --- | --- |
| Stable | 500 coins (`src/buildings/stable.ts`), Z, then Y. Without one in the zone no herd comes. It can only stand in a zone with cattle (the Meadows, the Blooming Desert, the Fire Jungle, Midland or the Ashlands), has no upkeep, takes 3 hits (150 to a devil), and lightning does it no harm. Its owner earns nothing by it |
| Coming and going | The first 90 s after someone built the first stable, the next 300 s after the last cow is gone. They walk about 300 m, past the towns, at 1.9 m/s, over the bridges: about four minutes. Nothing announces them. After 10 minutes the cows mind nobody anymore and run off |
| Seeing them | From 45 m on the ground, and from 130 m on a watchtower or a zeppelin (their dust rises 9 m). The line at the top and the map only tell about cows within 45 m or in your binoculars |
| Calling the guild | The horn of a watchtower blown within 25 m of a cow says in the guild chat that there is cattle, and where |
| Pushing | A cow walks (3 m/s) away from anyone within 7 m; 3 m if they sneak, 9 m if they run. Those around it within 5 m feel a push 2 s later, and after 3 s without one a cow goes on its way. Whoever runs within 5 m of a cow makes it bolt: 2.5 s at 7 m/s |
| Breaking out | In each herd 30 to 80% of the cows are nervous. One that has had someone within 5 m for 0.5 to 2 s in all breaks out: it runs, minds nobody anymore and is lost. That takes 1 s off the nerves of nervous cows within 5 m of it. So whoever stays between 5 and 7 m away drives cows without losing them |
| Home | Within 12 m of a stable, whoever built it. Pays 50 coins (×1) a cow, shared by everyone who pushed a cow of the herd in the last 60 s |
| Killing one | An arrow or a blade kills a cow. That costs the killer 100 coins (*karma*), or all they have; nobody gets them. Cows within 7 m of it bolt. A stone only makes cows bolt |
| Fences | `I`: 4 m for 5 coins, for 8 minutes. Only cows mind them. The same key takes down the piece in front of you. A cow that bolts or breaks out goes right through |
| Bots | `src/sim/drover.ts`. See *Driving cattle* in `docs/how-the-ais-work.md` |
| Playtest | `Cattle drive` in the Playtests menu |

## Bull chases

Every few minutes a bull stampedes across the Meadows, and pairs on bikes hunt it: one rides, the other shoots from the back. The numbers are in `src/sim/bull.ts`, the rules in `src/sim/rules/bulls.ts`, the looks in `src/render/bulls.ts`.

| | |
| --- | --- |
| Coming and going | The first 150 s after the start, the next 240 s after the last was dead or gone. It winds its way from shore to shore (1200 to 1550 m) at 8.6 m/s, past the towns, over the bridges and through fences: 140 to 180 s. Nothing announces it |
| Speed | Faster than anyone on foot (sprinting 7.8 m/s, seven-league boots 8.4), except on skates on a road (11.6), slower than a bike (10) |
| Seeing it | Like cattle: from 45 m on the ground, from 130 m on a watchtower or a zeppelin. The horn of a watchtower blown at it says in the guild chat which bull it is, and where |
| Sizes | Small, big and giant, as 4 : 3 : 2. Meant for 1, 2 and 5 pairs |
| Bringing it down | 8, 20 or 60 arrows in it at the same time. Each falls out after as long as its weapon needs for 17 shots (31 s for a bow), so one archer never has more than 17 in it. Stones and blades do nothing |
| Aiming | An arrow shot within 14 m of it and at most 2.2 m off the line (more for a bigger one) flies right at it, and harms nobody else |
| In its way | It pushes people aside, without harm |
| Meat | 2, 4 or 10 pieces around it, for 90 s. Hold `E` for 10 s, on foot: 300 coins (×1). Only one person can cut a piece at a time |
| Bots | `src/sim/hunter.ts`. See *Hunting bulls* in `docs/how-the-ais-work.md` |
| Playtest | `Bull chase` in the Playtests menu |

## Keep-up

Another sport game. Six keep-up fields stand on open grass (as many as shoot spots), each marked by a post
with a beach ball on top: violet when free, magenta while balls are in the air.

| Rule | In the prototype |
| --- | --- |
| Get a ball | Press E at the post. It tosses a ball up, to come down just in front of you; jump into it to serve it. The first touch pays nothing yet |
| Jump to touch | You only touch a ball by jumping into it (Space, about a meter high). Standing, it falls past you. One ball per jump |
| Touch | A ball you touch flies off toward where you face. On a keep-up field your character faces where the camera looks, so the mouse aims |
| Too far to catch yourself | Every touch sends the ball about 12 m in an arc of under 2 s. Whoever touched it last cannot touch it again, so you always need someone else |
| Bounces scatter | A bounce veers up to about 23° off where you face and flies 8 to 16 m, so the catcher has to read it and run |
| Catch | Pays the passer and the catcher the same: 4 coins each, ×2 for the second catch in a row, then ×3 at most. Each ball keeps its own streak |
| Several balls | The post hands out a ball every 1.2 s, so a crowd can keep several up at once. Two players can manage one, maybe two |
| Reserve | A post holds 12 balls. A ball that touches the ground is gone. When the last one is down, the post moves somewhere else, with a fresh 12 |
| Arenas stay open | Anyone except the last toucher may catch, including passers-by, and a devil can cut the catcher down |
| No landing mark | Nothing marks where a ball comes down: you read its flight. Each ball casts a shadow straight below it |

Bots play it too. The balls in the air are shared out among the bots on the field: the one coming down first
goes to the nearest bot, the next to the nearest of the others, and so on. A bot runs to where its ball comes
down, turns toward whoever stands about a pass away, and jumps a little late: at about the last moment a jump still
meets the ball, so it touches the ball low. A human who jumps in time meets it higher up and steals the catch. With more than two bots they compete: a bot without a ball races
another for one half the time, and otherwise plays for the return, a pass away from where a ball will be
caught. They get another ball from the post while there are fewer than one per two players. Bots never wait for
a human: a human who gets to the ball or the post first simply plays it. Bots misjudge where a ball lands by up
to about a meter and a half (less with good Sight, more when careless), and correct much of that as it comes
down: they catch nearly every ball, but now and then one gets past them. Keep-up needs company, so bots rarely start at an empty field; a human at a field draws
them in. The numbers live at the top of `src/sim/rules/keepUp.ts`.

## Totems and fights

Everyone carries a weapon, a sword or a bow (every other player gets each), from the start and again after every
revival. Anyone can kill anyone, but a kill only pays during a quest that rewards it. What it pays comes out of the victim's pocket, never more than they have (`Sim.takeCoins`): killing makes no new coins, so friends gain nothing by killing each other. The sword combo is a slash from the right (raised for 0.4 s: the telegraph), a quicker backhand from the left, then an overhead finisher with more reach; each strike lunges forward. The bow takes 1 s to draw, and its arrow flies in an arc under gravity, lobbed to come down at the distance of whoever is closest to your aim. Arrows can sail over heads and stop at trees, boulders and the ground. Carrying nothing else, you hold the slingshot: it stuns, but cannot kill. Weapon shacks sell others and the shield (see below).

| Totem | What it does |
| --- | --- |
| Devil (red) | Press E for a 60 s quest in which every kill steals 20% of the victim's coins, at most 100 (and a shack brought down pays 200). The totem gives no weapon. Devils wear little red horns. Everyone who stands at it goes along (see Packs of devils) |
| Angel (gold) | Press E for a 10 minute quest in which every devil you kill or disarm loses up to 60 coins to you. The totem gives no weapon or shield. Angels wear a halo |
| Nobility (orange) | Press E to seek nobility: 15 s later, everyone within 6 m without a quest is a noble for 5 minutes (see Nobility) |
| Revival (cyan) | Only ghosts see it. A ghost presses E to come back. It has a few charges (the orbs circling it) and moves elsewhere when they run out |
| Judge (black robe, white wig, scales) | Only ghosts see it. A ghost who can take revenge comes back to life here (see Revenge). Two on the map, half the devil totems; no charges: it never runs out or moves |
| Law (blue, a constable's helmet) | Stands for 3 minutes where someone came back who could have taken revenge. The first other player to press E gets that revenge quest (see Revenge) |

### Challenging the gods

There are two difficulties for cooperative games: the usual one, and the one within 80 m of a challenge totem for 5 minutes after someone pressed E there.
A challenge totem (a white temple with a thunderbolt) is a building: it stands nowhere until a player builds one, with Z, then C.
Harder means that it takes more players who work together. The numbers live in `src/sim/challenge.ts`, `herding.ts` and `cattle.ts`, the rules in `src/sim/rules/challenges.ts`, and the building in `src/buildings/challengeTotem.ts`.

| Game | Usual | In a challenge | Counts where |
| --- | --- | --- | --- |
| Keep-up | The last one to touch a ball cannot touch it: 2 players | The last two cannot: 3 players | the ball was served |
| Herding | Cornered when no gap is wider than 150°: 3 players. Blind behind its back | No wider than 112°: 4 players. Sees all around, and an arrow is sure from 5 m only | the deer is |
| Cattle | Cows mind a walker from 7 m; 30 to 80% are nervous | From 6 m, and 30% of the steady ones are nervous too | people took the herd on (nobody drove it for 60 s before) |
| Pay | ×1 | ×2, on top of the zone's | |

The totem costs 300 coins, has no upkeep, takes 3 hits (100 to a devil; the challenge ends when it comes down), and lightning does it no harm.
Challenging is no quest, and free, whoever built the totem: the difficulty is the price. Anyone alive can do it, and nobody can call it off. It does not last longer by pressing again. Bots do not build one, and leave challenging to people, but play along:
they wait for a third at a keep-up post, and a herding team of three leaves those deer alone. A keep-up post that is the only one around a
challenge totem stays within its reach when it moves, or gets its new balls where it is when there is no other good spot near.

### Revenge

Revenge is only reachable from the ghost world, and there is none on a devil: hunting players is what their quest is about. Nor does a devil get any on the angel who killed it. Whoever else kills you, a ghost can go to a judge totem instead of a
revival totem (T senses the way, for 8) and press E there: it comes back to life with a 5 minute revenge quest on
its killer, with a first 8 s glimpse of where they are. After that, Q (Sixth sense, 4) shows a compass to the
killer for 8 s. Killing the killer takes up to 150 coins from them; nobody else counts. The killer gets no revenge for that
kill (a later kill is a fresh one). The chance is gone when the ghost comes back at a revival totem, or when the
killer leaves; losing a duel gives none, since both agreed to it. Avengers wear the red headband, like duelists.
Bots take revenge too: a ghost bot rolls once per death whether it wants it (the aggressive most), then heads for a judge
totem it knows or senses the way to one, and on the revenge only goes after its killer, sensing them when the trail
goes cold. The numbers live at the top of `src/sim/rules/revenge.ts`.

**The law.** Whoever could take revenge but comes back at a revival totem leaves it to someone else: a law totem appears there for
3 minutes, for all the living to see. The first to take it, but not the victim or the killer, gets the same quest on the killer
as a revenge: 5 minutes, up to 150 coins from them, the compass, and a weapon if they have none. The killer is warned who comes, and why.

### Packs of devils

A devil totem takes a group. The moment someone presses E, everyone within 4 m without a quest is a devil, in one pack. There is no
countdown: anyone can press at any time, so a group only sets out together if all of them want to and wait for each other. A totem where
people wait is seen from three times as far. A pack member gets no coins for killing another, nor for a building of one of them. What another
building pays (200) is divided over the members alive.

Nothing else starts raids: packs go where the people and the buildings are, and in Frozen Hell that is villages. The quest lasts
2 minutes there instead of 1, for the walk, and there are five devil totems, each back 60 s after its pack set out. See
`src/sim/rules/packs.ts`, and `src/sim/raids.ts` for where bots go.

### Nobility

Nobility (it was the survival quest) is a quest for a group. Someone presses E at a nobility totem, which starts a 15 s gathering: a ring
shows around the totem, it is seen from three times as far as a totem, and bots within 70 m hear the call. When
the countdown runs out, everyone alive and without a quest within 6 m of the totem is a noble (nobody: it
fizzles), and the totem moves elsewhere for 120 s. For 5 minutes, every 5 s, everyone within 70 m of a noble pays the group up to
10 coins (more in dangerous zones), once however many nobles are close, and the nobles share it equally. No new coins are made: with nobody around, nobles earn nothing.
The dead, skeletons, other zones and passengers of a zeppelin pay nothing.
Nobles wear a crown and cannot sneak, and everyone always sees where they are: a beam of light stands over them, and they are on everyone's
compass. Whoever pays is told so. Dying puts a noble out, the others carry on. Anyone outside the group who kills a noble takes twice what the taxes brought that noble
so far, or all they have if that is less, with or without a quest (a devil gets its kill on top); killing a fellow noble pays nothing. A nobility totem is a quest totem
for the finding spell (T, then 5).

Bots join a gathering they notice (team players most), and as nobles they stick together: a human noble leads
if there is one, otherwise one bot; the others follow, run from anyone within 12 m, and get out of their fellows' line of fire.
With fewer than 4 people around to tax, the leader heads for the nearest village, up to 40 m from it; otherwise it gathers flowers.
Bots outside the group put nobles first, and form **gangs** (`AIDirector.gangs`): bots within 100 m of the nobles
roll once to join (pack hunters most) until the gang outnumbers the group by one.
The gang waits at a rally point 28 m from the nobles and attacks when it outnumbers them there
(or after 90 s, if it at least matches them), and regroups when it is outnumbered. The numbers live at the
top of `src/sim/rules/survival.ts` and at the top of `src/sim/ai.ts`.

### Duels

A duel starts with a ritual instead of a totem: press **B** and keep still for 3 s (moving, attacking or being hit
breaks it off). Rituals cost Sixth sense, paid when you start one: 3 for the duel ritual, 4 for the compass ritual. You then look for a duel. When someone else does too, wherever they are, both of you get a sword and a
duel of 10 minutes. **Friends only** limits the match to your friends who also look for a duel. Whoever kills the other
takes 150 coins from them (or all they have), so a duel is zero sum. The duel starts with a glimpse of where
the opponent is. After that, the compass ritual (keep still for 2 s) shows them for only 3 s. Nobody wins when time
runs out, or when a third player kills a duelist. Duelists wear a red headband. A duel is no quest: it runs in
the background (`Player.duel`, next to `Player.quest`), so you can call for one during a quest, and take quests,
join nobles or hunt pigeons during one (a lent sword turns back into the slingshot where a flock is, and back again outside). A kill can pay
both the stake and a quest's reward. Bots keep it simple: in a duel they take on nothing else. Who a friends-only seeker
accepts stays on the host and is not sent to guests. Bots call for duels now and then, answer open calls, and only
see their opponent within 60 m: further away they use the compass ritual like a human. The numbers live at the
top of `src/sim/rules/duels.ts`.

### Finding totems

Totems (like the game spots) have no light beams, and nothing on the screen tells you where they are: finding one is a small celebration
(a chime, sparkles and a "You found a devil totem!"). You notice a totem within 28 m plus 2 m per Sight rank, and
from then on it is on your map, where you last saw it, until you come back and find it gone.

Sixth sense is a bar, like stamina (8 plus 1 per rank, refilling 0.3 plus 0.05 per rank per second). Sensing a flower
(Q) costs 5. The totem finding spell (T) costs 5 for any quest totem or 8 for a devil or angel totem, and shows a
compass to the nearest one for 30 s plus 3 s per rank; it ends when you are within 8 m, and moves on to the next
one if someone takes yours first. A ghost senses the way to a revival totem for 4. Sensing your friends (G) costs 3
and shows a compass to each friend in the game for 20 s plus 2 s per rank. The
numbers live in `src/sim/skills.ts`.

### Friends

Every browser makes a friend code (a UUID) the first time the game starts and keeps it in `localStorage`, along
with the list of friends' codes you added (under **Friends** on the start screen). Friendship is one way: adding
someone's code lets you sense them. Their code never goes over the network: a player joins with a tag, a hash of
their code, and sensing sends the tags of your friends. So seeing a player in a game is not enough to friend them;
you need the code they gave you. Clearing the site's data makes a new code. See `src/friends.ts`.

A devil or angel totem moves somewhere else when its quest is taken and returns 15 s later. Quests end when the
time runs out, or when you are killed; a devil's also when they are disarmed. The numbers live at the top of `src/sim/rules/totems.ts`.

### Revival totems and their charges

Two numbers set the revival totems, each for its own goal:

- **How many**: the map's area. A ghost should have one about 40 m away (`REVIVE_DISTANCE`), and a ghost at a
  random spot is about 0.44 · √(area / count) from the nearest, so a map of 320 × 320 m has twelve, and one of 400 × 400 m nineteen.
- **How many charges** a totem gets when it appears: the crowd. A totem moves elsewhere when its charges run out.
  The number of ghosts (averaged over 45 s) divided by the number of revival totems is about how many ghosts walk to
  one totem during one ghost's walk, so a new totem gets ceil(K · ghosts / totems) charges, at least one. The aim
  is that a ghost walks to 1 or 2 totems before it comes back (some it heads for are used up before it gets there).
  K (`REVIVE_CHARGE_FACTOR`, now 12) is tuned with `npm run tune:revive`, which plays bot games of 10, 30 and 60 bots
  for a range of K and prints the totems walked to per revival (`TUNE_K` and `TUNE_BOTS` pick others). It takes about
  10 minutes; rerun it when ghost speed, the map or the bots' choice of totem change. A quicker check of one 40-bot
  game is part of the normal tests.

The orbs circling a revival totem show its charges.

## Contracts players make for each other

`src/sim/contracts.ts` (numbers), `src/sim/rules/contracts.ts` (rules), `src/contractMenu.ts` (the J menu). They run in the background, next to a totem's quest.

| Rule | Detail |
| --- | --- |
| Protect | Hangs on a building or a player within 6 m of the creator (their own building: from anywhere; or themselves). It pays by the minute while it stands or lives, shared equally by whoever has it at that moment: one protector alone gets all of it. If it is destroyed or killed (lightning too), each of them pays the creator the stake, unless the creator did it |
| Kill | The creator carries it. The target is anyone they see within 60 m, or whoever killed them last. The first of those who took it to kill the target gets the reward. Q shows them the target (4 Sixth sense). The target is warned once it is taken |
| The creator sets | The reward or the pay a minute, the stake (up to 1000 coins each), the duration (1 to 10 minutes, from when it is made), and how many players can take it: 1 to 10, or any number for a kill. Protectors share the pay, so the limit sets the least each of them gets (pay ÷ limit, shown before you take it), and the creator sets aside the same whatever the limit. A place comes free only when a taker leaves the game. At most 5 contracts each |
| Coins | Set aside at once: the creator's when making it, the stake when taking it. The rest comes back at the end, also when someone leaves |
| Bots | Where there are 3 or more devil totems, a bot pays for the protection of its shops (`BOT_PROTECT`). A bot that comes back without revenge sometimes puts a reward on its killer (`BOT_BOUNTY`). Armed bots take a contract they see within 50 m if its price is worth it; a protector stays within 16 m and fights devils and whoever hits it |

## Shacks, weapons and the shield

| Rule | Detail |
| --- | --- |
| Players build the shacks (`src/buildings`, `src/sim/shacks.ts`) | None stand on the map at the start. Z opens the building menu; a see-through shack then shows where it will stand (2.8 m in front of you), the wheel or Z turns it, F or a click builds it. It costs 400 coins, and needs fairly level, clear, dry ground, 8 m from other shacks and 4 m from totems and posts |
| Four buildings | Smithy (orange gable roof, chimney): sword, spear, great axe, shield, sword and shield. Bowyer (open stand, pointed green roof): bow, longbow, crossbow. Cobbler (round hut, teal roof): boots. Vehicle shop (hangar, round blue roof): bikes, wagons and zeppelins. (The market is under *Shops and clothes*) |
| The builder's share | 17% (`SHACK_SHARE`) of what others spend there, at a smithy or bowyer 75% (`WEAPON_SHARE`), in coins; it adds up over sales and is paid in whole coins. Nothing for what you buy at your own |
| Shop upkeep | The owner pays 8 coins a minute (`SHOP_UPKEEP`) for each shop, straight from their pocket, wherever they are, also as a ghost. When they cannot, they are warned, and it falls apart 60 s later (`SHOP_GRACE`) unless they have the coins by then; so does the shop of someone who left. Neutral shops have none. The rules are in `src/sim/rules/shops.ts` |
| Lightning | Burns down shops only. Waypoints, teleporters, town squares, map tables, watchtowers, revival totems, challenge totems, hovels, stables and monuments it does no harm |
| Hits | Any blade or arrow from anyone but the builder takes one of its 3 hits; a shop in a town takes 8 (`TOWN_SHOP_HITS`), but lightning still burns it with one bolt. It looks worse after each (`src/buildings/models.ts`) and does not mend. A devil who brings one down gets +200: less than it costs, so building one for a friend to wreck never pays |
| Only for the living | Ghosts do not see shacks and float through them. They are on the minimap and the big map (on a map table) as little houses (a white rim: yours) |
| One thing at a time | What you buy takes the place of what you carry, and is yours until it wears out or you die: coming back to life, you have only the slingshot. A duel's lent sword stays in hand until the duel ends, then you hold what you bought |
| Dropped weapons | When someone dies, the weapon they carry has a 50% chance (`WEAPON_SURVIVAL`) to drop where they fell; otherwise it breaks. Anyone alive picks it up with E, and what they carried is left in its place. It is gone after 60 s. Something lent (a duel's sword) and the slingshot never drop. Bots with only the slingshot pick up a usable weapon within 30 m, unless they are off to a pigeon shoot |
| Prices (`src/sim/weapons.ts`) | Sword 10, bow 25, spear 50, great axe 70, longbow 55, crossbow 75, shield 50, sword and shield 60 coins |
| Weapons wear out | 5 minutes after you buy one (`WEAPON_LIFE`) it breaks and you are back to the slingshot; not during a swing or a duel, and one bought in a duel fought with a lent sword stays new until the duel is over. The status line shows the time left. Buying the same one again gives a fresh one. A dropped weapon stays as worn as it was |
| The shield | F raises it, holding F keeps it up. While it is up it stops blades and arrows from the front (half-angle 1.3 rad), and you move at 45% speed. Raising it into someone, or walking into them with it up (0.6 m edge to edge), knocks their weapon away: they have only the slingshot until they buy one, pick one up or die. A shield cannot take a slingshot. A shield cannot kill. Disarming a duelist ends the duel with no winner. An angel who disarms a devil is paid as for a kill (+60). A disarmed devil stops being a devil: their quest ends at once (other quests go on) |
| Sword and shield | One item, bought at a smithy. Left click or F swings the sword (the same combo), holding the right mouse button raises the shield (`block` in the input). It blocks and slows like the shield, but knocks no weapons away, and no shield can knock it away. After lowering it, 0.3 s (`SWORD_SHIELD_LOWER`) before the next strike |
| Bots arm too | Once per life a bot with no quest, three times the price in coins and a shack that sells it within 60 m may buy a weapon its personality likes (lone wolves: spear, axe, crossbow; the others: longbow or shield; all aggressive ones: sword and shield). A bot that was disarmed, or whose weapon wore out, walks to the nearest shack and buys what it can pay for. Shield bots raise it within 4 m of their target and walk into them |
| Bots think in a fight | With a blade and no shield, a bot sneaks up on someone with a bow or crossbow from 32 m (`STALK_FROM`), around their line of sight and toward their back, and rushes the last 4.5 m. Once they have looked at it for 1.5 s or draw at it, it zigzags toward them instead, and it runs straight while they reload. A gang attacking nobles does not sneak. With a shield (alone or with a sword), a bot does not sneak but raises it against a drawn bow, an arrow about to land or a swing, 0.2 s after it starts, if it is quick enough: one roll of its reflex (0.7 on average) per attack |
| Bots build | Until there are enough for the crowd (`playersPer` in `src/buildings`: a market per 40 players, a smithy and a bowyer per 20, a cobbler per 13), and not within 60 m of one of that kind. They leave the place of a lost one open for 3 minutes (`REBUILD_WAIT`), so humans slowly take over by filling the gap first. Shacks of humans count too. In the start zone they build them together, in villages (`keepers.ts`) |
| Bots shop | A living bot between two games, or looking for flowers without a clue, visits a market within 80 m at most every 2 minutes, and buys clothes or a song for at most a third of its coins. Ghost bots shop on the way to a revival totem |
| Bots wreck | A devil bot goes for a shack or teleporter within 60 m unless a victim is within 10 m; it leaves waypoints alone |

### Roads and teleporters

Players build roads (`src/sim/roads.ts`) out of waypoints, which are buildings like the shacks:

| Rule | How it works |
| --- | --- |
| A road is faster | 25% (`ROAD_SPEED`) for all the living, on foot and by bike, not while sneaking |
| Price | A waypoint 30 coins, plus 1 coin per meter of road to each waypoint it is connected to (at most 60 m away, anyone's). While placing, digits turn the road to each waypoint in reach on and off |
| Curves | A road leaves a waypoint along the closest of its four ways, so turning the waypoint shapes the curve, and bends around trees and boulders. Dense woods stop it |
| Clearing | Boulders and bushes that a road or the paving of a waypoint still touches are gone as long as it is there (`RoadNet.clearLand`), for everything in the game: walking, arrows, hiding, the bots' ways and the map. They come back with the road gone, so nothing can be built where a boulder was. Trees stay |
| Rivers and canyons | A road cannot cross one, unless a bridge is close to its way: then it goes over that |
| Coming down | 3 hits on the signpost, or no upkeep left; its roads go with it. Storms do a waypoint no harm. A devil gets +15 |
| Upkeep | A waypoint uses 1 coin every 20 s (`UPKEEP_EVERY`), after the first 5 minutes (`UPKEEP_FREE`), which are in its price. Without coins it falls apart; its owner and whoever paid are warned a minute before. The rules are in `src/sim/rules/waypoints.ts` |
| Paying ahead | E on a waypoint: anyone alive, for anyone's, as much as they like. Each tick uses a coin of a random player who still has some in it |
| Unused upkeep | Goes back to those who paid when the waypoint comes down, and to a player who leaves the game (the waypoint loses it). Teleporters have no upkeep |
| In the game state | Only the waypoints and which ones they are connected to: every browser works out the same course from those and the land |
| Teleporters | 1500 coins each. A waypoint that is also linked to one other teleporter, at any distance: hold E on it for 1.5 s. If one falls, the other can be linked to a new one. A devil gets +200 for one |
| Bots | They lay roads from the middle of their villages: to games close by, and then a web of roads around the village, that reaches furthest towards the other towns, until the towns are joined. They walk along a road when that is quicker (seldom: see *Prices and villages* in `balanceGuide.md`). They put 30 coins at a time in their waypoints, and in those joined to their village, when less than 3 minutes are left. They do not use teleporters |

### Revival totems of players

| What | How |
| --- | --- |
| The totem | 300 coins, built almost anywhere; no upkeep, no harm from lightning, 3 hits, +100 for a devil (`src/buildings/revivalTotem.ts`, `src/sim/rules/revivers.ts`). Both ghosts and the living see it. Solid for the living only |
| Coming back | A ghost within 2.5 m presses E, as at a revival totem in the wild, and leaves its revenge to the law just the same |
| Who | The owner chooses, with E at it: everyone, their guild (the one they are in now), or only they themselves. A new one is for the guild if its builder is in one, otherwise for everyone |
| Price | The owner sets it: 0 to 100 coins, 10 at first. The owner gets all of it and pays nothing. A ghost never pays more than the price it saw |
| Lives | 5 for everyone together, a fixed number; one comes back every 60 s |
| Owner gone | Someone who left the game for good: it is for everyone, and free |
| Bots | A ghost uses one within 80 m that it may use, when the walk is shorter than to one in the wild that it knows; a coin counts as 2 m. Bots do not build them |

### Guilds

| What | How |
| --- | --- |
| A guild | A group of people with a name (at most 30 characters, no two the same). It may own towns, but does not need one. It ends when it has neither members (those who are away in a saved world count) nor towns (`src/sim/rules/guilds.ts`, `src/guildPanel.ts`) |
| Founding | U, anywhere, for free, by someone in no guild. Towns they built that are of no guild become the guild's |
| Joining | For free, within 8 m of a living, not sneaking member, or within 3.5 m of the middle of a town square of the guild (U, or E at the square). One guild at a time |
| Bots | A bot that builds a town makes a guild of it. In Frozen Hell bots are in the guild that owns the village they belong to; elsewhere only the builder is |
| Sides in Frozen Hell | Who is in a guild with a town there belongs to that town. Others belong to where they shop (`src/sim/rules/war.ts`) |
| Chat | Enter: a line of at most 120 characters to everyone in your guild, wherever they are, also as a ghost (`src/chat.ts`). It fades after 12 s; while you type the last 10 stay. The last 30 of each guild are kept. One line per half second. Muting someone works on your own screen, for as long as the game lasts. The lines go to every browser in the game, which shows only those of your guild: not a place for secrets |
| Horn | The horn of a watchtower within 45 m of a town square puts one line in the chat of the guild that owns it: how far and which way from the town to look |
| Shared coins | Whoever founds a guild ticks which kinds of income (games, trade, buildings, contracts, loot) and of expenses (building, upkeep, gear, fees, hiring, market, monuments) it shares; at first none (`src/sim/shares.ts`, `src/sim/rules/guildMoney.ts`). It cannot be changed later. People see it in the guild window before they join |
| Bank | Shared income goes in, shared expenses come out, and whoever spends pays what it is short. Nobody else's pocket is touched. Bots do not share. Never shared: the coin magnet, nobles' taxes, donations, stakes of contracts. Spending 25 coins or more from it is told in the guild chat |
| Where it is | At the oldest town square of the guild. Whoever brings that down takes half (`BANK_LOOT`), unless they are in the guild; the rest moves to its next town. Without a town nothing is shared, and what is in the bank waits |
| Putting in, paying out | U: anyone puts in 10, 100 or 1000 coins. A payout takes the votes of more than half of the people of the guild who are in the game, and gives everyone as much, also those who are away from a saved world. Who leaves the guild leaves the bank behind. The bank of a guild that ends is gone |
| Coins that come back | Unused upkeep of a waypoint goes back to the bank or the player it came from; what a contract did not pay, in the proportion in which they paid for it |
| Name tags | "your guild" stands behind the name of whoever is in your guild |

### Towns

| Rule | Detail |
| --- | --- |
| Town square | 200 coins (`src/buildings/townSquare.ts`, `src/sim/rules/towns.ts`). Whoever builds it names the town: at most 24 characters, and no two towns have the same name. That is the only way a village gets a name |
| Profit | Every shop within 20 m earns its owner 5% more on each sale, whoever built the square. Customers pay the same. A shop there takes 8 hits instead of 3 |
| Owner | The guild of whoever builds the square, if any. It stays the guild's when the builder leaves the guild |
| Distance | Town squares keep 50 m apart |
| Roads | It is a waypoint too: roads run to it |
| Coming down | 3 hits; lightning does it no harm. It has no upkeep. A devil gets 100. The name goes with it |
| Bots | Whoever has a shop in a village of two or more, and 600 coins, builds one in the middle, with a name from a list |

### Hovels

The houses of a town, close around its market square.

| Rule | Detail |
| --- | --- |
| Hovel | 30 coins (`src/buildings/hovel.ts`, `src/sim/rules/hovels.ts`), Z, then I; after one you go on placing the next. Anyone may build them for any town. Its builder pays 1 coin a minute of upkeep, in the same way as for a shop |
| What it does | It makes goods for other towns: four hovels fill one crate a minute, and every town at the end of a road wants that many (see *Trade*). The owners of the hovels share 20% of what each crate brings |
| For its own shops | With each of the first four hovels, the goods in all shops of the town cost 1% of the usual price less, and whoever owns the shop keeps that. And every three hovels that work for other towns take a coin off the upkeep of every shop in the town (8 a minute), so a big town can keep shops that sell too little elsewhere |
| How many | Four for any town, and four for each town it trades with; twenty count, however many players there are. More do nothing, until some are lost |
| Where | 7 to 19 m from the town square: the market square stays free, and all are within the usual ring of walls (22 m). There is room to walk between them: 4.5 m from middle to middle, also to other buildings, and 2 m from trees and rocks |
| Streets | Four lead to the square, one on each side of it, where roads arrive. Hovels stay out of them: 3.2 m from the middle of a street to the middle of a hovel. So a town keeps room for several roads |
| Coming down | One hit; lightning does it no harm. A devil gets 20 |
| Without a town square | It does nothing, until there is a new one close enough |
| On the map | Little roofs, under the signs of the other buildings |
| Bots | For a town with two shops or more, as many as it has work for, after leaving the place open for 3 minutes, also that of each hovel that was lost (`src/sim/hovels.ts`). They build in rows around the shops. In a town where five or more work for others (so with two towns to trade with), bots build one of every kind of shop, also if there are enough elsewhere |

Nothing forbids or prevents that a raid takes the shops too. But hovels stand around them and come down with one blow, a shop in a town takes eight, and devils pick what
costs them the least time. The *Hovels and a raid* playtest shows it.

### Town walls

| Rule | Detail |
| --- | --- |
| Pieces | Walls are built in pieces of at most 4.8 m that snap together (`src/sim/walls.ts`, `src/sim/rules/walls.ts`), in a ring 22 m around a town square, or elsewhere from 20.4 to 36 m from it. Z, then O: hold F or the mouse button and walk (`src/wallTool.ts`) |
| Cost | 40 coins for a piece of wall, 150 for a gate: about 1,600 for a ring with two gates. Upkeep: 1 coin a piece every 270 s, about 8 a minute for a ring. Unpaid, a piece falls apart after 60 s |
| Whose | Each piece has its own builder, so several players can build one ring. The builder, and the owner of the square, can take a piece down or turn a gate. While a gate of the town is closed, only its people build there |
| Gates | A new one is open for everyone. Closed, it opens by itself for the people of the town (whoever has the square, a shop or a piece of wall there, and in Frozen Hell whoever sides with the town) and for anyone inside. A road through the ring gets a gate |
| Nobody gets stuck | A piece that would close land off without a gate cannot be placed. Whoever ends up in a nook between walls and rocks (by coming back to life there, say) is put next to it |
| What they stop | The living, bikes, deer, golf balls, blades, theft, and arrows below their top (3 m). Not ghosts, zeppelins, storms or blooms |
| Roads and crates | Roads go through a gate or cannot be built (`planPast` in `src/sim/roads.ts`); the waypoint remembers the gate, so the road stays the same when walls come and go. Crates go through gates too |
| Golf, deer, totems | A ball that stops in a town closed to its owner is lost, as in water. Deer that get shut in are gone, and their herd comes back elsewhere. New totems, mushrooms, golf holes and hunt spots never appear inside walls |
| Breaking | One attacker with a sword needs about 21 s for a gate and 41 s for a wall (great axe 39 and 80 s, bow 51 and 103 s). It pays nothing, and lightning does them no harm |
| Route finding | The walls lie as a layer over the path finder's grid, and `WallNet` knows which parts of the land they close off, so that nobody searches for a way that is not there |
| Bots | They go through gates that open for them, and do something else when a town is closed. Devils break the gate when a shop behind it is their target. |
| Bots that build | Only in Frozen Hell (`src/sim/mason.ts`): around a town with three shops or more that stood for 5 minutes without a player working on its walls. They leave the gates open, and close them while devils from elsewhere are near |

The *Town walls* playtest has a town with a gap to close, customers, and a devil after its shops.

### Trade

| Rule | Detail |
| --- | --- |
| Crates of goods | One is put out on the square of a town only when there is both supply and demand (`src/sim/crates.ts`, `src/sim/rules/crates.ts`). Demand: each town that a road leads to, without a third town on the way, wants a crate every 60 s. Supply: four hovels make one every 60 s. Both towns need two shops. At most 2 wait for the same town. What is in it only tells which town it is from |
| Pay | 60 coins for every 100 m between the two town squares, as the crow flies, times what risky games pay in the zone where it is sold (Frozen Hell ×2). For whoever brings it, whoever carried it before. The owners of the hovels of the town that made it get 20% on top |
| Selling | Walk to within 4.5 m of the middle of the square of the town it is meant for. If that town is gone, any other buys it |
| Carrying | On the head, with both hands: no sprinting, skating, fighting, kites, coin magnet or riding. A road does make you faster. E takes a crate and puts it down |
| Robbing | A stun, death or a skeleton that catches you makes you drop it. On the ground anyone can take it for 60 s. It makes no new coins: the same crate pays someone else |
| A square that comes down | Its crates lie there for the taking |
| Several at once | With a wagon: see *The wagon* |
| Bots | Between two games, peaceful bots (50%) and aggressive ones (20%) fetch a crate from a town within 80 m if it pays (`src/sim/trader.ts`). Outside the Meadows, aggressive bots with a weapon go after someone with a crate (30 to 45%, one roll per crate) |

### Map tables

(They were crystal balls before; in the code and in saved worlds the kind is still `crystal`.)

| Rule | Detail |
| --- | --- |
| The big map | One zone wide (500 m), around you but not past the edges of the world: all of a world of one zone, and a ninth of the full world, which is too full to read at once (`mapView` in `src/hud.ts`). Only on a map table (`src/buildings/mapTable.ts`, `src/sim/rules/mapTables.ts`): E at one, pay, and you see it until you stop or walk away. It shows only what you could see on the minimap there, so no other players, except what a watchtower of its town spotted. (Tab shows a map of everything, but only in debug mode) |
| Cost | 200 coins, no upkeep, and lightning does it no harm. 3 hits bring it down; a devil gets +75 |
| The price of a look | The owner sets it: 0 to 100 coins, 5 at first. They get all of it, and look for free. If they left the game it is free |
| Bots | They put one at their towns, for 2 coins a look (`BOT_MAP_FEE`). They do not pay for a look themselves |

### Watchtowers

| Rule | Detail |
| --- | --- |
| The tower | 300 coins, no upkeep, and lightning does it no harm (`src/buildings/watchtower.ts`, `src/sim/rules/lookouts.ts`). Its deck is 11 m up, over the trees, with room for 2. X climbs up and down, 2 s each, for anyone but nobles. 3 hits bring it down: who is on it drops to the ground unharmed, and a devil gets +100 |
| Binoculars | E on the deck. They reach 150 m, also through haze, but show only about 20° at a time. Flowers, deer, pigeons, mushrooms and totems in them are seen too. Sneaking players still cannot be spotted from further than 60 m |
| Marks | What a lookout has in the binoculars is marked on the map tables of the town within 45 m of the tower, where it was last seen, and fades out in 60 s (`MARK_SECONDS`): players (a dot with their name), flowers, deer, cattle, bulls and their meat, mushrooms and totems. (Pigeon shoots, golf, keep-up fields and the magnet are on every map anyway.) Not behind tree crowns, boulders or hills, nor sneaking unseen. Skeletons get no name. Whoever the lookout is, and whoever looks at the table |
| The horn | F or click with the binoculars up: heard 170 m around, and a red flare stands for 25 s over the spot looked at. Everyone sees the flare. Every 15 s for each tower. Maps do not show it |
| The glint | Whoever is in the binoculars sees them glint |
| Fighting | The deck is a place to shoot from. Blades do not reach it from below, only from someone else on it. A slingshot stone makes a lookout drop the binoculars |
| Bots | They do not build or climb towers. When the horn is blown by their village in Frozen Hell, armed bots without a quest within hearing may go to the flare: as likely as they are to defend the village |

### Monuments

| Rule | Detail |
| --- | --- |
| A statue of yourself (`src/sim/monuments.ts`) | Z, then 9: choose a size (3 to 12 m), one of 13 poses (from Rodin's Thinker to a head spin), stone, bronze, silver or gold (looks only) and a text of up to 80 characters, then place it like a shack. It shows your name, and wears what you wore |
| Hella expensive | 500 · size² coins: 4500 for 3 m, 72000 for 12 m |
| Hits | 10 per meter, from anyone but the builder. Lightning does it no harm. A devil gets the +200 of a shack; bots leave monuments alone |
| Donation box | E next to it reads it and gives coins to its builder at once, while they are in the game |

### Boots

Cobblers sell boots, worn next to a weapon and lost on death (`src/sim/boots.ts`):

| Boots | Price | How they run |
| --- | --- | --- |
| Runner boots | free, the default | Sprint as usual, but stamina comes back only while standing still (1 s of sprint per second) |
| Sprint boots | 30 | Stamina comes back while moving too, but after a sprint you go at 60% of walking speed until the bar is full. The refill rate follows from the sprint speed, so that a sprint plus its recovery covers exactly the ground walking would |
| Skates | 125 | For roads. No sprinting: on a road they get up to 2.2 times walking speed in 1.5 s, on top of the 25% a road gives, and bends cost nothing. Off the road 75% of walking speed. Fast skaters trample flowers and scare pigeons like sprinters |
| Seven-league boots | 125 | No sprinting: going straight builds speed from 75% of walking speed to twice walking speed in 4 s, and turning loses it (a right angle loses all of it). Going fast tramples flowers and scares pigeons, as on skates |
| Quiet boots | 40 | Sneaking goes at full walking speed, for 0.5 s of stamina per second. Stamina comes back at 0.3 s per second, moving or not, but never while sneaking |

Everyone can see what you wear (`src/render/boots.ts`): brown lace-ups, orange boots with little wings, roller skates, ridden with
long gliding strokes, wine-red boots with wide golden-rimmed tops that go in great leaps, or dark boots on a lavender fleece sole. Shoes bought at a shop go over the boots, but the wings, wheels, wide tops and fleece still show. Sprint boots also show how tired
you are: the emptier the bar, the redder the cheeks and the more sweat, and you bend over panting until it is full.

Bots play in runner boots.

### Pickpocketing

Sneak up behind someone (within 1.9 m, in their 140° blind spot) who does not see you, and hold E for 2.5 s: you take 10% of their coins,
at least 10 and at most 50. You may walk along with them, for which you need quiet boots: a walker is
faster than a sneaker. It breaks off when they turn around, spot you or get away, or when you let go. Only the victim has to be unaware;
others may look on. For the last 1.5 s the victim is warned (a banner, a warning line and a sound) that someone is at their pockets, but not who. If they turn around
in time they catch the thief, whom they then see for 10 s, sneaking or not, and who cannot try them again meanwhile. The window is short on purpose: it takes attention, so
stealing mostly works on people who are away or busy in a menu. Bots do not react to the warning. Two seconds after a theft the victim is told they were stolen from, but not by whom; until then their own coins
still show the old numbers on their screen. The same player cannot be stolen from again for 60 s. Bots steal in the zones where they fight, most in Frozen Hell (`Zone.thieves`, and `STEAL_WISH` in `src/sim/ai.ts`),
by the same rules. The numbers are the `STEAL_` constants in `src/sim/rules/pickpocketing.ts`, and the start menu's Playtest list has a *Pickpocketing* situation to try it in.

### The bike

Vehicle shops sell a bike for 60 coins (`src/sim/bike.ts`, `src/render/bike.ts`). It is a thing in the world, not something you carry:

| Rule | Detail |
| --- | --- |
| On and off | X, next to a bike that (nearly) stands still. Getting on takes 1 s, getting off 0.8 s |
| Driving | Up to 10 m/s, no stamina; it turns in a curve, and S brakes. The driver cannot attack or raise a shield, nor can anyone getting on or off. Driving fast tramples flowers and scares pigeons |
| The passenger | One, on the back, who can attack in any direction. The two on a bike cannot hit each other |
| Stealing | A bike stays where you get off (or die), and anyone can take it |
| How long it lasts | 10 minutes from when it was bought, ridden or parked; then it falls apart and whoever is on it stands on the ground |

Riders must get off to use totems, shacks and posts or to pick flowers. Bots do not use bikes, only wagons. The *Bike* playtest on the start
menu has a bike ready, and an archer who hops on the back.

### The wagon

Vehicle shops sell a wagon for 120 coins (`src/sim/wagon.ts`, `src/sim/rules/wagons.ts`, `src/render/wagon.ts`), to bring several crates of goods at once (see *Trade*).
To the rules it is a kind of bike: X gets on and off, anyone can take it, and it falls apart 10 minutes after it was bought.

| Rule | Detail |
| --- | --- |
| Driving | A player drives it; it never goes by itself. As fast as a walk (4.2 m/s), 25% faster on a road, and it turns slower than a bike. The driver cannot attack |
| The guard | One more person can sit on the bench, and attack in any direction |
| Loading | It takes 6 crates. From the bench, E loads one from within 3.5 m, a crate a press, while the wagon (nearly) stands still. On foot, E puts the crate you carry in a wagon within 3.5 m; getting on with a crate does that too |
| Selling | Driven to within 4.5 m of the middle of a town square, all crates for that town are sold at once, and the driver is paid as much for each as on foot. The rest stay on |
| Robbing | A stun does not make it lose anything. With nobody on the bench (the driver died or got off), anyone within 2 m can take crates out, one at a time, or drive off with it |
| When it falls apart | Its crates lie on the ground for 60 s, for anyone |
| Bots | They buy one when at least two crates wait on a square, and go round the towns with it (`src/sim/carter.ts`): at most one wagon for every two towns that trade, those of players included. They get off for a devil or a skeleton. Outside the Meadows, bandits go after the driver of one with crates as after anyone with a crate, and take crates from a wagon that nobody sits on |

The *Trading crates* playtest has one ready.

### The zeppelin

Vehicle shops also sell a zeppelin, for 5000 coins (`src/sim/zeppelin.ts`, `src/render/zeppelin.ts`): meant to show off with, not to earn back.
The hull is in the buyer's colour, with their name on it, and everyone sees it on the map.

| Rule | Detail |
| --- | --- |
| On and off | A rope ladder hangs to the ground. X within 3 m of it climbs up while the zeppelin (nearly) hangs still, X again climbs down, unless there is water below. Both take 2 s. Nobles cannot board: hardly anyone could reach them, and they live off the people below |
| Flying | The deck stays about 11 m above the ground, over trees, hills and water. Up to 6 m/s; slow to speed up, stop and turn |
| Who steers | The first of the four aboard. When the pilot leaves or dies, whoever has been aboard longest. Anyone can board, whoever bought it |
| Shooting | Everyone but the pilot, with a bow or the slingshot. Blades and shields do nothing from up there, and nothing to those up there |
| Bringing it down | 20 arrows from anyone not aboard; lightning counts for 5, stones for nothing. It shows tears, and smokes when nearly down. It is gone 30 minutes after it was bought in any case. Those aboard drop to the ground unharmed |
| Hitting who is aboard | The gondola's walls stop arrows; over the rail (0.9 m) they hit whoever stands there |

Bots neither buy nor board one. Bots with a bow or slingshot who are after someone aboard shoot up at them; others look for someone else. The *Zeppelin*
playtest has one overhead, friends who come aboard to shoot, and archers who shoot back.

## Shops and clothes

| Rule | In the prototype |
| --- | --- |
| Coins | One resource: coins are the score (name tags, leaderboard) and what you spend, so buying anything lowers your score. There is no separate Prestige |
| Shops only for the dead | Four violet market stalls (more with big crowds) stand on the map, but only ghosts can see them, on the minimap too. Walk up to one and press E to open its inventory; E or Esc closes it, and so does walking away. The mouse is freed so you can click |
| Only for looks | 28 items in five slots: hats, faces (glasses, masks, a mustache), necks, backs (capes, a backpack, wings) and feet. One item per slot is worn, everyone sees it, and nothing changes how you play. Buying an item puts it on; at a shop you can swap between what you own |
| Prices grow exponentially | 25 coins for a ★ item, doubling with every ★ up to 1600 for ★★★★★★★ (`PRICE_BASE`, `PRICE_TIER_GROWTH`), and every item you own makes the next one 20% dearer (`PRICE_OWNED_GROWTH`, in `src/sim/cosmetics.ts`) |
| Radio stations | The radio has five stations (`src/sim/tracks.ts`): Meadow FM, Harbour Radio, Arcade 8-Bit, Café Siesta and Night Owl. Each has one free song, and the shop's ♪ Music tab sells three more for each, from ★ to ★★★★★★, priced like clothes and counting as owned items. A song you buy starts playing and joins its station, which plays the songs you have for it in turn, about a minute and a half each. During play, N switches the station and Shift+N skips to its next song. The radio is yours alone: it is not sent to other players, and the song is remembered in the browser. Each song keeps the three moods (calm, hunt, urgent) |
| Kept between games | Your coins, clothes and songs are saved in the browser (`localStorage`), and a guest brings theirs to a friend's game. There is no server, so this is trusted, not checked |
| Bots shop too | A ghost bot with coins to spare and a shop roughly on its way back (at most 30 m out of its way) buys something it does not have, preferably for a free slot, before it walks to a revival totem |

## AI players

Because there is only one human tester, the game adds AI players (`src/sim/ai.ts`) that play by the same
rules: they only know flowers and totems they have seen or sensed (they cast the totem finding spell too), they use the same speeds, stamina and abilities, and
they act only through the same input a keyboard produces.

Everyone plays for themselves, and a bot never waits around: it always heads for the closest way to earn
coins, which is flowers it saw or saw someone pick, a flock of pigeons to hunt, or a devil or
angel totem. Each bot has a personality on
two axes from 0 to 1, `aggression` and `teamwork`, that makes its favourites count as closer (`PREFERENCE` in
`src/sim/ai.ts`) and sets how keen it is on everything else (the `Lean` tables there: values at the ends of an axis,
blended for bots in between). Bots sit near the four corners: a **lone wolf** (aggressive soloist) walks a bit further
for a devil totem, a **pack hunter** (aggressive team player) for an angel totem, a **hermit** (peaceful soloist) for
flowers, and a **socialite** (peaceful team player) for keep-up (and it teams up to herd deer), but none of them walks across
the map for it when something else is much nearer. A bot among flowers stays there for a minute or two, until it has had its fill. One without a clue may go and look for them.

Bram (pack hunter) is a steady all-rounder, Ilse (lone wolf) is a fast runner, Joost (socialite) relies on Sixth sense
and has quick reflexes, Noor (hermit) has sharp eyes and slow legs, Fenna (socialite) is a careful searcher,
and Tijs (lone wolf) is a careless sprinter who tramples flowers. With a sword they close in and swing, with a bow
they keep their distance and lead their shots, on an angel's quest they go after devils; with nobody to fight they
gather flowers meanwhile. Without a quest they fight nobody (except a lone wolf someone who crowds it, see Emojis), and may hide from a devil or an avenger out for them. As
ghosts they head for a revival totem they know, sensing the way when they know none nearby, or come back for revenge (see Revenge). A lone wolf casts the finding spell for a devil totem, a pack hunter for an angel totem once there are devils, and the peaceful types now and then for any.

**Emojis.** Bots show human players what they want with an emoji over their head (`src/sim/emotes.ts`), for 3 s, turned to whom they
mean, and only when that player can see it (within 30 m, in view). Bots do not address each other this way.

- 👋🦌 A socialite in a herding team invites a human within 20 m who has their hands free, at most once a minute per human.
  Whoever then walks up to them within 20 s gets a 👍 and counts as part of the team until they are 35 m away. Two socialites
  who are one short of a team ask a human to be the third, and give up after 20 s. Someone in the team needs a bow or a blade; if none of the bots has one, they
  only ask a human who does.
- 👋🏐 A socialite alone at a keep-up post, with nobody to play with, invites a human within 30 m and waits 20 s for them (and says 👍
  when they walk onto the field). With a human near an empty field to ask, it finds that field worth going to. A human gets one
  invitation a minute at most, whichever game it is for.
- 😠 Pack hunters are angry at a human who walks into a place that is full already (`src/sim/manners.ts`): five others in a bloom or
  at a pigeon shoot, six at keep-up, eight at telekleptomania. They start after 2 s and repeat it every 8 s. The emoji says
  "Too crowded here!", and a red line on the human's screen tells which full place it is about (`Player.unwelcome`), also when they look the other way.
- Lone wolves give the same warning first. If the human is still there 3 s after it, they shoot a stone, together one every 6 s at most; one that carries a blade or a
  bow shows 😠 and goes to kill them, though the kill pays nothing: for up to 20 s, as long as it sees them within 35 m, and
  holding back while anyone else is in the way. With a shield it only looks angry, and so does an armed one in the start zone, where bots attack nobody (`Zone.botsFight`). It stops when the human leaves or the place is no longer full, except for one that is out to kill already. Whoever it kills reads as a ghost what for. Someone who was there before the crowd is left in peace.

The *Crowded bloom* and *Herding deer* playtests show both.

Every bot has a **favorite zone** (`favorite` in `src/sim/roster.ts`). A game in one zone has only bots that favor it: mostly
peaceful ones in the Meadows, mostly aggressive ones in Frozen Hell, and a bit of everything in Midland (`ZONE_TYPES`). The other zones are in between. The full world has
the bots of all its squares. Each starts in its favorite zone and looks for games and flowers only in that square (`BotBrain.home`), though a chase, a shop
or a duel may take it across a border.

The number of AI players is chosen on the start screen, up to 100. In the full world it is a
multiple of nine, up to 180: as many for each square (`botChoices`). A public game has 60 players a zone (`Zone.players`), and 180 in the full world. Bots prefer quiet
places: every other player at or headed for a pigeon shoot makes it count as further away (for a team player, company there makes it count as closer, up to three others). A bloom does so for every player over
four in it (themselves included), and in one that crowded they look every 10 s for something better to do.

At a pigeon shoot, a bot with only its slingshot (never one with a weapon) picks a pigeon it can see that no other bot aims at, and walks (never sprints, unless it is
careless) to a spot 8 to 13 m away with no tree trunk in the way. It waits for the pigeons to sit in a tree (only once in ten landings does it try one in flight, with a wild aim), lowers its slingshot if the flock goes up mid-draw, goes to the flock it hears (within 45 m) and waits while it circles in the sky, and holds its shot while someone stands in the line of fire. Team players (teamwork 0.5 or more: pack hunters and socialites) shoot in volleys: the first one ready calls one a second ahead, and all of them let go together. Its aim is a little off on each shot, more so at a
bird in flight, and it takes up to 0.8 s extra to line up the next one, so humans have a fair chance.

## Code layout

- `src/sim/`: the game rules and AI, with no rendering, so they run headless in tests.
  - `sim.ts`: the game itself: its players, its clock, and the order in which everything happens.
  - `rules/`: what can happen, one file per feature (flowers, pigeons, combat, storms, shacks and so on), with its numbers and its state. `rules/index.ts` lists them and explains how to add one.
  - `ai.ts`: bot brains and the director that runs them.
  - `emotes.ts`, `manners.ts`: the emojis bots show, and how they treat a human who joins a crowd.
  - `cosmetics.ts`: the clothes and accessories, their prices, and cleaning up a stored wardrobe.
  - `skills.ts`: skill budget and what each rank does. Tuning numbers live here and at the top of the files in `rules/`.
  - `world.ts`: the generated landscape (height map, mountains, streams, bridges, props, on an island) and picking places for the games and blooms.
  - `nav.ts`: A* path finding for AI players.
  - `roster.ts`: the AI players.
- `src/render/view.ts`: three.js scene. Flowers are drawn only if your character can perceive them, shops only while you are a ghost.
- `src/render/zoneLooks.ts`: what each zone looks like; `src/render/lava.ts`: the rivers of the dangerous zones; `src/render/canyon.ts`, `src/render/desert.ts`: the canyons and plants of the deserts; `src/render/tiles.ts`: the land in pieces, so that only what is in view is drawn. Only looks: streams, trees and bushes are the same to the rules in every zone.
- `src/render/cosmetics.ts`: the 3D models of the clothes, and the item pictures in the shop.
- `src/friends.ts`: your friend code, your friends, and the tags the game knows players by.
- `src/shop.ts`, `src/wardrobe.ts`: the shop's inventory panel, and saving coins and clothes in the browser.
- `src/sim/boots.ts`: the boots, and how stamina and speed work in each.
- `src/sim/bike.ts`, `src/render/bike.ts`: the bike's numbers and its model (the riding itself is in `src/sim/rules/bikes.ts`); `src/sim/zeppelin.ts`, `src/render/zeppelin.ts`: the same for the zeppelin; `src/sim/wagon.ts`, `src/render/wagon.ts`, `src/sim/rules/wagons.ts`: for the wagon, and its loading.
- `src/sim/weapons.ts`, `src/shack.ts`, `src/render/weapons.ts`: the weapons and shield, what a shack sells, and the weapon models; `src/sim/shacks.ts`: what holds for every shack.
- `src/sim/monuments.ts`, `src/monument.ts`, `src/render/monuments.ts`: monuments' numbers, their window and their model.
- `src/sim/rules/revivers.ts`, `src/reviverPanel.ts`: revival totems that players build, and their window.
- `src/sim/rules/hovels.ts`, `src/sim/hovels.ts`: hovels, and the bots that build them.
- `src/sim/rules/mapTables.ts`, `src/mapTable.ts`: looking at map tables, and their window.
- `src/sim/captaincy.ts`: bots that act as captain of their guild: they say in its chat where to gather when devils come.
- `src/sim/shares.ts`, `src/sim/rules/guildMoney.ts`: which income and expenses a guild shares, and its bank.
- `src/sim/rules/guilds.ts`, `src/guildPanel.ts`, `src/chat.ts`: who is in a guild, its window, and its chat.
- `src/sim/rules/lookouts.ts`, `src/lookout.ts`, `src/render/lookouts.ts`: watchtowers: who is on one, the binoculars, the horn and its flares.
- `src/sim/rules/waypoints.ts`, `src/waypoint.ts`: the upkeep of waypoints, and its window.
- `src/buildings/`: every kind of building in a file of its own: its price and rules, what bots do with it, its place in the menus, on the map and in the manual, and what it sells; next to it (`.model.ts`) how it looks. To add a building, write those two files and add a line to `index.ts` and to `models.ts`.
- `src/net.ts`: browser-hosted multiplayer over WebRTC.
- `src/save.ts`, `src/worldStore.ts`, `src/keeper.ts`, `src/worlds.ts`, `src/secrets.ts`: saved worlds: what is in a save, where it is kept, when it is written, what you see of it, and how friends are known again.
- `src/audio.ts`: generated music and sound effects (Web Audio, no audio files). Each song is a style (chords, scale, instruments, drum patterns) in `src/songs.ts`; the music speeds up and adds drums during a hunt, and gets more urgent in the last 15 seconds of your own hunt.
- `src/hud.ts`, `src/input.ts`, `src/main.ts`: overlay, controls and the game loop.
- `src/statusLine.ts`: the line at the top of the screen. One short line, always the same in the same situation, and where the manual (H) tells more.
- `test/sim.test.ts`, `test/pigeons.test.ts`, `test/shop.test.ts`: rule tests and headless AI games (`npm test`).

## Not in this prototype

Directional combat, wounds, the wider world, the Ranged attack and Sneaking skills, and the other sport games. The open design questions in
the Sport games section (whether interferers should gain, queues for the arena, how much Prestige sports pay)
are answered here with simple placeholder choices that are easy to change.
