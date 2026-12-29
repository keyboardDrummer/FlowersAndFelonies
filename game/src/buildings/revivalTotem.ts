import { SIGNS } from '../mapIcons';
import { building } from './building';
import { BALL_FEE_MAX } from './crystalBall';

/** As much as a watchtower: both help a town to defend itself. */
export const REVIVER_COST = 300;
/** For a devil who brings one down: less than it costs. */
export const COINS_PER_REVIVER = 100;
/** It brings back this many ghosts when it is full, and gets one life back this often (seconds). The same for everyone: it does not count who there are. */
export const REVIVER_LIVES = 5;
export const LIFE_EVERY = 60;
/** What coming back costs until the owner sets another price (coins). The most is that of a crystal ball. */
export const REVIVER_FEE = 10;
/** This close to its middle a ghost can come back to life, and its owner can set who may (meters). */
export const REVIVER_REACH = 2.5;

/** Whom it brings back: everyone, the guild of its owner, or its owner alone. */
export const REVIVER_FOR = ['all', 'guild', 'me'] as const;
export type ReviverFor = (typeof REVIVER_FOR)[number];

/** A revival totem of your own: ghosts come back to life at it, if its owner lets them (see sim/rules/revivers.ts). */
export const revivalTotem = building({
  id: 'reviver',
  key: 12,
  name: 'Revival totem',
  article: 'a revival totem',
  blurb: 'Ghosts come back to life here. You choose who may, and what it costs.',
  color: 0x2c8fa3,
  cost: REVIVER_COST,
  devilPay: COINS_PER_REVIVER,
  radius: 0.55,
  height: 2.2,
  shop: false,
  ghosts: true,
  neutral: false,
  chips: () => [0x7fa6b8, 0x5ff0ff],
  legend: 'revival totem of a player',
  sign: SIGNS.ankh,
  manual: {
    look: 'a stone pillar with a cyan ring, on a round step. A light circles it for every life it has left',
    use: 'see <i>Revival totems of players</i>',
    section: () => `
    <h4 id="revivers" data-at="revivers">Revival totems of players</h4>
    <ul>
      <li>You can build a revival totem almost anywhere, for <b>${REVIVER_COST} coins</b>. A ghost at one comes back to life with <kbd>E</kbd>, as at those that stand in the wild. The living see this one too.</li>
      <li>Its owner decides <b>who may use it</b>: everyone, their guild, or only they themselves; and <b>what it costs</b>, from nothing to ${BALL_FEE_MAX} coins (${REVIVER_FEE} at first). Press <kbd>E</kbd> at yours. You get all of it, wherever you are, and pay nothing yourself. If you are in a guild, a new one is for your guild.</li>
      <li>It has <b>${REVIVER_LIVES} lives</b>, for everyone together, and gets one back every ${LIFE_EVERY} s. The lights that circle it show how many are left.</li>
      <li>It has no upkeep, and lightning does it no harm. It comes down like a shack, and pays a devil +${COINS_PER_REVIVER}. When its owner has left the game, it is for everyone, and free.</li>
      <li>AI ghosts use one that is close, if they may and it is not too dear. AI players do not build them yet.</li>
    </ul>
    `,
  },
});
