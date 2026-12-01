// Copies the Lucide icons the dashboard uses into src/vendor/icons.js, so the app
// never loads icons from the internet. Run with: npm run icons
// (only needed when adding an icon to the list below)
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'node_modules', 'lucide-static', 'icons');

const NAMES = [
  // tile menu
  'app-window', 'image', 'link', 'trash-2', 'plus', 'minus',
  // widgets (Add widget menu)
  'layout-grid', 'list-checks', 'timer', 'radio', 'circle-user-round', 'calendar', 'clock', 'cloud-sun',
  // menus
  'pencil', 'moon', 'sun', 'power', 'circle-minus', 'rotate-ccw', 'eraser', 'circle-stop', 'x', 'refresh-cw', 'check',
  // controls
  'chevron-down', 'audio-lines', 'volume', 'volume-1', 'volume-2', 'volume-x', 'upload', 'download',
  // weather
  'cloud', 'cloud-fog', 'cloud-drizzle', 'cloud-rain', 'cloud-snow', 'cloud-lightning',
];

const icons = {};
for (const name of NAMES) {
  const svg = readFileSync(join(dir, `${name}.svg`), 'utf8');
  const inner = svg.slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.lastIndexOf('</svg>'));
  icons[name] = inner.replace(/\s*\n\s*/g, '').trim();
}

const license = readFileSync(join(root, 'node_modules', 'lucide-static', 'LICENSE'), 'utf8').trim();
const out = `/* Lucide icons (https://lucide.dev), only the ones Utku Dashboard uses.
${license.replace(/\*\//g, '* /')}
*/
window.LUCIDE = ${JSON.stringify(icons, null, 1)};
`;
writeFileSync(join(root, 'src', 'vendor', 'icons.js'), out);
console.log(`wrote ${NAMES.length} icons to src/vendor/icons.js`);
