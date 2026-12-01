// Onglet « Cuisine » : les ustensiles de chacun (utilisé aussi à la mise en route).
// Une ligne par ustensile, avec une pastille par membre : pleine = il l'a, en pointillés = non.
import { state, moi } from "./state.js";
import { esc, memeNom, toast, USTENSILES_COURANTS } from "./utils.js";
import {
  proprietairesUstensile, tousLesUstensiles, basculerUstensile, htmlPastillesBoutons, htmlLegende
} from "./possession.js";

let racine = null;

export function mount(el, { miseEnRoute = false } = {}) {
  racine = el;
  el.innerHTML = `
    ${miseEnRoute ? "" : `
      <h1>Cuisine</h1>
      <p class="aide">Les ustensiles de chacun : ils servent à savoir quelles recettes sont faisables, et chez qui.
        Touche un ustensile pour dire que tu l'as, ou une pastille pour changer pour quelqu'un d'autre.</p>`}
    <div id="ust-legende"></div>
    <div class="liste-poss" id="ust-liste"></div>
    <form class="ajout" id="ust-ajout">
      <input name="nom" placeholder="Autre ustensile…" autocomplete="off" enterkeyhint="done">
      <button class="btn" type="submit">Ajouter</button>
    </form>`;

  el.querySelector("#ust-liste").addEventListener("click", (e) => {
    const pastille = e.target.closest("[data-ust]");
    if (pastille) {
      const { ust, membre } = pastille.dataset;
      basculerUstensile(membre, ust, !proprietairesUstensile(ust).includes(membre));
      return;
    }
    const ligne = e.target.closest("[data-ust-nom]");
    if (ligne) {
      const nom = ligne.dataset.ustNom;
      basculerUstensile(moi(), nom, !proprietairesUstensile(nom).includes(moi()));
    }
  });

  const form = el.querySelector("#ust-ajout");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const nom = form.nom.value.trim();
    if (!nom) return;
    if (proprietairesUstensile(nom).includes(moi())) {
      toast("Tu l'as déjà");
    } else {
      // On reprend l'orthographe existante si quelqu'un l'a déjà ajouté
      const existant = [...USTENSILES_COURANTS, ...tousLesUstensiles()].find((u) => memeNom(u, nom));
      basculerUstensile(moi(), existant || nom, true);
      toast(`« ${existant || nom} » ajouté chez toi`);
    }
    form.nom.value = "";
  });
}

export function update() {
  const liste = racine?.querySelector("#ust-liste");
  if (!liste || !state.foyer) return;
  racine.querySelector("#ust-legende").innerHTML = htmlLegende();

  const autres = tousLesUstensiles()
    .filter((u) => !USTENSILES_COURANTS.some((c) => memeNom(c, u)))
    .sort((a, b) => a.localeCompare(b, "fr"));
  const tous = [...USTENSILES_COURANTS, ...autres];

  liste.innerHTML = tous.map((u) => {
    const proprios = proprietairesUstensile(u);
    return `<div class="ligne-poss${proprios.includes(moi()) ? " a-moi" : ""}">
      <button type="button" class="ligne-poss-nom" data-ust-nom="${esc(u)}">${esc(u)}</button>
      ${htmlPastillesBoutons(proprios, `data-ust="${esc(u)}"`)}
    </div>`;
  }).join("");
}
