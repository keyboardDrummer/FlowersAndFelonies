import { SIGNS } from '../mapIcons';
import { CRATE_EVERY, CRATE_MAKERS, HOVELS_PER_CRATE } from '../sim/crates';
import { building } from './building';
import { pct1 } from './format';

/** A town has many, so one is cheap: all that count cost as much together as a shop and a half. */
export const HOVEL_COST = 30;
/** For a devil who brings one down: less than it costs. */
export const COINS_PER_HOVEL = 20;
/** Its owner pays this many coins, this often (seconds), like a shop's upkeep. */
export const HOVEL_UPKEEP = 1;
export const HOVEL_UPKEEP_EVERY = 60;
/**
 * For each of the first HOVELS_HOME hovels of a town, the goods in its shops cost HOVEL_SAVES less of the usual price: whoever owns the
 * shop keeps it. Customers pay the same. So any town does well with a few hovels, but more of them only pay if they make goods for
 * other towns (see sim/crates.ts).
 */
export const HOVELS_HOME = 4;
export const HOVEL_SAVES = 0.01;
export const hovelSaves = (n: number) => Math.min(n, HOVELS_HOME) * HOVEL_SAVES;
/**
 * People with work have coins to spend: this many hovels that make goods for other towns take one coin off the upkeep of every shop in
 * their town. So a town that trades with many others can keep shops that sell too little to stand anywhere else.
 */
export const HOVELS_PER_DUE = 3;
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
  blurb: `A house close to a town square: it makes crates of goods for the towns that one has a road to, and goods in its shops cheaper. One hit wrecks it.`,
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
    const partners = sim.tradePartners(town).length;
    const work = Math.min(HOVELS_COUNT, Math.max(HOVELS_HOME, sim.hovelsWanted(town)));
    const why = `it trades with ${partners === 1 ? '1 town' : `${partners || 'no'} towns`}`;
    return n < work ? ` (hovel ${n + 1} of the ${work} that ${town.town} has work for: ${why})` : ` (${town.town} has ${n} hovels, and work for ${work}: ${why})`;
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
      <li>The houses of a town. A hovel costs <b>${HOVEL_COST} coins</b>, and its builder pays ${HOVEL_UPKEEP} coin a minute of upkeep, like that of a shop. Anyone may build them for any town. After one you can place the next.</li>
      <li>The people in it make <b>crates of goods</b> for other towns: ${HOVELS_PER_CRATE} hovels make one every ${CRATE_EVERY} s. Every town at the end of a road wants that many, so a town has work for <b>${HOVELS_PER_CRATE} hovels for each town it trades with</b> (see <i>Trade</i>). When a crate is sold, the owners of the hovels share ${pct1(CRATE_MAKERS)} of its price, on top of what the carrier gets.</li>
      <li>They also make the goods in the shops of their own town cheaper: with each of the first ${HOVELS_HOME} hovels, <b>every shop in the town keeps ${pct1(HOVEL_SAVES)} more</b> of the usual price of what it sells, whoever owns the shop or the hovel. More than ${HOVELS_HOME} add nothing to that. Customers pay the same.</li>
      <li>People with work spend: every <b>${HOVELS_PER_DUE} hovels that make goods for other towns</b> take a coin off the upkeep of <b>every shop</b> in their town. So a big town can keep shops that sell too little elsewhere.</li>
      <li>So a small town does well with ${HOVELS_HOME} hovels. A big one pays when it has roads to several other towns.</li>
      <li><b>${HOVELS_COUNT} hovels</b> of a town count. More do nothing, but stand in for those that are lost.</li>
      <li>It stands within <b>${HOVEL_FAR} m</b> of the town square, so inside the usual ring of walls. The market square in the middle stays free (${HOVEL_NEAR} m), and so does an alley to walk through, on all sides. So do <b>four streets</b> to the square, one on each side of it, for roads.</li>
      <li><b>One hit</b> brings it down, and that pays a devil +${COINS_PER_HOVEL}. Lightning does it no harm.</li>
      <li>Without the town square it does nothing, until there is a new one.</li>
      <li>AI players build as many hovels as a town has work for, but leave it to players for the first few minutes, and also the places of those that were lost.</li>
    </ul>
    `,
  },
});
