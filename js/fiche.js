// Liste d'ingrédients d'une fiche recette, avec une pastille par membre :
// pleine = il en a chez lui, en pointillés = non. Toucher une pastille change pour ce membre.
// La fiche se met à jour en direct (badges, « à acheter », bouton des courses).
import { state, moi } from "./state.js";
import { ref, resoudre } from "./referentiel.js";
import { analyserRecette, estDisponible } from "./analyse.js";
import {
  membres, proprietairesIngredient, basculerIngredient, htmlPastillesBoutons, nomCuisineActive
} from "./possession.js";
import { esc, correspond, surMajModale } from "./utils.js";

const court = (nom) => String(nom).replace(/\s*\(.*?\)/g, "");

export function texteBoutonCourses(a) {
  const n = a.manquants.length;
  return `🛒 Ajouter ${n > 1 ? `les ${n} manquants` : "le manquant"} à la liste de courses`;
}

// Texte d'aide affiché au-dessus de la liste d'ingrédients
export function aideIngredients() {
  return membres().length > 1
    ? `Touche une pastille pour dire qui en a chez soi. « À acheter » est calculé ${nomCuisineActive()}.`
    : "Touche ta pastille pour dire si tu en as : c'est ajouté à ton garde-manger.";
}

export function htmlIngredients(recette, a) {
  const refusAplat = a.refus.flatMap((x) => x.ingredients);
  const lignes = (recette.ingredients || []).map((i) => {
    const ing = i.ingredientId ? ref.parId.get(i.ingredientId) : resoudre(i.nom);
    const dispo = estDisponible(i, state.foyer);
    const tags = [];
    if (i.optionnel) tags.push(`<span class="tag tag-option">facultatif</span>`);
    if (ing?.basique) tags.push(`<span class="tag tag-ok">basique</span>`);
    else if (!dispo && !i.optionnel) tags.push(`<span class="tag tag-courses">à acheter</span>`);
    if (refusAplat.some((n) => correspond(n, i.nom))) tags.push(`<span class="tag tag-refus">⚠️</span>`);

    // Pas de pastilles pour les basiques (toujours là) ni pour un ingrédient inconnu du référentiel
    const pastilles = ing && !ing.basique
      ? htmlPastillesBoutons(proprietairesIngredient(ing.id), `data-basculer-ing="${esc(ing.id)}"`)
      : "";
    return `<li class="${dispo ? "ing-ok" : ""}">
      <span class="ligne-ing"><span><span class="qte">${esc(i.quantite)}</span> ${esc(court(i.nom))}</span></span>
      ${tags.join(" ")}
      ${pastilles}
    </li>`;
  });
  return lignes.join("") || "<li>—</li>";
}

// Branche les pastilles d'une fiche ouverte et la met à jour à chaque changement du foyer.
// - getRecette : fonction qui renvoie la recette à jour
// - htmlBadges : fonction (analyse) → HTML des badges
export function brancherFiche(feuille, getRecette, htmlBadges) {
  const maj = () => {
    const recette = getRecette();
    if (!recette) return;
    const a = analyserRecette(recette, state.foyer);
    const zoneIng = feuille.querySelector("[data-zone=ingredients]");
    if (zoneIng) zoneIng.innerHTML = htmlIngredients(recette, a);
    const zoneAide = feuille.querySelector("[data-zone=aide-ingredients]");
    if (zoneAide) zoneAide.textContent = aideIngredients();
    const zoneBadges = feuille.querySelector("[data-zone=badges]");
    if (zoneBadges) zoneBadges.innerHTML = htmlBadges(a);
    const bouton = feuille.querySelector("[data-action=courses]");
    if (bouton) {
      bouton.hidden = a.manquants.length === 0;
      bouton.textContent = texteBoutonCourses(a);
    }
  };

  feuille.addEventListener("click", (e) => {
    const p = e.target.closest("[data-basculer-ing]");
    if (!p) return;
    const id = p.dataset.basculerIng;
    const uid = p.dataset.membre || moi();
    basculerIngredient(uid, id, !proprietairesIngredient(id).includes(uid));
  });

  surMajModale(maj);
  maj();
}
