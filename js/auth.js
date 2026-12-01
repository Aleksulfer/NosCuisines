// Écran de connexion / création de compte.
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { auth, db } from "./firebase.js";
import { toast } from "./utils.js";

const MESSAGES = {
  "auth/email-already-in-use": "Un compte existe déjà avec cet e-mail. Essaie de te connecter.",
  "auth/invalid-email": "Cette adresse e-mail n'est pas valide.",
  "auth/weak-password": "Le mot de passe doit faire au moins 6 caractères.",
  "auth/invalid-credential": "E-mail ou mot de passe incorrect.",
  "auth/wrong-password": "E-mail ou mot de passe incorrect.",
  "auth/user-not-found": "Aucun compte avec cet e-mail.",
  "auth/too-many-requests": "Trop d'essais. Attends quelques minutes puis réessaie.",
  "auth/network-request-failed": "Pas de connexion internet."
};
const message = (e) => MESSAGES[e.code] || `Erreur : ${e.code || e.message}`;

export function mount(el) {
  el.innerHTML = `
    <div class="accueil">
      <img class="logo" src="icons/icon-192.png" alt="">
      <h1>NosCuisines</h1>
      <p class="sous-titre">Les recettes de votre foyer, ensemble.</p>

      <div class="segments" role="tablist">
        <button type="button" data-mode="connexion" class="actif">Se connecter</button>
        <button type="button" data-mode="inscription">Créer un compte</button>
      </div>

      <form id="form-auth" class="carte" data-mode="connexion" novalidate>
        <label class="champ seulement-inscription">Prénom
          <input name="prenom" autocomplete="given-name" autocapitalize="words">
        </label>
        <label class="champ">E-mail
          <input name="email" type="email" autocomplete="email" inputmode="email" autocapitalize="off" required>
        </label>
        <label class="champ">Mot de passe
          <input name="mdp" type="password" autocomplete="current-password" required minlength="6">
        </label>
        <p class="erreur" hidden></p>
        <button class="btn btn-principal btn-large" type="submit">Se connecter</button>
        <button class="btn-lien seulement-connexion" type="button" id="mdp-oublie">Mot de passe oublié ?</button>
      </form>
    </div>`;

  const form = el.querySelector("#form-auth");
  const erreur = form.querySelector(".erreur");
  const bouton = form.querySelector("[type=submit]");

  const afficherErreur = (texte) => {
    erreur.textContent = texte;
    erreur.hidden = !texte;
  };

  // Bascule entre « Se connecter » et « Créer un compte »
  el.querySelectorAll("[data-mode]").forEach((b) =>
    b.addEventListener("click", () => {
      const mode = b.dataset.mode;
      form.dataset.mode = mode;
      el.querySelectorAll("[data-mode]").forEach((x) => x.classList.toggle("actif", x === b));
      bouton.textContent = mode === "inscription" ? "Créer mon compte" : "Se connecter";
      form.mdp.autocomplete = mode === "inscription" ? "new-password" : "current-password";
      afficherErreur("");
    })
  );

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    afficherErreur("");
    const inscription = form.dataset.mode === "inscription";
    const prenom = form.prenom.value.trim();
    const email = form.email.value.trim();
    const mdp = form.mdp.value;

    if (inscription && !prenom) return afficherErreur("Indique ton prénom.");
    if (!email || !mdp) return afficherErreur("Remplis l'e-mail et le mot de passe.");

    bouton.disabled = true;
    try {
      if (inscription) {
        const cred = await createUserWithEmailAndPassword(auth, email, mdp);
        await updateProfile(cred.user, { displayName: prenom });
        await setDoc(doc(db, "users", cred.user.uid),
          { prenom, email, foyerId: null, creeLe: serverTimestamp() }, { merge: true });
      } else {
        await signInWithEmailAndPassword(auth, email, mdp);
      }
    } catch (err) {
      console.error(err);
      afficherErreur(message(err));
    } finally {
      bouton.disabled = false;
    }
  });

  el.querySelector("#mdp-oublie").addEventListener("click", async () => {
    const email = form.email.value.trim();
    if (!email) return afficherErreur("Écris d'abord ton e-mail ci-dessus.");
    try {
      await sendPasswordResetEmail(auth, email);
      toast("E-mail de réinitialisation envoyé 📧");
    } catch (err) {
      afficherErreur(message(err));
    }
  });
}

export function deconnexion() {
  if (confirm("Se déconnecter ?")) signOut(auth);
}
