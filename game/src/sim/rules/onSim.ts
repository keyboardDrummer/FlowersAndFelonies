import type { Sim } from '../sim';

/**
 * What every rules class extends: `new FlowerRules(sim)` puts the fields of FlowerRules on that sim, instead of making an
 * object of its own (a constructor that returns an object has the fields of its subclass put on that).
 * Copying them with Object.assign would do the same, but leaves the Sim in the slow layout that JavaScript engines give
 * objects used as a dictionary: bot games then take about 10% more CPU.
 */
export class OnSim {
  constructor(sim: Sim) {
    return sim as unknown as OnSim;
  }
}
