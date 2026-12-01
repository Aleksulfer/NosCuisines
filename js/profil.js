// Onglet « Profil » : mes ingrédients non aimés, le code du foyer, la déconnexion.
import { updateDoc, arrayUnion, arrayRemove } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { state, moi, monPrenom, autresMembres, refFoyer, MAX_MEMBRES } from "./state.js";
import { esc, memeNom, sansDoublons, htmlCode, sauver, toast } from "./utils.js";
import { deconnexion } from "./auth.js";
import * as Foyer from "./foyer.js";

let racine = null;

export function mount(el) {
  racine = el;
  el.innerHTML = `
    <h1>Profil</h1>

    <div class="carte">
      <h2 id="pf-nom"></h2>
      <p class="aide" id="pf-email"></p>
    </div>

    <div class="carte">
      <h2>👎 Je n'aime pas</h2>
      <p class="aide">Les recettes qui contiennent ces ingrédients seront signalées.</p>
      <div id="pf-nimes" class="chips"></div>
      <form class="ajout" id="pf-ajout">
        <input name="nom" placeholder="Ex. : coriandre, olives" autocomplete="off" enterkeyhint="done" list="dl-ingredients">
        <button class="btn" type="submit">Ajouter</button>
      </form>
    </div>

    <div class="carte" id="pf-autre"></div>

    <div class="carte">
      <h2>🏠 Notre foyer</h2>
      <div id="pf-membres"></div>
      <p class="aide">Code du foyer :</p>
      <div id="pf-code"></div>
      <div class="actions">
        <button type="button" class="btn btn-secondaire" id="pf-changer">🔄 Changer de foyer (mes foyers)</button>
        <button type="button" class="btn btn-secondaire" id="pf-quitter">🚪 Quitter ce foyer</button>
        <button type="button" class="btn btn-danger" id="pf-supprimer">🗑️ Supprimer ce foyer</button>
      </div>
      <p class="aide" id="pf-aide-foyer"></p>
    </div>

    <button class="btn btn-secondaire btn-large" id="pf-deco">Se déconnecter</button>
    <p class="aide centre">NosCuisines · fait maison 🍲</p>`;

  const form = el.querySelector("#pf-ajout");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const mesNon = state.foyer.nAimePas?.[moi()] || [];
    const nouveaux = sansDoublons(form.nom.value.split(",").map((s) => s.trim()).filter(Boolean))
      .filter((n) => !mesNon.some((x) => memeNom(x, n)));
    form.nom.value = "";
    if (!nouveaux.length) return;
    sauver(updateDoc(refFoyer(), { [`nAimePas.${moi()}`]: arrayUnion(...nouveaux) }));
    toast("Noté !");
  });

  el.querySelector("#pf-nimes").addEventListener("click", (e) => {
    const b = e.target.closest("[data-retirer]");
    if (b) sauver(updateDoc(refFoyer(), { [`nAimePas.${moi()}`]: arrayRemove(b.dataset.retirer) }));
  });

  el.querySelector("#pf-deco").addEventListener("click", deconnexion);
  el.querySelector("#pf-changer").addEventListener("click", Foyer.changerDeFoyer);
  el.querySelector("#pf-quitter").addEventListener("click", Foyer.quitterFoyer);
  el.querySelector("#pf-supprimer").addEventListener("click", Foyer.supprimerFoyer);
}

export function update() {
  if (!racine || !state.foyer) return;
  racine.querySelector("#pf-nom").textContent = `👋 ${monPrenom()}`;
  racine.querySelector("#pf-email").textContent = state.user?.email || "";

  const mesNon = state.foyer.nAimePas?.[moi()] || [];
  racine.querySelector("#pf-nimes").innerHTML = mesNon.length
    ? mesNon.map((n) => `<span class="chip chip-refus">${esc(n)}
        <button type="button" class="chip-x" data-retirer="${esc(n)}" aria-label="Retirer ${esc(n)}">✕</button></span>`).join("")
    : `<p class="vide">Rien pour l'instant.</p>`;

  // Ce que les autres membres n'aiment pas (un bloc par personne)
  const autres = autresMembres();
  const blocAutres = racine.querySelector("#pf-autre");
  blocAutres.hidden = autres.length === 0;
  blocAutres.innerHTML = autres.map((uid) => {
    const prenom = state.foyer.prenoms?.[uid] || "?";
    const sesNon = state.foyer.nAimePas?.[uid] || [];
    return `<h2>${esc(prenom)} n'aime pas</h2>
      <div class="chips">${sesNon.length
        ? sesNon.map((n) => `<span class="chip chip-refus">${esc(n)}</span>`).join("")
        : `<p class="vide">Rien pour l'instant.</p>`}</div>`;
  }).join("");

  const nb = (state.foyer.membres || []).length;
  const places = MAX_MEMBRES - nb;
  racine.querySelector("#pf-membres").innerHTML = (state.foyer.membres || [])
    .map((uid) => `<p>👤 ${esc(state.foyer.prenoms?.[uid] || "?")}${uid === moi() ? " (toi)" : ""}</p>`)
    .join("") + `<p class="aide">${places > 0
      ? `Encore ${places} place${places > 1 ? "s" : ""} : envoie le code pour inviter quelqu'un.`
      : `Le foyer est complet (${MAX_MEMBRES} personnes maximum).`}</p>`;
  racine.querySelector("#pf-code").innerHTML = htmlCode(state.foyerId);

  // Quitter : impossible pour le dernier membre. Supprimer : la personne qui a créé le foyer, ou le dernier membre.
  racine.querySelector("#pf-quitter").hidden = !Foyer.peutQuitter();
  racine.querySelector("#pf-supprimer").hidden = !Foyer.peutSupprimer();
  racine.querySelector("#pf-aide-foyer").textContent = Foyer.peutSupprimer()
    ? "Supprimer le foyer efface ses recettes et son garde-manger pour tout le monde."
    : "Seule la personne qui a créé le foyer peut le supprimer.";
}
