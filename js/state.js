// L'« état » de l'appli : ce qu'on sait à un instant donné (qui est connecté, le foyer, les recettes).
// Il est rempli en temps réel par app.js grâce à onSnapshot.
import { doc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "./firebase.js";

export const state = {
  user: null,          // l'utilisateur Firebase connecté
  profil: null,        // sa fiche users/{uid}
  foyerId: null,       // le code du foyer
  foyer: null,         // la fiche foyers/{code}
  recettes: [],        // toutes les recettes du foyer
  recettesChargees: false
};

export const moi = () => state.user?.uid;

export const monPrenom = () =>
  state.foyer?.prenoms?.[moi()] || state.profil?.prenom || state.user?.displayName || "";

export const prenomDe = (uid) =>
  uid === moi() ? "Toi" : (state.foyer?.prenoms?.[uid] || "L'autre");

// Nombre maximum de personnes dans un foyer.
// ⚠️ Si tu le changes, change aussi le chiffre dans firestore.rules et republie les règles.
export const MAX_MEMBRES = 3;

export const autresMembres = () => (state.foyer?.membres || []).filter((u) => u !== moi());
export const autreMembre = () => autresMembres()[0];

// « Tom », « Tom et Léa », « Tom, Léa et Sam » — ou « les autres » s'il n'y a encore personne
export function nomsAutres() {
  const noms = autresMembres().map((u) => state.foyer?.prenoms?.[u] || "?");
  if (!noms.length) return "les autres";
  if (noms.length === 1) return noms[0];
  return `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}`;
}

export const refFoyer = () => doc(db, "foyers", state.foyerId);
