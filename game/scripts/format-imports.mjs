/**
 * Puts long lists of imported and exported names one per line, in alphabetical order. When two branches each add a name,
 * they then mostly add it in different places, and git can merge that by itself.
 *
 *   npm run format:imports            rewrites the files
 *   npm run format:imports -- --check only says which files need it (also run by the tests)
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const LONG = 3;
const bare = (name) => name.replace(/^type /, '').toLowerCase();
const byName = (a, b) => (bare(a) < bare(b) ? -1 : bare(a) > bare(b) ? 1 : a < b ? -1 : 1);

export function formatImports(text) {
  return text.replace(/^((?:import|export)(?: type)?) \{([^}]*)\}( from '[^']+';)$/gm, (all, start, list, end) => {
    // Lists with comments in them are left as they are.
    if (/\/[/*]/.test(list)) return all;
    const names = [...new Set(list.split(',').map((n) => n.trim()).filter(Boolean))].sort(byName);
    return names.length > LONG ? `${start} {\n${names.map((n) => `  ${n},\n`).join('')}}${end}` : `${start} { ${names.join(', ')} }${end}`;
  });
}

if (process.argv[1]?.endsWith('format-imports.mjs')) {
  const check = process.argv.includes('--check');
  let wrong = 0;
  for (const dir of ['src', 'test'])
    for (const f of readdirSync(dir, { recursive: true })) {
      if (!f.endsWith('.ts')) continue;
      const path = join(dir, f);
      const old = readFileSync(path, 'utf8');
      const text = formatImports(old);
      if (text === old) continue;
      wrong++;
      console.log(path);
      if (!check) writeFileSync(path, text);
    }
  if (check && wrong) process.exit(1);
}
