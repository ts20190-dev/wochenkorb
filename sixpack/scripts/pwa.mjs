import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';

const assets = (await readdir('dist/assets')).map(file => './assets/' + file);
const shell = ['./index.html', './icon.svg', './manifest.webmanifest', ...assets];
const checksum = createHash('sha256');
for (const file of shell) checksum.update(await readFile(new URL('../dist/'+file,import.meta.url)));
const version = 'sixpack-' + checksum.digest('hex').slice(0,16);
await writeFile('dist/sw.js', `
const cacheName = ${JSON.stringify(version)};
const shell = ${JSON.stringify(shell)};
self.addEventListener('install', event => event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell))));
self.addEventListener('activate', event => event.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('sixpack-') && key !== cacheName).map(key => caches.delete(key))))
));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(() => caches.match('./index.html')));
    return;
  }
  if (shell.some(file => new URL(file, self.registration.scope).href === request.url)) {
    event.respondWith(caches.match(request).then(response => response || fetch(request)));
  }
});
`);
