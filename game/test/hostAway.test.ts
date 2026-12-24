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

/** PeerJS without a network: peers in this process, whose messages arrive at once. */
vi.mock('peerjs', () => {
  class Emitter {
    private handlers: [string, (x?: unknown) => void][] = [];
    on(type: string, f: (x?: unknown) => void) {
      this.handlers.push([type, f]);
    }
    once(type: string, f: (x?: unknown) => void) {
      this.on(type, f);
    }
    emit(type: string, x?: unknown) {
      for (const [t, f] of [...this.handlers]) if (t === type) f(x);
    }
  }
  const peers = new Map<string, FakePeer>();
  class FakeConn extends Emitter {
    open = false;
    other!: FakeConn;
    send(x: unknown) {
      this.other.emit('data', x instanceof Uint8Array ? x.slice().buffer : x);
    }
    close() {
      if (!this.open) return;
      this.open = this.other.open = false;
      this.emit('close');
      this.other.emit('close');
    }
  }
  class FakePeer extends Emitter {
    destroyed = false;
    private conns: FakeConn[] = [];
    constructor(id?: unknown) {
      super();
      if (typeof id === 'string') peers.set(id, this);
      queueMicrotask(() => this.emit('open'));
    }
    connect(id: string) {
      const [a, b] = [new FakeConn(), new FakeConn()];
      a.other = b;
      b.other = a;
      this.conns.push(a);
      queueMicrotask(() => {
        a.open = b.open = true;
        peers.get(id)!.emit('connection', b);
        a.emit('open');
      });
      return a;
    }
    destroy() {
      this.destroyed = true;
      for (const c of this.conns) c.close();
    }
  }
  return { default: FakePeer };
});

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
