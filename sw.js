// Service worker : garde une copie des fichiers de l'appli pour qu'elle s'ouvre même sans réseau.
// 👉 Le numéro de version est dans version.js : change-le à chaque mise à jour
//    pour que les téléphones téléchargent la nouvelle version.
importScripts("./version.js");
const VERSION = "noscuisines-" + self.NOSCUISINES_VERSION;

const FICHIERS = [
  "./",
  "./index.html",
  "./version.js",
  "./manifest.json",
  "./firebase-config.js",
  "./css/style.css",
  "./data/ingredients.json",
  "./data/recettes.json",
  "./js/analyse.js",
  "./js/app.js",
  "./js/auth.js",
  "./js/courses.js",
  "./js/cuisine.js",
  "./js/fiche.js",
  "./js/firebase.js",
  "./js/foyer.js",
  "./js/possession.js",
  "./js/garde-manger.js",
  "./js/idees.js",
  "./js/profil.js",
  "./js/recettes.js",
  "./js/referentiel.js",
  "./js/state.js",
  "./js/utils.js",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(FICHIERS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((cles) => Promise.all(cles.filter((c) => c !== VERSION).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Nos propres fichiers : on essaie le réseau d'abord (pour avoir la dernière version),
  // et si on est hors ligne, on prend la copie en cache.
  // « no-cache » : on demande toujours au serveur si le fichier a changé (sinon le navigateur
  // peut réutiliser une ancienne copie pendant 10 minutes).
  if (url.origin === self.location.origin) {
    event.respondWith(
      fetch(req, { cache: "no-cache" })
        .then((rep) => {
          if (rep.ok) {
            const copie = rep.clone();
            caches.open(VERSION).then((cache) => cache.put(req, copie));
          }
          return rep;
        })
        .catch(() =>
          caches.match(req, { ignoreSearch: true })
            .then((r) => r || (req.mode === "navigate" ? caches.match("./index.html") : undefined))
            .then((r) => r || Response.error())
        )
    );
    return;
  }

  // Bibliothèque Firebase (gstatic) : elle ne change jamais pour une version donnée → cache d'abord.
  if (url.hostname === "www.gstatic.com") {
    event.respondWith(
      caches.match(req).then((r) => r || fetch(req).then((rep) => {
        const copie = rep.clone();
        caches.open(VERSION).then((cache) => cache.put(req, copie));
        return rep;
      }))
    );
  }
  // Tout le reste (Firestore, connexion…) passe normalement : Firebase gère lui-même le hors-ligne.
});
