import { ZONES } from '../src/sim/zones';

/** (Without the types of Node.) */
const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env;

/**
 * The zones that slow tests go through: for now the three that we work on, which keeps them quick.
 * All nine with ALL_ZONES=1, and in the checks on GitHub.
 */
export const TESTED_ZONES =
  env.ALL_ZONES || env.CI ? ZONES : ZONES.filter((z) => ['start', 'average', 'warzone'].includes(z.id));
