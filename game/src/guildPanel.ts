import { escapeHtml, hex, pct } from './buildings/format';
import { muted } from './chat';
import { HumanInput } from './input';
import { eBusyHere } from './shack';
import { HOVELS_COUNT, Shack } from './sim/shacks';
import {
  cleanShares,
  EXPENSES,
  INCOMES,
  ShareKind,
} from './sim/shares';
import {
  BANK_LOOT,
  cleanGuildName,
  Guild,
  GUILD_NAME_MAX,
  Player,
  Sim,
} from './sim/sim';

/** The town square E is about here, if any: whatever else E does goes first. */
const squareHere = (sim: Sim, me: Player): Shack | undefined => (sim.shackAt(me) || sim.monumentAt(me) || sim.mapTableAt(me) || sim.waypointBy(me) ? undefined : sim.squareAt(me));

/** What the prompt says at a town square; empty when E does something else. */
export const squarePrompt = (sim: Sim, me: Player) => {
  const s = squareHere(sim, me);
  if (!s?.town) return '';
  const g = sim.guildOf(s);
  if (g) return `<kbd>E</kbd>: ${escapeHtml(g.name)}, owners of ${escapeHtml(s.town)}`;
  return s.owner === me.id && !sim.guildOf(me) ? `<kbd>E</kbd>: found a guild, to own ${escapeHtml(s.town)}` : '';
};

/** "trades with Annville and Botville: work for 8 hovels". */
const tradeText = (sim: Sim, town: Shack) => {
  const partners = sim.tradePartners(town).map((t) => escapeHtml(t.town ?? ''));
  const work = Math.min(HOVELS_COUNT, sim.hovelsWanted(town));
  return partners.length ? `trades with ${partners.join(', ')}: work for ${work}` : 'no road to another town to trade with';
};

/** The kinds of coins a guild can share, to choose from. */
const choices = (title: string, kinds: readonly { id: ShareKind; name: string; blurb: string }[]) =>
  `<h4>${title}</h4>${kinds.map((k) => `<label><input type="checkbox" value="${k.id}"><span><b>${k.name}</b> <small>${k.blurb}</small></span></label>`).join('')}`;
/** What a guild shares, in words. */
const sharesHtml = (g: Guild) => {
  const names = (kinds: readonly { id: ShareKind; name: string }[]) => kinds.filter((k) => g.shares?.includes(k.id)).map((k) => k.name.toLowerCase()).join(', ') || 'nothing';
  return g.shares ? `<p class="shares">Shares income from: <b>${names(INCOMES)}</b><br>Shares the cost of: <b>${names(EXPENSES)}</b></p>` : '<p class="shares">Everyone keeps and pays their own coins.</p>';
};
const GIFTS = [10, 100, 1000];

/** Your guild: U opens this window anywhere, and E does at a town square. Here you found a guild, join one that is around, or leave yours. */
export class GuildPanel {
  private readonly el = document.getElementById('guild')!;
  private readonly body: HTMLElement;
  private readonly form: HTMLElement;
  private readonly box: HTMLInputElement;
  private open = false;
  private html = '';
  /** It opens: the other menus should close. */
  onOpen: () => void = () => {};

