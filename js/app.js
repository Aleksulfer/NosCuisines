// Chef d'orchestre de l'appli :
// 1. écoute qui est connecté,
// 2. écoute en temps réel (onSnapshot) la fiche de l'utilisateur, son foyer et les recettes,
// 3. affiche le bon écran et le bon onglet.
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import {
  doc, collection, onSnapshot, updateDoc, setDoc, arrayUnion, terminate, clearIndexedDbPersistence
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db } from "./firebase.js";
import { state, moi, refFoyer } from "./state.js";
import { esc, toast, fermerModal, partagerCode, sauver, majModale } from "./utils.js";
import { ref, chargerReferentiel, resoudre } from "./referentiel.js";
import * as Idees from "./idees.js";
import { choisirCuisine } from "./possession.js";
import * as Auth from "./auth.js";
import * as Foyer from "./foyer.js";
import * as Cuisine from "./cuisine.js";
import * as GardeManger from "./garde-manger.js";
import * as Profil from "./profil.js";
import * as Recettes from "./recettes.js";

// ---------- Surveillance du chargement ----------
// Si l'écran « Chargement… » dure trop longtemps, on explique où ça bloque au lieu d'attendre sans fin.
window.__noscuisinesDemarree = true;
const ETAPES = {
  catalogue: "chargement du catalogue de recettes",
  connexion: "vérification de la connexion au compte",
  profil: "lecture de ton profil dans Firebase",
  foyer: "lecture du foyer dans Firebase"
};
let etapeChargement = "catalogue";
let minuteurChargement = null;

function surveillerChargement(etape) {
  etapeChargement = etape;
  clearTimeout(minuteurChargement);
  minuteurChargement = setTimeout(afficherAideChargement, 12000);
}

function afficherAideChargement() {
  if (document.getElementById("ecran-chargement").hidden) return;
  const zone = document.querySelector("#ecran-chargement .chargement");
  zone.innerHTML = `
    <img src="icons/icon-192.png" alt="">
    <p><strong>Le chargement est anormalement long.</strong></p>
    <p class="aide">Étape bloquée : ${ETAPES[etapeChargement] || etapeChargement}.</p>
    <p class="aide">${navigator.onLine ? "" : "📵 Tu sembles hors ligne. "}Vérifie ta connexion internet.
      Un bloqueur de publicités ou de traqueurs peut aussi empêcher l'accès à Firebase : essaie de le désactiver pour ce site.</p>
    <button type="button" class="btn btn-principal" id="chargement-reessayer">Réessayer</button>
    <button type="button" class="btn btn-secondaire" id="chargement-reparer">🧹 Vider les données locales et réessayer</button>
    <p class="aide">(Tes recettes et ton foyer ne sont pas effacés : ils sont en ligne, dans Firebase.)</p>
    ${state.user ? `<button type="button" class="btn-lien" id="chargement-deco">Se déconnecter</button>` : ""}`;
  zone.querySelector("#chargement-reessayer").addEventListener("click", () => location.reload());
  zone.querySelector("#chargement-reparer").addEventListener("click", viderDonneesLocales);
  zone.querySelector("#chargement-deco")?.addEventListener("click", () => signOut(auth).then(() => location.reload()));
}
surveillerChargement("catalogue");

// Efface la copie hors ligne de Firestore, le service worker et ses fichiers en cache, puis recharge.
// La connexion au compte est conservée (elle est stockée à part).
async function viderDonneesLocales(e) {
  if (e?.target) { e.target.disabled = true; e.target.textContent = "Nettoyage…"; }
  try { await terminate(db); await clearIndexedDbPersistence(db); } catch (err) { console.warn(err); }
  try {
    for (const r of (await navigator.serviceWorker?.getRegistrations()) || []) await r.unregister();
  } catch (err) { console.warn(err); }
  try { for (const k of await caches.keys()) await caches.delete(k); } catch (err) { console.warn(err); }
  location.reload();
}

// ---------- Catalogue et référentiel d'ingrédients (fichiers du dossier data/) ----------
// On les charge avant tout le reste, car ils servent à comparer les recettes au garde-manger.
try {
  await chargerReferentiel();
  // Liste de suggestions utilisée par les champs « ingrédient » (formulaire de recette, profil)
  document.body.insertAdjacentHTML("beforeend",
    `<datalist id="dl-ingredients">${ref.ingredients.map((i) => `<option value="${esc(i.nom)}">`).join("")}</datalist>`);
} catch (e) {
  console.error("Référentiel non chargé", e);
}
surveillerChargement("connexion");

