// Onglet « Garde-manger » : la liste de courses (commune) + les ingrédients de chacun.
// Les ingrédients sont choisis dans le référentiel (data/ingredients.json).
// Chaque ingrédient affiche une pastille par membre : pleine = il en a chez lui, en pointillés = non.
import { state, moi } from "./state.js";
import { ref, resoudre, chercherIngredients, nomAffiche } from "./referentiel.js";
import { analyserRecette } from "./analyse.js";
import { ajouterAuxCourses, retirerDesCourses, marquerAchete, recettesPourCourse } from "./courses.js";
import {
  membres, ingredientsDe, possedeIngredient, basculerIngredient,
  htmlPastillesBoutons, htmlProprietaires, htmlLegende, nomCuisineActive
} from "./possession.js";
import { esc, toast } from "./utils.js";

let racine = null;
const categoriesOuvertes = new Set();
let parcourirOuvert = false;

// L'id du référentiel correspondant à un élément (ou l'élément lui-même s'il n'est pas reconnu)
const cle = (entree) => resoudre(entree)?.id || entree;
const jAi = (id) => ingredientsDe(moi()).some((e) => cle(e) === id);
// Qui possède exactement cet élément (sans les équivalences, pour l'affichage des placards)
const proprietairesDirects = (k) => membres().filter((u) => ingredientsDe(u).some((e) => cle(e) === k));

// « Quiche lorraine : 3 · Crêpes : 4 » sous un élément de la liste de courses
function htmlPourRecettes(entree) {
  const liste = recettesPourCourse(entree);
  if (!liste.length) return "";
  return `<small class="pour-recettes">${liste
    .map((x) => `${esc(x.titre)}${x.quantite ? ` : ${esc(x.quantite)}` : ""}`).join(" · ")}</small>`;
}

