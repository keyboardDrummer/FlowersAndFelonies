import { SIGNS } from '../mapIcons';
import { building } from './building';

/** Half a shack: it shows only what you could also find out by walking around. */
export const BALL_COST = 200;
/** For a devil who brings one down: less than it costs. */
export const COINS_PER_BALL = 75;
/** What a look costs until the owner sets another price, and the most they can ask (coins). */
export const BALL_FEE = 5;
export const BALL_FEE_MAX = 100;
/** Bots ask little: it is not that useful. */
export const BOT_BALL_FEE = 2;
/** This close (to its middle, in meters) you can look into it. */
export const BALL_REACH = 2.5;

/** A price that a look can have: whole coins, or nothing. */
export const cleanFee = (fee: number) => Math.min(BALL_FEE_MAX, Math.max(0, Math.round(fee)));

/** It shows the whole map to whoever pays its owner (see sim/rules/crystalBalls.ts). */
export const crystalBall = building({
  id: 'crystal',
  key: 10,
  name: 'Crystal ball',
  article: 'a crystal ball',
  blurb: 'Shows the whole map. You set the price of a look, and get all of it.',
  color: 0x4b2a8c,
  cost: BALL_COST,
  devilPay: COINS_PER_BALL,
  shop: false,
  neutral: false,
  // It pays too little to bother.
  botsWreck: false,
  chips: () => [0x4b2a8c, 0xbfe6ff, 0xd9a520],
  legend: 'crystal ball',
  sign: SIGNS.orb,
  manual: {
    look: 'a glowing ball on a draped table, under a pointed canopy with a moon on top',
    use: 'see <i>Crystal balls</i>',
    section: () => `
    <h4 id="crystal-balls">Crystal balls</h4>
    <ul>
      <li>A crystal ball shows <b>the whole map</b>. Stand at one, press <kbd>E</kbd> and pay for a look: you see the map for as long as you stay. <kbd>E</kbd>, <kbd>Esc</kbd> or walking away ends it, and the next look costs the same again.</li>
      <li>One costs <b>${BALL_COST} coins</b>. Its owner <b>sets the price</b> of a look, from nothing to ${BALL_FEE_MAX} coins (${BALL_FEE} at first), by pressing <kbd>E</kbd> at it. They get <b>all of it</b>, wherever they are, and look for free themselves.</li>
      <li>It shows what your minimap would show there: not who is sneaking out of your sight, nor totems you have not found.</li>
      <li>AI players put one at their towns, and ask only ${BOT_BALL_FEE} coins. They do not pay for a look themselves.</li>
      <li>It has no upkeep, and lightning does it no harm. It comes down like a shack, and pays a devil +${COINS_PER_BALL}. When its owner has left the game, looking is free.</li>
    </ul>
    `,
  },
});
