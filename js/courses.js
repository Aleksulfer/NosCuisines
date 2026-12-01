// La liste de courses du foyer (champ « courses » du foyer dans Firestore).
// Chaque élément est un id du référentiel (ou un texte si l'ingrédient n'est pas reconnu).
//
// Quand une recette est proposée, ses ingrédients manquants sont ajoutés à la liste, et la recette
// retient lesquels elle a ajoutés (champ « coursesAjoutees »). Si elle est refusée, on retire
// uniquement ceux-là, et seulement si aucune autre recette en cours n'en a encore besoin.
import { updateDoc, arrayUnion, arrayRemove } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { state, moi, refFoyer } from "./state.js";
import { resoudre } from "./referentiel.js";
import { memeNom, sauver } from "./utils.js";
import { analyserRecette } from "./analyse.js";

const cle = (entree) => resoudre(entree)?.id || entree;
const STATUTS_EN_COURS = ["proposee", "a_revoir", "validee"];

// Ajoute des ingrédients ({ id, nom }) à la liste. Renvoie la liste des éléments réellement ajoutés
// (ceux qui étaient déjà sur la liste ne sont pas comptés).
function ajouter(elements) {
  const deja = (state.foyer.courses || []).map(cle);
  const nouveaux = [];
  for (const e of elements) {
    const valeur = e.id || resoudre(e.nom)?.id || e.nom;
    if (!valeur) continue;
    if ([...deja, ...nouveaux].some((x) => x === valeur || memeNom(x, valeur))) continue;
    nouveaux.push(valeur);
  }
  if (nouveaux.length) sauver(updateDoc(refFoyer(), { courses: arrayUnion(...nouveaux) }));
  return nouveaux;
}

// Ajout manuel (bouton « Ajouter les manquants », garde-manger) : renvoie le nombre ajouté.
// Ces ajouts ne sont jamais retirés automatiquement.
export function ajouterAuxCourses(elements) {
  return ajouter(elements).length;
}

// Ajout automatique quand une recette est proposée.
// Renvoie { ajoutes, texte } : « ajoutes » est à enregistrer dans la recette (coursesAjoutees),
// « texte » complète le message affiché.
export function ajouterManquantsDe(recette) {
  const ajoutes = ajouter(analyserRecette(recette, state.foyer).manquants);
  const n = ajoutes.length;
  return {
    ajoutes,
    texte: n ? ` · 🛒 ${n} ingrédient${n > 1 ? "s" : ""} ajouté${n > 1 ? "s" : ""} aux courses` : ""
  };
}

// Recette refusée : retire de la liste les ingrédients que CETTE recette avait ajoutés,
// sauf s'ils sont encore utiles à une autre recette en cours. Renvoie le nombre retiré.
export function retirerCoursesDeRecette(recette) {
  const ajoutees = (recette.coursesAjoutees || []).map(cle);
  if (!ajoutees.length) return 0;

  const encoreUtiles = new Set();
  for (const autre of state.recettes) {
    if (autre.id === recette.id || !STATUTS_EN_COURS.includes(autre.statut)) continue;
    (autre.coursesAjoutees || []).forEach((v) => encoreUtiles.add(cle(v)));
    analyserRecette(autre, state.foyer).manquants.forEach((m) => encoreUtiles.add(cle(m.id || m.nom)));
  }

  const aRetirer = (state.foyer.courses || [])
    .filter((c) => ajoutees.includes(cle(c)) && !encoreUtiles.has(cle(c)));
  if (aRetirer.length) sauver(updateDoc(refFoyer(), { courses: arrayRemove(...aRetirer) }));
  return aRetirer.length;
}

// Pour l'affichage de la liste : quelles recettes en cours demandent cet ingrédient, et combien.
// Renvoie [{ titre, quantite }].
export function recettesPourCourse(entree) {
  const id = cle(entree);
  const res = [];
  for (const r of state.recettes) {
    if (!STATUTS_EN_COURS.includes(r.statut)) continue;
    for (const i of r.ingredients || []) {
      const idIng = i.ingredientId || resoudre(i.nom)?.id || i.nom;
      if (idIng === id) res.push({ titre: r.titre, quantite: i.quantite });
    }
  }
  return res;
}

export function retirerDesCourses(entree) {
  sauver(updateDoc(refFoyer(), { courses: arrayRemove(entree) }));
}

// « Acheté » : on le retire de la liste et on le range dans la cuisine de celui qui l'a acheté.
export function marquerAchete(...entrees) {
  if (!entrees.length) return;
  sauver(updateDoc(refFoyer(), {
    courses: arrayRemove(...entrees),
    [`gardeMangers.${moi()}`]: arrayUnion(...entrees.map(cle))
  }));
}
