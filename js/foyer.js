// Foyers : créer, rejoindre avec un code, « Mes foyers », changer, quitter, supprimer,
// et l'écran de mise en route.
import {
  doc, getDoc, setDoc, updateDoc, writeBatch, arrayUnion, arrayRemove, deleteField, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "./firebase.js";
import { state, moi, monPrenom, refFoyer, MAX_MEMBRES } from "./state.js";
import { esc, genererCode, htmlCode, sauver, toast } from "./utils.js";
import { deconnexion } from "./auth.js";
import * as Cuisine from "./cuisine.js";

let racineChoix = null;
const refMoi = () => doc(db, "users", moi());

// Infos affichées dans « Mes foyers » (code → { ok, noms } ou { ok: false } si plus accessible)
const infosFoyers = new Map();

// ---------- Écran « Mes foyers / Créer / Rejoindre » ----------
export function mountChoix(el) {
  racineChoix = el;
  infosFoyers.clear();
  el.innerHTML = `
    <div class="accueil">
      <img class="logo" src="icons/icon-192.png" alt="">
      <h1>Bonjour <span id="foyer-prenom"></span> 👋</h1>
      <p class="sous-titre" id="foyer-intro"></p>

      <div class="carte" id="mes-foyers" hidden>
        <h2>🏠 Mes foyers</h2>
        <div id="mes-foyers-liste"></div>
      </div>

      <div class="carte">
        <h2>C'est toi qui commences ?</h2>
        <p class="aide">Crée le foyer, puis envoie le code aux autres membres.</p>
        <button class="btn btn-principal btn-large" id="btn-creer">Créer notre foyer</button>
      </div>

      <div class="carte">
        <h2>On t'a donné un code ?</h2>
        <form id="form-rejoindre">
          <input class="input-code" name="code" maxlength="6" placeholder="EX. K7P2QX"
                 autocapitalize="characters" autocomplete="off" autocorrect="off" spellcheck="false">
          <button class="btn btn-large" type="submit">Rejoindre le foyer</button>
        </form>
      </div>

      <p class="erreur" id="foyer-erreur" hidden></p>
      <button class="btn-lien" id="btn-deco">Se déconnecter</button>
    </div>`;

  const erreur = el.querySelector("#foyer-erreur");
  const afficherErreur = (t) => { erreur.textContent = t; erreur.hidden = !t; };

  const btnCreer = el.querySelector("#btn-creer");
  btnCreer.addEventListener("click", async () => {
    afficherErreur("");
    btnCreer.disabled = true;
    btnCreer.textContent = "Création…";
    try {
      await creerFoyer();
    } catch (e) {
      console.error(e);
      afficherErreur("Impossible de créer le foyer. Vérifie ta connexion internet (et que les règles Firestore sont publiées).");
      btnCreer.disabled = false;
      btnCreer.textContent = "Créer notre foyer";
    }
  });

  const form = el.querySelector("#form-rejoindre");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    afficherErreur("");
    const code = form.code.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (code.length !== 6) return afficherErreur("Le code fait 6 caractères.");
    const bouton = form.querySelector("button");
    bouton.disabled = true;
    try {
      await rejoindreFoyer(code);
    } catch (err) {
      console.error(err);
      afficherErreur(
        err.code === "permission-denied" || err.code === "not-found"
          ? `Code introuvable, ou ce foyer est déjà complet (${MAX_MEMBRES} personnes maximum).`
          : "Impossible de rejoindre le foyer. Vérifie ta connexion internet."
      );
      bouton.disabled = false;
    }
  });

  el.querySelector("#btn-deco").addEventListener("click", deconnexion);

  el.querySelector("#mes-foyers-liste").addEventListener("click", (e) => {
    const ouvrir = e.target.closest("[data-ouvrir-foyer]");
    if (ouvrir) {
      sauver(setDoc(refMoi(), { foyerId: ouvrir.dataset.ouvrirFoyer }, { merge: true }));
      return;
    }
    const retirer = e.target.closest("[data-retirer-foyer]");
    if (retirer) sauver(setDoc(refMoi(), { foyers: arrayRemove(retirer.dataset.retirerFoyer) }, { merge: true }));
  });

  updateChoix();
}

export function updateChoix() {
  if (!racineChoix) return;
  const span = racineChoix.querySelector("#foyer-prenom");
  if (span) span.textContent = monPrenom();

  const codes = state.profil?.foyers || [];
  racineChoix.querySelector("#foyer-intro").innerHTML = codes.length
    ? "Choisis un de tes foyers, ou crée-en / rejoins-en un autre."
    : "Pour commencer, il vous faut un <strong>foyer</strong> : c'est l'espace que vous partagez à la maison.";
  racineChoix.querySelector("#mes-foyers").hidden = codes.length === 0;
  afficherMesFoyers();
  chargerInfosFoyers(codes);
}

