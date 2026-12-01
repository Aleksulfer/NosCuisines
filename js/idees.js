// Onglet « Idées » : le catalogue de recettes, trié selon nos ustensiles et notre garde-manger.
import { collection, addDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "./firebase.js";
import { state, moi, prenomDe, nomsAutres } from "./state.js";
import { ref } from "./referentiel.js";
import { analyserRecette } from "./analyse.js";
import { ajouterAuxCourses, ajouterManquantsDe } from "./courses.js";
import { ouvrirDetail } from "./recettes.js";
import { brancherFiche } from "./fiche.js";
import {
  htmlChoixCuisine, htmlProprietaires, proprietairesUstensile, nomCuisineActive, tousLesUstensiles, gardeMangerActif
} from "./possession.js";
import { esc, normaliser, formaterTemps, formaterPrix, toast, ouvrirModal, fermerModal, sauver } from "./utils.js";

const CATEGORIES = ["Entrée", "Soupe", "Plat", "Accompagnement", "Dessert"];
const EMOJI = { "Entrée": "🥗", "Soupe": "🍲", "Plat": "🍽️", "Accompagnement": "🥔", "Dessert": "🍰" };
const TEMPS = [[0, "Peu importe le temps"], [15, "15 min max"], [30, "30 min max"], [45, "45 min max"], [60, "1 h max"]];
const STATUTS = { proposee: "en attente d'avis", a_revoir: "changements demandés", refusee: "refusée", validee: "validée" };

// Les filtres sont gardés quand on change d'onglet
const filtres = { recherche: "", categorie: "", origine: "", tempsMax: 0, budgetMax: 0, ordre: "pertinence", vege: false, avecUstensiles: false };
const BUDGETS = [[0, "Tous budgets"], [1, "≤ 1 €/pers."], [2, "≤ 2 €/pers."], [3, "≤ 3 €/pers."], [5, "≤ 5 €/pers."]];
const ORDRES = [["pertinence", "Trier : le plus adapté"], ["prix", "Trier : le moins cher"], ["temps", "Trier : le plus rapide"]];
const ORIGINES = [["Française", "🇫🇷"], ["Asiatique", "🥢"], ["Italienne", "🇮🇹"], ["Méditerranée & Orient", "🫒"], ["Amériques", "🌮"], ["Espagnole", "🇪🇸"]];
const drapeau = (o) => (ORIGINES.find(([n]) => n === o) || [, ""])[1];
let nbAutres = 20;
let racine = null;

const court = (nom) => nom.replace(/\s*\(.*?\)/g, "");
const allerOnglet = (nom) => document.dispatchEvent(new CustomEvent("aller-onglet", { detail: nom }));

// Recette du foyer déjà créée à partir de cette idée (la plus récente non refusée d'abord)
function recetteExistante(catalogueId) {
  const liees = state.recettes.filter((r) => r.catalogueId === catalogueId);
  return liees.find((r) => r.statut !== "refusee") || liees[0] || null;
}

export function mount(el) {
  racine = el;
  el.innerHTML = `
    <h1>Idées</h1>
    ${htmlChoixCuisine()}
    <p class="aide">${ref.recettes.length} recettes, triées selon ce que vous avez dans vos placards.</p>
    <input type="search" class="recherche" id="i-recherche" placeholder="🔍 Chercher une recette ou un ingrédient"
           value="${esc(filtres.recherche)}" autocomplete="off">
    <div class="filtres">
      <select id="i-cat" aria-label="Catégorie">
        <option value="">Toutes catégories</option>
        ${CATEGORIES.map((c) => `<option value="${c}" ${filtres.categorie === c ? "selected" : ""}>${EMOJI[c]} ${c}</option>`).join("")}
      </select>
      <select id="i-temps" aria-label="Temps maximum">
        ${TEMPS.map(([v, l]) => `<option value="${v}" ${filtres.tempsMax === v ? "selected" : ""}>${l}</option>`).join("")}
      </select>
    </div>
    <div class="filtres">
      <select id="i-origine" aria-label="Cuisine">
        <option value="">Toutes les cuisines</option>
        ${ORIGINES.map(([o, d]) => `<option value="${o}" ${filtres.origine === o ? "selected" : ""}>${d} ${o}</option>`).join("")}
      </select>
      <select id="i-budget" aria-label="Budget maximum par personne">
        ${BUDGETS.map(([v, l]) => `<option value="${v}" ${filtres.budgetMax === v ? "selected" : ""}>💶 ${l}</option>`).join("")}
      </select>
    </div>
    <div class="filtres">
      <select id="i-ordre" aria-label="Ordre de tri">
        ${ORDRES.map(([v, l]) => `<option value="${v}" ${filtres.ordre === v ? "selected" : ""}>${l}</option>`).join("")}
      </select>
    </div>
    <div class="filtres-bascules">
      <label class="interrupteur">
        <input type="checkbox" id="i-vege" ${filtres.vege ? "checked" : ""}>
        <span class="interrupteur-piste"></span><span>🌱 Végétarien</span>
      </label>
      <label class="interrupteur">
        <input type="checkbox" id="i-ust" ${filtres.avecUstensiles ? "checked" : ""}>
        <span class="interrupteur-piste"></span><span>Afficher aussi celles qui demandent un ustensile qu'on n'a pas</span>
      </label>
    </div>
    <div id="i-liste"></div>`;

  const changer = (fn) => (e) => { fn(e.target); nbAutres = 20; update(); };
  el.querySelector("#i-recherche").addEventListener("input", changer((t) => { filtres.recherche = t.value; }));
  el.querySelector("#i-cat").addEventListener("change", changer((t) => { filtres.categorie = t.value; }));
  el.querySelector("#i-temps").addEventListener("change", changer((t) => { filtres.tempsMax = Number(t.value); }));
  el.querySelector("#i-origine").addEventListener("change", changer((t) => { filtres.origine = t.value; }));
  el.querySelector("#i-budget").addEventListener("change", changer((t) => { filtres.budgetMax = Number(t.value); }));
  el.querySelector("#i-ordre").addEventListener("change", changer((t) => { filtres.ordre = t.value; }));
  el.querySelector("#i-vege").addEventListener("change", changer((t) => { filtres.vege = t.checked; }));
  el.querySelector("#i-ust").addEventListener("change", changer((t) => { filtres.avecUstensiles = t.checked; }));

  const liste = el.querySelector("#i-liste");
  liste.addEventListener("click", (e) => {
    if (e.target.closest("[data-plus]")) { nbAutres += 30; update(); return; }
    const aller = e.target.closest("[data-aller]");
    if (aller) { allerOnglet(aller.dataset.aller); return; }
    const carte = e.target.closest("[data-idee]");
    if (carte) ouvrirIdee(carte.dataset.idee);
  });
  liste.addEventListener("keydown", (e) => {
    const carte = e.target.closest?.("[data-idee]");
    if (carte && e.key === "Enter") ouvrirIdee(carte.dataset.idee);
  });
}

export function update() {
  const liste = racine?.querySelector("#i-liste");
  if (!liste || !state.foyer) return;
  if (!ref.charge) {
    liste.innerHTML = `<p class="vide">Le catalogue n'a pas pu être chargé. Vérifie ta connexion puis recharge la page.</p>`;
    return;
  }

  const q = normaliser(filtres.recherche);
  let masquees = 0;
  const items = [];
  for (const r of ref.recettes) {
    if (filtres.categorie && r.categorie !== filtres.categorie) continue;
    if (filtres.origine && r.origine !== filtres.origine) continue;
    if (filtres.budgetMax && !(r.prixParPersonne <= filtres.budgetMax)) continue;
    if (filtres.tempsMax && r.temps > filtres.tempsMax) continue;
    if (filtres.vege && !r.vegetarien) continue;
    if (q && !normaliser(r.titre).includes(q) && !r.ingredients.some((i) => normaliser(i.nom).includes(q))) continue;
    const a = analyserRecette(r, state.foyer);
    if (a.ustensilesManquants.length && !filtres.avecUstensiles) { masquees++; continue; }
    items.push({ r, a });
  }

  // Dans chaque section : selon l'ordre choisi (le moins cher, le plus rapide),
  // sinon sans ingrédient refusé d'abord, puis le moins de manquants, puis le plus rapide.
  const pertinence = (x, y) => (x.a.refus.length - y.a.refus.length)
    || (x.a.manquants.length - y.a.manquants.length) || (x.r.temps - y.r.temps);
  const tri = filtres.ordre === "prix" ? (x, y) => (x.r.prixParPersonne - y.r.prixParPersonne) || pertinence(x, y)
    : filtres.ordre === "temps" ? (x, y) => (x.r.temps - y.r.temps) || pertinence(x, y)
    : pertinence;
  const sansUstManquant = (x) => x.a.ustensilesManquants.length === 0;
  const faisables = items.filter((x) => sansUstManquant(x) && x.a.manquants.length === 0).sort(tri);
  const presque = items.filter((x) => sansUstManquant(x) && x.a.manquants.length >= 1 && x.a.manquants.length <= 2).sort(tri);
  const dejaClasses = new Set([...faisables, ...presque]);
  const autres = items.filter((x) => !dejaClasses.has(x)).sort(tri);

  const section = (titre, liste, total = liste.length) => liste.length ? `
    <section><h2>${titre} <span class="compte">${total}</span></h2>
    <div class="liste-cartes">${liste.map(htmlCarte).join("")}</div></section>` : "";

  let html = "";
  if (!gardeMangerActif().length) {
    html += `<div class="carte info">
      <p>💡 Remplis votre <strong>garde-manger</strong> pour que les idées soient triées selon ce que vous avez.</p>
      <button type="button" class="btn btn-secondaire btn-petit" data-aller="garde">Aller au garde-manger</button></div>`;
  }
  if (!items.length) {
    html += `<div class="vide-grand"><p>🔍</p><p>Aucune idée ne correspond à ces filtres.</p></div>`;
  }
  html += section(`✅ Faisable ${nomCuisineActive()}`, faisables);
  html += section("🛒 Il manque 1 ou 2 ingrédients", presque);
  html += section("📋 Les autres idées", autres.slice(0, nbAutres), autres.length);
  if (autres.length > nbAutres) {
    html += `<button type="button" class="btn btn-secondaire btn-large" data-plus>Voir plus (${autres.length - nbAutres} restantes)</button>`;
  }
  if (masquees) {
    html += `<p class="aide centre">🔧 ${masquees} recette${masquees > 1 ? "s masquées" : " masquée"} car il vous manque un ustensile.</p>`;
  }
  liste.innerHTML = html;
}

function htmlBadges(a) {
  const b = [];
  if (a.faisable) b.push(`<span class="badge badge-ok">✅ Faisable ${nomCuisineActive()}</span>`);
  else if (a.manquants.length) {
    const noms = a.manquants.map((m) => court(m.nom));
    const texte = noms.length > 3 ? `${noms.slice(0, 3).join(", ")} +${noms.length - 3}` : noms.join(", ");
    b.push(`<span class="badge badge-courses">🛒 Il manque : ${esc(texte)}</span>`);
  }
  if (a.ustensilesManquants.length)
    b.push(`<span class="badge badge-alerte">🔧 Ustensile manquant : ${esc(a.ustensilesManquants.join(", "))}</span>`);
  for (const r of a.refus) {
    const qui = r.uid === moi() ? "Tu n'aimes pas" : `${esc(prenomDe(r.uid))} n'aime pas`;
    b.push(`<span class="badge badge-refus">⚠️ ${qui} : ${esc(r.ingredients.map(court).join(", "))}</span>`);
  }
  return b.length ? `<div class="badges">${b.join("")}</div>` : "";
}

function htmlMeta(r) {
  const o = r.origine && r.origine !== "Française" ? ` · ${drapeau(r.origine)} ${esc(r.origine)}` : "";
  const prix = formaterPrix(r.prixParPersonne);
  return `⏱ ${formaterTemps(r.temps)} · ${esc(r.difficulte)} · 👥 ${r.personnes} pers.${prix ? ` · 💶 ${prix}` : ""}${o}`;
}

function htmlCarte({ r, a }) {
  const existante = recetteExistante(r.id);
  return `<article class="carte carte-recette carte-idee" data-idee="${esc(r.id)}" tabindex="0">
    <div class="carte-corps">
      <p class="meta-cat">${EMOJI[r.categorie] || ""} ${esc(r.categorie)}${r.vegetarien ? " · 🌱 Végétarien" : ""}</p>
      <h3>${esc(r.titre)}</h3>
      <p class="meta">${htmlMeta(r)}</p>
      ${htmlBadges(a)}
      ${existante ? `<span class="statut statut-${esc(existante.statut)}">📌 Dans vos recettes : ${STATUTS[existante.statut] || ""}</span>` : ""}
    </div>
  </article>`;
}

// ---------- Fiche d'une idée ----------
function ouvrirIdee(id) {
  const r = ref.recettes.find((x) => x.id === id);
  if (!r) return;
  const a = analyserRecette(r, state.foyer);
  const existante = recetteExistante(r.id);
  const nomAutre = nomsAutres(); // « Tom », « Tom et Léa »…

  const ustensilesHtml = r.ustensiles.map((u) =>
    `<span class="chip ${a.ustensilesManquants.includes(u) ? "chip-manquant" : ""}">${esc(u)}${htmlProprietaires(proprietairesUstensile(u))}</span>`).join("");

  let actions = "";
  if (existante && existante.statut !== "refusee") {
    actions += `<div class="carte info">
      <p>📌 Cette recette est déjà dans vos recettes (${STATUTS[existante.statut]}).</p>
      <button type="button" class="btn btn-secondaire" data-action="voir">Voir la recette</button></div>`;
  } else {
    if (existante) actions += `<p class="aide">Elle avait été refusée. Tu peux la reproposer.</p>`;
    actions += `<button type="button" class="btn btn-principal btn-large" data-action="proposer">📨 Proposer à ${esc(nomAutre)}</button>`;
  }
  // Le texte et la visibilité de ce bouton sont mis à jour par brancherFiche
  actions += `<button type="button" class="btn btn-secondaire btn-large" data-action="courses" hidden></button>`;

  const feuille = ouvrirModal(`
    <div class="modal-entete">
      <button class="btn-icone" data-fermer aria-label="Fermer">←</button>
      <span class="meta-cat">${EMOJI[r.categorie] || ""} ${esc(r.categorie)}${r.vegetarien ? " · 🌱" : ""}</span>
    </div>
    <div class="detail">
      <h1>${esc(r.titre)}</h1>
      <p class="meta">${htmlMeta(r)}</p>
      <div data-zone="badges">${htmlBadges(a)}</div>

      <h2>Ingrédients <span class="aide">(pour ${r.personnes} pers.)</span></h2>
      <p class="aide" data-zone="aide-ingredients"></p>
      <ul class="ingredients" data-zone="ingredients"></ul>

      ${ustensilesHtml ? `<h2>Ustensiles</h2><div class="chips">${ustensilesHtml}</div>` : ""}

      <h2>Étapes</h2>
      <ol class="etapes">${r.etapes.map((e) => `<li>${esc(e)}</li>`).join("")}</ol>

      <div class="zone-actions actions">${actions}</div>
    </div>`);

  brancherFiche(feuille, () => r, htmlBadges);

  feuille.addEventListener("click", (e) => {
    const b = e.target.closest("[data-action]");
    if (!b) return;
    const action = b.dataset.action;

    if (action === "voir") { ouvrirDetail(existante.id); return; }

    if (action === "courses") {
      const n = ajouterAuxCourses(analyserRecette(r, state.foyer).manquants);
      toast(n ? `${n} ingrédient${n > 1 ? "s ajoutés" : " ajouté"} à la liste de courses 🛒` : "Déjà dans la liste de courses");
      return;
    }

    if (action === "proposer") {
      // Ingrédients manquants → liste de courses ; la recette retient ce qu'elle a ajouté
      const courses = ajouterManquantsDe(r);
      sauver(addDoc(collection(db, "foyers", state.foyerId, "recettes"), {
        titre: r.titre,
        tempsMinutes: r.temps,
        prixParPersonne: r.prixParPersonne || null,
        photoUrl: "",
        ingredients: r.ingredients.map((i) => ({
          nom: i.nom, quantite: i.quantite, ingredientId: i.ingredientId, optionnel: i.optionnel
        })),
        ustensiles: r.ustensiles,
        etapes: r.etapes,
        statut: "proposee",
        auteurId: moi(),
        catalogueId: r.id,
        categorie: r.categorie,
        personnes: r.personnes,
        difficulte: r.difficulte,
        creeLe: serverTimestamp(),
        modifieLe: serverTimestamp(),
        cuisineeLe: null,
        nbFoisCuisinee: 0,
        coursesAjoutees: courses.ajoutes
      }));
      fermerModal();
      toast(`Proposée à ${nomAutre} ! 📨` + courses.texte);
    }
  });
}
