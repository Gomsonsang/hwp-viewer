const CACHE='hwp-viewer-0.9.1';
const BASE=self.registration.scope;
const FILES=['index.html','engine.js','app.js','style.css','manifest.webmanifest','icon-192.png','icon-512.png'];
const url=f=>new URL(f,BASE).href;
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 for(const f of FILES){const u=url(f);const r=await fetch(u,{cache:'reload'});if(!r.ok)throw Error(f+': '+r.status);await cache.put(u,r);}
 await self.skipWaiting();
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('hwp-viewer-')&&k!==CACHE)await caches.delete(k);await self.clients.claim();})()));
self.addEventListener('fetch',event=>{const r=event.request;if(r.method!=='GET'||!r.url.startsWith(BASE))return;event.respondWith((async()=>{const c=await caches.open(CACHE);if(r.mode==='navigate'){const hit=await c.match(url('index.html'));if(hit)return hit;}const hit=await c.match(r,{ignoreSearch:true});return hit||fetch(r);})());});
