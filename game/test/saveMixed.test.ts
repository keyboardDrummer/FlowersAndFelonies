import { it } from 'vitest';
import { savedZone } from './savedZone';

// (In a file of its own, so that it runs next to the other zones.)
it('a saved mixed world goes on as it was, and plays on', { timeout: 120000 }, () => savedZone('mixed'));
