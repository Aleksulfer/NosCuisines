// La liste de courses du foyer (champ « courses » du foyer dans Firestore).
// Chaque élément est un id du référentiel (ou un texte si l'ingrédient n'est pas reconnu).
import { updateDoc, arrayUnion, arrayRemove } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { state, refFoyer } from "./state.js";
import { resoudre } from "./referentiel.js";
import { memeNom, sauver } from "./utils.js";

const cle = (entree) => resoudre(entree)?.id || entree;

// Ajoute des ingrédients ({ id, nom }) à la liste de courses. Renvoie le nombre réellement ajouté.
export function ajouterAuxCourses(elements) {
  const deja = (state.foyer.courses || []).map(cle);
  const nouveaux = [];
  for (const e of elements) {
    const valeur = e.id || resoudre(e.nom)?.id || e.nom;
    if (!valeur) continue;
    if ([...deja, ...nouveaux].some((x) => x === valeur || memeNom(x, valeur))) continue;
    nouveaux.push(valeur);
  }
  if (nouveaux.length) sauver(updateDoc(refFoyer(), { courses: arrayUnion(...nouveaux) }));
  return nouveaux.length;
}

export function retirerDesCourses(entree) {
  sauver(updateDoc(refFoyer(), { courses: arrayRemove(entree) }));
}

// « Acheté » : on le retire de la liste et on le met dans le garde-manger.
export function marquerAchete(...entrees) {
  if (!entrees.length) return;
  sauver(updateDoc(refFoyer(), {
    courses: arrayRemove(...entrees),
    gardeManger: arrayUnion(...entrees.map(cle))
  }));
}
