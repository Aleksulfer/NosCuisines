// Tout ce qui concerne les recettes :
// - onglet « On fait quoi ? » (recettes validées)
// - onglet « Propositions » (à valider, en attente, à revoir, refusées)
// - fiche détaillée d'une recette + avis (valider / demander des changements / refuser)
// - formulaire pour proposer ou modifier une recette
import {
  collection, doc, addDoc, updateDoc, deleteDoc, serverTimestamp, deleteField, increment, arrayUnion
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "./firebase.js";
import { state, moi, prenomDe, autreMembre } from "./state.js";
import {
  esc, normaliser, correspond, memeNom, sansDoublons, ilYa, enDate, formaterTemps, formaterPrix,
  urlValide, sauver, toast, ouvrirModal, fermerModal, htmlCode, USTENSILES_COURANTS
} from "./utils.js";
import { analyserRecette } from "./analyse.js";
import { resoudre } from "./referentiel.js";
import { ajouterAuxCourses, ajouterManquantsDe, retirerCoursesDeRecette } from "./courses.js";
import { brancherFiche } from "./fiche.js";
import {
  htmlChoixCuisine, htmlProprietaires, proprietairesUstensile, nomCuisineActive, tousLesUstensiles, gardeMangerActif
} from "./possession.js";

const colRecettes = () => collection(db, "foyers", state.foyerId, "recettes");
const refRecette = (id) => doc(db, "foyers", state.foyerId, "recettes", id);
const allerOnglet = (nom) => document.dispatchEvent(new CustomEvent("aller-onglet", { detail: nom }));

const STATUTS = {
  proposee: "⏳ En attente d'avis",
  a_revoir: "✏️ Changements demandés",
  refusee: "❌ Refusée",
  validee: "✅ Validée"
};

// ================== Morceaux d'affichage communs ==================

function htmlBadges(a, { avecFaisable = true } = {}) {
  const b = [];
  if (avecFaisable && a.faisable) b.push(`<span class="badge badge-ok">✅ Faisable ${nomCuisineActive()}</span>`);
  if (a.ustensilesManquants.length)
    b.push(`<span class="badge badge-alerte">🔧 Ustensile manquant : ${esc(a.ustensilesManquants.join(", "))}</span>`);
  if (a.aAcheter.length)
    b.push(`<span class="badge badge-courses">🛒 ${a.aAcheter.length} ingrédient${a.aAcheter.length > 1 ? "s" : ""} à acheter</span>`);
  for (const r of a.refus) {
    const qui = r.uid === moi() ? "Tu n'aimes pas" : `${esc(prenomDe(r.uid))} n'aime pas`;
    b.push(`<span class="badge badge-refus">⚠️ ${qui} : ${esc(r.ingredients.join(", "))}</span>`);
  }
  return b.length ? `<div class="badges">${b.join("")}</div>` : "";
}

function htmlPhoto(r, classe) {
  return urlValide(r.photoUrl)
    ? `<img class="${classe}" src="${esc(r.photoUrl)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">`
    : "";
}

function texteCuisinee(r) {
  const quand = ilYa(r.cuisineeLe);
  return quand ? `Cuisinée ${quand}` : "Jamais cuisinée";
}

function htmlAvis(avis, titre = "Avis") {
  if (!avis) return "";
  const refus = avis.ingredientsRefuses || [];
  return `<div class="avis">
    <strong>💬 ${titre} de ${esc(prenomDe(avis.parId))}</strong>
    ${refus.length ? `<p>Ne veut pas : <span class="texte-refus">${esc(refus.join(", "))}</span></p>` : ""}
    ${avis.commentaire ? `<p>« ${esc(avis.commentaire)} »</p>` : ""}
  </div>`;
}

function htmlCarte(r, { boutonCuisine = false, statut = false, avis = false } = {}) {
  const a = analyserRecette(r, state.foyer);
  const meta = [
    formaterTemps(r.tempsMinutes) && `⏱ ${formaterTemps(r.tempsMinutes)}`,
    formaterPrix(r.prixParPersonne) && `💶 ${formaterPrix(r.prixParPersonne)}`,
    `${(r.ingredients || []).length} ingr.`,
    r.statut === "validee" ? texteCuisinee(r) : `par ${esc(prenomDe(r.auteurId))}`
  ].filter(Boolean).join(" · ");

  return `<article class="carte carte-recette" data-ouvrir="${esc(r.id)}" tabindex="0">
    ${htmlPhoto(r, "carte-photo")}
    <div class="carte-corps">
      ${statut ? `<span class="statut statut-${esc(r.statut)}">${STATUTS[r.statut] || ""}</span>` : ""}
      <h3>${esc(r.titre)}</h3>
      <p class="meta">${meta}</p>
      ${r.statut === "validee" ? htmlBadges(a) : htmlBadges(a, { avecFaisable: false })}
      ${avis ? htmlAvis(r.avis) : ""}
      ${boutonCuisine ? `<button type="button" class="btn btn-petit btn-secondaire" data-cuisine="${esc(r.id)}">🍳 J'ai cuisiné ça</button>` : ""}
    </div>
  </article>`;
}

// Clics sur une liste de cartes : ouvrir la fiche, ou « J'ai cuisiné ça ».
function brancherListe(el) {
  el.addEventListener("click", (e) => {
    const cuisine = e.target.closest("[data-cuisine]");
    if (cuisine) return jaiCuisine(cuisine.dataset.cuisine);
    const carte = e.target.closest("[data-ouvrir]");
    if (carte) ouvrirDetail(carte.dataset.ouvrir);
  });
  el.addEventListener("keydown", (e) => {
    const carte = e.target.closest?.("[data-ouvrir]");
    if (carte && e.key === "Enter") ouvrirDetail(carte.dataset.ouvrir);
  });
}

function jaiCuisine(id) {
  const r = state.recettes.find((x) => x.id === id);
  if (!r) return;
  if (ilYa(r.cuisineeLe) === "aujourd'hui" && !confirm("Déjà notée aujourd'hui. La compter encore une fois ?")) return;
  sauver(updateDoc(refRecette(id), { cuisineeLe: serverTimestamp(), nbFoisCuisinee: increment(1) }));
  toast("Bon appétit ! 😋");
}

const dateTri = (d) => enDate(d)?.getTime() || 0;

// ================== Onglet « On fait quoi ? » ==================

let racineQuoi = null;
let filtreFaisable = false;
let recherche = "";
let ordreQuoi = "faisables"; // « faisables » d'abord, ou « prix » (les moins chères d'abord)

export function mountQuoi(el) {
  racineQuoi = el;
  el.innerHTML = `
    <h1>On fait quoi ?</h1>
    ${htmlChoixCuisine()}
    <input type="search" class="recherche" id="q-recherche" placeholder="🔍 Chercher une recette ou un ingrédient"
           value="${esc(recherche)}" autocomplete="off">
    <label class="interrupteur">
      <input type="checkbox" id="q-faisable" ${filtreFaisable ? "checked" : ""}>
      <span class="interrupteur-piste"></span>
      <span>Faisable maintenant</span>
    </label>
    <div class="filtres">
      <select id="q-ordre" aria-label="Ordre de tri">
        <option value="faisables" ${ordreQuoi === "faisables" ? "selected" : ""}>Trier : faisables d'abord</option>
        <option value="prix" ${ordreQuoi === "prix" ? "selected" : ""}>Trier : les moins chères d'abord</option>
      </select>
    </div>
    <div id="q-liste" class="liste-cartes"></div>`;
  el.querySelector("#q-ordre").addEventListener("change", (e) => { ordreQuoi = e.target.value; updateQuoi(); });

  el.querySelector("#q-recherche").addEventListener("input", (e) => { recherche = e.target.value; updateQuoi(); });
  el.querySelector("#q-faisable").addEventListener("change", (e) => { filtreFaisable = e.target.checked; updateQuoi(); });
  brancherListe(el.querySelector("#q-liste"));
}

export function updateQuoi() {
  const liste = racineQuoi?.querySelector("#q-liste");
  if (!liste) return;
  if (!state.recettesChargees) { liste.innerHTML = `<p class="vide">Chargement…</p>`; return; }

  const validees = state.recettes.filter((r) => r.statut === "validee");
  if (!validees.length) {
    liste.innerHTML = `<div class="vide-grand">
      <p>🍽️</p><p>Aucune recette validée pour l'instant.</p>
      <button class="btn btn-principal" data-aller="propositions">Proposer une recette</button></div>`;
    liste.querySelector("[data-aller]").addEventListener("click", () => allerOnglet("propositions"));
    return;
  }

  const q = normaliser(recherche);
  let items = validees.map((r) => ({ r, a: analyserRecette(r, state.foyer) }));
  if (q) items = items.filter(({ r }) =>
    normaliser(r.titre).includes(q) || (r.ingredients || []).some((i) => normaliser(i.nom).includes(q)));
  if (filtreFaisable) items = items.filter(({ a }) => a.faisable);

  // Les faisables d'abord, puis celles qu'on n'a pas faites depuis longtemps.
  // Ou, au choix, les moins chères d'abord (celles sans prix estimé à la fin).
  const prix = (r) => Number(r.prixParPersonne) || Infinity;
  if (ordreQuoi === "prix") {
    items.sort((x, y) => (prix(x.r) - prix(y.r)) || (y.a.faisable - x.a.faisable));
  } else {
    items.sort((x, y) => (y.a.faisable - x.a.faisable) || (dateTri(x.r.cuisineeLe) - dateTri(y.r.cuisineeLe)));
  }

  liste.innerHTML = items.length
    ? items.map(({ r }) => htmlCarte(r, { boutonCuisine: true })).join("")
    : `<p class="vide">${filtreFaisable
        ? "Aucune recette faisable avec ce que vous avez. Regardez la liste « À acheter » dans le garde-manger !"
        : "Aucune recette ne correspond."}</p>`;
}

// ================== Onglet « Propositions » ==================

let racineProp = null;

export function mountPropositions(el) {
  racineProp = el;
  el.innerHTML = `
    <h1>Propositions</h1>
    <button class="btn btn-principal btn-large" id="p-nouvelle">＋ Proposer une recette</button>
    <div id="p-contenu"></div>`;
  el.querySelector("#p-nouvelle").addEventListener("click", () => ouvrirFormulaire());
  brancherListe(el.querySelector("#p-contenu"));
}

export function updatePropositions() {
  const zone = racineProp?.querySelector("#p-contenu");
  if (!zone) return;
  if (!state.recettesChargees) { zone.innerHTML = `<p class="vide">Chargement…</p>`; return; }

  const me = moi();
  const parDate = (a, b) => dateTri(b.modifieLe) - dateTri(a.modifieLe);
  const r = [...state.recettes].sort(parDate);
  const aValider = r.filter((x) => x.statut === "proposee" && x.auteurId !== me);
  const mesAttente = r.filter((x) => x.statut === "proposee" && x.auteurId === me);
  const aRevoir = r.filter((x) => x.statut === "a_revoir");
  const refusees = r.filter((x) => x.statut === "refusee");

  const section = (titre, aide, liste, opts) => liste.length ? `
    <section><h2>${titre} <span class="compte">${liste.length}</span></h2>
    ${aide ? `<p class="aide">${aide}</p>` : ""}
    <div class="liste-cartes">${liste.map((x) => htmlCarte(x, opts)).join("")}</div></section>` : "";

  let html = "";
  if (!autreMembre()) {
    html += `<div class="carte info">
      <p><strong>Tu es seul·e dans le foyer pour l'instant.</strong> Envoie ce code aux autres membres pour qu'ils puissent valider tes recettes :</p>
      ${htmlCode(state.foyerId)}</div>`;
  }
  html += section("👀 À toi de donner ton avis", "Touche une recette pour la valider, demander des changements ou la refuser.", aValider, { statut: false });
  html += section("✏️ À revoir", "", aRevoir, { statut: true, avis: true });
  html += section("⏳ Mes propositions en attente", "", mesAttente, { statut: false });
  html += section("❌ Refusées", "L'auteur peut les modifier et les reproposer.", refusees, { statut: false, avis: true });

  if (!aValider.length && !mesAttente.length && !aRevoir.length && !refusees.length) {
    html += `<div class="vide-grand"><p>📝</p><p>Aucune proposition en cours.</p></div>`;
  }
  zone.innerHTML = html;
}

// ================== Fiche détaillée d'une recette ==================

export function ouvrirDetail(id) {
  const r = state.recettes.find((x) => x.id === id);
  if (!r) return;
  const me = moi();
  const estAuteur = r.auteurId === me;
  const a = analyserRecette(r, state.foyer);
  const badges = (an) => htmlBadges(an, { avecFaisable: r.statut === "validee" });

  const ustensilesHtml = (r.ustensiles || []).map((u) =>
    `<span class="chip ${a.ustensilesManquants.includes(u) ? "chip-manquant" : ""}">${esc(u)}${htmlProprietaires(proprietairesUstensile(u))}</span>`).join("");

  const etapesHtml = (r.etapes || []).map((e) => `<li>${esc(e)}</li>`).join("");

  // Les actions possibles dépendent du statut et de qui regarde.
  let actions = "";
  if (r.statut === "proposee" && !estAuteur) {
    actions += `
      <div class="carte zone-avis">
        <h3>Ton avis</h3>
        <p class="aide">Coche les ingrédients que tu ne veux pas (facultatif).</p>
        <div class="liste-coches">${(r.ingredients || []).map((i) => `
          <label class="coche coche-refus"><input type="checkbox" name="refus" value="${esc(i.nom)}"><span>${esc(i.nom)}</span></label>`).join("")}
        </div>
        <label class="champ">Commentaire (facultatif)
          <textarea name="commentaire" rows="3" placeholder="Ex. : avec moins de crème ?"></textarea>
        </label>
        <div class="actions">
          <button class="btn btn-succes btn-large" data-action="validee">✅ Valider</button>
          <button class="btn btn-attention btn-large" data-action="a_revoir">✏️ Demander des changements</button>
          <button class="btn btn-danger btn-large" data-action="refusee">❌ Refuser</button>
        </div>
      </div>`;
  }
  if (r.statut === "validee") {
    actions += `<button class="btn btn-principal btn-large" data-action="cuisine">🍳 J'ai cuisiné ça</button>`;
  }
  // Le texte et la visibilité de ce bouton sont mis à jour par brancherFiche
  actions += `<button class="btn btn-secondaire btn-large" data-action="courses" hidden></button>`;
  if (estAuteur) {
    actions += `<div class="actions">
      <button class="btn btn-secondaire btn-large" data-action="modifier">✏️ ${r.statut === "validee" ? "Modifier" : "Modifier et reproposer"}</button>
      <button class="btn btn-lien-danger" data-action="supprimer">🗑️ Supprimer la recette</button>
    </div>`;
  }

  const infos = [
    `Proposée par ${esc(prenomDe(r.auteurId))}`,
    formaterTemps(r.tempsMinutes) && `⏱ ${formaterTemps(r.tempsMinutes)}`,
    formaterPrix(r.prixParPersonne) && `💶 ${formaterPrix(r.prixParPersonne)}`,
    r.statut === "validee" && texteCuisinee(r),
    r.nbFoisCuisinee > 0 && `${r.nbFoisCuisinee} fois au total`
  ].filter(Boolean).join(" · ");

  const feuille = ouvrirModal(`
    <div class="modal-entete">
      <button class="btn-icone" data-fermer aria-label="Fermer">←</button>
      <span class="statut statut-${esc(r.statut)}">${STATUTS[r.statut] || ""}</span>
    </div>
    ${htmlPhoto(r, "detail-photo")}
    <div class="detail">
      <h1>${esc(r.titre)}</h1>
      <p class="meta">${infos}</p>
      <div data-zone="badges">${badges(a)}</div>
      ${htmlAvis(r.avis)}
      ${r.statut === "proposee" ? htmlAvis(r.avisPrecedent, "Remarque précédente") : ""}

      <h2>Ingrédients</h2>
      <p class="aide" data-zone="aide-ingredients"></p>
      <ul class="ingredients" data-zone="ingredients"></ul>

      ${ustensilesHtml ? `<h2>Ustensiles</h2><div class="chips">${ustensilesHtml}</div>` : ""}

      ${etapesHtml ? `<h2>Étapes</h2><ol class="etapes">${etapesHtml}</ol>` : ""}

      <div class="zone-actions">${actions}</div>
    </div>`);

  const recetteAJour = () => state.recettes.find((x) => x.id === id) || r;
  brancherFiche(feuille, recetteAJour, badges);

  feuille.addEventListener("click", (e) => {
    const b = e.target.closest("[data-action]");
    if (!b) return;
    const action = b.dataset.action;

    if (action === "cuisine") { jaiCuisine(r.id); fermerModal(); return; }

    if (action === "courses") {
      const n = ajouterAuxCourses(analyserRecette(recetteAJour(), state.foyer).manquants);
      toast(n ? `${n} ingrédient${n > 1 ? "s ajoutés" : " ajouté"} à la liste de courses 🛒` : "Déjà dans la liste de courses");
      return;
    }

    if (action === "modifier") {
      if (r.statut === "validee" && !confirm("Après modification, la recette devra être revalidée. Continuer ?")) return;
      ouvrirFormulaire(r);
      return;
    }

    if (action === "supprimer") {
      if (!confirm(`Supprimer « ${r.titre} » ?`)) return;
      sauver(deleteDoc(refRecette(r.id)));
      fermerModal();
      toast("Recette supprimée");
      return;
    }

    // Avis : validee / a_revoir / refusee
    const refus = [...feuille.querySelectorAll("input[name=refus]:checked")].map((c) => c.value);
    const commentaire = feuille.querySelector("textarea[name=commentaire]")?.value.trim() || "";
    if (action === "a_revoir" && !refus.length && !commentaire) {
      toast("Coche un ingrédient ou écris un commentaire pour expliquer quoi changer.");
      return;
    }
    const modif = {
      statut: action,
      avis: { parId: me, decision: action, ingredientsRefuses: refus, commentaire, date: serverTimestamp() },
      modifieLe: serverTimestamp()
    };
    // Refus : on retire de la liste de courses ce que cette recette y avait ajouté (si plus utile ailleurs)
    let texteCourses = "";
    if (action === "refusee") {
      const n = retirerCoursesDeRecette(recetteAJour());
      if (n) texteCourses = ` · 🛒 ${n} ingrédient${n > 1 ? "s retirés" : " retiré"} des courses`;
      modif.coursesAjoutees = deleteField();
    }
    sauver(updateDoc(refRecette(r.id), modif));
    fermerModal();
    toast({ validee: "Recette validée ! 🎉", a_revoir: "Demande envoyée ✏️", refusee: "Recette refusée" }[action] + texteCourses);
  });
}

