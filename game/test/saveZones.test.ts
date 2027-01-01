import { it } from 'vitest';
import { savedZone } from './savedZone';
import { TESTED_ZONES } from './focus';

for (const { id } of TESTED_ZONES) it(`a saved world goes on as it was, and plays on: ${id}`, { timeout: 120000 }, () => savedZone(id));
