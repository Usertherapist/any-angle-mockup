// Copies the static web app into mobile/dist for Capacitor Android.
import { cpSync, rmSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const mobile = join(dirname(fileURLToPath(import.meta.url)), '..');
const root = join(mobile, '..');
const dist = join(mobile, 'dist');

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
for (const item of ['index.html', 'vendor', 'fonts']) {
  cpSync(join(root, item), join(dist, item), { recursive: true });
}
console.log('web app copied to', dist);
