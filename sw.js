const CACHE='c30-v15';const ASSETS=['./','./index.html','./catalog.js?v=15','./coach.js?v=15','./coach-ui.js?v=15','./reminder.js?v=15','./manifest.webmanifest','./icon.svg'];self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('c30-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==self.location.origin)return;e.respondWith(fetch(e.request).then(r=>{if(r.ok){let copy=r.clone();caches.open(CACHE).then(c=>c.put(e.request,copy)).catch(()=>{})}return r}).catch(async()=>await caches.match(e.request)||(e.request.mode==='navigate'?await caches.match('./index.html'):Response.error())||Response.error()))});

self.addEventListener('push', event => {
  event.waitUntil(self.registration.showNotification('Calisthenics 30',{
    body:'Es hora de entrenar. Abre la app para ver tu sesión.',
    tag:'c30-training',icon:'./icon.svg'
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const app = self.registration.scope;
    const windows = await self.clients.matchAll({type:'window',includeUncontrolled:true});
    const open = windows.find(client=>client.url.startsWith(app));
    if (open) await open.focus();
    else await self.clients.openWindow(app);
  })());
});