// ---------- Onglets ----------
const ONGLETS = {
  quoi: { mount: Recettes.mountQuoi, update: Recettes.updateQuoi },
  idees: { mount: Idees.mount, update: Idees.update },
  propositions: { mount: Recettes.mountPropositions, update: Recettes.updatePropositions },
  garde: { mount: GardeManger.mount, update: GardeManger.update },
  cuisine: { mount: (el) => Cuisine.mount(el), update: Cuisine.update },
  profil: { mount: Profil.mount, update: Profil.update }
};
let ongletActif = localStorage.getItem("onglet") || "quoi";

function ouvrirOnglet(nom) {
  if (!ONGLETS[nom]) nom = "quoi";
  ongletActif = nom;
  localStorage.setItem("onglet", nom);
  document.querySelectorAll(".onglets [data-onglet]").forEach((b) =>
    b.setAttribute("aria-current", b.dataset.onglet === nom ? "page" : "false"));
  const main = document.getElementById("contenu");
  main.innerHTML = "";
  ONGLETS[nom].mount(main);
  // Version du site, tout en bas de l'onglet
  main.insertAdjacentHTML("beforeend", `<p class="version-site">${esc(document.getElementById("version-site").textContent)}</p>`);
  ONGLETS[nom].update();
  majPastille();
  window.scrollTo(0, 0);
}

document.querySelectorAll(".onglets [data-onglet]").forEach((b) =>
  b.addEventListener("click", () => ouvrirOnglet(b.dataset.onglet)));
document.addEventListener("aller-onglet", (e) => ouvrirOnglet(e.detail));

// « Faisable chez : moi / Léa / tout en commun » : on recalcule l'onglet et la fiche ouverte
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-choix-cuisine]");
  if (b) choisirCuisine(b.dataset.choixCuisine);
});
document.addEventListener("cuisine-changee", () => {
  if (ecranActuel !== "app") return;
  const y = window.scrollY;
  ouvrirOnglet(ongletActif);
  window.scrollTo(0, y);
  majModale();
});

// Pastille rouge sur « Propositions » : nombre de recettes qui attendent MON avis.
function majPastille() {
  const n = state.recettes.filter((r) => r.statut === "proposee" && r.auteurId !== moi()).length;
  const p = document.querySelector(".onglets .pastille");
  p.textContent = n;
  p.hidden = n === 0;
}

// Boutons « Partager le code » (présents à plusieurs endroits)
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-partager]");
  if (b) partagerCode(b.dataset.partager);
});

// ---------- Écrans ----------
const ECRANS = ["chargement", "auth", "foyer", "mise-en-route", "app"];
let ecranActuel = "chargement";

function afficherEcran(nom) {
  if (nom === ecranActuel) return;
  ecranActuel = nom;
  for (const e of ECRANS) document.getElementById(`ecran-${e}`).hidden = e !== nom;
  const el = document.getElementById(`ecran-${nom}`);
  window.scrollTo(0, 0);
  if (nom === "chargement") {
    el.querySelector(".chargement").innerHTML = `<img src="icons/icon-192.png" alt=""><p>Chargement…</p>`;
  }
  if (nom === "auth") Auth.mount(el);
  if (nom === "foyer") Foyer.mountChoix(el);
  if (nom === "mise-en-route") Foyer.mountMiseEnRoute(el);
  if (nom === "app") ouvrirOnglet(ongletActif);
}

// Appelé à chaque changement de données : on remet à jour ce qui est affiché.
function rafraichir() {
  if (ecranActuel === "foyer") Foyer.updateChoix();
  if (ecranActuel === "mise-en-route") { Cuisine.update(); Foyer.updateMiseEnRoute(); }
  if (ecranActuel === "app") {
    ONGLETS[ongletActif].update();
    majPastille();
    majModale(); // fiche recette ouverte : cases « on l'a » et badges à jour
  }
}

// ---------- Écoutes en temps réel ----------
let ecoutesUser = [];
let ecoutesFoyer = [];

function arreterFoyer() {
  ecoutesFoyer.forEach((stop) => stop());
  ecoutesFoyer = [];
  state.foyerId = null;
  state.foyer = null;
  state.recettes = [];
  state.recettesChargees = false;
}

