import { SIGNS } from '../mapIcons';
import { building } from './building';
import { MARK_SECONDS } from './watchtower';

/** Half a shack: it shows only what you could also find out by walking around. */
export const MAP_TABLE_COST = 200;
/** For a devil who brings one down: less than it costs. */
export const COINS_PER_MAP_TABLE = 75;
/** What a look costs until the owner sets another price, and the most they can ask (coins). */
export const MAP_FEE = 5;
export const MAP_FEE_MAX = 100;
/** Bots ask little: it is not that useful. */
export const BOT_MAP_FEE = 2;
/** This close (to its middle, in meters) you can look at it. */
export const MAP_TABLE_REACH = 2.5;

/** A price that a look can have: whole coins, or nothing. */
export const cleanFee = (fee: number) => Math.min(MAP_FEE_MAX, Math.max(0, Math.round(fee)));

/** It shows the big map (one zone wide) to whoever pays its owner (see sim/rules/mapTables.ts). */
export const mapTable = building({
  // (It was a crystal ball once: saved worlds still call it that.)
  id: 'crystal',
  key: 10,
  name: 'Map table',
  article: 'a map table',
  blurb: 'Shows a map as big as a zone, and what the watchtower of its town spots. You set the price of a look, and get all of it.',
  color: 0xe6cf98,
  cost: MAP_TABLE_COST,
  devilPay: COINS_PER_MAP_TABLE,
  shop: false,
  neutral: false,
  // It pays too little to bother.
  botsWreck: false,
  chips: () => [0xe6cf98, 0x7fae62, 0xb07a40],
  legend: 'map table',
  sign: SIGNS.map,
  manual: {
    look: 'a wooden table with a big map spread out on it, and a red pin above it',
    use: 'see <i>Map tables</i>',
    section: () => `
    <h4 id="map-tables">Map tables</h4>
    <ul>
      <li>A map table shows <b>a map as big as a whole zone</b>: all of it in a world of one zone, and the part around you in the full world. Stand at one, press <kbd>E</kbd> and pay for a look: you see the map for as long as you stay. <kbd>E</kbd>, <kbd>Esc</kbd> or walking away ends it, and the next look costs the same again.</li>
      <li>One costs <b>${MAP_TABLE_COST} coins</b>. Its owner <b>sets the price</b> of a look, from nothing to ${MAP_FEE_MAX} coins (${MAP_FEE} at first), by pressing <kbd>E</kbd> at it. They get <b>all of it</b>, wherever they are, and look for free themselves.</li>
      <li>It shows what your minimap would show there: no other players, nor flowers, animals and totems you have not found, except what a <b>watchtower</b> of the same town spotted (see <i>Watchtowers</i>). That stays on it for ${MARK_SECONDS} s, where it was last seen, fainter and fainter.</li>
      <li>AI players put one at their towns, and ask only ${BOT_MAP_FEE} coins. They do not pay for a look themselves.</li>
      <li>It has no upkeep, and lightning does it no harm. It comes down like a shack, and pays a devil +${COINS_PER_MAP_TABLE}. When its owner has left the game, looking is free.</li>
    </ul>
    `,
  },
});
