// Onglet « Garde-manger » : la liste de courses + les ingrédients que le foyer possède.
// Les ingrédients sont choisis dans le référentiel (data/ingredients.json) : plus de saisie libre.
import { updateDoc, arrayUnion, arrayRemove } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { state, refFoyer } from "./state.js";
import { ref, resoudre, chercherIngredients, nomAffiche } from "./referentiel.js";
import { analyserRecette } from "./analyse.js";
import { ajouterAuxCourses, retirerDesCourses, marquerAchete, recettesPourCourse } from "./courses.js";

// « Quiche lorraine : 3 · Crêpes : 4 » sous un élément de la liste de courses
function htmlPourRecettes(entree) {
  const liste = recettesPourCourse(entree);
  if (!liste.length) return "";
  return `<small class="pour-recettes">${liste
    .map((x) => `${esc(x.titre)}${x.quantite ? ` : ${esc(x.quantite)}` : ""}`).join(" · ")}</small>`;
}
import { esc, sauver, toast } from "./utils.js";

let racine = null;
const categoriesOuvertes = new Set();
let parcourirOuvert = false;

// L'id du référentiel correspondant à un élément (ou l'élément lui-même s'il n'est pas reconnu)
const cle = (entree) => resoudre(entree)?.id || entree;
const possedes = () => new Set((state.foyer?.gardeManger || []).map(cle));

export function mount(el) {
  racine = el;
  el.innerHTML = `
    <h1>Garde-manger</h1>

    <section class="carte carte-courses">
      <h2>🛒 Liste de courses <span class="compte" id="gm-nb-courses"></span></h2>
      <ul id="gm-courses" class="liste-courses"></ul>
      <button type="button" class="btn btn-secondaire btn-petit" id="gm-tout-achete">✓ Tout est acheté</button>
    </section>

    <h2>Ajouter un ingrédient</h2>
    <div class="recherche-ingr">
      <input type="search" id="gm-recherche" placeholder="🔍 Tape un ingrédient (ex. : tomate)"
             autocomplete="off" autocorrect="off" enterkeyhint="done">
      <div id="gm-sugg" class="suggestions"></div>
    </div>
    <details class="parcourir" id="gm-parcourir" ${parcourirOuvert ? "open" : ""}>
      <summary>📂 Parcourir par catégorie</summary>
      <div id="gm-categories"></div>
    </details>

    <h2>Dans nos placards <span class="compte" id="gm-nb"></span></h2>
    <div id="gm-liste"></div>
    <p class="aide" id="gm-basiques"></p>

    <section id="gm-sec-manquants">
      <h2>Manquants pour vos recettes validées</h2>
      <p class="aide">Touche un ingrédient pour l'ajouter à la liste de courses.</p>
      <div id="gm-manquants" class="chips"></div>
    </section>`;

  const champ = el.querySelector("#gm-recherche");
  champ.addEventListener("input", afficherSuggestions);
  champ.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const premier = el.querySelector("#gm-sugg [data-ajouter-id]:not([disabled])");
    if (premier) premier.click();
  });

  // Mémorise quelles catégories sont ouvertes (pour ne pas les refermer à chaque mise à jour)
  el.addEventListener("toggle", (e) => {
    const d = e.target;
    if (d.id === "gm-parcourir") parcourirOuvert = d.open;
    if (d.dataset?.cat) d.open ? categoriesOuvertes.add(d.dataset.cat) : categoriesOuvertes.delete(d.dataset.cat);
  }, true);

  el.addEventListener("click", (e) => {
    const t = (sel) => e.target.closest(sel);
    let b;

    if ((b = t("[data-ajouter-id]"))) {
      ajouter(b.dataset.ajouterId);
      champ.value = "";
      afficherSuggestions();
      champ.focus();
    } else if ((b = t("[data-basculer-id]"))) {
      const id = b.dataset.basculerId;
      possedes().has(id) ? retirer(id) : ajouter(id);
    } else if ((b = t("[data-retirer]"))) {
      retirer(b.dataset.retirer);
    } else if ((b = t("[data-achete]"))) {
      marquerAchete(b.dataset.achete);
      toast(`« ${nomAffiche(b.dataset.achete)} » rangé dans le garde-manger`);
    } else if ((b = t("[data-retirer-course]"))) {
      retirerDesCourses(b.dataset.retirerCourse);
    } else if (t("#gm-tout-achete")) {
      const courses = state.foyer.courses || [];
      if (courses.length && confirm(`Ranger les ${courses.length} ingrédients dans le garde-manger ?`)) {
        marquerAchete(...courses);
        toast("Tout est rangé ! 🧺");
      }
    } else if ((b = t("[data-vers-courses]"))) {
      const n = ajouterAuxCourses([{ id: b.dataset.versCourses, nom: b.dataset.nom }]);
      toast(n ? "Ajouté à la liste de courses 🛒" : "Déjà dans la liste de courses");
    }
  });
}

