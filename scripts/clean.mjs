// Supprime l'ancienne version compilée à la racine avant une nouvelle compilation.
import { rmSync, readdirSync } from 'node:fs';
const keep = new Set();
for (const f of readdirSync('.')) {
  if (keep.has(f)) continue;
  if (['index.html', 'sw.js', 'sw.js.map', 'manifest.webmanifest', 'registerSW.js', 'assets', 'icon.svg', 'icon-192.png', 'icon-512.png'].includes(f) || /^workbox-.*\.js(\.map)?$/.test(f))
    rmSync(f, { recursive: true, force: true });
}
