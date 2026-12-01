// Créer un foyer, rejoindre un foyer avec un code, et l'écran de mise en route.
import {
  doc, setDoc, updateDoc, arrayUnion, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { db } from "./firebase.js";
import { state, moi, monPrenom, refFoyer, MAX_MEMBRES } from "./state.js";
import { genererCode, htmlCode, sauver } from "./utils.js";
import { deconnexion } from "./auth.js";
import * as Cuisine from "./cuisine.js";

let racineChoix = null;

// ---------- Écran « Créer ou rejoindre un foyer » ----------
export function mountChoix(el) {
  racineChoix = el;
  el.innerHTML = `
    <div class="accueil">
      <img class="logo" src="icons/icon-192.png" alt="">
      <h1>Bonjour <span id="foyer-prenom"></span> 👋</h1>
      <p class="sous-titre">Pour commencer, il vous faut un <strong>foyer</strong> : c'est l'espace que vous partagez à la maison.</p>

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
  updateChoix();
}

export function updateChoix() {
  const span = racineChoix?.querySelector("#foyer-prenom");
  if (span) span.textContent = monPrenom();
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
        ustensiles: [],
        gardeManger: [],
        nAimePas: { [uid]: [] },
        creeLe: serverTimestamp()
      });
    } catch (e) {
      if (e.code === "permission-denied") continue;
      throw e;
    }
    await setDoc(doc(db, "users", uid), { foyerId: code, prenom, email: state.user.email }, { merge: true });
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
  await setDoc(doc(db, "users", uid), { foyerId: code, prenom, email: state.user.email }, { merge: true });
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
      <h2>Quels ustensiles avez-vous ?</h2>
      <p class="aide">Coche ce que vous avez. Tu pourras changer cette liste plus tard dans l'onglet « Cuisine ».</p>
      <div id="mer-ustensiles"></div>
      <div class="barre-bas">
        <button class="btn btn-principal btn-large" id="btn-fini">C'est parti !</button>
      </div>
    </div>`;
  Cuisine.mount(el.querySelector("#mer-ustensiles"), { miseEnRoute: true });
  Cuisine.update();
  el.querySelector("#btn-fini").addEventListener("click", () => {
    sauver(updateDoc(refFoyer(), { miseEnRouteFaite: true }));
  });
}
