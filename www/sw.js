// APK Nativo: arquivos já ficam empacotados localmente no app.
// Este SW apenas limpa caches antigos de versões anteriores e se desregistra.
self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((clients) => {
        clients.forEach((client) => {
          try { client.navigate(client.url); } catch (e) {}
        });
      })
  );
});