function ajouter(id) {
  if (possedes().has(id)) return toast("Déjà dans le garde-manger");
  sauver(updateDoc(refFoyer(), { gardeManger: arrayUnion(id) }));
  toast(`« ${nomAffiche(id)} » ajouté`);
}

// Retire l'ingrédient, y compris s'il était encore écrit avec l'ancien texte libre
function retirer(valeur) {
  const id = cle(valeur);
  const aRetirer = (state.foyer.gardeManger || []).filter((e) => e === valeur || cle(e) === id);
  if (aRetirer.length) sauver(updateDoc(refFoyer(), { gardeManger: arrayRemove(...aRetirer) }));
}

function afficherSuggestions() {
  const zone = racine?.querySelector("#gm-sugg");
  const texte = racine?.querySelector("#gm-recherche").value || "";
  if (!zone) return;
  if (!texte.trim()) { zone.innerHTML = ""; return; }
  const deja = possedes();
  const res = chercherIngredients(texte);
  zone.innerHTML = res.length
    ? res.map((i) => deja.has(i.id)
        ? `<button type="button" class="suggestion" disabled>✓ ${esc(i.nom)} <small>déjà là</small></button>`
        : `<button type="button" class="suggestion" data-ajouter-id="${esc(i.id)}">＋ ${esc(i.nom)} <small>${esc(i.categorie)}</small></button>`
      ).join("")
    : `<p class="vide">Aucun ingrédient trouvé. Essaie un autre mot (ou parcours les catégories).</p>`;
}

