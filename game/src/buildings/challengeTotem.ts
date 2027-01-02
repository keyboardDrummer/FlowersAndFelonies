import { SIGNS } from '../mapIcons';
import { COW_MINDS_HARD } from '../sim/cattle';
import {
  CHALLENGE_BALL_TEAM,
  CHALLENGE_HERD_TEAM,
  CHALLENGE_PAY,
  CHALLENGE_RANGE,
  CHALLENGE_SECONDS,
} from '../sim/challenge';
import { POINT_BLANK } from '../sim/herding';
import { within } from '../sim/math';
import { building } from './building';

/** As much as a watchtower or a revival totem: something a group of friends puts up together. */
export const CHALLENGE_TOTEM_COST = 300;
/** For a devil who brings one down: less than it costs. */
export const COINS_PER_CHALLENGE_TOTEM = 100;
/** This close to its middle anyone alive can challenge the gods (meters). */
export const CHALLENGE_TOTEM_REACH = 3;

/** Whoever presses E at it makes the cooperative games around it harder for a while, for more pay (see sim/rules/challenges.ts). */
export const challengeTotem = building({
  id: 'challenge',
  key: 15,
  name: 'Challenge totem',
  article: 'a challenge totem',
  blurb: `Challenge the gods here: for ${CHALLENGE_SECONDS / 60} minutes keep-up, deer and cattle within ${CHALLENGE_RANGE} m are harder, and pay ×${CHALLENGE_PAY}. For everyone.`,
  color: 0x8a35d0,
  cost: CHALLENGE_TOTEM_COST,
  devilPay: COINS_PER_CHALLENGE_TOTEM,
  radius: 1.3,
  height: 3.4,
  large: true,
  shop: false,
  neutral: false,
  chips: () => [0xf2eee2, 0xe0b040, 0xc77dff],
  placing({ sim, at }) {
    const n = sim.fields.filter((f) => within(f.arena.center, at, CHALLENGE_RANGE)).length;
    return ` (${n || 'no'} keep-up ${n === 1 ? 'post' : 'posts'} within its ${CHALLENGE_RANGE} m)`;
  },
  legend: 'challenge totem: harder games, more pay',
  sign: SIGNS.bolt,
  manual: {
    look: 'a little round temple with white columns, and a violet thunderbolt above it',
    use: 'see <i>Challenge the gods</i>',
    section: () => `
    <h4 id="challenge" data-at="challenge">Challenge the gods: harder games together, for more pay</h4>
    <p>A challenge totem costs <b>${CHALLENGE_TOTEM_COST} coins</b>, and there is none until someone builds one. Anyone alive can press <kbd>E</kbd> at it, whoever built it, and for ${CHALLENGE_SECONDS / 60} minutes the cooperative games within ${CHALLENGE_RANGE} m of it are harder and pay <b>×${CHALLENGE_PAY}</b>, for everyone. That is free, as often as you like, and it is no quest: you can do it during one.
    A pillar of light stands over the totem, and the map shows how far it reaches. So build it close to a keep-up post, or where the deer and cattle are. If there is only one post within reach, that stays within reach when it runs out of balls and moves.</p>
    <ul>
      <li><b>Keep-up</b>: the last <b>two</b> who touched a ball cannot touch it, so it takes ${CHALLENGE_BALL_TEAM} to keep one up. A ball stays as hard as it was when it was served.</li>
      <li><b>Herding</b>: deer slip through narrower gaps, so it takes ${CHALLENGE_HERD_TEAM} to corner one. They look all around, so you cannot sneak up on them from behind, and an arrow is only sure to hit from ${POINT_BLANK} m. It counts where the deer is.</li>
      <li><b>Cattle</b>: cows walk away from you only within ${COW_MINDS_HARD.walk} m, so stand closer to each other, and more of them are nervous. It counts where people took the herd on: then it is hard all the way to the stable, and pays ×${CHALLENGE_PAY} there.</li>
      <li>It has no upkeep, and lightning does it no harm. It comes down like a shack, which ends the challenge, and pays a devil +${COINS_PER_CHALLENGE_TOTEM}.</li>
      <li><b>AI players</b> do not build one or challenge the gods themselves, but they play along with a game that is harder.</li>
    </ul>
    `,
  },
});
