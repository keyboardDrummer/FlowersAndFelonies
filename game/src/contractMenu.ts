import { Player, Sim } from './sim/sim';
import {
  Contract,
  CONTRACT_MAX_LIMIT,
  CONTRACT_MAX_MINUTES,
  contractCost,
  ContractKind,
  ContractOrder,
  CONTRACTS_EACH,
  protectShare,
} from './sim/contracts';
import { shackSpec } from './sim/shacks';
import { dist } from './sim/math';
import { escapeHtml } from './buildings/format';

/** The amounts and times you can choose from. */
const PAY: Record<ContractKind, number[]> = { kill: [25, 50, 75, 100, 150, 200, 300, 400, 500, 750, 1000], protect: [5, 10, 20, 30, 40, 50, 60, 80, 100, 150, 200, 300, 400, 500, 750, 1000] };
const STAKE = [0, 25, 50, 100, 150, 200, 300, 400, 500, 750, 1000];
const MINUTES = [1, 2, 3, 5, 7, CONTRACT_MAX_MINUTES];
/** How many can take it: 0 is any number. */
const LIMIT: Record<ContractKind, number[]> = { kill: [1, 2, 3, 4, 5, 7, CONTRACT_MAX_LIMIT, 0], protect: [1, 2, 3, 4, 5, 7, CONTRACT_MAX_LIMIT] };

const time = (s: number) => `${Math.floor(Math.max(0, s) / 60)}:${String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0')}`;
/** Coins a minute for each of n protectors, in at most one decimal (rounded down: it is a promise). */
export const shareText = (o: Pick<Contract, 'pay'>, n: number) => `${Math.floor(protectShare(o, n) * 10 + 1e-6) / 10}`;
/** What a protector gets: now, if they have it, and else at least, however many more take it. */
function protectPay(o: Pick<Contract, 'pay' | 'limit' | 'takers'>, me: Player) {
  if (o.limit === 1) return `◉ ${o.pay} a minute`;
  const least = `at least ◉ ${shareText(o, o.limit)}`;
  if (!o.takers.includes(me.id)) return `◉ ${o.pay} a minute, shared: ${least} for you`;
  return `◉ ${shareText(o, o.takers.length)} a minute now${o.takers.length < o.limit ? `, ${least}` : ''}`;
}
/** What a contract asks and pays, in a few words. */
export const contractTerms = (o: Pick<Contract, 'kind' | 'pay' | 'stake' | 'limit' | 'takers'>, me: Player) =>
  o.kind === 'kill' ? `◉ ${o.pay} for the kill` : `${protectPay(o, me)}${o.stake ? `; you pay ◉ ${o.stake} if it fails` : ''}`;
export const contractTitle = (o: Contract, me: Player) => `${o.kind === 'kill' ? 'Kill' : 'Protect'} <b>${o.target === me.id ? 'you' : escapeHtml(o.what)}</b>`;
export const contractLeft = (o: Contract, now: number) => time(o.until - now);

interface Form {
  kind: ContractKind;
  /** Which of the possible targets. */
  at: number;
  pay: number;
  stake: number;
  minutes: number;
  limit: number;
}

/**
 * The contracts players make for each other (J): the ones you can take here, the ones you have, and making one. Everything
 * works with the number keys, so the mouse can stay locked.
 */
export class ContractMenu {
  private readonly el = document.getElementById('contract-menu')!;
  private open = false;
  private form: Form | null = null;
  private html = '';
  onMake: (o: ContractOrder) => void = () => {};
  onTake: (id: number) => void = () => {};
  /** It opens: the other menus should close. */
  onOpen: () => void = () => {};

