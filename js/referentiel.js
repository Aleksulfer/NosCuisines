// Le référentiel d'ingrédients et le catalogue de recettes (fichiers statiques du dossier data/).
// Ils ne sont pas dans Firestore : ils font partie du site, comme les images.
import { normaliser } from "./utils.js";

export const ref = {
  ingredients: [],        // [{ id, nom, categorie, basique, alias? }]
  parId: new Map(),       // id → ingrédient
  categories: [],         // catégories d'ingrédients, dans l'ordre du fichier
  recettes: [],           // catalogue, avec les ingrédients au même format que nos recettes
  charge: false
};

// « Pâtes courtes (penne, fusilli…) » → « pate courte »
const sansParentheses = (nom) => nom.replace(/\s*\(.*?\)\s*/g, " ").trim();
export const nomCourt = (ing) => sansParentheses(ing.nom);

export async function chargerReferentiel() {
  const [ingredients, recettes] = await Promise.all([
    fetch("data/ingredients.json").then((r) => r.json()),
    fetch("data/recettes.json").then((r) => r.json())
  ]);

  for (const ing of ingredients) {
    // Différentes façons d'écrire l'ingrédient, pour la recherche et la reconnaissance
    ing._cles = [...new Set([
      normaliser(sansParentheses(ing.nom)),
      normaliser(ing.nom),
      normaliser(ing.id.replace(/-/g, " ")),
      ...(ing.alias || []).map(normaliser)
    ])].filter(Boolean);
    ref.parId.set(ing.id, ing);
    if (!ref.categories.includes(ing.categorie)) ref.categories.push(ing.categorie);
  }
  ref.ingredients = ingredients;

  // On met les ingrédients du catalogue au même format que ceux de nos recettes :
  // { nom, quantite, ingredientId, optionnel }
  ref.recettes = recettes.map((r) => ({
    ...r,
    catalogueId: r.id,
    tempsMinutes: r.temps,
    ingredients: r.ingredients.map((i) => ({
      ingredientId: i.id,
      nom: ref.parId.get(i.id)?.nom || i.id,
      quantite: i.quantite,
      optionnel: !!i.optionnel
    }))
  }));
  ref.charge = true;
}

export const ingredient = (id) => ref.parId.get(id) || null;

// Nom à afficher pour un élément du garde-manger ou de la liste de courses
// (un id du référentiel, ou un ancien texte libre).
export const nomAffiche = (entree) => ref.parId.get(entree)?.nom ?? entree;

// Essaie de reconnaître un texte libre (« Œufs », « pommes de terre ») dans le référentiel.
const cache = new Map();
export function resoudre(texte) {
  if (!texte) return null;
  if (ref.parId.has(texte)) return ref.parId.get(texte);
  const n = normaliser(texte);
  if (!n) return null;
  if (cache.has(n)) return cache.get(n);

  let trouve = ref.ingredients.find((i) => i._cles.includes(n)) || null;
  if (!trouve) {
    // Sinon : un seul ingrédient dont le nom contient le texte (ou l'inverse), mot pour mot
    const candidats = ref.ingredients.filter((i) =>
      i._cles.some((c) => ` ${c} `.includes(` ${n} `) || ` ${n} `.includes(` ${c} `)));
    if (candidats.length === 1) trouve = candidats[0];
  }
  cache.set(n, trouve);
  return trouve;
}

// Recherche pour l'ajout au garde-manger : les meilleurs résultats d'abord.
export function chercherIngredients(texte, max = 12) {
  const q = normaliser(texte);
  if (!q) return [];
  const resultats = [];
  for (const ing of ref.ingredients) {
    let score = null;
    ing._cles.forEach((c, rang) => {
      let s = null;
      if (c === q) s = 0;
      else if (c.startsWith(q)) s = 1;
      else if (c.split(" ").some((mot) => mot.startsWith(q))) s = 2;
      else if (c.includes(q)) s = 3;
      if (s !== null) {
        s = s * 2 + (rang > 1 ? 1 : 0); // le nom compte un peu plus que les synonymes
        score = score === null ? s : Math.min(score, s);
      }
    });
    if (score !== null) resultats.push({ ing, score });
  }
  resultats.sort((a, b) => a.score - b.score || a.ing.nom.localeCompare(b.ing.nom, "fr"));
  return resultats.slice(0, max).map((r) => r.ing);
}
