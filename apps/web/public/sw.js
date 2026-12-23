/* Service worker de My BENIME : l'application s'ouvre même avec une mauvaise connexion.
   - pages de l'espace et du terrain : réseau d'abord, dernière version gardée en secours
   - fichiers de l'application et images : version gardée d'abord, mise à jour en arrière-plan
   Les appels à l'API ne sont jamais gardés : un solde ou un paiement doit toujours être à jour. */
const VERSION = 'benime-v3';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cles) => Promise.all(cles.filter((c) => c !== VERSION).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const requete = event.request;
  if (requete.method !== 'GET') return;
  const url = new URL(requete.url);
  if (url.origin !== self.location.origin) return;

  if (requete.mode === 'navigate' && /^\/(fr|en)\/(espace|terrain)\/?$/.test(url.pathname)) {
    event.respondWith(
      fetch(requete)
        .then((reponse) => {
          const copie = reponse.clone();
          caches.open(VERSION).then((cache) => cache.put(requete, copie));
          return reponse;
        })
        .catch(() => caches.match(requete, { ignoreVary: true })),
    );
    return;
  }

  if (url.pathname.startsWith('/_next/static/') || /\.(png|jpe?g|svg|webp|woff2?)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(requete).then((gardee) => {
        const reseau = fetch(requete)
          .then((reponse) => {
            if (reponse.ok) {
              const copie = reponse.clone();
              caches.open(VERSION).then((cache) => cache.put(requete, copie));
            }
            return reponse;
          })
          .catch(() => gardee);
        return gardee || reseau;
      }),
    );
  }
});

/* L'application de terrain demande de garder la page et ses fichiers dès la première visite :
   sans cela, une première ouverture suivie d'une coupure de réseau ne rouvrirait rien. */
self.addEventListener('message', (event) => {
  const donnees = event.data;
  if (!donnees || donnees.type !== 'garder' || !Array.isArray(donnees.urls)) return;
  const urls = donnees.urls.filter((u) => {
    try {
      return new URL(u, self.location.origin).origin === self.location.origin;
    } catch {
      return false;
    }
  });
  event.waitUntil(
    caches.open(VERSION).then((cache) => Promise.all(urls.map((u) => cache.add(u).catch(() => undefined)))),
  );
});

/* Notifications push : BENIME envoie un titre, un texte et la page à ouvrir. */
self.addEventListener('push', (event) => {
  let donnees = {};
  try {
    donnees = event.data ? event.data.json() : {};
  } catch {
    donnees = { texte: event.data ? event.data.text() : '' };
  }
  const titre = donnees.titre || 'BENIME';
  event.waitUntil(
    self.registration.showNotification(titre, {
      body: donnees.texte || '',
      icon: '/logo-benime-mark.png',
      badge: '/logo-benime-mark.png',
      data: { url: donnees.url || '/' },
      lang: 'fr',
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const cible = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((fenetres) => {
      const ouverte = fenetres.find((f) => f.url.startsWith(cible));
      if (ouverte) return ouverte.focus();
      return self.clients.openWindow(cible);
    }),
  );
});
