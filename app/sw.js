const CACHE='wochenkorb-v2';
const CORE=['./','./index.html','./style.css','./theme.js','./ui.js','./engine.js','./recipe-catalog.js','./data.js','./capture.js','./markets.js','./offer-images.js','./product-images.js','./brochures.js','./markets.json','./config.js','./manifest.webmanifest','./icon.png','./icon-512.png','./hero.jpg','./products.webp','./essentials.webp','./offers.json','./aldi.json','./retailer-offers.json','./brochures.json','./brochure-ocr.json'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('wochenkorb-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==location.origin||!CORE.some(path=>new URL(path,self.registration.scope).pathname===url.pathname)) return;
  event.respondWith(fetch(event.request).then(response=>{
    if(response.ok) {
      const copy=response.clone();
      event.waitUntil(caches.open(CACHE).then(cache=>cache.put(event.request,copy)).catch(()=>{}));
    }
    return response;
  }).catch(()=>caches.match(event.request,{ignoreSearch:true})));
});