export function mount(el) {
  racine = el;
  el.innerHTML = `
    <h1>Garde-manger</h1>

    <section class="carte carte-courses">
      <h2>🛒 Liste de courses <span class="compte" id="gm-nb-courses"></span></h2>
      <p class="aide">Commune à tout le foyer. Touche ✓ quand c'est acheté : ça passe dans <strong>ta</strong> cuisine.</p>
      <ul id="gm-courses" class="liste-courses"></ul>
      <div class="boutons-courses">
        <button type="button" class="btn btn-secondaire btn-petit" id="gm-partager">📤 Partager la liste</button>
        <button type="button" class="btn btn-secondaire btn-petit" id="gm-tout-achete">✓ Tout est acheté</button>
      </div>
    </section>

    <h2>Ajouter un ingrédient chez toi</h2>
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
    <div id="gm-legende"></div>
    <p class="aide" id="gm-aide-placards">Touche une pastille pour dire qui en a chez soi.</p>
    <div id="gm-liste"></div>
    <p class="aide" id="gm-basiques"></p>

    <section id="gm-sec-manquants">
      <h2 id="gm-titre-manquants">Manquants pour vos recettes validées</h2>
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
      basculerIngredient(moi(), b.dataset.ajouterId, true);
      champ.value = "";
      afficherSuggestions();
      champ.focus();
    } else if ((b = t("[data-basculer-ing]"))) {
      // Pastille d'un membre : on change pour lui
      const k = b.dataset.basculerIng;
      const uid = b.dataset.membre;
      basculerIngredient(uid, k, !proprietairesDirects(k).includes(uid));
    } else if ((b = t("[data-basculer-id]"))) {
      // Parcourir par catégorie : on change pour soi
      const id = b.dataset.basculerId;
      basculerIngredient(moi(), id, !jAi(id));
    } else if ((b = t("[data-achete]"))) {
      marquerAchete(b.dataset.achete);
      toast(`« ${nomAffiche(b.dataset.achete)} » rangé dans ta cuisine`);
    } else if ((b = t("[data-retirer-course]"))) {
      retirerDesCourses(b.dataset.retirerCourse);
    } else if (t("#gm-partager")) {
      partagerCourses();
    } else if (t("#gm-tout-achete")) {
      const courses = state.foyer.courses || [];
      if (courses.length && confirm(`Ranger les ${courses.length} ingrédients dans ta cuisine ?`)) {
        marquerAchete(...courses);
        toast("Tout est rangé ! 🧺");
      }
    } else if ((b = t("[data-vers-courses]"))) {
      const n = ajouterAuxCourses([{ id: b.dataset.versCourses, nom: b.dataset.nom }]);
      toast(n ? "Ajouté à la liste de courses 🛒" : "Déjà dans la liste de courses");
    }
  });
}

// Envoie la liste de courses vers une autre appli (Google Keep, Samsung Notes, WhatsApp…)
// grâce au menu de partage du téléphone. Sinon (ordinateur), la copie pour la coller où on veut.
// Une ligne par ingrédient : dans Google Keep, « Afficher les cases à cocher » en fait une liste à cocher.
async function partagerCourses() {
  const courses = [...(state.foyer.courses || [])]
    .sort((a, b) => nomAffiche(a).localeCompare(nomAffiche(b), "fr"));
  if (!courses.length) return toast("La liste de courses est vide");
  const lignes = courses.map((c) => {
    const nom = nomAffiche(c).replace(/\s*\(.*?\)/g, "");
    const pour = recettesPourCourse(c)
      .map((x) => (x.quantite ? `${x.quantite} (${x.titre})` : x.titre)).join(" + ");
    return pour ? `${nom} : ${pour}` : nom;
  });
  const texte = lignes.join("\n");

  if (navigator.share) {
    try {
      await navigator.share({ title: "Liste de courses", text: texte });
      return;
    } catch (e) {
      if (e.name === "AbortError") return; // partage annulé
    }
  }
  try {
    await navigator.clipboard.writeText(`Liste de courses\n${texte}`);
    toast("Liste copiée : colle-la dans ton bloc-notes 📋");
  } catch {
    toast("Impossible de partager la liste sur cet appareil");
  }
}

function afficherSuggestions() {
  const zone = racine?.querySelector("#gm-sugg");
  const texte = racine?.querySelector("#gm-recherche").value || "";
  if (!zone) return;
  if (!texte.trim()) { zone.innerHTML = ""; return; }
  const res = chercherIngredients(texte);
  zone.innerHTML = res.length
    ? res.map((i) => jAi(i.id)
        ? `<button type="button" class="suggestion" disabled>✓ ${esc(i.nom)} <small>déjà chez toi</small></button>`
        : `<button type="button" class="suggestion" data-ajouter-id="${esc(i.id)}">＋ ${esc(i.nom)}
            <small>${htmlProprietaires(membres().filter((u) => possedeIngredient(u, i.id)))} ${esc(i.categorie)}</small></button>`
      ).join("")
    : `<p class="vide">Aucun ingrédient trouvé. Essaie un autre mot (ou parcours les catégories).</p>`;
}

export function update() {
  if (!racine || !state.foyer) return;
  if (!ref.charge) {
    racine.querySelector("#gm-liste").innerHTML = `<p class="vide">La liste d'ingrédients n'a pas pu être chargée. Recharge la page.</p>`;
    return;
  }
  const plusieurs = membres().length > 1;

  // --- Liste de courses ---
  const courses = state.foyer.courses || [];
  racine.querySelector("#gm-nb-courses").textContent = courses.length || "";
  racine.querySelector("#gm-tout-achete").hidden = courses.length < 2;
  racine.querySelector("#gm-partager").hidden = courses.length === 0;
  racine.querySelector("#gm-courses").innerHTML = courses.length
    ? [...courses].sort((a, b) => nomAffiche(a).localeCompare(nomAffiche(b), "fr")).map((c) => `
        <li>
          <button type="button" class="btn-coche" data-achete="${esc(c)}" aria-label="Acheté : ${esc(nomAffiche(c))}">✓</button>
          <span>${esc(nomAffiche(c))}${htmlPourRecettes(c)}</span>
          <button type="button" class="chip-x" data-retirer-course="${esc(c)}" aria-label="Retirer de la liste">✕</button>
        </li>`).join("")
    : `<li class="vide">La liste est vide. Ajoute les ingrédients manquants depuis l'onglet « Idées » ou depuis une recette.</li>`;

  // --- Ce que chacun a, rangé par catégorie ---
  // On rassemble les garde-mangers de tous les membres : élément → membres qui l'ont
  const tout = new Map();
  for (const u of membres()) {
    for (const e of ingredientsDe(u)) {
      const k = cle(e);
      if (!tout.has(k)) tout.set(k, new Set());
      tout.get(k).add(u);
    }
  }
  racine.querySelector("#gm-nb").textContent = tout.size || "";
  racine.querySelector("#gm-legende").innerHTML = htmlLegende();
  racine.querySelector("#gm-aide-placards").hidden = !plusieurs;

  const ligne = (k, nom, classe = "") => `
    <div class="ligne-poss ${classe}${tout.get(k).has(moi()) ? " a-moi" : ""}">
      <span class="ligne-poss-nom">${esc(nom)}</span>
      ${plusieurs
        ? htmlPastillesBoutons([...tout.get(k)], `data-basculer-ing="${esc(k)}"`)
        : `<button type="button" class="chip-x" data-basculer-ing="${esc(k)}" data-membre="${esc(moi())}" aria-label="Retirer ${esc(nom)}">✕</button>`}
    </div>`;

  let html = "";
  for (const cat of ref.categories) {
    const items = [...tout.keys()].filter((k) => ref.parId.get(k)?.categorie === cat)
      .map((k) => ({ k, nom: nomAffiche(k) }))
      .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
    if (!items.length) continue;
    html += `<h3 class="cat-titre">${esc(cat)}</h3><div class="liste-poss">${items.map((i) => ligne(i.k, i.nom)).join("")}</div>`;
  }
  const inconnus = [...tout.keys()].filter((k) => !ref.parId.has(k));
  if (inconnus.length) {
    html += `<h3 class="cat-titre">❓ Non reconnus</h3>
      <p class="aide">Ils viennent de l'ancienne version et ne sont pas dans la liste d'ingrédients. Retire-les et ajoute l'équivalent avec la recherche.</p>
      <div class="liste-poss">${inconnus.map((k) => ligne(k, k, "ligne-poss-inconnu")).join("")}</div>`;
  }
  racine.querySelector("#gm-liste").innerHTML = html || `<p class="vide">Le garde-manger est vide. Cherche un ingrédient ci-dessus pour commencer.</p>`;

  const basiques = ref.ingredients.filter((i) => i.basique).map((i) => i.nom.replace(/\s*\(.*?\)/g, ""));
  racine.querySelector("#gm-basiques").textContent =
    `Toujours considérés comme disponibles (pas besoin de les ajouter) : ${basiques.join(", ")}.`;

  // --- Parcourir par catégorie (pour soi) ---
  racine.querySelector("#gm-categories").innerHTML = ref.categories.map((cat) => {
    const ings = ref.ingredients.filter((i) => i.categorie === cat);
    const n = ings.filter((i) => jAi(i.id)).length;
    return `<details data-cat="${esc(cat)}" ${categoriesOuvertes.has(cat) ? "open" : ""}>
      <summary>${esc(cat)} <span class="compte">${n}/${ings.length} chez toi</span></summary>
      <div class="chips">${ings.map((i) => {
        const a = jAi(i.id);
        const autres = plusieurs ? htmlProprietaires(proprietairesDirects(i.id).filter((u) => u !== moi())) : "";
        return `<button type="button" class="chip chip-bascule ${a ? "chip-actif" : ""}" data-basculer-id="${esc(i.id)}"
          aria-pressed="${a}">${a ? "✓ " : ""}${esc(i.nom)}${autres}</button>`;
      }).join("")}</div>
    </details>`;
  }).join("");

  afficherSuggestions();

  // --- Manquants pour les recettes validées (selon « Faisable chez ») ---
  racine.querySelector("#gm-titre-manquants").textContent =
    plusieurs ? `Manquants pour vos recettes validées (${nomCuisineActive()})` : "Manquants pour vos recettes validées";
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
