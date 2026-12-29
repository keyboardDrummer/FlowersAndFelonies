import { SIGNS } from '../mapIcons';
import { building } from './building';
import { pct } from './format';

/** A quarter of a shack: cheap enough to put back after every raid. */
export const HOVEL_COST = 100;
/** For a devil who brings one down: less than it costs. */
export const COINS_PER_HOVEL = 40;
/** Its owner pays this many coins every SHOP_UPKEEP_EVERY, like a shop's upkeep. */
export const HOVEL_UPKEEP = 1;
/** For each hovel of a town, the goods in its shops cost this much less of the usual price: whoever owns the shop keeps it. Customers pay the same. */
export const HOVEL_SAVES = 0.02;
/** Only this many hovels of a town count, however many players there are. */
export const HOVELS_COUNT = 5;
/** A hovel stands on the outskirts: at least and at most this far from the nearest town square (meters). The usual ring of walls is closer by, but a town can build a wider one. */
export const HOVEL_NEAR = 25;
export const HOVEL_FAR = 34;
/** Hovels keep this far apart (meters): no single blow or raider takes them all at once. */
export const HOVEL_GAP = 12;

/** Where the people live who make the goods of a town (see sim/rules/hovels.ts). */
export const hovel = building({
  id: 'hovel',
  key: 13,
  name: 'Hovel',
  article: 'a hovel',
  blurb: `For the outskirts of a town: each of its shops keeps ${pct(HOVEL_SAVES)} of the price more. ${HOVELS_COUNT} count, and one hit wrecks one.`,
  color: 0xb99a55,
  cost: HOVEL_COST,
  devilPay: COINS_PER_HOVEL,
  hp: 1,
  dues: HOVEL_UPKEEP,
  radius: 1.15,
  height: 2.1,
  shop: false,
  neutral: false,
  chips: () => [0xd8b765, 0xb99a55, 0x8f7a5c, 0x6f5a40],
  placing({ sim, at }) {
    const town = sim.hovelTown(at);
    if (!town) return '';
    const n = sim.hovelsOf(town.town).length;
    return n < HOVELS_COUNT ? ` (hovel ${n + 1} of ${HOVELS_COUNT} for ${town.town})` : ` (${town.town} has ${n} already: only ${HOVELS_COUNT} count)`;
  },
  legend: 'hovel',
  sign: SIGNS.hut,
  signSize: 0.6,
  manual: {
    look: 'a crooked hut of mud and sticks under a sagging roof of straw',
    use: 'see <i>Hovels</i>',
    section: () => `
    <h4 id="hovels" data-at="hovels">Hovels</h4>
    <ul>
      <li>A hovel costs <b>${HOVEL_COST} coins</b>, and its builder pays ${HOVEL_UPKEEP} coin a minute of upkeep, like that of a shop. Anyone may build one for any town.</li>
      <li>The people in it make the goods of the town cheaper: with each hovel, <b>every shop in the town keeps ${pct(HOVEL_SAVES)} more</b> of the usual price of what it sells, whoever owns the shop or the hovel. Customers pay the same.</li>
      <li><b>${HOVELS_COUNT} hovels</b> of a town count. More do nothing, but stand in for one that is lost.</li>
      <li>It stands <b>${HOVEL_NEAR} to ${HOVEL_FAR} m</b> from the town square, and ${HOVEL_GAP} m from other hovels. That is outside the usual ring of walls. A wider ring takes more walls.</li>
      <li><b>One hit</b> brings it down, and that pays a devil +${COINS_PER_HOVEL}. Lightning does it no harm.</li>
      <li>Without the town square it does nothing, until there is a new one.</li>
      <li>AI players build hovels for a town that does well, but leave the place open for a few minutes: also that of one that was lost.</li>
    </ul>
    `,
  },
});
