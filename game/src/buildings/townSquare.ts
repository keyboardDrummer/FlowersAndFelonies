import { within } from '../sim/math';
import { isShop } from '../sim/shacks';
import { building, drawDot } from './building';
import { pct } from './format';
import { roadNode, roadsText } from './waypoint';

/** Half a shack. Its roads come on top, by the meter (see roadCost). */
export const TOWN_COST = 200;
/** For a devil who brings one down: less than it costs. */
export const COINS_PER_TOWN = 100;
/** Shops whose middle is this close to a town square (meters) are in the town. */
export const TOWN_REACH = 20;
/** Town squares keep this far apart: more than twice their reach, so no shop is in two towns. */
export const TOWN_GAP = 50;
/** The owner of a shop in a town earns this many times as much on every sale. Customers pay the same. */
export const TOWN_BOOST = 1.05;
/** Its clock tower stands beside the middle, clear of the roads that meet there. */
export const TOWER_DIST = 2.4;
export const TOWER_RADIUS = 0.5;
export const TOWER_HEIGHT = 5;

/** The middle of a town: it gives it a name, and the shops around it a bit more profit (see sim/rules/towns.ts). Roads run to it. */
export const townSquare = building({
  ...roadNode,
  id: 'town',
  key: 10,
  name: 'Town square',
  article: 'a town square',
  blurb: `Name your town. Shops within ${TOWN_REACH} m earn ${pct(TOWN_BOOST - 1)} more, and roads run to it.`,
  color: 0xc8503c,
  cost: TOWN_COST,
  devilPay: COINS_PER_TOWN,
  radius: TOWER_RADIUS,
  height: TOWER_HEIGHT,
  post: { dist: TOWER_DIST, angle: Math.PI / 4 },
  designed: true,
  botsWreck: false,
  // Stone: a town does not lose its name to one bolt.
  burns: false,
  chips: () => [0xa9a79f, 0x8f8d86, 0xc8503c],
  placing({ sim, at, plan }) {
    const n = sim.shacks.filter((s) => s.owner >= 0 && isShop(s.kind) && within(s.pos, at, TOWN_REACH)).length;
    return ` (${n ? `${n === 1 ? '1 shop' : `${n} shops`} within ${TOWN_REACH} m` : 'no shop within reach yet'})${roadsText(plan)}`;
  },
  legend: 'town square',
  // A paved circle with a square in it.
  draw(m) {
    drawDot(5.5)(m);
    m.ctx.fillStyle = '#fff3c4';
    m.ctx.fillRect(m.x - 2 * m.k, m.z - 2 * m.k, 4 * m.k, 4 * m.k);
  },
  manual: {
    look: 'a wide paved circle with a clock tower that bears the name of the town',
    use: 'see <i>Town squares</i>',
    section: () => `
    <h4 id="towns">Town squares</h4>
    <ul>
      <li>A town square costs <b>${TOWN_COST} coins</b>. Whoever builds it <b>names the town</b>: that name is on its clock tower and on the map (<kbd>Tab</kbd>). No two towns have the same name.</li>
      <li>Every shop within <b>${TOWN_REACH} m</b> of it earns its owner <b>${pct(TOWN_BOOST - 1)} more</b> on every sale, whoever built the square. Customers pay the same.</li>
      <li>Town squares keep at least <b>${TOWN_GAP} m</b> apart.</li>
      <li>It is a waypoint too: roads run to it just the same (see <i>Roads</i>).</li>
      <li>It comes down like a shack, and pays a devil +${COINS_PER_TOWN}. Lightning does not burn it: a bolt counts as one hit. The name goes with it.</li>
    </ul>
    `,
  },
});