// ================== Formulaire : proposer / modifier ==================

// list="dl-ingredients" : le téléphone propose les ingrédients du référentiel pendant la saisie
const ligneIngredient = (i = {}) => `
  <div class="ligne-ingr" data-optionnel="${i.optionnel ? "1" : ""}">
    <input class="i-qte" placeholder="Qté" value="${esc(i.quantite)}" autocomplete="off">
    <input class="i-nom" placeholder="Ingrédient" value="${esc(i.nom)}" autocomplete="off" list="dl-ingredients">
    <button type="button" class="btn-icone" data-suppr aria-label="Supprimer">✕</button>
  </div>`;

const ligneEtape = (texte = "") => `
  <div class="ligne-etape">
    <span class="num"></span>
    <textarea rows="2" placeholder="Décris l'étape">${esc(texte)}</textarea>
    <button type="button" class="btn-icone" data-suppr aria-label="Supprimer">✕</button>
  </div>`;

const chipUstensile = (u, coche) => `
  <label class="chip-coche"><input type="checkbox" value="${esc(u)}" ${coche ? "checked" : ""}><span>${esc(u)}</span></label>`;

export function ouvrirFormulaire(r = null) {
  const ingredients = r?.ingredients?.length ? r.ingredients : [{}, {}, {}];
  const etapes = r?.etapes?.length ? r.etapes : [""];
  const choisis = r?.ustensiles || [];
  const proposes = sansDoublons([...tousLesUstensiles(), ...choisis, ...USTENSILES_COURANTS]);

  const feuille = ouvrirModal(`
    <form id="form-recette" novalidate>
      <div class="modal-entete">
        <button type="button" class="btn-icone" data-fermer aria-label="Fermer">←</button>
        <strong>${r ? "Modifier la recette" : "Nouvelle recette"}</strong>
      </div>
      <div class="detail">
        <label class="champ">Titre *
          <input name="titre" value="${esc(r?.titre)}" placeholder="Ex. : Gratin dauphinois" autocapitalize="sentences">
        </label>
        <label class="champ">Temps total (minutes)
          <input name="temps" type="number" inputmode="numeric" min="0" step="5" value="${esc(r?.tempsMinutes ?? "")}">
        </label>
        <label class="champ">Prix estimé par personne en € (facultatif)
          <input name="prix" type="number" inputmode="decimal" min="0" step="0.1" placeholder="Ex. : 2,50"
                 value="${esc(r?.prixParPersonne ?? "")}">
        </label>
        <label class="champ">Photo (adresse d'une image, facultatif)
          <input name="photoUrl" type="url" inputmode="url" autocapitalize="off" placeholder="https://…" value="${esc(r?.photoUrl)}">
        </label>

        <h2>Ingrédients *</h2>
        <div id="f-ingr">${ingredients.map(ligneIngredient).join("")}</div>
        <button type="button" class="btn btn-secondaire" id="f-plus-ingr">＋ Ajouter un ingrédient</button>

        <h2>Ustensiles nécessaires</h2>
        <div class="chips" id="f-ust">${proposes.map((u) => chipUstensile(u, choisis.some((c) => memeNom(c, u)))).join("")}</div>
        <div class="ajout">
          <input id="f-ust-autre" placeholder="Autre ustensile…" autocomplete="off">
          <button type="button" class="btn" id="f-ust-ajout">Ajouter</button>
        </div>

        <h2>Étapes</h2>
        <div id="f-etapes">${etapes.map(ligneEtape).join("")}</div>
        <button type="button" class="btn btn-secondaire" id="f-plus-etape">＋ Ajouter une étape</button>

        <p class="erreur" hidden></p>
        <button class="btn btn-principal btn-large" type="submit">${r ? "Enregistrer et reproposer" : "Proposer la recette"}</button>
      </div>
    </form>`);

  const form = feuille.querySelector("#form-recette");
  const zoneIngr = form.querySelector("#f-ingr");
  const zoneEtapes = form.querySelector("#f-etapes");
  const zoneUst = form.querySelector("#f-ust");
  const erreur = form.querySelector(".erreur");

  const numeroter = () => zoneEtapes.querySelectorAll(".num").forEach((n, i) => { n.textContent = i + 1; });
  numeroter();

  form.querySelector("#f-plus-ingr").addEventListener("click", () => {
    zoneIngr.insertAdjacentHTML("beforeend", ligneIngredient());
    zoneIngr.lastElementChild.querySelector(".i-qte").focus();
  });
  form.querySelector("#f-plus-etape").addEventListener("click", () => {
    zoneEtapes.insertAdjacentHTML("beforeend", ligneEtape());
    numeroter();
    zoneEtapes.lastElementChild.querySelector("textarea").focus();
  });
  form.addEventListener("click", (e) => {
    const suppr = e.target.closest("[data-suppr]");
    if (!suppr) return;
    suppr.parentElement.remove();
    numeroter();
  });

  const ajouterUstensile = () => {
    const champ = form.querySelector("#f-ust-autre");
    const nom = champ.value.trim();
    if (!nom) return;
    const existant = [...zoneUst.querySelectorAll("input")].find((c) => memeNom(c.value, nom));
    if (existant) existant.checked = true;
    else zoneUst.insertAdjacentHTML("beforeend", chipUstensile(nom, true));
    champ.value = "";
  };
  form.querySelector("#f-ust-ajout").addEventListener("click", ajouterUstensile);
  form.querySelector("#f-ust-autre").addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); ajouterUstensile(); }
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const titre = form.titre.value.trim();
    const ingr = [...zoneIngr.querySelectorAll(".ligne-ingr")]
      .map((l) => {
        const nom = l.querySelector(".i-nom").value.trim();
        return {
          quantite: l.querySelector(".i-qte").value.trim(),
          nom,
          ingredientId: resoudre(nom)?.id || null,   // lien vers le référentiel, si reconnu
          optionnel: l.dataset.optionnel === "1"
        };
      })
      .filter((i) => i.nom);
    const photoUrl = form.photoUrl.value.trim();

    const probleme =
      !titre ? "Donne un titre à la recette." :
      !ingr.length ? "Ajoute au moins un ingrédient." :
      photoUrl && !urlValide(photoUrl) ? "L'adresse de la photo doit commencer par https://" : "";
    if (probleme) {
      erreur.textContent = probleme;
      erreur.hidden = false;
      erreur.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    const donnees = {
      titre,
      tempsMinutes: Number(form.temps.value) || null,
      prixParPersonne: Math.round(Number(String(form.prix.value).replace(",", ".")) * 100) / 100 || null,
      photoUrl: photoUrl || "",
      ingredients: ingr,
      ustensiles: [...zoneUst.querySelectorAll("input:checked")].map((c) => c.value),
      etapes: [...zoneEtapes.querySelectorAll("textarea")].map((t) => t.value.trim()).filter(Boolean),
      statut: "proposee",
      modifieLe: serverTimestamp()
    };

    // Ingrédients manquants → liste de courses ; la recette retient ce qu'elle a ajouté
    const courses = ajouterManquantsDe(donnees);

    if (r) {
      const modif = {
        ...donnees,
        avis: deleteField(),
        avisPrecedent: r.avis || r.avisPrecedent || deleteField()
      };
      if (courses.ajoutes.length) modif.coursesAjoutees = arrayUnion(...courses.ajoutes);
      sauver(updateDoc(refRecette(r.id), modif));
      toast("Recette modifiée et reproposée 📨" + courses.texte);
    } else {
      sauver(addDoc(colRecettes(), {
        ...donnees,
        auteurId: moi(),
        creeLe: serverTimestamp(),
        cuisineeLe: null,
        nbFoisCuisinee: 0,
        coursesAjoutees: courses.ajoutes
      }));
      toast("Recette proposée ! 📨" + courses.texte);
    }
    fermerModal();
    allerOnglet("propositions");
  });
}
