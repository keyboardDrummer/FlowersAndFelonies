/** All the buildings there are. A new one is a line here (and one in models.ts); see building.ts. */
import { cobbler } from './cobbler';
import { bowyer } from './bowyer';
import { market } from './market';
import { rod } from './rod';
import { smithy } from './smithy';
import { teleporter } from './teleporter';
import { vehicleShop } from './vehicleShop';
import { waypoint } from './waypoint';
import type { Building } from './building';

/** In the order in which neutral ones are put down and bots look for shortages. The building menu goes by their keys. */
const ALL = [
  smithy,
  bowyer,
  cobbler,
  market,
  vehicleShop,
  rod,
  waypoint,
  teleporter,
];

export type ShackKind = (typeof ALL)[number]['id'];
export type AnyBuilding = Building<ShackKind>;

/** Every building, as the building menu has them. */
export const SHACKS: readonly AnyBuilding[] = [...ALL].sort((a, b) => a.key - b.key);
const BY_ID = new Map<string, AnyBuilding>(ALL.map((b) => [b.id, b]));
export const shackSpec = (kind: ShackKind): AnyBuilding => BY_ID.get(kind)!;
export const isShackKind = (x: unknown): x is ShackKind => typeof x === 'string' && BY_ID.has(x);
/** The kinds of which a neutral one stands somewhere, and those bots build. */
export const NEUTRAL_KINDS: ShackKind[] = ALL.filter((b) => b.neutral).map((b) => b.id);
export const BOT_KINDS: ShackKind[] = ALL.filter((b) => b.playersPer < Infinity).map((b) => b.id);
