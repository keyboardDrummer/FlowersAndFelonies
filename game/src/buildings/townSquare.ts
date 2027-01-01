import { EXPENSES, INCOMES } from '../sim/shares';
import { within } from '../sim/math';
import { isShop } from '../sim/shacks';
import { building, SHACK_HP, TOWN_SHOP_HITS } from './building';
import { pct } from './format';
import { roadNode, roadsText } from './waypoint';
import { SIGNS } from '../mapIcons';

/** Half a shack. Its roads come on top, by the meter (see roadCost). */
export const TOWN_COST = 200;
/** For a devil who brings one down: less than it costs. */
export const COINS_PER_TOWN = 100;
/** Shops whose middle is this close to a town square (meters) are in the town. */
export const TOWN_REACH = 20;
/** Town squares keep this far apart: more than twice their reach, so no shop is in two towns. */
export const TOWN_GAP = 50;
/** The paving reaches this far from the middle, around the foot of the tower. */
export const TOWN_PAVED = 3.4;
/** In all zones, where bots plan their towns, they keep further apart (see Zone.townGap): at least 30 seconds on foot, along a road. 30 s x 4.2 m/s x 1.25 is 157.5 m. */
export const PLANNED_TOWN_GAP = 158;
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
  key: 9,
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
  chips: () => [0xa9a79f, 0x8f8d86, 0xc8503c],
  placing({ sim, at, plan }) {
    const n = sim.shacks.filter((s) => s.owner >= 0 && isShop(s.kind) && within(s.pos, at, TOWN_REACH)).length;
    return ` (${n ? `${n === 1 ? '1 shop' : `${n} shops`} within ${TOWN_REACH} m` : 'no shop within reach yet'})${roadsText(plan)}`;
  },
  legend: 'town square',
  sign: SIGNS.tower,
  manual: {
    look: 'a wide paved circle with a clock tower that bears the name of the town',
    use: 'see <i>Town squares</i>',
    section: () => `
    <h4 id="towns" data-at="towns">Town squares</h4>
    <ul>
      <li>A town square costs <b>${TOWN_COST} coins</b>. Whoever builds it <b>names the town</b>: that name is on its clock tower and on the big map (see <i>Map tables</i>). No two towns have the same name.</li>
      <li>The town belongs to the <b>guild</b> of whoever builds it, if they are in one (see <i>Guilds</i>).</li>
      <li>Every shop within <b>${TOWN_REACH} m</b> of it earns its owner <b>${pct(TOWN_BOOST - 1)} more</b> on every sale, whoever built the square. Customers pay the same. It also takes ${TOWN_SHOP_HITS} hits instead of ${SHACK_HP} to bring one down; lightning still burns it with one bolt.</li>
      <li>Town squares keep at least <b>${PLANNED_TOWN_GAP} m</b> apart: half a minute on foot, along a road.</li>
      <li>It is a waypoint too: roads run to it just the same (see <i>Roads</i>).</li>
      <li>The square itself comes down with ${SHACK_HP} hits, and pays a devil +${COINS_PER_TOWN}. Lightning does it no harm. The name goes with it.</li>
    </ul>
    <h4 id="guilds" data-at="guilds">Guilds</h4>
    <ul>
      <li>A <b>guild</b> is a group of people with a name. <kbd>U</kbd> shows yours. <b>Found</b> one anywhere, for free, or <b>join</b> one: go to someone in it, or to the square of a town it owns (<kbd>E</kbd>). You are in one guild at a time.</li>
      <li>A guild can own towns, and does not need one: it goes on when its last town comes down, and ends when it has neither members nor towns. If you built a town before you found a guild, the guild gets it.</li>
      <li><kbd>Enter</kbd> <b>talks to your guild</b>: everyone in it reads that, wherever they are. When someone blows the horn of a watchtower close to a town, the guild that owns the town reads where to look. You can mute people with <kbd>U</kbd>.</li>
      <li>A guild can <b>share income and expenses</b>. Whoever founds it chooses which kinds: <b>income</b> from ${INCOMES.map((k) => `<i>${k.name.toLowerCase()}</i> (${k.blurb})`).join(', ')}; and <b>expenses</b> for ${EXPENSES.map((k) => `<i>${k.name.toLowerCase()}</i> (${k.blurb})`).join(', ')}. That cannot be changed later, and you see it before you join.</li>
      <li>Shared income goes into the <b>bank</b> of the guild, and that pays the shared expenses. What it is short, whoever spends pays. AI players do not share. What you build is still yours alone. Coins from the coin magnet, taxes and donations are never shared.</li>
      <li>The bank is at the oldest town square of the guild. Whoever brings that down takes <b>half</b> of it, unless they are in the guild; the rest moves to its next town. Without a town a guild shares nothing, and what is left in the bank waits until it has one.</li>
      <li>With <kbd>U</kbd> you put coins of your own in the bank, or vote to pay it out: when more than half of the people in the game want that, everyone in the guild gets as much. If you leave the guild, your coins in the bank stay behind.</li>
      <li>In a guild with AI players, one of them often acts as <b>captain</b>: when devils come for a town, it says in the chat where to gather, and armed AI players go there. You can lead them yourself: be near that town and say something first, and they gather around you.</li>
    </ul>
    `,
  },
});
