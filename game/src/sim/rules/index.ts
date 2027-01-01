/**
 * The rules of the game, one file per feature. Each has the feature's numbers and types, and a class that Sim takes over
 * (see `rules` below and Sim's constructor): its fields and methods become Sim's own, so `this` in them is the Sim.
 * The class can also say, in static fields,
 * - `lists`: which of its fields guests are sent;
 * - `ids`: its id counters, and which ids are in use, for whoever takes over as host;
 * - `orders`: what a player can ask for with one press (fields of PlayerInput), and how to clean up what a guest sends;
 * - `kept`: fields that guests are not sent, but that a saved world keeps (numbers, arrays, or Maps of plain values);
 * - `mends`: how to put a thing from one of its lists in order when it comes out of a saved world, which may be months
 *   older than the game: with a value for whatever it lacks, or undefined to leave it out (a kind that no longer exists).
 *   Whatever refers to a kind of something needs one.
 *
 * A new feature: write its file and add it in the three places below. What it does every tick goes in Sim.step.
 */
import { BikeRules } from './bikes';
import { BoneRules } from './bones';
import { BullRules } from './bulls';
import { CattleRules } from './cattle';
import { ChallengeRules } from './challenges';
import { CombatRules } from './combat';
import { ContractRules } from './contracts';
import { CrateRules } from './crates';
import { CrownRules } from './crowns';
import { MapTableRules } from './mapTables';
import { DecorRules } from './decorations';
import { DuelRules } from './duels';
import { FlowerRules } from './flowers';
import { GolfRules } from './golf';
import { GuildMoneyRules } from './guildMoney';
import { GuildRules } from './guilds';
import { HerdRules } from './herding';
import { HovelRules } from './hovels';
import { KeepUpRules } from './keepUp';
import { KiteRules } from './kites';
import { LookoutRules } from './lookouts';
import { MemberRules } from './members';
import { MonumentRules } from './monuments';
import { MovementRules } from './movement';
import { MushroomRules } from './mushrooms';
import { PackRules } from './packs';
import { PickpocketRules } from './pickpocketing';
import { PigeonRules } from './pigeons';
import { ReviverRules } from './revivers';
import { RevengeRules } from './revenge';
import { RoadRules } from './roads';
import { SenseRules } from './senses';
import { ShackRules } from './shacks';
import { ShoppingRules } from './shopping';
import { ShopRules } from './shops';
import { SneakRules } from './sneaking';
import { StormRules } from './storms';
import { SurvivalRules } from './survival';
import { TotemRules } from './totems';
import { TownRules } from './towns';
import { WagonRules } from './wagons';
import { WallRules } from './walls';
import { WarRules } from './war';
import { WaypointRules } from './waypoints';
import { WolfRules } from './wolves';
import { ZeppelinRules } from './zeppelins';
import type { Sim } from '../sim';

export * from './bikes';
export * from './bones';
export * from './bulls';
export * from './cattle';
export * from './challenges';
export * from './combat';
export * from './contracts';
export * from './crates';
export * from './crowns';
export * from './mapTables';
export * from './decorations';
export * from './duels';
export * from './flowers';
export * from './golf';
export * from './guildMoney';
export * from './guilds';
export * from './herding';
export * from './hovels';
export * from './keepUp';
export * from './kites';
export * from './lookouts';
export * from './members';
export * from './monuments';
export * from './movement';
export * from './mushrooms';
export * from './packs';
export * from './pickpocketing';
export * from './pigeons';
export * from './revenge';
export * from './revivers';
export * from './roads';
export * from './senses';
export * from './shacks';
export * from './shopping';
export * from './shops';
export * from './sneaking';
export * from './storms';
export * from './survival';
export * from './totems';
export * from './towns';
export * from './types';
export * from './wagons';
export * from './walls';
export * from './war';
export * from './waypoints';
export * from './wolves';
export * from './zeppelins';

export const RULES = [
  BikeRules,
  BoneRules,
  BullRules,
  CattleRules,
  ChallengeRules,
  CombatRules,
  ContractRules,
  CrateRules,
  CrownRules,
  MapTableRules,
  DecorRules,
  DuelRules,
  FlowerRules,
  GolfRules,
  GuildMoneyRules,
  GuildRules,
  HerdRules,
  HovelRules,
  KeepUpRules,
  KiteRules,
  LookoutRules,
  MemberRules,
  MonumentRules,
  MovementRules,
  MushroomRules,
  PackRules,
  PickpocketRules,
  PigeonRules,
  RevengeRules,
  ReviverRules,
  RoadRules,
  SenseRules,
  ShackRules,
  ShoppingRules,
  ShopRules,
  SneakRules,
  StormRules,
  SurvivalRules,
  TotemRules,
  TownRules,
  WagonRules,
  WallRules,
  WarRules,
  WaypointRules,
  WolfRules,
  ZeppelinRules,
] as const;

/** Everything the features add to Sim. */
export interface AllRules
  extends BikeRules,
    BoneRules,
    BullRules,
    CattleRules,
    ChallengeRules,
    CombatRules,
    ContractRules,
    CrateRules,
    CrownRules,
    MapTableRules,
    DecorRules,
    DuelRules,
    FlowerRules,
    GolfRules,
    GuildMoneyRules,
  GuildRules,
    HerdRules,
    HovelRules,
    KeepUpRules,
    KiteRules,
    LookoutRules,
    MemberRules,
    MonumentRules,
    MovementRules,
    MushroomRules,
    PackRules,
    PickpocketRules,
    PigeonRules,
    RevengeRules,
    ReviverRules,
    RoadRules,
    SenseRules,
    ShackRules,
    ShoppingRules,
    ShopRules,
    SneakRules,
    StormRules,
    SurvivalRules,
    TotemRules,
    TownRules,
    WagonRules,
    WallRules,
    WarRules,
    WaypointRules,
    WolfRules,
    ZeppelinRules {}

type Union<T> = T extends unknown ? keyof T : never;
type Rules = (typeof RULES)[number];
type Statics<K extends string> = Rules extends infer R ? (R extends Record<K, infer V> ? V : never) : never;
/** The fields of Sim that guests are sent. */
export type ListName = Union<Statics<'lists'>>;
export type OrderName = Union<Statics<'orders'>>;

const all = <V>(what: 'lists' | 'ids' | 'orders' | 'mends') => Object.assign({}, ...RULES.map((r) => (r as unknown as Record<string, object>)[what] ?? {})) as Record<string, V>;

/**
 * How a guest takes over each list: `shared` as received, `copied` when the guest moves the things on between updates (which
 * must not change what it received), `glided` when it also smooths where they are (see Guest in net.ts). `still` is for things that never change while they exist: as
 * `shared`, but the host makes each ready to send only once.
 */
export const LISTS = all<'shared' | 'copied' | 'glided' | 'still'>('lists') as Record<ListName, 'shared' | 'copied' | 'glided' | 'still'>;
export const IDS = all<(sim: Sim) => number[]>('ids');
/** Cleans up one order from a guest: undefined if it makes no sense. */
export const ORDERS = all<(x: unknown) => unknown>('orders') as Record<OrderName, (x: unknown) => unknown>;
/** Fields of Sim that only the host has, and that a saved world keeps (see save.ts). */
export const KEPT: readonly string[] = RULES.flatMap((r) => (r as { kept?: readonly string[] }).kept ?? []);
export const MENDS = all<(x: object, sim: Sim) => object | undefined>('mends') as Partial<Record<ListName, (x: object, sim: Sim) => object | undefined>>;