function ecouterFoyer(foyerId) {
  state.foyerId = foyerId;
  afficherEcran("chargement");
  surveillerChargement("foyer");

  // Le foyer a été supprimé, ou on n'en fait plus partie : on revient à « Mes foyers »
  // (il y restera affiché comme inaccessible, avec un bouton pour le retirer de la liste).
  const foyerInaccessible = () => {
    arreterFoyer();
    afficherEcran("foyer");
    toast("Ce foyer n'existe plus, ou tu n'en fais plus partie.");
    sauver(setDoc(doc(db, "users", moi()), { foyerId: null }, { merge: true }));
  };

  ecoutesFoyer.push(onSnapshot(doc(db, "foyers", foyerId), (snap) => {
    if (!snap.exists()) {
      if (!snap.metadata.fromCache) foyerInaccessible();
      return;
    }
    state.foyer = { id: snap.id, ...snap.data({ serverTimestamps: "estimate" }) };
    afficherEcran(state.foyer.miseEnRouteFaite ? "app" : "mise-en-route");
    rafraichir();
    migrerGardeManger(snap);
  }, (err) => {
    console.error(err);
    if (err.code === "permission-denied") return foyerInaccessible();
    toast("Impossible d'ouvrir le foyer.");
    arreterFoyer();
    afficherEcran("foyer");
  }));

  ecoutesFoyer.push(onSnapshot(collection(db, "foyers", foyerId, "recettes"), (snap) => {
    state.recettes = snap.docs.map((d) => ({ id: d.id, ...d.data({ serverTimestamps: "estimate" }) }));
    state.recettesChargees = true;
    rafraichir();
  }, (err) => console.error(err)));
}

// Compatibilité : avant, le garde-manger et les ustensiles étaient communs à tout le foyer.
// Maintenant chacun a les siens (gardeMangers / ustensilesMembres). Au premier passage, tout ce qui
// existait est attribué à tous les membres actuels (les textes libres reconnus deviennent des ids).
// Une fois par foyer et par session, et seulement avec des données fraîches du serveur.
let migrationFaitePour = null;
function migrerGardeManger(snap) {
  if (!ref.charge || snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
  if (migrationFaitePour === state.foyerId) return;
  migrationFaitePour = state.foyerId;
  if (state.foyer.gardeMangers && state.foyer.ustensilesMembres) return; // déjà fait

  const ids = [...new Set((state.foyer.gardeManger || []).map((e) => resoudre(e)?.id || e))];
  const ustensiles = state.foyer.ustensiles || [];
  const gardeMangers = {};
  const ustensilesMembres = {};
  for (const uid of state.foyer.membres || []) {
    gardeMangers[uid] = ids;
    ustensilesMembres[uid] = ustensiles;
  }
  const modif = {};
  if (!state.foyer.gardeMangers) modif.gardeMangers = gardeMangers;
  if (!state.foyer.ustensilesMembres) modif.ustensilesMembres = ustensilesMembres;
  sauver(updateDoc(refFoyer(), modif));
}

onAuthStateChanged(auth, (user) => {
  ecoutesUser.forEach((stop) => stop());
  ecoutesUser = [];
  arreterFoyer();
  fermerModal();
  state.user = user;
  state.profil = null;

  if (!user) { afficherEcran("auth"); return; }
  afficherEcran("chargement");
  surveillerChargement("profil");

  ecoutesUser.push(onSnapshot(doc(db, "users", user.uid), (snap) => {
    state.profil = snap.exists() ? snap.data() : null;
    const foyerId = state.profil?.foyerId || null;
    // Compatibilité : les comptes créés avant « Mes foyers » n'ont pas encore la liste de leurs foyers
    if (foyerId && !(state.profil.foyers || []).includes(foyerId) && !snap.metadata.hasPendingWrites) {
      sauver(setDoc(doc(db, "users", user.uid), { foyers: arrayUnion(foyerId) }, { merge: true }));
    }
    if (foyerId !== state.foyerId) {
      arreterFoyer();
      if (foyerId) ecouterFoyer(foyerId);
    }
    if (!foyerId) afficherEcran("foyer");
    rafraichir();
  }, (err) => {
    console.error(err);
    afficherEcran("foyer");
  }));
});

// ---------- Service worker (mode hors ligne + installation) ----------
if ("serviceWorker" in navigator) {
  // Y avait-il déjà une version installée ? (sinon, c'est la toute première visite : pas besoin de recharger)
  const avaitUneVersion = !!navigator.serviceWorker.controller;

  window.addEventListener("load", async () => {
    try {
      // updateViaCache « none » : on vérifie toujours la version (version.js) directement sur le serveur
      const enregistrement = await navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" });
      // Quand on revient sur l'appli (elle restait ouverte en arrière-plan), on cherche une mise à jour
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") enregistrement.update().catch(() => {});
      });
    } catch (e) {
      console.warn("Service worker non enregistré", e);
    }
  });

  // Une nouvelle version vient de s'installer : on recharge pour l'afficher (une seule fois)
  let rechargee = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!avaitUneVersion || rechargee) return;
    rechargee = true;
    location.reload();
  });
}
