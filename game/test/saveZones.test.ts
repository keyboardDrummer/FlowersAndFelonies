import { it } from 'vitest';
import { ZONES } from '../src/sim/zones';
import { savedZone } from './savedZone';

for (const { id } of ZONES) it(`a saved world goes on as it was, and plays on: ${id}`, { timeout: 120000 }, () => savedZone(id));
