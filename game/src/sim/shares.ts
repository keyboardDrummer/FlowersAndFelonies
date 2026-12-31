/**
 * What the people in a guild can share: kinds of income and of expenses. Whoever founds a guild chooses which of them it shares
 * (the rules are in rules/guildMoney.ts). Every way to earn or spend coins is of one kind here, or stays one's own: what a coin magnet or a
 * noble takes (whoever beats them must be able to take that back), donations, and what is lost to others.
 */
export const INCOMES = [
  { id: 'games', name: 'Games', blurb: 'flowers, mushrooms, pigeons, deer, cattle, golf, keep-up, lightning glass' },
  { id: 'trade', name: 'Trade', blurb: 'crates sold in another town' },
  { id: 'buildings', name: 'Buildings', blurb: 'what your shops, hovels, crystal balls and revival totems earn' },
  { id: 'contracts', name: 'Contracts', blurb: 'the pay for contracts you took' },
  { id: 'loot', name: 'Loot', blurb: 'from stealing, killing, duels and wrecking' },
] as const;
export const EXPENSES = [
  { id: 'building', name: 'Building', blurb: 'shops, towns, hovels, walls, roads and the like' },
  { id: 'upkeep', name: 'Upkeep', blurb: 'of shops, hovels, walls and waypoints' },
  { id: 'gear', name: 'Gear', blurb: 'weapons, boots, vehicles and fences' },
  { id: 'fees', name: 'Fees', blurb: 'crystal balls, and coming back to life' },
  { id: 'hiring', name: 'Hiring', blurb: 'contracts you make for others' },
  { id: 'market', name: 'Market', blurb: 'clothes, accessories and songs' },
  { id: 'monuments', name: 'Monuments', blurb: 'and decorations' },
] as const;

export type IncomeKind = (typeof INCOMES)[number]['id'];
export type ExpenseKind = (typeof EXPENSES)[number]['id'];
export type ShareKind = IncomeKind | ExpenseKind;

/** The kinds in a list that may come from another browser or an old save, each once. */
export const cleanShares = (x: unknown): ShareKind[] => (Array.isArray(x) ? [...INCOMES, ...EXPENSES].map((k) => k.id).filter((id) => x.includes(id)) : []);

/** What someone's part of an expense was. */
export interface Part {
  id: number;
  name: string;
  coins: number;
}

/** Coins that `by` still has to pay back to `to` (player ids). */
export interface Loan {
  id: number;
  by: number;
  to: number;
  coins: number;
}
