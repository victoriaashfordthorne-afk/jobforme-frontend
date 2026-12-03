// After `ng build`: copy index.html to 404.html so a static host that serves 404.html for unknown
// paths still loads the Angular app on direct links such as /admin or /dashboard/client.
// The primary fix on Render is the Static Site rewrite rule  /*  ->  /index.html  (see render.yaml).
import { copyFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dir = join('dist', 'frontend', 'browser');
const index = join(dir, 'index.html');

if (!existsSync(index)) {
  console.error(`spa-fallback: ${index} not found - did ng build run?`);
  process.exit(1);
}

copyFileSync(index, join(dir, '404.html'));
console.log(`spa-fallback: ${join(dir, '404.html')} written.`);
