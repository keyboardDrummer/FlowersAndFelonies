import { describe, expect, it } from 'vitest';
import { MANUAL_SECTIONS } from '../src/manual';
import { AIDirector } from '../src/sim/ai';
import { v } from '../src/sim/math';
import { populate } from '../src/sim/roster';
import { Player, Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';
import { zoneOf } from '../src/sim/zones';
import { statusLine } from '../src/statusLine';

/** What is on the screen: without the tags. */
const text = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&\w+;/g, ' ');
const LONGEST = 90;
const SKILLS = { sight: 4, sixthSense: 4, running: 4 };

/** Everything that is wrong with the line this player sees now. */
function wrong(sim: Sim, p: Player): string | null {
  const { html, more } = statusLine(sim, p);
  const says = text(html);
  if (/<br|undefined|NaN/.test(html)) return `not one line: ${html}`;
  // (A duel may be added to anything.)
  if (says.replace(/ · Duel: .*$/, '').length > LONGEST) return `too long (${says.length}): ${says}`;
  const page = MANUAL_SECTIONS.find((s) => s.id === more.page);
  if (!page) return `no page ${more.page}`;
  if (more.at && !page.html().includes(`data-at="${more.at}"`)) return `no part ${more.at} on ${more.page}`;
  return null;
}

describe('the line at the top', () => {
  for (const zone of ['start', 'average', 'warzone']) {
    it(`is one short line for everyone, whatever they do, and the manual has more about it (${zone})`, () => {
      const sim = new Sim(new World(7, undefined, zoneOf(zone)), 7);
      const ai = new AIDirector(sim, 7);
      populate(sim, ai, { humanName: 'A name this long', humanSkills: SKILLS, bots: 40 });
      const seen = new Set<string>();
      const bad = new Set<string>();
      for (let i = 0; i < 30 * 70; i++) {
        ai.update(1 / 30);
        sim.step(1 / 30);
        if (i % 30) continue;
        for (const p of sim.players) {
          const more = statusLine(sim, p).more;
          seen.add(more.at ?? more.page);
          const w = wrong(sim, p);
          if (w) bad.add(w);
        }
      }
      expect([...bad]).toEqual([]);
      // (There is less going on where it is safe.)
      expect(seen.size).toBeGreaterThan(zoneOf(zone).risk === 'safe' ? 3 : 5);
    }, 60_000);
  }

  it('says the same in the same situation, however often you were in it', () => {
    const sim = new Sim(new World(3), 3);
    const me = sim.addPlayer({ name: 'Me', color: 0, skills: SKILLS, isHuman: true, pos: v(0, 0) });
    const first = statusLine(sim, me).html;
    me.ghost = true;
    expect(text(statusLine(sim, me).html)).toContain('find a cyan revival totem');
    me.ghost = false;
    expect(statusLine(sim, me).html).toBe(first);
  });
});