function afficherMesFoyers() {
  const liste = racineChoix?.querySelector("#mes-foyers-liste");
  if (!liste) return;
  const codes = state.profil?.foyers || [];
  liste.innerHTML = codes.map((code) => {
    const info = infosFoyers.get(code);
    if (info && info.ok === false) {
      return `<div class="ligne-foyer ligne-foyer-off">
        <div><strong>${esc(code)}</strong><br><span class="aide">Supprimé, ou tu n'en fais plus partie.</span></div>
        <button type="button" class="btn btn-secondaire btn-petit" data-retirer-foyer="${esc(code)}">Retirer</button>
      </div>`;
    }
    const noms = info?.noms ? info.noms.join(", ") : (info?.erreur ? "Indisponible hors ligne" : "Chargement…");
    return `<div class="ligne-foyer">
      <div><strong>${esc(noms)}</strong><br><span class="aide">Code ${esc(code)}</span></div>
      <button type="button" class="btn btn-principal btn-petit" data-ouvrir-foyer="${esc(code)}">Ouvrir</button>
    </div>`;
  }).join("");
}

async function chargerInfosFoyers(codes) {
  for (const code of codes) {
    if (infosFoyers.has(code)) continue;
    infosFoyers.set(code, {});
    try {
      const snap = await getDoc(doc(db, "foyers", code));
      if (snap.exists()) {
        const d = snap.data();
        infosFoyers.set(code, { ok: true, noms: (d.membres || []).map((u) => d.prenoms?.[u] || "?") });
      } else {
        infosFoyers.set(code, { ok: false });
      }
    } catch (e) {
      // « permission refusée » = foyer supprimé ou quitté ; sinon, sans doute hors ligne
      infosFoyers.set(code, e.code === "permission-denied" ? { ok: false } : { erreur: true });
    }
    afficherMesFoyers();
  }
}

// ---------- Actions depuis le profil ----------

// Revenir à « Mes foyers » sans quitter le foyer actuel
export function changerDeFoyer() {
  sauver(setDoc(refMoi(), { foyerId: null }, { merge: true }));
}

export const peutQuitter = () => (state.foyer?.membres || []).length > 1;
export const peutSupprimer = () => {
  const membres = state.foyer?.membres || [];
  return membres[0] === moi() || membres.length === 1;
};

// Quitter définitivement le foyer (on pourra le rejoindre à nouveau avec le code)
export function quitterFoyer() {
  if (!peutQuitter()) return toast("Tu es le dernier membre : supprime plutôt le foyer.");
  if (!confirm("Quitter ce foyer ? Tu ne verras plus ses recettes. Tu pourras revenir plus tard avec son code.")) return;
  const code = state.foyerId;
  const uid = moi();
  // D'abord on se détache (l'appli arrête d'écouter ce foyer), puis on se retire de ses membres.
  sauver(setDoc(refMoi(), { foyerId: null, foyers: arrayRemove(code) }, { merge: true }));
  sauver(updateDoc(doc(db, "foyers", code), { membres: arrayRemove(uid), [`nAimePas.${uid}`]: deleteField() }));
  toast("Tu as quitté le foyer");
}

// Supprimer définitivement le foyer et toutes ses recettes
export async function supprimerFoyer() {
  if (!peutSupprimer()) return toast("Seule la personne qui a créé le foyer peut le supprimer.");
  if (!navigator.onLine) return toast("Il faut être connecté à internet pour supprimer le foyer.");
  const code = state.foyerId;
  const nb = state.recettes.length;
  const seul = (state.foyer?.membres || []).length === 1;
  if (seul && nb === 0) {
    // Foyer vide où l'on est seul (par ex. juste créé) : une simple confirmation suffit
    if (!confirm("Annuler et supprimer ce foyer ? Il est vide, rien d'autre ne sera perdu.")) return;
  } else {
    const saisie = prompt(`Supprimer DÉFINITIVEMENT ce foyer, son garde-manger et ses ${nb} recette${nb > 1 ? "s" : ""}, pour tous ses membres ?\n\nPour confirmer, tape le code du foyer : ${code}`);
    if (saisie === null) return;
    if (saisie.trim().toUpperCase() !== code) return toast("Code incorrect : rien n'a été supprimé.");
  }

  const ids = state.recettes.map((r) => r.id);
  // On sort d'abord du foyer (l'appli arrête de l'écouter et revient à « Mes foyers »)
  sauver(setDoc(refMoi(), { foyerId: null }, { merge: true }));
  toast("Suppression en cours…");
  try {
    // 1. Les recettes (par paquets de 400, la limite d'un envoi groupé étant de 500)
    for (let i = 0; i < ids.length; i += 400) {
      const lot = writeBatch(db);
      ids.slice(i, i + 400).forEach((id) => lot.delete(doc(db, "foyers", code, "recettes", id)));
      await lot.commit();
    }
    // 2. Le foyer lui-même, et on le retire de « Mes foyers »
    const fin = writeBatch(db);
    fin.delete(doc(db, "foyers", code));
    fin.set(refMoi(), { foyers: arrayRemove(code) }, { merge: true });
    await fin.commit();
    toast("Foyer supprimé");
  } catch (e) {
    console.error(e);
    toast("La suppression a échoué : " + (e.code || e.message));
  }
}

