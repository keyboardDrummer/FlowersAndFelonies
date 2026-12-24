import { describe, expect, it } from 'vitest';
import { formatImports } from '../scripts/format-imports.mjs';
import { RULES } from '../src/sim/rules';

const files = import.meta.glob<string>(['../src/**/*.ts', './*.ts'], { query: '?raw', import: 'default', eager: true });

describe('how the code is laid out, so that branches do not conflict', () => {
  it('has long imports one name per line (npm run format:imports does it)', () => {
    expect(Object.keys(files).length).toBeGreaterThan(50);
    expect(Object.keys(files).filter((f) => formatImports(files[f]) !== files[f])).toEqual([]);
  });

  it('has no two features with a method of the same name', () => {
    const names = RULES.flatMap((r) => Object.getOwnPropertyNames(r.prototype)).filter((n) => n !== 'constructor');
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });
});
