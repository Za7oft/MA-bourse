// Fait fonctionner l'application sans connexion et la met à jour toute seule.
// Stratégie : on demande toujours la dernière version en ligne ; si le réseau
// ne répond pas, on sert la copie gardée en mémoire.
const CACHE = 'ma-bourse';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    (async () => {
      try {
        // La page elle-même : toujours redemander au serveur (sinon le navigateur peut garder
        // l'ancienne version jusqu'à 10 minutes). Les autres fichiers changent de nom à chaque version.
        const rep = req.mode === 'navigate' ? await fetch(req.url, { cache: 'no-cache' }) : await fetch(req);
        if (rep.ok) {
          const c = await caches.open(CACHE);
          c.put(req, rep.clone());
        }
        return rep;
      } catch {
        const copie =
          (await caches.match(req, { ignoreSearch: true })) ||
          (req.mode === 'navigate' ? await caches.match('./') : undefined);
        return copie || Response.error();
      }
    })(),
  );
});
