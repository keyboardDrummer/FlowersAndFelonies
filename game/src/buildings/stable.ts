import { SIGNS } from '../mapIcons';
import { building } from './building';

/** A bit more than a shop. It earns nothing by itself: what its cattle pay goes to those who drive them home. */
export const STABLE_COST = 500;
/** For a devil who brings one down: less than it costs. */
export const COINS_PER_STABLE = 150;

/** Where cattle are driven to. Herds only come to land that has one (see sim/rules/cattle.ts). */
export const stable = building({
  id: 'stable',
  key: 14,
  name: 'Stable',
  article: 'a stable',
  blurb: 'Herds of cattle only come where there is a stable, and this is where to drive them.',
  color: 0xa83a2c,
  cost: STABLE_COST,
  devilPay: COINS_PER_STABLE,
  radius: 1.9,
  height: 3.2,
  large: true,
  shop: false,
  neutral: false,
  botsWreck: false,
  placing: ({ sim, at }) => (sim.stablesNear(at).length ? ' (herds come to this land already)' : sim.wolfLand(at) ? ' (the first here: herds will come, and wolves)' : ' (the first here: herds will come)'),
  legend: 'stable',
  sign: SIGNS.barn,
  manual: {
    look: 'a big red barn with an open door, and hay in front of it',
    use: 'see <i>Stables</i>',
    section: () => `
    <h4 id="stables" data-at="stables">Stables</h4>
    <ul>
      <li>A stable costs <b>${STABLE_COST} coins</b>, and can only stand in the Meadows, the Blooming Desert, the Fire Jungle, Midland or the Ashlands. As long as there is one, <b>herds of cattle</b> cross the land, and without one none come. One is enough for the whole zone.</li>
      <li>Everywhere but in the Meadows a stable draws <b>wolves</b> too: put it inside the walls of a town (see <i>Wolves</i>).</li>
      <li>Cattle are at home there: drive them to it with your guild, and every cow pays (see <i>Cattle drive</i>). Anyone may bring a herd to any stable, and the pay goes to those who drove it, not to the owner.</li>
      <li>A herd needs room. The edge of a town, with open land around it, is a better place than between the houses, and cattle do not go through walls.</li>
      <li>It has no upkeep, and lightning does it no harm. Three hits bring it down, which pays a devil +${COINS_PER_STABLE}.</li>
      <li>AI players build one for a town that does well, but leave it to players for the first few minutes.</li>
    </ul>
    `,
  },
});