async function creerFoyer() {
  const uid = moi();
  const prenom = monPrenom();
  // On essaie un code ; s'il est déjà pris (très rare), les règles refusent et on en tire un autre.
  for (let essai = 0; essai < 5; essai++) {
    const code = genererCode();
    try {
      await setDoc(doc(db, "foyers", code), {
        code,
        membres: [uid],
        prenoms: { [uid]: prenom },
        miseEnRouteFaite: false,
        // Chacun sa cuisine : garde-manger et ustensiles par membre
        gardeMangers: { [uid]: [] },
        ustensilesMembres: { [uid]: [] },
        nAimePas: { [uid]: [] },
        creeLe: serverTimestamp()
      });
    } catch (e) {
      if (e.code === "permission-denied") continue;
      throw e;
    }
    await setDoc(doc(db, "users", uid),
      { foyerId: code, foyers: arrayUnion(code), prenom, email: state.user.email }, { merge: true });
    return;
  }
  throw new Error("Aucun code libre trouvé");
}

async function rejoindreFoyer(code) {
  const uid = moi();
  const prenom = monPrenom();
  // On s'ajoute soi-même à la liste des membres. Les règles vérifient qu'on n'ajoute que soi.
  await updateDoc(doc(db, "foyers", code), {
    membres: arrayUnion(uid),
    [`prenoms.${uid}`]: prenom,
    [`nAimePas.${uid}`]: []
  });
  await setDoc(doc(db, "users", uid),
    { foyerId: code, foyers: arrayUnion(code), prenom, email: state.user.email }, { merge: true });
}

// ---------- Écran « Mise en route » (premier lancement du foyer) ----------
export function mountMiseEnRoute(el) {
  el.innerHTML = `
    <div class="page">
      <h1>Bienvenue dans votre cuisine ! 🍳</h1>
      <div class="carte">
        <h2>Le code de votre foyer</h2>
        <p class="aide">Envoie-le aux personnes qui partagent ta cuisine (${MAX_MEMBRES} personnes maximum dans le foyer).</p>
        ${htmlCode(state.foyerId)}
      </div>
      <h2>Quels ustensiles as-tu chez toi ?</h2>
      <p class="aide">Touche ceux que tu as. Chacun indique les siens : tu pourras changer cette liste plus tard dans l'onglet « Cuisine ».</p>
      <div id="mer-ustensiles"></div>

      <div class="mer-sortie">
        <button type="button" class="btn btn-secondaire" id="mer-supprimer">✖ Annuler et supprimer ce foyer</button>
        <button type="button" class="btn btn-secondaire" id="mer-quitter">🚪 Quitter ce foyer</button>
        <button type="button" class="btn-lien" id="mer-changer">🔄 Changer de foyer (mes foyers)</button>
        <button type="button" class="btn-lien" id="mer-deco">Se déconnecter</button>
      </div>
      <div class="barre-bas">
        <button class="btn btn-principal btn-large" id="btn-fini">C'est parti !</button>
      </div>
    </div>`;
  Cuisine.mount(el.querySelector("#mer-ustensiles"), { miseEnRoute: true });
  Cuisine.update();
  el.querySelector("#btn-fini").addEventListener("click", () => {
    sauver(updateDoc(refFoyer(), { miseEnRouteFaite: true }));
  });
  el.querySelector("#mer-supprimer").addEventListener("click", supprimerFoyer);
  el.querySelector("#mer-quitter").addEventListener("click", quitterFoyer);
  el.querySelector("#mer-changer").addEventListener("click", changerDeFoyer);
  el.querySelector("#mer-deco").addEventListener("click", deconnexion);
  racineMiseEnRoute = el;
  updateMiseEnRoute();
}

// Affiche « Quitter » ou « Supprimer » selon la situation (mis à jour si quelqu'un rejoint le foyer)
let racineMiseEnRoute = null;
export function updateMiseEnRoute() {
  if (!racineMiseEnRoute || !state.foyer) return;
  racineMiseEnRoute.querySelector("#mer-quitter").hidden = !peutQuitter();
  racineMiseEnRoute.querySelector("#mer-supprimer").hidden = !peutSupprimer();
}
