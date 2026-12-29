import {
  afterEach,
  beforeEach,
  expect,
  it,
  vi,
} from 'vitest';
import { Guest, Host } from '../src/net';
import { Sim } from '../src/sim/sim';
import { World } from '../src/sim/world';

vi.mock('peerjs', () => import('./fakePeer'));

const skills = { sight: 4, sixthSense: 4, running: 4 };
let page: EventTarget & { hidden: boolean };
const setHidden = (hidden: boolean) => {
  page.hidden = hidden;
  page.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => {
  page = Object.assign(new EventTarget(), { hidden: false });
  vi.stubGlobal('document', page);
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('location', { search: '', href: 'http://localhost/', protocol: 'http:' });
});
afterEach(() => vi.unstubAllGlobals());

async function game() {
  const sim = new Sim(new World(11), 2);
  const me = sim.addPlayer({ name: 'Host', color: 0, skills, isHuman: true });
  const host = new Host(sim, { clientId: 'h', selfId: me.id, maxHumans: 4, spawnNear: () => ({ x: 10, z: 10 }) });
  await host.start('game');
  const join = async (client: string) => {
    const guest = new Guest();
    await guest.join('game', { name: client, skills, client });
    return guest;
  };
  return { host, join };
}

it('guests know when the host is away, also those who join meanwhile', async () => {
  const { host, join } = await game();
  const early = await join('early');
  expect(early.hostAway).toBe(false);
  setHidden(true);
  expect(early.hostAway).toBe(true);
  const late = await join('late');
  expect(late.hostAway).toBe(true);
  setHidden(false);
  expect([early.hostAway, late.hostAway]).toEqual([false, false]);
  host.stop();
});

it('nothing moves for a guest while the host is away', async () => {
  const { host, join } = await game();
  const guest = await join('g');
  const mirror = new Sim(new World(11));
  guest.attach(mirror);
  setHidden(true);
  const t = mirror.time;
  guest.smooth(mirror, 1);
  expect(mirror.time).toBe(t);
  setHidden(false);
  guest.smooth(mirror, 1);
  expect(mirror.time).toBe(t + 1);
  host.stop();
});

it('a guest that lost its host no longer calls it away', async () => {
  const { host, join } = await game();
  const guest = await join('g');
  setHidden(true);
  guest.disconnect();
  expect(guest.hostAway).toBe(false);
  host.stop();
});
