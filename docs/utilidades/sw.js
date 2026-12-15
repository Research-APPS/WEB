/* Caché de Utilidades. La genera build_site.py; no se edita a mano. */
const CACHE = "rm-utilidades-841f08f016";
const PRECACHE = ["/utilidades/", "/utilidades/perspectiva-3d/", "/utilidades/perspectiva-3d/ontologia/", "/utilidades/perspectiva-3d/ontologia/ontology.jsonld", "/utilidades/perspectiva-3d/vistas-ortograficas/", "/utilidades/perspectiva-3d/alzado/", "/utilidades/perspectiva-3d/perfil/", "/utilidades/perspectiva-3d/planta/", "/utilidades/perspectiva-3d/zaga/", "/utilidades/perspectiva-3d/vistas-tridimensionales/", "/utilidades/perspectiva-3d/vista-isometrica/", "/utilidades/perspectiva-3d/perspectiva-conica/", "/utilidades/perspectiva-3d/blueprint/", "/utilidades/perspectiva-3d/ejes/", "/utilidades/perspectiva-3d/cubo/", "/utilidades/perspectiva-3d/vertice/", "/utilidades/perspectiva-3d/arista/", "/utilidades/perspectiva-3d/arista-de-pliegue/", "/utilidades/perspectiva-3d/grilla/", "/assets/perspectiva-3d.js", "/assets/style.css", "/assets/app.js", "/assets/persistence.js"];
let accept = true;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key.startsWith("rm-utilidades-") && key !== CACHE).map((key) => caches.delete(key)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (!event.data || event.data.type !== "flush") return;
  accept = false;
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key.startsWith("rm-utilidades-")).map((key) => caches.delete(key)))
    )
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  const path = url.pathname;
  const kept = path.startsWith("/utilidades/") || PRECACHE.includes(path);
  if (!kept) return;
  event.respondWith((async () => {
    if (!accept) return fetch(event.request);
    const cache = await caches.open(CACHE);
    const hit = await cache.match(event.request, { ignoreSearch: true });
    if (hit) return hit;
    const fresh = await fetch(event.request);
    if (fresh.ok) cache.put(event.request, fresh.clone());
    return fresh;
  })());
});
