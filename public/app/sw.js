// Service worker do AmigoFreela: deixa o app abrir sem internet.
// - Página do app: tenta a internet primeiro; sem conexão, usa a última cópia.
// - Arquivos do app (/assets/, ícones): guardados depois do primeiro uso.
// - Nada do banco de dados passa por aqui (os dados ficam no IndexedDB, cifrados).
const CACHE = "amigofreela-app-v1";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(["/app/", "/icon-192.png", "/favicon.svg", "/tema.js"])).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (req.mode === "navigate") {
    e.respondWith((async () => {
      try {
        const r = await fetch(req);
        if (r.ok) (await caches.open(CACHE)).put("/app/", r.clone());
        return r;
      } catch {
        return (await caches.match("/app/")) || Response.error();
      }
    })());
    return;
  }

  if (url.pathname.startsWith("/assets/") || /\.(png|svg|woff2?|js|css|json)$/.test(url.pathname)) {
    e.respondWith((async () => {
      const guardado = await caches.match(req);
      const rede = fetch(req).then(async (r) => {
        if (r.ok) (await caches.open(CACHE)).put(req, r.clone());
        return r;
      }).catch(() => null);
      if (guardado) {
        // /assets/ têm nome único por versão: nunca mudam. O resto atualiza em segundo plano.
        if (!url.pathname.startsWith("/assets/")) e.waitUntil(rede);
        return guardado;
      }
      return (await rede) || Response.error();
    })());
  }
});
