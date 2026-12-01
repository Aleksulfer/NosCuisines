// Qui possède quoi : chaque membre a son garde-manger et ses ustensiles (chacun sa cuisine).
// Données dans la fiche du foyer :
//   gardeMangers      : { uid: [ids d'ingrédients] }
//   ustensilesMembres : { uid: [noms d'ustensiles] }
// Affichage : une pastille ronde par membre (sa couleur + son initiale).
import { updateDoc, arrayUnion, arrayRemove } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { state, moi, refFoyer } from "./state.js";
import { resoudre, nomAffiche } from "./referentiel.js";
import { esc, memeNom, sauver, toast } from "./utils.js";

// Une couleur par membre, dans l'ordre d'arrivée dans le foyer
const COULEURS = ["#D9653B", "#2F7D95", "#8E5BA8"]; // terracotta, bleu canard, prune

export const membres = () => state.foyer?.membres || [];
export const prenomMembre = (uid) => state.foyer?.prenoms?.[uid] || "?";
export function couleurMembre(uid) {
  const i = Math.max(0, membres().indexOf(uid));
  return COULEURS[i % COULEURS.length];
}
// Initiale du prénom ; deux lettres si deux membres ont la même initiale
export function initialeMembre(uid) {
  const p = prenomMembre(uid).trim() || "?";
  const i1 = p.charAt(0).toUpperCase();
  const doublon = membres().some((u) => u !== uid && prenomMembre(u).trim().charAt(0).toUpperCase() === i1);
  return doublon ? i1 + p.charAt(1).toLowerCase() : i1;
}

// ---------- Données ----------
const cle = (e) => resoudre(e)?.id || e;

// (Avant la mise à jour, tout était dans des listes communes : on les utilise en attendant la migration.)
export const ingredientsDe = (uid) =>
  state.foyer?.gardeMangers ? (state.foyer.gardeMangers[uid] || []) : (state.foyer?.gardeManger || []);
export const ustensilesDe = (uid) =>
  state.foyer?.ustensilesMembres ? (state.foyer.ustensilesMembres[uid] || []) : (state.foyer?.ustensiles || []);

// Possède-t-il cet ingrédient (ou un équivalent : des penne comptent comme des « pâtes courtes ») ?
export function possedeIngredient(uid, id) {
  return ingredientsDe(uid).some((e) => {
    const ing = resoudre(e);
    return (ing?.id || e) === id || ing?.remplace === id;
  });
}
export const proprietairesIngredient = (id) => membres().filter((u) => possedeIngredient(u, id));
export const proprietairesUstensile = (nom) => membres().filter((u) => ustensilesDe(u).some((x) => memeNom(x, nom)));
export const tousLesUstensiles = () => [...new Set(membres().flatMap(ustensilesDe))];

// ---------- « Faisable chez » : la cuisine prise en compte pour les calculs ----------
export function cuisineActive() {
  const c = localStorage.getItem("cuisine");
  if (c === "commun") return "commun";
  if (c && membres().includes(c)) return c;
  return moi();
}
export function choisirCuisine(c) {
  localStorage.setItem("cuisine", c);
  document.dispatchEvent(new CustomEvent("cuisine-changee"));
}
const uidsActifs = () => (cuisineActive() === "commun" ? membres() : [cuisineActive()]);
export const gardeMangerActif = () => [...new Set(uidsActifs().flatMap(ingredientsDe))];
export const ustensilesActifs = () => [...new Set(uidsActifs().flatMap(ustensilesDe))];

// « chez toi », « chez Léa », « en commun »
export function nomCuisineActive() {
  const c = cuisineActive();
  if (c === "commun") return "en commun";
  return c === moi() ? "chez toi" : `chez ${prenomMembre(c)}`;
}

