/**
 * Challenging the gods: whoever presses E at a challenge totem makes the cooperative games around it harder for a while, and they pay
 * more. Harder means that it takes more players who work together, not only quicker ones:
 * - Keep-up: a ball cannot be touched by the last two who touched it, so it takes three to keep one up instead of two.
 * - Herding: a deer slips through a narrower gap, so it takes four to corner it instead of three. And it cannot be sneaked up on from behind.
 * - Cattle: cows notice people only from closer by, so a line has to be tighter, and more of them are nervous.
 *
 * There are two difficulties: the usual one, and this one. It goes by place, so friends cannot do the easy part of a game with the usual
 * rules and have it paid as a hard one: a deer counts where it is, a ball where it was served, and a herd of cattle where people took it on.
 */

/** How far around its totem a challenge reaches (meters). */
export const CHALLENGE_RANGE = 80;
/** How long it lasts (seconds). */
export const CHALLENGE_SECONDS = 300;
/** What cooperative games pay in it, times the usual. */
export const CHALLENGE_PAY = 2;
/** How many players each game takes in it, at least. */
export const CHALLENGE_BALL_TEAM = 3;
export const CHALLENGE_HERD_TEAM = 4;
