const CACHE='wochenkorb-v2';
const CORE=['./','./index.html','./style.css','./theme.js','./ui.js','./engine.js','./recipe-catalog.js','./recipe-discovery.js','./data.js','./push.js','./capture.js','./markets.js','./offer-images.js','./product-images.js','./brochures.js','./markets.json','./config.js','./manifest.webmanifest','./icon.png','./icon-512.png','./hero.jpg','./products.webp','./essentials.webp','./offers.json','./aldi.json','./retailer-offers.json','./brochures.json','./brochure-ocr.json'];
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
self.addEventListener('push',event=>{
  let test=false;
  try {test=event.data?.json()?.test===true;} catch { /* Use the generic family notice. */ }
  event.waitUntil(self.registration.showNotification('Wochenkorb',{
    body:test?'Push-Mitteilungen funktionieren auf diesem Gerät.':'Auf eurer Familienliste gibt es neue Artikel.',
    icon:new URL('./icon.png',self.registration.scope).href,
    tag:test?'wochenkorb-test':'wochenkorb-family'
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  event.waitUntil((async()=>{
    const url=new URL('./',self.registration.scope);
    url.hash='einkauf?familie=1';
    const list=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const client=list.find(window=>window.url.startsWith(self.registration.scope));
    if(client){
      const navigated=await client.navigate(url.href).catch(()=>null);
      if(navigated){await navigated.focus();return;}
    }
    await self.clients.openWindow(url.href);
  })());
});
