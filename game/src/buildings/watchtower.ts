import { SIGNS } from '../mapIcons';
import { building } from './building';

/** Less than a shack: it earns nothing. */
export const WATCHTOWER_COST = 300;
/** For a devil who brings one down: less than it costs. */
export const COINS_PER_WATCHTOWER = 100;
/** The deck is this far above the ground: over the tallest tree. */
export const TOWER_DECK = 11;
/** Climbing up or down the ladder takes this long, from this close to the middle (meters). */
export const TOWER_LADDER_SECONDS = 2;
export const TOWER_REACH = 2.8;
/** Where people stand on the deck, from its middle: there is room for this many. */
export const TOWER_PLACES = [{ x: 0.55, z: 0.45 }, { x: -0.55, z: -0.45 }];
/** The binoculars on the deck: how far they reach (meters), and how far to either side they show (radians). */
export const SPY_RANGE = 150;
export const SPY_HALF = 0.17;
/** A flare shows where the lookout pointed for this long; the horn of a tower can be blown again after this (seconds). */
export const FLARE_SECONDS = 25;
export const HORN_EVERY = 15;
/** Whom and what a lookout spots stays this long on the map tables of the town by the tower, where it was last seen (seconds). */
export const MARK_SECONDS = 60;
/** The horn is heard this far (meters). */
export const HORN_RANGE = 170;

/** A high deck with binoculars, to see from afar who comes, and a horn to warn others (see sim/rules/lookouts.ts). */
export const watchtower = building({
  id: 'watchtower',
  key: 11,
  name: 'Watchtower',
  article: 'a watchtower',
  blurb: 'Climb over the trees, look far with the binoculars, and blow the horn.',
  color: 0x9a5b34,
  cost: WATCHTOWER_COST,
  devilPay: COINS_PER_WATCHTOWER,
  radius: 1.1,
  // Only its feet: arrows fly between the legs higher up.
  height: 2.6,
  shop: false,
  neutral: false,
  botsWreck: false,
  legend: 'watchtower',
  sign: SIGNS.binoculars,
  manual: {
    look: 'a deck on four high legs with a ladder, under a small roof',
    use: 'see <i>Watchtowers</i>',
    section: () => `
    <h4 id="watchtowers" data-at="watchtowers">Watchtowers</h4>
    <ul>
      <li>A watchtower costs <b>${WATCHTOWER_COST} coins</b> and stands higher than the trees. <kbd>X</kbd> at its foot climbs up, whoever built it, and <kbd>X</kbd> again climbs down. Both take ${TOWER_LADDER_SECONDS} s. There is room for ${TOWER_PLACES.length}. Nobles cannot climb it.</li>
      <li>Up there <kbd>E</kbd> looks through the <b>binoculars</b>: up to ${SPY_RANGE} m, also through haze, but only a narrow part at a time. While you look one way, someone may come from the other.</li>
      <li>They show whoever walks there, and also the flowers, deer, pigeons, mushrooms and totems you point them at. <b>Sneaking</b> players stay hidden as always: nobody is spotted from further than 60 m.</li>
      <li>What you see through them is <b>marked</b> on the <b>map tables</b> of the town by the tower for ${MARK_SECONDS} s (see <i>Map tables</i>): <b>players</b>, by name, and <b>games</b>: flowers, deer, cattle, bulls and their meat, mushrooms and totems. Not what is behind a tree, a rock or a hill, nor who sneaks unseen. It does not matter who the lookout is, nor who looks at the table.</li>
      <li>With the binoculars up, <kbd>F</kbd> or a click <b>blows the horn</b> and puts a red <b>flare</b> over the spot you look at, for ${FLARE_SECONDS} s. It is heard ${HORN_RANGE} m around, and everyone sees the flare, those you warn about too. You can do that every ${HORN_EVERY} s. In Frozen Hell armed bots of a village by the tower may come and look.</li>
      <li>The lenses <b>glint</b> at whoever they point at.</li>
      <li>On the deck you can shoot. From the ground only arrows and stones reach you, and a stone makes you drop the binoculars. Whoever climbs up can strike you there.</li>
      <li>It has no upkeep, and lightning does it no harm. Three hits at its feet bring it down, and you with it, unharmed. A devil gets +${COINS_PER_WATCHTOWER} for that.</li>
    </ul>
    `,
  },
});
