// Liste d'ingrédients d'une fiche recette, avec une case « on l'a » par ingrédient.
// Cocher = ajouter au garde-manger ; décocher = retirer. La fiche se met à jour en direct.
import { updateDoc, arrayUnion, arrayRemove } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { state, refFoyer } from "./state.js";
import { ref, resoudre, nomAffiche } from "./referentiel.js";
import { analyserRecette, estDisponible } from "./analyse.js";
import { esc, correspond, sauver, toast, surMajModale } from "./utils.js";

const court = (nom) => String(nom).replace(/\s*\(.*?\)/g, "");
const cle = (entree) => resoudre(entree)?.id || entree;

export function texteBoutonCourses(a) {
  const n = a.manquants.length;
  return `🛒 Ajouter ${n > 1 ? `les ${n} manquants` : "le manquant"} à la liste de courses`;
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

    // Pas de case active pour les basiques (toujours là) ni pour un ingrédient inconnu du référentiel
    const active = ing && !ing.basique;
    const titre = !ing ? ` title="Ingrédient non reconnu : ajoute-le depuis le garde-manger"` : "";
    return `<li class="${dispo ? "ing-ok" : ""}">
      <label class="ligne-ing"${titre}>
        <input type="checkbox" class="case-ing" ${active ? `data-ing-id="${esc(ing.id)}"` : "disabled"} ${dispo ? "checked" : ""}
               aria-label="On a : ${esc(court(i.nom))}">
        <span><span class="qte">${esc(i.quantite)}</span> ${esc(court(i.nom))}</span>
      </label>
      ${tags.join(" ")}
    </li>`;
  });
  return lignes.join("") || "<li>—</li>";
}

// Ajoute ou retire un ingrédient du garde-manger depuis une fiche recette.
export function basculerIngredient(id, present) {
  const nom = court(nomAffiche(id));
  if (present) {
    // S'il était sur la liste de courses, on l'en retire (il vient d'être acheté)
    const dansCourses = (state.foyer.courses || []).filter((e) => cle(e) === id);
    const modif = { gardeManger: arrayUnion(id) };
    if (dansCourses.length) modif.courses = arrayRemove(...dansCourses);
    sauver(updateDoc(refFoyer(), modif));
    toast(`« ${nom} » ajouté au garde-manger`);
  } else {
    // On retire aussi ce qui le remplace (ex. : décocher « pâtes courtes » retire les penne)
    const aRetirer = (state.foyer.gardeManger || []).filter((e) => {
      const ing = resoudre(e);
      return e === id || ing?.id === id || ing?.remplace === id;
    });
    if (aRetirer.length) {
      sauver(updateDoc(refFoyer(), { gardeManger: arrayRemove(...aRetirer) }));
      toast(`« ${nom} » retiré du garde-manger`);
    } else {
      toast("Retire-le depuis l'onglet Garde-manger");
    }
  }
}

// Branche les cases d'une fiche ouverte et la met à jour à chaque changement du foyer.
// - getRecette : fonction qui renvoie la recette à jour
// - htmlBadges : fonction (analyse) → HTML des badges
export function brancherFiche(feuille, getRecette, htmlBadges) {
  const maj = () => {
    const recette = getRecette();
    if (!recette) return;
    const a = analyserRecette(recette, state.foyer);
    const zoneIng = feuille.querySelector("[data-zone=ingredients]");
    if (zoneIng) zoneIng.innerHTML = htmlIngredients(recette, a);
    const zoneBadges = feuille.querySelector("[data-zone=badges]");
    if (zoneBadges) zoneBadges.innerHTML = htmlBadges(a);
    const bouton = feuille.querySelector("[data-action=courses]");
    if (bouton) {
      bouton.hidden = a.manquants.length === 0;
      bouton.textContent = texteBoutonCourses(a);
    }
  };

  feuille.addEventListener("change", (e) => {
    const c = e.target.closest(".case-ing[data-ing-id]");
    if (c) basculerIngredient(c.dataset.ingId, c.checked);
  });

  surMajModale(maj);
  maj();
}
