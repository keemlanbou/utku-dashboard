// Copies the third-party file the page uses (SortableJS)
// from node_modules into src/vendor, so the app never loads them from the internet.
// Run with: npm run vendor   (only needed after updating those packages)
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const nm = join(root, 'node_modules');
const out = join(root, 'src', 'vendor');
mkdirSync(out, { recursive: true });

const files = [
  ['sortablejs/Sortable.min.js', 'Sortable.min.js'],
];
for (const [from, to] of files) {
  copyFileSync(join(nm, from), join(out, to));
  console.log('copied', to);
}
