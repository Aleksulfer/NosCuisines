// Petits outils utilisés un peu partout.

export const USTENSILES_COURANTS = [
  "Four", "Micro-ondes", "Plaques de cuisson", "Poêle", "Casserole", "Cocotte",
  "Wok", "Robot mixeur", "Blender", "Mixeur plongeant", "Batteur électrique",
  "Moule à gâteau", "Moule à tarte", "Plat à gratin", "Plaque à pâtisserie",
  "Cuiseur vapeur", "Friteuse à air", "Autocuiseur", "Cuiseur à riz", "Barbecue",
  "Appareil à raclette", "Gaufrier", "Grille-pain", "Balance de cuisine",
  "Fouet", "Rouleau à pâtisserie", "Passoire", "Râpe"
];

// Protège le texte avant de l'insérer dans la page (évite qu'un titre contenant du HTML casse l'affichage).
export function esc(texte) {
  return String(texte ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[c]);
}

// Met un nom d'ingrédient sous une forme « comparable » :
// « Œufs » → « oeuf », « Pommes de Terre » → « pomme de terre ».
export function normaliser(texte) {
  return String(texte ?? "")
    .toLowerCase()
    .replace(/œ/g, "oe").replace(/æ/g, "ae")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .map((mot) => (mot.length > 3 ? mot.replace(/[sx]$/, "") : mot))
    .join(" ");
}

// Vrai si deux noms désignent le même ingrédient (« beurre » correspond à « beurre doux »).
export function correspond(a, b) {
  const x = normaliser(a);
  const y = normaliser(b);
  if (!x || !y) return false;
  return x === y || ` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `);
}

export const memeNom = (a, b) => normaliser(a) === normaliser(b);

// Ajoute des éléments à une liste en évitant les doublons (« Œufs » et « oeuf » = doublon).
export function sansDoublons(liste) {
  const vus = new Set();
  return liste.filter((x) => {
    const n = normaliser(x);
    if (!n || vus.has(n)) return false;
    vus.add(n);
    return true;
  });
}

// Convertit une date Firestore (ou JS) en objet Date.
export const enDate = (d) => (!d ? null : d.toDate ? d.toDate() : new Date(d));

// « aujourd'hui », « hier », « il y a 5 jours »
export function ilYa(date) {
  const d = enDate(date);
  if (!d) return null;
  const minuit = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate());
  const jours = Math.round((minuit(new Date()) - minuit(d)) / 86400000);
  if (jours <= 0) return "aujourd'hui";
  if (jours === 1) return "hier";
  return `il y a ${jours} jours`;
}

export function formaterTemps(minutes) {
  const m = Number(minutes);
  if (!m) return "";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const reste = m % 60;
  return reste ? `${h} h ${String(reste).padStart(2, "0")}` : `${h} h`;
}

// Génère un code de foyer à 6 caractères, sans lettres qui se confondent (O/0, I/1).
export function genererCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // 32 caractères
  const nombres = crypto.getRandomValues(new Uint32Array(6));
  return Array.from(nombres, (n) => alphabet[n % alphabet.length]).join("");
}

export const urlValide = (u) => /^https?:\/\/\S+$/i.test(String(u || "").trim());

// ---------- Petit message en bas de l'écran ----------
let minuteurToast;
export function toast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.add("visible");
  clearTimeout(minuteurToast);
  minuteurToast = setTimeout(() => el.classList.remove("visible"), 2800);
}

// Lance une écriture Firestore sans attendre le serveur (ça marche donc aussi hors ligne).
// En cas d'erreur, on affiche un message.
export function sauver(promesse) {
  promesse.catch((e) => {
    console.error(e);
    toast("Oups, l'enregistrement a échoué : " + (e.code || e.message));
  });
}

// ---------- Fenêtre plein écran (« modale ») ----------
// On ajoute une entrée dans l'historique : le bouton « retour » d'Android ferme la fenêtre.
let modaleOuverte = false;
let rafraichirModale = null; // fonction appelée quand les données changent pendant que la fenêtre est ouverte

function cacherModale() {
  const m = document.getElementById("modal");
  m.hidden = true;
  m.innerHTML = "";
  document.body.classList.remove("modal-ouvert");
  modaleOuverte = false;
  rafraichirModale = null;
}

export function surMajModale(fn) { rafraichirModale = fn; }
export function majModale() { if (modaleOuverte && rafraichirModale) rafraichirModale(); }

export function ouvrirModal(html) {
  rafraichirModale = null;
  const m = document.getElementById("modal");
  m.innerHTML = `<div class="modal-fond" data-fermer></div>
    <div class="modal-feuille" role="dialog" aria-modal="true">${html}</div>`;
  m.hidden = false;
  document.body.classList.add("modal-ouvert");
  if (!modaleOuverte) history.pushState({ modal: true }, "");
  modaleOuverte = true;
  const feuille = m.querySelector(".modal-feuille");
  feuille.scrollTop = 0;
  m.querySelectorAll("[data-fermer]").forEach((b) => b.addEventListener("click", fermerModal));
  return feuille;
}

export function fermerModal() {
  if (!modaleOuverte) return;
  cacherModale();
  if (history.state?.modal) history.back();
}

window.addEventListener("popstate", () => {
  if (modaleOuverte) cacherModale();
});

// Partage le code du foyer (menu de partage du téléphone, sinon copie).
export async function partagerCode(code) {
  const texte = `Rejoins notre foyer sur NosCuisines avec le code : ${code}`;
  try {
    if (navigator.share) {
      await navigator.share({ title: "NosCuisines", text: texte });
      return;
    }
    await navigator.clipboard.writeText(code);
    toast("Code copié !");
  } catch (e) {
    if (e.name !== "AbortError") toast(`Le code est : ${code}`);
  }
}

// Bloc HTML qui affiche le code du foyer avec un bouton « Partager ».
export function htmlCode(code) {
  return `<div class="code-foyer">
    <span class="code-texte">${esc(code)}</span>
    <button type="button" class="btn btn-secondaire btn-petit" data-partager="${esc(code)}">📤 Partager</button>
  </div>`;
}

// « ≈ 2,40 €/pers. » (prix estimé par personne) — vide si inconnu
export function formaterPrix(p) {
  const n = Number(p);
  if (!n) return "";
  return `≈ ${n.toFixed(2).replace(".", ",")} €/pers.`;
}
