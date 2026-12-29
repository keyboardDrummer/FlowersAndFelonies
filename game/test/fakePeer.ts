/** PeerJS without a network: peers in this process, whose messages arrive at once. Use: vi.mock('peerjs', () => import('./fakePeer')) */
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
/** All that was sent, and over which end of a connection. */
export const sent: [FakeConn, unknown][] = [];
class FakeConn extends Emitter {
  open = false;
  other!: FakeConn;
  send(x: unknown) {
    sent.push([this, x]);
    this.other.emit('data', x instanceof Uint8Array ? x.slice().buffer : x);
  }
  close() {
    if (!this.open) return;
    this.open = this.other.open = false;
    this.emit('close');
    this.other.emit('close');
  }
}
export default class FakePeer extends Emitter {
  destroyed = false;
  private conns: FakeConn[] = [];
  constructor(private readonly id?: unknown) {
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
      const host = peers.get(id);
      if (!host) return this.emit('error', { type: 'peer-unavailable' });
      a.open = b.open = true;
      host.conns.push(b);
      host.emit('connection', b);
      a.emit('open');
    });
    return a;
  }
  destroy() {
    this.destroyed = true;
    if (peers.get(this.id as string) === this) peers.delete(this.id as string);
    for (const c of this.conns) c.close();
  }
}