// ---------- Modifications ----------
export function basculerIngredient(uid, id, present) {
  const nom = nomAffiche(id).replace(/\s*\(.*?\)/g, "");
  const chez = uid === moi() ? "chez toi" : `chez ${prenomMembre(uid)}`;
  if (present) {
    const modif = { [`gardeMangers.${uid}`]: arrayUnion(id) };
    // S'il était sur la liste de courses, il vient d'être acheté : on l'en retire
    const dansCourses = (state.foyer.courses || []).filter((e) => cle(e) === id);
    if (dansCourses.length) modif.courses = arrayRemove(...dansCourses);
    sauver(updateDoc(refFoyer(), modif));
    toast(`« ${nom} » ajouté ${chez}`);
  } else {
    // On retire aussi ce qui le remplace (décocher « pâtes courtes » retire les penne)
    const aRetirer = ingredientsDe(uid).filter((e) => {
      const ing = resoudre(e);
      return e === id || ing?.id === id || ing?.remplace === id;
    });
    if (!aRetirer.length) return;
    sauver(updateDoc(refFoyer(), { [`gardeMangers.${uid}`]: arrayRemove(...aRetirer) }));
    toast(`« ${nom} » retiré ${chez}`);
  }
}

export function basculerUstensile(uid, nom, present) {
  if (present) {
    sauver(updateDoc(refFoyer(), { [`ustensilesMembres.${uid}`]: arrayUnion(nom) }));
  } else {
    const aRetirer = ustensilesDe(uid).filter((u) => memeNom(u, nom));
    if (aRetirer.length) sauver(updateDoc(refFoyer(), { [`ustensilesMembres.${uid}`]: arrayRemove(...aRetirer) }));
  }
}

// ---------- Affichage ----------
export function htmlPastille(uid, { vide = false } = {}) {
  const titre = `${prenomMembre(uid)}${vide ? " n'en a pas" : " en a"}`;
  return `<span class="pastille-m${vide ? " pastille-vide" : ""}" style="--c:${couleurMembre(uid)}" title="${esc(titre)}">${esc(initialeMembre(uid))}</span>`;
}

// Seulement les membres qui possèdent (pastilles qui se chevauchent un peu)
export function htmlProprietaires(uids) {
  return uids.length ? `<span class="pastilles">${uids.map((u) => htmlPastille(u)).join("")}</span>` : "";
}

// Tous les membres, en boutons : pleine = en a, pointillés = n'en a pas. Toucher = changer.
// attrs : attributs ajoutés à chaque bouton (ex. data-basculer-ing="oeuf")
export function htmlPastillesBoutons(uidsPossedant, attrs) {
  return `<span class="pastilles pastilles-boutons">${membres().map((u) => {
    const a = uidsPossedant.includes(u);
    const qui = u === moi() ? "Toi" : prenomMembre(u);
    return `<button type="button" class="pastille-m${a ? "" : " pastille-vide"}${u === moi() ? " pastille-moi" : ""}"
      style="--c:${couleurMembre(u)}" ${attrs} data-membre="${esc(u)}" aria-pressed="${a}"
      title="${esc(qui)} : ${a ? "en a (toucher pour retirer)" : "n'en a pas (toucher pour ajouter)"}">${esc(initialeMembre(u))}</button>`;
  }).join("")}</span>`;
}

// Légende : pastille + prénom de chacun
export function htmlLegende() {
  if (membres().length < 2) return "";
  return `<div class="legende-membres">${membres().map((u) =>
    `<span>${htmlPastille(u)} ${esc(prenomMembre(u))}${u === moi() ? " (toi)" : ""}</span>`).join("")}</div>`;
}

// Sélecteur « Faisable chez : Moi / Léa / Tout en commun » (masqué si on est seul)
export function htmlChoixCuisine() {
  if (membres().length < 2) return "";
  const actif = cuisineActive();
  const options = [
    ...membres().map((u) => ({ v: u, html: `${htmlPastille(u)} ${u === moi() ? "Chez moi" : esc(prenomMembre(u))}` })),
    { v: "commun", html: `<span class="pastilles">${membres().map((u) => htmlPastille(u)).join("")}</span> Tout en commun` }
  ];
  return `<div class="choix-cuisine">
    <span class="choix-cuisine-titre">Faisable chez :</span>
    <div class="choix-cuisine-options">${options.map((o) =>
      `<button type="button" class="choix-cuisine-btn${o.v === actif ? " actif" : ""}" data-choix-cuisine="${esc(o.v)}"
        aria-pressed="${o.v === actif}">${o.html}</button>`).join("")}</div>
  </div>`;
}