  constructor(
    private readonly sim: Sim,
    private readonly me: Player,
  ) {
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.target instanceof HTMLInputElement) return;
      if (e.code === 'KeyJ') this.setOpen(!this.open);
      else if (!this.open) return;
      else if (e.code === 'Escape') this.form ? this.back() : this.setOpen(false);
      else if (['KeyT', 'KeyB', 'KeyZ'].includes(e.code)) this.setOpen(false);
      else {
        const n = /^(?:Digit|Numpad)([0-9])$/.exec(e.code)?.[1];
        const b = n ? this.el.querySelector<HTMLButtonElement>(`button[data-key="${n}"]`) : null;
        if (b && !b.disabled) this.choose(b.dataset.do!);
      }
    });
    // On press, not on click: the list is drawn again every second, which would swallow a click under way.
    this.el.addEventListener('mousedown', (e) => {
      e.stopPropagation();
      const b = (e.target as HTMLElement).closest('button');
      if (b && !b.disabled) this.choose(b.dataset.do!);
    });
  }

  get isOpen() {
    return this.open;
  }

  private setOpen(open: boolean) {
    this.open = open && !this.me.ghost;
    this.form = null;
    this.el.style.display = this.open ? 'block' : 'none';
    if (this.open) {
      this.onOpen();
      this.update();
    }
  }

  private back() {
    this.form = null;
    this.update();
  }

  private choose(what: string) {
    const [verb, arg] = what.split(':');
    const f = this.form;
    const turn = (list: number[], i: number, by: number) => Math.min(list.length - 1, Math.max(0, i + by));
    if (verb === 'take') {
      this.onTake(Number(arg));
      this.setOpen(false);
      return;
    } else if (verb === 'new') this.form = { kind: arg as ContractKind, at: 0, pay: arg === 'kill' ? 4 : 6, stake: 5, minutes: 2, limit: arg === 'kill' ? LIMIT.kill.length - 1 : 0 };
    else if (verb === 'back') this.form = null;
    else if (!f) return;
    else if (verb === 'target') f.at++;
    else if (verb === 'pay') f.pay = turn(PAY[f.kind], f.pay, Number(arg));
    else if (verb === 'stake') f.stake = turn(STAKE, f.stake, Number(arg));
    else if (verb === 'minutes') f.minutes = turn(MINUTES, f.minutes, Number(arg));
    else if (verb === 'limit') f.limit = turn(LIMIT[f.kind], f.limit, Number(arg));
    else if (verb === 'make') {
      const o = this.order(f);
      if (!o || this.sim.contractProblem(this.me, o)) return;
      this.onMake(o);
      this.setOpen(false);
      return;
    }
    this.update();
  }

  /** What or whom a contract of this kind can be about right now, the likeliest first. */
  private targets(kind: ContractKind): { name: string; on: Pick<ContractOrder, 'shack' | 'target'> }[] {
    const { sim, me } = this;
    const can = (on: Pick<ContractOrder, 'shack' | 'target'>) => !sim.contractProblem({ ...me, coins: Infinity }, { kind, ...on, pay: 1, stake: 0, minutes: 1, limit: 1 });
    const near = <T extends { pos: Player['pos'] }>(xs: T[]) => [...xs].sort((a, b) => dist(me.pos, a.pos) - dist(me.pos, b.pos));
    const others = near(sim.players.filter((q) => q !== me && can({ target: q.id })));
    if (kind === 'kill') {
      others.sort((a, b) => Number(b.id === me.killedBy) - Number(a.id === me.killedBy));
      return others.map((q) => ({ name: `${escapeHtml(q.name)}${q.id === me.killedBy ? ' <small>(killed you)</small>' : ''}`, on: { target: q.id } }));
    }
    const shacks = near(sim.shacks.filter((s) => can({ shack: s.id })));
    return [
      ...shacks.map((s) => ({ name: `${s.owner === me.id ? 'your' : s.owner < 0 ? 'the old' : `${escapeHtml(s.ownerName)}'s`} ${shackSpec(s.kind).name.toLowerCase()} <small>(${Math.round(dist(me.pos, s.pos))} m)</small>`, on: { shack: s.id } })),
      ...(can({ target: me.id }) ? [{ name: 'you', on: { target: me.id } }] : []),
      ...others.map((q) => ({ name: escapeHtml(q.name), on: { target: q.id } })),
    ];
  }

  private order(f: Form): ContractOrder | undefined {
    const list = this.targets(f.kind);
    const t = list[f.at % Math.max(1, list.length)];
    return t && { kind: f.kind, ...t.on, pay: PAY[f.kind][f.pay], stake: f.kind === 'kill' ? 0 : STAKE[f.stake], minutes: MINUTES[f.minutes], limit: LIMIT[f.kind][f.limit] };
  }

  /** Draws it again when something changed. Call every frame. */
  update() {
    if (!this.open) return;
    if (this.me.ghost) return this.setOpen(false);
    const html = this.form ? this.formHtml(this.form) : this.listHtml();
    if (html !== this.html) this.el.innerHTML = this.html = html;
  }

  private listHtml() {
    const { sim, me } = this;
    let n = 1;
    const here = sim.contractsNear(me).slice(0, 6).map((o) => {
      const why = sim.takeProblem(me, o);
      return `<button data-key="${n}" data-do="take:${o.id}"${why ? ' disabled' : ''}><kbd>${n++}</kbd><span class="label">${contractTitle(o, me)} for ${escapeHtml(o.byName)}<br><small>${contractTerms(o, me)} · ${contractLeft(o, sim.time)} left${o.limit ? ` · ${o.limit - o.takers.length} of ${o.limit} place${o.limit === 1 ? '' : 's'} free` : ''}${why ? ` · ${why}` : ''}</small></span></button>`;
    });
    const mine = sim.contracts.filter((o) => o.by === me.id || o.takers.includes(me.id)).map((o) => {
      const state = o.by === me.id
        ? o.takers.length ? `taken by ${escapeHtml(o.takers.map((id) => sim.player(id)?.name ?? '').join(', '))}${o.limit > 1 ? ` (${o.takers.length}/${o.limit})` : ''}` : 'nobody took it yet'
        : `for ${escapeHtml(o.byName)}`;
      return `<li>${contractTitle(o, me)} · ${state} · ${contractLeft(o, sim.time)}</li>`;
    });
    const full = sim.contracts.filter((o) => o.by === me.id).length >= CONTRACTS_EACH ? ' disabled' : '';
    return (
      '<div class="title">Contracts <small><kbd>J</kbd> closes</small></div>' +
      (here.length ? `<p class="note">Take a contract:</p>${here.join('')}` : '<p class="note">Nobody has a contract for you here. A 📜 over a player or a building is one: walk up to it.</p>') +
      '<p class="note">Make a contract for others:</p>' +
      `<button data-key="${n}" data-do="new:protect"${full}><kbd>${n++}</kbd><span class="label"><span class="protect">Protect</span> a building or a player</span></button>` +
      `<button data-key="${n}" data-do="new:kill"${full}><kbd>${n}</kbd><span class="label"><span class="devil">Kill</span> a player</span></button>` +
      (mine.length ? `<p class="note">Yours:</p><ul>${mine.join('')}</ul>` : '')
    );
  }

  private formHtml(f: Form) {
    const { sim, me } = this;
    const list = this.targets(f.kind);
    const kill = f.kind === 'kill';
    const title = `<div class="title">${kill ? '<span class="devil">Kill</span>' : '<span class="protect">Protect</span>'} contract <small><kbd>Esc</kbd> back</small></div>`;
    if (!list.length) return `${title}<p class="note">${kill ? 'You see nobody to put a reward on. Whoever killed you last always counts.' : 'Nothing to protect.'}</p><button data-key="0" data-do="back"><kbd>0</kbd><span class="label">Back</span></button>`;
    const o = this.order(f)!;
    const cost = contractCost(o);
    const problem = sim.contractProblem(me, o);
    let n = 2;
    const dial = (what: string, label: string, value: string) =>
      `<div class="dial"><span class="label">${label}</span><button data-key="${n}" data-do="${what}:-1"><kbd>${n++}</kbd> −</button><b>${value}</b><button data-key="${n}" data-do="${what}:1">+ <kbd>${n++}</kbd></button></div>`;
    return (
      title +
      `<button data-key="1" data-do="target"><kbd>1</kbd><span class="label">${kill ? 'Kill' : 'Protect'} <b>${list[f.at % list.length].name}</b>${list.length > 1 ? ` <small>· next (${list.length})</small>` : ''}</span></button>` +
      dial('pay', kill ? 'Reward' : 'You pay a minute', `◉ ${o.pay}`) +
      (kill ? '' : dial('stake', 'Each pays if it fails', `◉ ${o.stake}`)) +
      dial('minutes', 'Lasts', `${o.minutes} min`) +
      dial('limit', 'Players at most', o.limit ? `${o.limit}` : 'any') +
      `<button data-key="0" data-do="make"${problem ? ' disabled' : ''}><kbd>0</kbd><span class="label">Make it</span><span class="price">◉ ${cost}</span></button>` +
      (problem ? `<p class="note warn">${problem}</p>` : '') +
      `<p class="small">The coins are set aside now; what is not paid out comes back when it ends. ` +
      (kill
        ? 'You carry the contract around: others take it from you, and keep their place until it ends. The first of them to kill the target gets the reward.</p>'
        : `The contract hangs on what it protects. Whoever takes it shares the pay${o.limit > 1 ? `: at least ◉ ${shareText(o, o.limit)} a minute each, and all of it for one alone` : ''}. Each sets aside what they pay you if it is destroyed or killed.</p>`)
    );
  }
}
