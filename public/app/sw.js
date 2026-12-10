// Service worker mínimo do AmigoFreela: só existe para o celular oferecer
// "instalar como app". Não guarda nada em cache; tudo continua vindo da internet.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
