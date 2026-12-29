/** What the screen says about the bone curse (see sim/rules/bones.ts). It never says how many skeletons there are, or how late it is. */
import { clock, escapeHtml } from './buildings/format';
import {
  BONE_PRICE,
  BoneLink,
  boneProfit,
  Player,
  Pyramid,
  Sim,
} from './sim/sim';
import { killsDeer } from './sim/weapons';

/** The colour of every skeleton on the map: the same, whoever it is. */
export const BONE_COLOR = 0xf1ead6;

/** Someone alive is told about a skeleton they see within this many meters. */
const WARN_RANGE = 30;

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '±0');

/** The status line of a skeleton. */
export function bonesText(sim: Sim, me: Player): string {
  const b = me.bones!;
  const what = sim.isDown(me) ? `<span class="warn">in pieces for ${clock(Math.ceil(b.downUntil - sim.time))}</span>` : `touch people: <b>+${BONE_PRICE}</b> each`;
  return `<b class="bones">Skeleton</b> · ${what} · you are at <b>${signed(b.ribs - b.paid)}</b>`;
}

/** The warning for someone who sees a skeleton close by; empty if they do not. */
export function bonesWarning(sim: Sim, me: Player): string {
  if (me.ghost || me.bones || !sim.skeletonNear(me, WARN_RANGE)) return '';
  const hit = killsDeer(me.item) ? 'hit it' : me.item === 'slingshot' ? 'sling a stone' : 'raise your shield';
  return `☠ <span class="bones">Skeleton!</span> Its touch costs ${BONE_PRICE} coins · sprint away, or ${hit}`;
}

/** The card with the whole pyramid, when the curse is over. */
export function pyramidCard(x: Pyramid, me: Player): string {
  const kids = new Map<number, number[]>();
  x.chain.forEach((l, i) => l.by !== null && kids.set(l.by, [...(kids.get(l.by) ?? []), i]));
  const row = (i: number): string => {
    const l = x.chain[i];
    const net = boneProfit(l);
    const own = l.id === me.id && i > 0;
    const what = i === 0 ? '' : ` <span class="${net > 0 ? 'up' : net < 0 ? 'down' : ''}">${signed(net)}</span>`;
    const under = kids.get(i);
    return `<li${own ? ' class="me"' : ''}><span class="nth">${i === 0 ? '☠' : `${i}.`}</span> ${escapeHtml(l.name)}${what}${under ? `<ul>${under.map(row).join('')}</ul>` : ''}</li>`;
  };
  const caught = x.chain.slice(1);
  const won = caught.filter((l) => boneProfit(l) > 0).length;
  const mine = x.chain.findIndex((l, i) => i > 0 && l.id === me.id);
  const about = (l: BoneLink) => `You were caught as <b>number ${mine}</b> of ${caught.length}, and caught ${l.caught} yourself · <span class="big">${signed(boneProfit(l))}</span>`;
  const you = mine > 0 ? about(x.chain[mine]) : 'You were never caught.';
  return (
    '<button class="close" title="Close (X)">×</button>' +
    `<h2>The bone curse has thawed</h2><p>${you}</p>` +
    `<p class="small">Of ${caught.length} caught, ${won} made a profit. Who caught whom:</p>` +
    `<ul class="pyramid">${row(0)}</ul>`
  );
}
