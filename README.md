# 🍲 NosCuisines

L'appli de recettes de votre foyer (jusqu'à 3 personnes).
On propose des recettes, les autres membres les valident, et l'appli vous dit ce que vous pouvez cuisiner **maintenant** avec ce que vous avez.

- Fonctionne sur **Android** (Chrome) et sur **iPhone** (Safari), et s'installe comme une vraie appli.
- Les données sont dans **Firebase** (Firestore + connexion par e-mail).
- Le site est hébergé gratuitement sur **GitHub Pages** : https://aleksulfer.github.io/NosCuisines/

---

## 📁 Ce que contient le dossier

| Fichier | À quoi il sert |
|---|---|
| `index.html` | La page de l'appli |
| `firebase-config.js` | Les informations de ton projet Firebase |
| `firestore.rules` | Les règles de sécurité (qui a le droit de lire et d'écrire) |
| `manifest.json` | Nom, icônes et couleurs : rend l'appli installable |
| `sw.js` | Le « service worker » : permet d'ouvrir l'appli sans réseau |
| `version.js` | Le numéro de version du site, affiché tout en bas de l'appli |
| `css/style.css` | L'apparence |
| `data/ingredients.json` | Le référentiel d'ingrédients (~550), avec leur catégorie, l'indication « basique » et parfois une équivalence (`remplace`) |
| `data/recettes.json` | Le catalogue de 225 recettes de l'onglet « Idées », de France et du monde (dont 59 asiatiques) |
| `js/` | Le code de l'appli (un fichier par partie) |
| `icons/` | Les icônes de l'appli |
| `.nojekyll` | Fichier vide qui dit à GitHub Pages de servir les fichiers tels quels |

---

## Étape 1 — Publier les règles de sécurité Firestore ⚠️ (obligatoire)

Ta base est en « mode production » : **tout est interdit tant que tu n'as pas publié les règles**. Sans cette étape, l'appli ne pourra rien enregistrer.

1. Va sur https://console.firebase.google.com et ouvre le projet **noscuisines**.
2. Dans le menu de gauche : **Créer** (Build) → **Firestore Database**.
3. Clique sur l'onglet **Règles** (Rules).
4. Efface tout le texte présent.
5. Ouvre le fichier `firestore.rules` dans VS Code, sélectionne tout (`Ctrl + A`), copie (`Ctrl + C`), puis colle dans la console Firebase.
6. Clique sur **Publier** (Publish).

✅ C'est fait. En résumé, ces règles disent :
- chacun ne voit que **sa** fiche personnelle ;
- seuls les **membres d'un foyer** voient ses recettes, son garde-manger et ses ustensiles ;
- personne ne peut **lister** les foyers, donc personne ne peut découvrir le code des autres ;
- pour rejoindre un foyer, il faut connaître son code, et un foyer accepte **3 membres maximum**.

---

## Étape 2 — Tester sur ton ordinateur avec Live Server

1. Dans VS Code, ouvre l'onglet **Extensions** (icône des 4 carrés à gauche), cherche **Live Server** (de Ritwick Dey) et installe-le.
2. Fais un clic droit sur `index.html` → **Open with Live Server**.
3. Ton navigateur s'ouvre sur une adresse du type `http://127.0.0.1:5500/index.html`.
   👉 Remplace `127.0.0.1` par **`localhost`** dans la barre d'adresse : `http://localhost:5500/index.html` (Firebase connaît déjà `localhost`).
4. Crée un compte, puis un foyer. Pour simuler l'autre personne, ouvre une **fenêtre de navigation privée** et crée un deuxième compte avec un autre e-mail, puis rejoins le foyer avec le code.

> 💡 Astuce : dans Chrome, appuie sur `F12` puis sur l'icône téléphone (en haut à gauche du panneau) pour voir l'appli comme sur un mobile.

> ⚠️ Ouvrir `index.html` en double-cliquant dessus (adresse `file://...`) **ne marche pas**. Il faut passer par Live Server.

---

## Étape 3 — Autoriser le domaine GitHub Pages dans Firebase

1. Console Firebase → **Créer** (Build) → **Authentication**.
2. Onglet **Paramètres** (Settings) → **Domaines autorisés** (Authorized domains).
3. Clique sur **Ajouter un domaine** et écris :
   ```
   aleksulfer.github.io
   ```
   (seulement le domaine : sans `https://` et sans `/NosCuisines`)
4. Valide. Vérifie aussi que `localhost` est dans la liste (il y est normalement déjà).

---

## Étape 4 — Mettre le site en ligne avec GitHub Pages

Ton dossier est déjà relié au dépôt GitHub `Aleksulfer/NosCuisines`.

**A. Envoyer les fichiers sur GitHub** (dans VS Code) :
1. Clique sur l'icône **Contrôle de code source** à gauche (3 ronds reliés).
2. Écris un message, par exemple `Première version de NosCuisines`.
3. Clique sur **Valider** (Commit). Si VS Code demande d'indexer (stage) tous les fichiers, réponds **Oui**.
4. Clique sur **Synchroniser les modifications** (Sync / Push).

*(Ou dans un terminal : `git add .` puis `git commit -m "Première version"` puis `git push`.)*

**B. Activer GitHub Pages** :
1. Va sur https://github.com/Aleksulfer/NosCuisines.
2. **Settings** (Paramètres) → dans le menu de gauche, **Pages**.
3. Dans **Build and deployment** → **Source**, choisis **Deploy from a branch**.
4. **Branch** : choisis `main` et le dossier `/ (root)`, puis **Save**.
5. Patiente 1 à 2 minutes, puis recharge la page : le lien apparaît en haut.
   👉 **https://aleksulfer.github.io/NosCuisines/**

> Si le dépôt est **privé**, GitHub Pages demande un compte payant. Passe-le en **public** (Settings → General → tout en bas, *Change visibility*). Ce n'est pas un problème de sécurité : les données ne sont pas dans le dépôt, elles sont dans Firebase et protégées par les règles.

---

## Étape 5 — Installer l'appli sur les téléphones

### 🤖 Android (Chrome)
1. Ouvre **Chrome** et va sur https://aleksulfer.github.io/NosCuisines/
2. Appuie sur le menu **⋮** (en haut à droite).
3. Choisis **Installer l'application** (ou **Ajouter à l'écran d'accueil**).
4. Confirme. L'icône 🍲 apparaît avec les autres applis.

### 🍎 iPhone (Safari)
1. Ouvre **Safari** (ça doit être Safari, pas Chrome) et va sur https://aleksulfer.github.io/NosCuisines/
2. Appuie sur le bouton **Partager** (le carré avec une flèche vers le haut, en bas de l'écran).
3. Fais défiler et choisis **Sur l'écran d'accueil**.
4. Appuie sur **Ajouter** en haut à droite.
5. Ouvre l'appli **depuis l'icône** de l'écran d'accueil.

> Sur iPhone, l'appli installée garde ses données à part de Safari : il faut **se connecter une fois dans l'appli installée**, même si tu t'étais déjà connecté·e dans Safari.

---

## Étape 6 — Première utilisation ensemble

1. **La première personne** crée son compte (prénom, e-mail, mot de passe), puis appuie sur **Créer notre foyer**.
2. Un **code à 6 caractères** s'affiche (par ex. `K7P2QX`). Appuie sur **📤 Partager** pour l'envoyer aux autres membres.
3. Elle coche les **ustensiles** de la cuisine, puis appuie sur **C'est parti !**
4. **Chaque autre personne** (2 au maximum) crée son compte, tape le code dans **On t'a donné un code ?**, puis **Rejoindre le foyer**.
5. Vous êtes maintenant ensemble : tout ce que l'un fait apparaît immédiatement chez les autres.

### Comment ça marche ensuite
- **📝 Propositions** : « ＋ Proposer une recette ». Les autres reçoivent une pastille rouge. Le premier qui ouvre la recette choisit **Valider**, **Demander des changements** (en cochant les ingrédients qu'il ou elle ne veut pas, avec un commentaire) ou **Refuser**. L'auteur peut alors **modifier et reproposer**. Quand une recette est proposée (ou reproposée), ses ingrédients manquants sont **ajoutés automatiquement à la liste de courses**.
- **🍽️ On fait quoi ?** : les recettes validées, avec des badges :
  - ✅ *Faisable maintenant*
  - 🔧 *Ustensile manquant*
  - 🛒 *Ingrédients à acheter* (comparaison avec le garde-manger)
  - ⚠️ *Contient un ingrédient que quelqu'un n'aime pas ou a refusé*

  L'interrupteur **Faisable maintenant** ne garde que ce qu'on peut cuisiner tout de suite. Le bouton **🍳 J'ai cuisiné ça** note la date (« Cuisinée il y a 5 jours »).
- **👥 Chacun sa cuisine** : chaque membre a son propre garde-manger et ses propres ustensiles. Partout, une **pastille ronde par personne** (sa couleur et son initiale) indique qui a quoi : pleine, la personne en a chez elle ; en pointillés, elle n'en a pas. Toucher une pastille change pour cette personne. En haut de « On fait quoi ? » et « Idées », le choix **Faisable chez : moi / Léa / … / tout en commun** décide de la cuisine utilisée pour les badges et les ingrédients à acheter.
- **💡 Idées** : 225 recettes du catalogue (cuisine française, asiatique, italienne…, avec un filtre « Cuisine », un prix estimé par personne, un filtre « budget » et un tri « le moins cher »), classées en trois groupes :
  - ✅ *Faisable maintenant* : il ne manque rien ;
  - 🛒 *Il manque 1 ou 2 ingrédients* : l'appli affiche lesquels ;
  - 📋 *Les autres idées*.

  Les recettes qui demandent un ustensile que vous n'avez pas sont masquées, sauf si tu coches « Afficher aussi… ». Les filtres permettent de choisir la catégorie, le temps maximum ou seulement les recettes végétariennes. Dans une recette, **📨 Proposer** l'envoie dans les Propositions, et **🛒 Ajouter les manquants** les met sur la liste de courses.
- **🥕 Garde-manger** :
  - en haut, la **liste de courses** : touche ✓ quand c'est acheté, l'ingrédient passe dans le garde-manger ;
  - pour ajouter un ingrédient, tape son nom et choisis dans les suggestions, ou parcours les catégories ;
  - les **basiques** (sel, poivre, huile, eau, sucre, farine, vinaigre) sont toujours considérés comme disponibles.
- **🍳 Cuisine** : vos ustensiles.
- **👤 Profil** : tes ingrédients « je n'aime pas », le code du foyer, la déconnexion, et la gestion du foyer :
  - **🔄 Changer de foyer** : revenir à « Mes foyers » sans quitter celui-ci (on peut faire partie de plusieurs foyers) ;
  - **🚪 Quitter ce foyer** : tu n'en fais plus partie (tu pourras revenir avec le code) ;
  - **🗑️ Supprimer ce foyer** : efface ses recettes et son garde-manger pour tout le monde. C'est réservé à la personne qui l'a créé, ou au dernier membre restant, et il faut taper le code pour confirmer.

L'appli marche aussi **hors ligne**. Les changements faits sans réseau sont envoyés automatiquement quand la connexion revient.

---

## 👥 Changer le nombre maximum de personnes

Le maximum est de 3 personnes. Pour le changer, il faut modifier **deux** endroits avec le même chiffre :
1. `js/state.js` : la ligne `export const MAX_MEMBRES = 3;`
2. `firestore.rules` : la ligne `&& resource.data.membres.size() < 3`, puis **republier les règles** dans la console Firebase (comme à l'étape 1).

---

## 🍳 Ajouter une recette ou un ingrédient au catalogue

Le catalogue est un simple fichier texte, et non une base de données. Tu peux le modifier dans VS Code.

- **Un ingrédient** : dans `data/ingredients.json`, copie un bloc existant et change ses valeurs. L'`id` doit être unique, en minuscules, sans accent ni espace (des tirets à la place).
  ```json
  { "id": "chou-pointu", "nom": "Chou pointu", "categorie": "Légumes", "basique": false }
  ```
  Si l'ingrédient peut remplacer un ingrédient plus général utilisé par les recettes, ajoute `"remplace"`. Par exemple, `"remplace": "pates-courtes"` pour des penne : une recette qui demande des « pâtes courtes » sera alors considérée comme faisable.
- **Une recette** : dans `data/recettes.json`, copie une recette existante. Dans `ingredients`, utilise les `id` du fichier d'ingrédients. Dans `ustensiles`, écris exactement les mêmes noms que dans l'onglet Cuisine (par exemple `"Four"`, `"Plat à gratin"`).
- Attention aux virgules : une virgule entre chaque bloc, mais pas après le dernier. En cas d'erreur, l'onglet Idées affiche « Le catalogue n'a pas pu être chargé ».
- Pense ensuite à changer la version dans `version.js` (voir ci-dessous).

---

## 🔄 Mettre à jour l'appli après une modification

1. Modifie les fichiers.
2. Ouvre `version.js` et augmente le numéro de version (`v7` → `v8`…) et la date. Elle s'affiche tout en bas de l'appli : c'est comme ça que tu vérifies, sur un téléphone, que la nouvelle version est bien arrivée.
3. Envoie sur GitHub (Commit + Sync, comme à l'étape 4).
4. Sur les téléphones, ferme complètement l'appli puis rouvre-la (parfois deux fois) pour récupérer la nouvelle version.

---

## 🆘 Problèmes fréquents

| Problème | Solution |
|---|---|
| « Impossible de créer le foyer » ou rien ne s'enregistre | Les règles Firestore ne sont pas publiées (étape 1). |
| « Code introuvable, ou ce foyer est déjà complet » | Vérifie le code. Il ne contient jamais les caractères O, 0, I ou 1, pour éviter les confusions. |
| Page blanche en local | Utilise Live Server avec `localhost`, pas un double-clic sur le fichier. |
| Page 404 sur GitHub Pages | Attends 2 minutes ; vérifie que `index.html` est bien à la racine du dépôt et que Pages utilise la branche `main` / `(root)`. |
| L'appli ne se met pas à jour | Vérifie la version tout en bas de l'appli. Si c'est l'ancienne, ferme complètement l'appli et rouvre-la (parfois deux fois). |
| Pas d'option « Sur l'écran d'accueil » sur iPhone | Il faut ouvrir le site dans **Safari**. |

Pour voir les erreurs détaillées dans le navigateur de l'ordinateur : `F12` → onglet **Console**.