  constructor(
    private readonly sim: Sim,
    private readonly me: Player,
    private readonly input: HumanInput,
    /** Whether another window is open. */
    busy: () => boolean,
  ) {
    this.el.innerHTML =
      `<div class="body"></div><div class="found"><h3>Found a guild</h3><div class="row"><input type="text" maxlength="${GUILD_NAME_MAX}" autocomplete="off" placeholder="Its name" aria-label="Name of the guild"><button data-do="found" class="buy">Found it</button></div><div class="warn"></div>` +
      `<details><summary>Share coins: <b class="count"></b></summary><p class="small">What you tick goes through the bank of the guild: income goes in, and it pays the expenses for as long as it has coins. The bank is at the town square of the guild: without a town nothing is shared. You cannot change this later. AI players do not share.</p>${choices('Income', INCOMES)}${choices('Expenses', EXPENSES)}</details></div>` +
      '<p class="small"><kbd>Enter</kbd> talks to everyone in your guild, wherever they are. <kbd>U</kbd> or <kbd>Esc</kbd> closes.</p>';
    this.body = this.el.querySelector('.body')!;
    this.form = this.el.querySelector('.found')!;
    this.box = this.el.querySelector<HTMLInputElement>('input[type="text"]')!;
    this.el.addEventListener('mousedown', (e) => e.stopPropagation());
    this.el.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest('button');
      if (!b) return;
      if (b.dataset.join) this.input.guild({ join: Number(b.dataset.join) });
      if (b.dataset.do === 'leave') this.input.guild({ leave: true });
      if (b.dataset.give) this.input.guild({ give: Number(b.dataset.give) });
      if (b.dataset.payout) this.input.guild({ payout: b.dataset.payout === 'true' });
      if (b.dataset.do === 'found') this.found();
      const id = Number(b.dataset.mute);
      if (b.dataset.mute && !muted.delete(id)) muted.add(id);
      this.update();
    });
    this.box.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.setOpen(false);
      if (e.key === 'Enter' && !e.isComposing) {
        // (Or this same press would open the chat.)
        e.stopPropagation();
        this.found();
      }
    });
    window.addEventListener('keydown', (e) => {
      if (e.repeat || !input.enabled || e.target instanceof HTMLInputElement) return;
      if (e.code === 'KeyU') this.setOpen(!this.open && !busy());
      else if (e.code === 'KeyE') this.setOpen(!this.open && !busy() && !!squarePrompt(sim, me) && !eBusyHere(sim, me, false));
      else if (['Escape', 'KeyZ', 'KeyJ', 'KeyB', 'KeyT', 'Enter'].includes(e.code)) this.setOpen(false);
    });
  }

  get isOpen() {
    return this.open;
  }

  private chosen(): ShareKind[] {
    return cleanShares([...this.el.querySelectorAll<HTMLInputElement>('.found details input:checked')].map((x) => x.value));
  }

  private found() {
    const name = cleanGuildName(this.box.value);
    if (this.sim.guildNameProblem(name)) return;
    this.input.guild({ found: name, shares: this.chosen() });
    for (const x of this.el.querySelectorAll<HTMLInputElement>('.found details input')) x.checked = false;
    this.box.value = '';
    this.box.blur();
  }

  private setOpen(open: boolean) {
    if (open === this.open) return;
    this.open = open;
    this.el.style.display = open ? 'block' : 'none';
    if (open) {
      this.onOpen();
      if (document.pointerLockElement) document.exitPointerLock();
    } else this.box.blur();
    this.update();
  }

  /** The bank of your guild. */
  private bank(g: Guild) {
    const { sim, me } = this;
    if (!g.shares && !g.bank) return '';
    const coins = g.bank ?? 0;
    const at = sim.bankAt(g.id);
    if (!at) return `<h3>Bank: ◉ ${coins}</h3><p class="small">Nothing is shared until the guild owns a town${coins ? ', and nobody can get at these coins until then' : ''}.</p>`;
    const votes = sim.payoutVotes(g);
    const wants = !!g.payout?.includes(me.id);
    return (
      `<h3>Bank: ◉ ${coins}</h3><p class="small">At the square of ${escapeHtml(at.town ?? '')}. Whoever brings that down takes ${pct(BANK_LOOT)} of it.</p>` +
      `<div class="row">${GIFTS.map((n) => `<button data-give="${n}"${me.coins < n ? ' disabled' : ''}>Put in ◉ ${n}</button>`).join('')}</div>` +
      `<div class="row"><button data-payout="${!wants}"${coins ? '' : ' disabled'}>${wants ? 'Do not pay it out' : 'Vote to pay it out'}</button> <span class="small">${votes.for} of ${votes.needed} votes needed. Everyone gets as much.</span></div>`
    );
  }

  private about(g: Guild, buttons: string) {
    const { sim, me } = this;
    const members = sim.guildMembers(g.id).sort((a, b) => Number(b.isHuman) - Number(a.isHuman) || a.name.localeCompare(b.name));
    const towns = sim.guildTowns(g.id).map((s) => `${escapeHtml(s.town ?? '')} (${sim.hovelsFor(s.town)} hovels, ${tradeText(sim, s)})`);
    const row = (p: Player) =>
      `<li><i style="background:${hex(p.color)}"></i>${escapeHtml(p.name)}${p === me ? ' (you)' : ''}${p.isHuman && p !== me ? ` <button data-mute="${p.id}">${muted.has(p.id) ? 'Hear again' : 'Mute'}</button>` : ''}</li>`;
    return (
      `<h2>${escapeHtml(g.name)}</h2><p>${members.length === 1 ? '1 member' : `${members.length} members`} · ${towns.length ? `owns ${towns.join(', ')}` : 'owns no town'}</p>${sharesHtml(g)}${me.guild === g.id ? this.bank(g) : ''}` +
      `<ul>${members.map(row).join('')}</ul><div class="row">${buttons}</div>`
    );
  }

  /** Call every frame. */
  update() {
    if (!this.open) return;
    const { sim, me } = this;
    const mine = sim.guildOf(me);
    const here = sim.guildsHere(me);
    const html =
      (mine ? this.about(mine, '<button data-do="leave">Leave the guild</button>') : '<h2>Guilds</h2><p>You are in no guild.</p>') +
      here.map((g) => this.about(g, `<button data-join="${g.id}" class="buy">Join${mine ? `, and leave ${escapeHtml(mine.name)}` : ''}</button>`)).join('') +
      (mine || here.length ? '' : '<p>To join one, go to someone in it, or to the square of a town it owns.</p>');
    if (html !== this.html) this.body.innerHTML = this.html = html;
    const chosen = this.chosen().length;
    const count = chosen ? `${chosen} kinds`.replace(/^1 kinds/, '1 kind') : 'nothing';
    const counter = this.el.querySelector('.count')!;
    if (counter.textContent !== count) counter.textContent = count;
    this.form.style.display = mine ? 'none' : 'block';
    const name = cleanGuildName(this.box.value);
    const problem = sim.guildNameProblem(name);
    const warn = name && problem ? `${problem[0].toUpperCase()}${problem.slice(1)}.` : '';
    const at = this.el.querySelector<HTMLElement>('.warn')!;
    if (at.textContent !== warn) at.textContent = warn;
    this.el.querySelector<HTMLButtonElement>('button[data-do="found"]')!.disabled = !!problem;
  }
}
