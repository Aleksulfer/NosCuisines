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

export const autreMembre = () => (state.foyer?.membres || []).find((u) => u !== moi());

export const refFoyer = () => doc(db, "foyers", state.foyerId);