export function update() {
  if (!racine || !state.foyer) return;
  if (!ref.charge) {
    racine.querySelector("#gm-liste").innerHTML = `<p class="vide">La liste d'ingrédients n'a pas pu être chargée. Recharge la page.</p>`;
    return;
  }
  const garde = state.foyer.gardeManger || [];
  const deja = possedes();

  // --- Liste de courses ---
  const courses = state.foyer.courses || [];
  racine.querySelector("#gm-nb-courses").textContent = courses.length || "";
  racine.querySelector("#gm-tout-achete").hidden = courses.length < 2;
  racine.querySelector("#gm-courses").innerHTML = courses.length
    ? [...courses].sort((a, b) => nomAffiche(a).localeCompare(nomAffiche(b), "fr")).map((c) => `
        <li>
          <button type="button" class="btn-coche" data-achete="${esc(c)}" aria-label="Acheté : ${esc(nomAffiche(c))}">✓</button>
          <span>${esc(nomAffiche(c))}${htmlPourRecettes(c)}</span>
          <button type="button" class="chip-x" data-retirer-course="${esc(c)}" aria-label="Retirer de la liste">✕</button>
        </li>`).join("")
    : `<li class="vide">La liste est vide. Ajoute les ingrédients manquants depuis l'onglet « Idées » ou depuis une recette.</li>`;

  // --- Ce qu'on a, rangé par catégorie ---
  racine.querySelector("#gm-nb").textContent = garde.length || "";
  let html = "";
  for (const cat of ref.categories) {
    const items = garde.filter((e) => ref.parId.get(cle(e))?.categorie === cat)
      .map((e) => ({ valeur: e, nom: nomAffiche(cle(e)) }))
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    if (!items.length) continue;
    html += `<h3 class="cat-titre">${esc(cat)}</h3><div class="chips">${items.map((i) => `
      <span class="chip">${esc(i.nom)}
        <button type="button" class="chip-x" data-retirer="${esc(i.valeur)}" aria-label="Retirer ${esc(i.nom)}">✕</button></span>`).join("")}</div>`;
  }
  const inconnus = garde.filter((e) => !resoudre(e));
  if (inconnus.length) {
    html += `<h3 class="cat-titre">❓ Non reconnus</h3>
      <p class="aide">Ils viennent de l'ancienne version et ne sont pas dans la liste d'ingrédients. Supprime-les et ajoute l'équivalent avec la recherche.</p>
      <div class="chips">${inconnus.map((e) => `<span class="chip chip-manquant-simple">${esc(e)}
        <button type="button" class="chip-x" data-retirer="${esc(e)}" aria-label="Retirer ${esc(e)}">✕</button></span>`).join("")}</div>`;
  }
  racine.querySelector("#gm-liste").innerHTML = html || `<p class="vide">Le garde-manger est vide. Cherche un ingrédient ci-dessus pour commencer.</p>`;

  const basiques = ref.ingredients.filter((i) => i.basique).map((i) => i.nom.replace(/\s*\(.*?\)/g, ""));
  racine.querySelector("#gm-basiques").textContent =
    `Toujours considérés comme disponibles (pas besoin de les ajouter) : ${basiques.join(", ")}.`;

  // --- Parcourir par catégorie ---
  racine.querySelector("#gm-categories").innerHTML = ref.categories.map((cat) => {
    const ings = ref.ingredients.filter((i) => i.categorie === cat);
    const n = ings.filter((i) => deja.has(i.id)).length;
    return `<details data-cat="${esc(cat)}" ${categoriesOuvertes.has(cat) ? "open" : ""}>
      <summary>${esc(cat)} <span class="compte">${n}/${ings.length}</span></summary>
      <div class="chips">${ings.map((i) => `
        <button type="button" class="chip chip-bascule ${deja.has(i.id) ? "chip-actif" : ""}" data-basculer-id="${esc(i.id)}"
          aria-pressed="${deja.has(i.id)}">${deja.has(i.id) ? "✓ " : ""}${esc(i.nom)}</button>`).join("")}</div>
    </details>`;
  }).join("");

  afficherSuggestions();

  // --- Manquants pour les recettes validées ---
  const dansCourses = new Set(courses.map(cle));
  const compteur = new Map();
  for (const r of state.recettes.filter((x) => x.statut === "validee")) {
    for (const m of analyserRecette(r, state.foyer).manquants) {
      const k = m.id || m.nom;
      if (dansCourses.has(k)) continue;
      const entree = compteur.get(k) || { ...m, n: 0 };
      entree.n++;
      compteur.set(k, entree);
    }
  }
  const manquants = [...compteur.values()].sort((a, b) => b.n - a.n || a.nom.localeCompare(b.nom, "fr"));
  racine.querySelector("#gm-sec-manquants").hidden = manquants.length === 0;
  racine.querySelector("#gm-manquants").innerHTML = manquants.map((m) => `
    <button type="button" class="chip chip-ajout" data-vers-courses="${esc(m.id || "")}" data-nom="${esc(m.nom)}">
      🛒 ${esc(nomAffiche(m.id || m.nom))}${m.n > 1 ? ` <small>(${m.n} recettes)</small>` : ""}</button>`).join("");
}
