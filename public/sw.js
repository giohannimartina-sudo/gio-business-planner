const CACHE='gio-planner-shell-005';
self.addEventListener('install',e=>{e.waitUntil(self.skipWaiting())});
self.addEventListener('activate',e=>{e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('gio-planner-')&&k!==CACHE)await caches.delete(k);await self.clients.claim()})())});
self.addEventListener('fetch',e=>{
 const q=e.request,u=new URL(q.url);
 if(q.method!=='GET'||u.origin!==self.location.origin||u.pathname.startsWith('/api/'))return;
 if(q.mode!=='navigate'&&!/\.(html|js|css|png|svg|ico|webmanifest)$/.test(u.pathname))return;
 e.respondWith((async()=>{try{const r=await fetch(q,{cache:'no-store'});if(r.ok){const c=await caches.open(CACHE);await c.put(q,r.clone()).catch(()=>{})}return r}catch(err){const r=await caches.match(q);if(r)return r;throw err}})());
});
