import { within } from '../sim/math';
import { building, SHACK_COST, SHACK_HP } from './building';

/** A lightning rod costs as much as one and a half shacks. */
export const ROD_COST = Math.round(SHACK_COST * 1.5);
/**
 * A lightning rod guards the buildings whose middle is this close to it (meters): a cluster of shops around it, which keep
 * SHACK_GAP apart. Fairly small, about a keep-up field (BALL_FIELD_RADIUS). Shops spread over the map are each a rod of
 * their own away.
 */
export const ROD_REACH = 12;
/** A lightning rod is a pole on a small footing: solid this far around its middle. */
export const ROD_RADIUS = 0.45;
export const ROD_HEIGHT = 5;

/** Sells nothing: it takes the storm's bolts for the buildings around it, for one storm (see Sim.rodFor). */
export const rod = building({
  id: 'rod',
  key: 5,
  name: 'Lightning rod',
  article: 'a lightning rod',
  blurb: 'Takes the bolts for the buildings around it, for one storm.',
  color: 0xe8c23a,
  cost: ROD_COST,
  radius: ROD_RADIUS,
  height: ROD_HEIGHT,
  shop: false,
  neutral: false,
  /** How many buildings one placed here would guard. */
  placing({ sim, at }) {
    const n = sim.shacks.filter((s) => s.kind !== 'rod' && within(s.pos, at, ROD_REACH)).length;
    if (!n) return ' (no building within reach yet)';
    return ` (it guards ${n === 1 ? '1 building' : `${n} buildings`} within ${ROD_REACH} m)`;
  },
  legend: null,
  // A zigzag bolt, with a faint ring around what it guards.
  draw({ ctx, x, z, k, s, shack }) {
    ctx.moveTo(x + 2 * k, z - 7 * k);
    ctx.lineTo(x - 4 * k, z + 1 * k);
    ctx.lineTo(x, z + 1 * k);
    ctx.lineTo(x - 2 * k, z + 7 * k);
    ctx.lineTo(x + 4 * k, z - 1 * k);
    ctx.lineTo(x, z - 1 * k);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = shack.spent ? 0.25 : 0.5;
    ctx.strokeStyle = ctx.fillStyle;
    ctx.lineWidth = k;
    ctx.beginPath();
    ctx.arc(x, z, ROD_REACH * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
  },
  manual: {
    look: 'a tall iron pole with a brass point and a yellow bolt',
    use: 'sells nothing, but guards the buildings around it from the storm',
    section: () => `
    <h4>Lightning rods</h4>
    <ul>
      <li>A lightning rod guards every building within <b>${ROD_REACH} m</b> of it. A bolt that would hit one of them lands on the rod instead,
      and kills whoever stands by it. Lightning does the rod no harm.</li>
      <li>It is good for <b>one storm</b>: once the storm comes within reach, the rod crackles at its point, and when the storm has moved on, the rod is gone.
      The next time, the shacks are on their own again unless someone builds a new one.</li>
      <li>So it pays to build shacks of different kinds close together: one rod guards them all. Building one costs as much as one and a half shacks.</li>
      <li>Blades and arrows bring it down like a shack (${SHACK_HP} hits), and it pays a devil the same.</li>
    </ul>
    `,
  },
});
