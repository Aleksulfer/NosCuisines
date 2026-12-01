// Compare une recette (de nous ou du catalogue) avec le foyer :
// ustensiles manquants, ingrédients à acheter, ingrédients refusés.
import { correspond, memeNom } from "./utils.js";
import { ref, resoudre, nomCourt } from "./referentiel.js";

// Prépare le garde-manger une fois, pour pouvoir analyser beaucoup de recettes rapidement.
function preparerGardeManger(foyer) {
  const ids = new Set();
  const anciensTextes = []; // éléments saisis avant le référentiel et non reconnus
  for (const e of foyer?.gardeManger || []) {
    const ing = resoudre(e);
    if (ing) {
      ids.add(ing.id);
      // Équivalence : des penne comptent comme des « pâtes courtes », du riz basmati comme du « riz »…
      if (ing.remplace) ids.add(ing.remplace);
    } else {
      anciensTextes.push(e);
    }
  }
  return { ids, anciensTextes };
}

let memo = { foyer: null, gm: null };
function gardeMangerDe(foyer) {
  if (memo.foyer !== foyer?.gardeManger) memo = { foyer: foyer?.gardeManger, gm: preparerGardeManger(foyer) };
  return memo.gm;
}

// Un ingrédient de recette est-il disponible à la maison ?
export function estDisponible(ingr, foyer) {
  const gm = gardeMangerDe(foyer);
  const ing = ingr.ingredientId ? ref.parId.get(ingr.ingredientId) : resoudre(ingr.nom);
  if (ing) {
    if (ing.basique || gm.ids.has(ing.id)) return true;
  } else if ([...gm.ids].some((id) => correspond(nomCourt(ref.parId.get(id)), ingr.nom))) {
    return true;
  }
  return gm.anciensTextes.some((t) => correspond(t, ingr.nom));
}

export function estBasique(ingr) {
  const ing = ingr.ingredientId ? ref.parId.get(ingr.ingredientId) : resoudre(ingr.nom);
  return !!ing?.basique;
}

export function analyserRecette(recette, foyer) {
  const ustensilesFoyer = foyer?.ustensiles || [];
  const ingredients = recette.ingredients || [];

  const ustensilesManquants = (recette.ustensiles || [])
    .filter((u) => !ustensilesFoyer.some((x) => memeNom(x, u)));

  // Ingrédients manquants (on ignore les optionnels et les basiques)
  const manquants = ingredients
    .filter((i) => !i.optionnel && !estDisponible(i, foyer))
    .map((i) => ({ nom: i.nom, id: i.ingredientId || resoudre(i.nom)?.id || null }));

  // Pour chaque membre : ingrédients qu'il n'aime pas + ingrédients refusés lors de la validation
  const parMembre = {};
  for (const [uid, liste] of Object.entries(foyer?.nAimePas || {})) {
    for (const i of ingredients) {
      if (!i.optionnel && (liste || []).some((x) => correspond(x, i.nom))) {
        (parMembre[uid] ||= new Set()).add(i.nom);
      }
    }
  }
  if (recette.avis?.parId) {
    for (const nom of recette.avis.ingredientsRefuses || []) {
      (parMembre[recette.avis.parId] ||= new Set()).add(nom);
    }
  }
  const refus = Object.entries(parMembre).map(([uid, set]) => ({ uid, ingredients: [...set] }));

  return {
    ustensilesManquants,
    manquants,
    aAcheter: manquants.map((m) => m.nom),
    refus,
    faisable: ustensilesManquants.length === 0 && manquants.length === 0
  };
}
