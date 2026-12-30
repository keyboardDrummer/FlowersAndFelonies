import { SIGNS } from '../mapIcons';
import { building } from './building';
import { pct1 } from './format';

/** A town has many, so one is cheap: all that count cost as much together as a shop and a half. */
export const HOVEL_COST = 30;
/** For a devil who brings one down: less than it costs. */
export const COINS_PER_HOVEL = 20;
/** Its owner pays this many coins, this often (seconds), like a shop's upkeep. */
export const HOVEL_UPKEEP = 1;
export const HOVEL_UPKEEP_EVERY = 240;
/** For each hovel of a town, the goods in its shops cost this much less of the usual price: whoever owns the shop keeps it. Customers pay the same. */
export const HOVEL_SAVES = 0.005;
/** Only this many hovels of a town count, however many players there are. Nearly every town has room for them. */
export const HOVELS_COUNT = 20;
/** A hovel stands around the market square: at least this far from the middle of it, so that there is room for the shops, and at most this far, within the usual ring of walls (meters). */
export const HOVEL_NEAR = 7;
export const HOVEL_FAR = 19;
/** From middle to middle, a hovel keeps this far from other buildings, and this far from trees and rocks (meters): room to walk between them. */
export const HOVEL_GAP = 4.5;
export const HOVEL_CLEAR = 2;
/** Four streets lead to the square, where roads arrive: a hovel keeps this far from the middle of each (meters). */
export const HOVEL_STREET = 3.2;

/** Where the people live who make the goods of a town (see sim/rules/hovels.ts). */
export const hovel = building({
  id: 'hovel',
  key: 13,
  name: 'Hovel',
  article: 'a hovel',
  blurb: `A house close to a town square: every shop there keeps ${pct1(HOVEL_SAVES)} of the price more. ${HOVELS_COUNT} count, and one hit wrecks one.`,
  color: 0xe0b75c,
  cost: HOVEL_COST,
  devilPay: COINS_PER_HOVEL,
  hp: 1,
  dues: HOVEL_UPKEEP,
  duesEvery: HOVEL_UPKEEP_EVERY,
  radius: 1.15,
  height: 2.1,
  shop: false,
  neutral: false,
  keepPlacing: true,
  chips: () => [0xd8b765, 0xb99a55, 0x8f7a5c, 0x6f5a40],
  placing({ sim, at }) {
    const town = sim.hovelTown(at);
    if (!town) return '';
    const n = sim.hovelsOf(town.town).length;
    return n < HOVELS_COUNT ? ` (hovel ${n + 1} of ${HOVELS_COUNT} for ${town.town})` : ` (${town.town} has ${n} already: only ${HOVELS_COUNT} count)`;
  },
  legend: 'hovel',
  sign: SIGNS.hut,
  signSize: 0.5,
  signBare: true,
  manual: {
    look: 'a crooked hut of mud and sticks under a sagging roof of straw',
    use: 'see <i>Hovels</i>',
    section: () => `
    <h4 id="hovels" data-at="hovels">Hovels</h4>
    <ul>
      <li>The houses of a town. A hovel costs <b>${HOVEL_COST} coins</b>, and its builder pays ${HOVEL_UPKEEP} coin every ${HOVEL_UPKEEP_EVERY / 60} minutes of upkeep, like that of a shop. Anyone may build them for any town. After one you can place the next.</li>
      <li>The people in it make the goods of the town cheaper: with each hovel, <b>every shop in the town keeps ${pct1(HOVEL_SAVES)} more</b> of the usual price of what it sells, whoever owns the shop or the hovel. Customers pay the same.</li>
      <li><b>${HOVELS_COUNT} hovels</b> of a town count: together that is ${pct1(HOVELS_COUNT * HOVEL_SAVES)}. More do nothing, but stand in for those that are lost.</li>
      <li>It stands within <b>${HOVEL_FAR} m</b> of the town square, so inside the usual ring of walls. The market square in the middle stays free (${HOVEL_NEAR} m), and so does an alley to walk through, on all sides. So do <b>four streets</b> to the square, one on each side of it, for roads.</li>
      <li><b>One hit</b> brings it down, and that pays a devil +${COINS_PER_HOVEL}. Lightning does it no harm.</li>
      <li>Without the town square it does nothing, until there is a new one.</li>
      <li>AI players build hovels for a town that does well, but leave it to players for the first few minutes, and also the places of those that were lost.</li>
    </ul>
    `,
  },
});
