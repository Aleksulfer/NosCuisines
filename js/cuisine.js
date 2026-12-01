// Onglet « Cuisine » : la liste des ustensiles du foyer (utilisée aussi à la mise en route).
import { updateDoc, arrayUnion, arrayRemove } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { state, refFoyer } from "./state.js";
import { esc, memeNom, sauver, toast, USTENSILES_COURANTS } from "./utils.js";

let racine = null;

export function mount(el, { miseEnRoute = false } = {}) {
  racine = el;
  el.innerHTML = `
    ${miseEnRoute ? "" : `
      <h1>Cuisine</h1>
      <p class="aide">Les ustensiles que vous avez. Ils servent à savoir quelles recettes sont faisables.</p>`}
    <div class="liste-coches" id="ust-liste"></div>
    <form class="ajout" id="ust-ajout">
      <input name="nom" placeholder="Autre ustensile…" autocomplete="off" enterkeyhint="done">
      <button class="btn" type="submit">Ajouter</button>
    </form>`;

  el.querySelector("#ust-liste").addEventListener("change", (e) => {
    if (e.target.type === "checkbox") basculer(e.target.value, e.target.checked);
  });

  const form = el.querySelector("#ust-ajout");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const nom = form.nom.value.trim();
    if (!nom) return;
    if ((state.foyer.ustensiles || []).some((u) => memeNom(u, nom))) {
      toast("Déjà dans la liste");
    } else {
      sauver(updateDoc(refFoyer(), { ustensiles: arrayUnion(nom) }));
      toast(`« ${nom} » ajouté`);
    }
    form.nom.value = "";
  });
}

export function update() {
  const liste = racine?.querySelector("#ust-liste");
  if (!liste || !state.foyer) return;
  const possedes = state.foyer.ustensiles || [];
  const autres = possedes
    .filter((u) => !USTENSILES_COURANTS.some((c) => memeNom(c, u)))
    .sort((a, b) => a.localeCompare(b, "fr"));
  const tous = [...USTENSILES_COURANTS, ...autres];

  liste.innerHTML = tous.map((u) => {
    const coche = possedes.some((p) => memeNom(p, u));
    return `<label class="coche"><input type="checkbox" value="${esc(u)}" ${coche ? "checked" : ""}>
      <span>${esc(u)}</span></label>`;
  }).join("");
}

function basculer(nom, coche) {
  if (coche) {
    sauver(updateDoc(refFoyer(), { ustensiles: arrayUnion(nom) }));
  } else {
    const aRetirer = (state.foyer.ustensiles || []).filter((u) => memeNom(u, nom));
    if (aRetirer.length) sauver(updateDoc(refFoyer(), { ustensiles: arrayRemove(...aRetirer) }));
  }
}
