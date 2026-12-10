# Harmonisation de la page de connexion FEBADCO — 9 décembre 2026

## Contexte et périmètre

- **Dépôt cible (seul modifié)** : `data/monosport/febadco-managment` (branche `main`, base `896414fba0c46e29523e8a2e7ff1821f50e67d0d`, travaux locaux préexistants préservés).
- **Références validées en lecture seule** :
  - `data/monosport/febaco-managment` : `app/login/login-client.tsx`, `app/login/login.module.css`, `lib/auth/login-contract.ts`, `docs/reprise-febaco-2026-11-24/connexion-harmonisation.md`, `docs/reprise-febaco-2026-11-24/connexion-messages-2026-11-27.md`, capture `connexion-preuves/febaco-desktop.png`.
  - `data/multisport/coc-managment` : `app/login/page.tsx`, `app/login/login.module.css`, `lib/auth/login-form.ts`, `app/confidentialite/page.tsx`, `app/conditions-utilisation/page.tsx`, `docs/interfaces/connexion-harmonisation-2026-11-29.md`, captures `connexion-preuves-2026-11-29/febaco-layout-*.png`.
- **Documentation locale consultée** : `AGENTS.md`, `docs/FEBADCO_AUTHENTIFICATION.md`.
- **Règle absolue** : aucune donnée réelle, aucun compte ou secret lu/modifié ; aucune copie de logo, média ou clause juridique d’une autre fédération ; aucun commit, push ou déploiement.

---

## Rapport d’écart avant implémentation

| Axe | Catégorie | État constaté sur FEBADCO | Référence validée (FEBACO & COC) | Correction prévue | Fichiers concernés | Vérification prévue |
|---|---|---|---|---|---|---|
| **1. Composition et panneau gauche (Hero)** | Interface | Grille `1.15fr / 1fr`, fond sombre dégradé (`#123f60` → `#071827`), alignement gauche, logo 176–224 px dans un cercle blanc, ligne tricolore en bas | Grille `1.22fr / minmax(430px, 0.78fr)`, fond clair `#f4f7fb`, grand logo centré sans déformation (`min(100%, 660px, 58vh)`), sigle + présentation institutionnelle compacte centrée, ligne nationale 6 px en haut du hero et 4 px en bas du panneau de connexion | Reproduire fidèlement la composition claire/sombre FEBACO/COC avec le logo FEBADCO existant (`/Image%201.png`, carte RDC bleue + volant blanc) et l’identité badminton | `app/login/page.tsx`, `app/login/login.css`, `components/auth/login-form.tsx` | Inspection visuelle desktop (`1440×900`, `1024×600`) et contrôle CSS (`rgb(244, 247, 251)`) |
| **2. Panneau droit et hiérarchie visuelle** | Interface | Largeur `max-w-sm` (384 px), sur-titre jaune en majuscules, paragraphe introductif redondant avant le formulaire, champs hauteur standard, bouton `min-h-11` | Largeur `max-width: 460px`, fond `#071c32` + halo radial bleu `#0b8fda`, sur-titre `#62c8ff` casse normale (`Fédération de Badminton du Congo`), titre `Espace institutionnel` (`2.25rem` / `1.875rem` mobile), champs `48px` (`border-radius: 6px`, bordure `#627d94`), bouton jaune `#f0bd16` (`hover #ffd43b`) `48px` | Harmoniser exactement dimensions, couleurs, contrastes, focus clavier et espacements (`gap: 20px`) sans toucher `app/globals.css` | `app/login/login.css`, `components/auth/login-form.tsx` | Contrôle navigateur des dimensions, focus clavier et contrastes |
| **3. Mobile et petits écrans** | Interface / Responsive | Logo 96 px aligné à gauche, pas de défilement dédié au format harmonisé | Sous `1024px` : panneau gauche masqué, document défilant (`min-height: 100dvh`), grand logo mobile centré `240px` (`aspect-ratio: 1`, cercle `#f4f7fb`) au-dessus de l’en-tête, zéro débordement horizontal dès `320px` et en paysage | Reprendre exactement le responsive validé FEBACO/COC | `app/login/login.css`, `components/auth/login-form.tsx` | Captures et contrôle `scrollWidth <= innerWidth` en `390×844`, `320×568` et `844×390` |
| **4. Pied institutionnel, liens légaux et signature** | Interface / Routes publiques | Simple phrase « Accès réservé aux utilisateurs autorisés de la FEBADCO. » ; aucun lien légal, ni mention plateforme SNDS, ni signature `Design by DS Concept` ; routes `/confidentialite` et `/conditions-utilisation` absentes | Séparateur, liens `Politique de confidentialité` et `Conditions d’utilisation` (`prefetch={false}`), mention `Plateforme du standard national de données sportives congolais`, badge `Design by DS Concept` (respectant `prefers-reduced-motion`) ; pages publiques HTTP 200 sans session | Ajouter les deux pages publiques minimales FEBADCO (modèle COC : texte honnête « sera publié prochainement »), les ouvrir en lecture publique dans `proxy.ts` et `app/layout.tsx`, et harmoniser le pied du panneau | `app/confidentialite/page.tsx`, `app/conditions-utilisation/page.tsx`, `proxy.ts`, `app/layout.tsx`, `components/auth/login-form.tsx`, `app/login/login.css` | Vérification accès public sans session (HTTP 200) et liens depuis `/login` |
| **5. Validation de formulaire et accessibilité** | Règle métier / A11y | Validation HTML5 native uniquement (`required`), pas de messages français par champ, focus non repositionné sur le premier champ invalide, absence de `method="post"`, absence de région live hors `aria-busy` | `method="post"` + `noValidate`, validation pure partagée (`Saisissez votre adresse e-mail.`, `Saisissez une adresse e-mail valide.`, `Saisissez votre mot de passe.`, `Le mot de passe est trop long.`), `aria-invalid`, `aria-describedby` par champ, focus sur le premier champ invalide, `aria-controls` + `aria-pressed`, région live `role="status"` dédiée hors `aria-busy` | Créer `lib/febadco/auth/login-contract.ts` (pur, sans dépendance Node) et raccorder le formulaire client | `lib/febadco/auth/login-contract.ts`, `components/auth/login-form.tsx` | Tests unitaires du contrat + tests navigateur clavier, focus, `aria-invalid`, aucune requête sur saisie invalide |
| **6. États d’envoi et classification des erreurs** | Contrat API / UX | Un seul état « Connexion... » ; affiche directement `data.error` du serveur ; confond erreur réseau et 503 ; ignore l’en-tête `Retry-After` en 429 ; `maxLength={256}` tronque silencieusement la saisie ; le retrait du message d’erreur provoque un saut vertical à la reprise | Deux phases distinctes (« Connexion en cours… » puis « Redirection en cours… ») avec verrou synchrone ; classification sûre des codes HTTP (`401` identifiants, `429` limitation + heure locale de reprise calculée depuis `Retry-After`, `400` validation, `403/500/503` service indisponible, exception `fetch` → réseau distinct) ; aucun message brut serveur exposé ; slot de message stable (`visibility: hidden` pendant une nouvelle tentative) ; rejet propre des mots de passe > 256 caractères sans troncature silencieuse | Aligner la classification client sur le contrat FEBACO/COC, affiner le calcul de `Retry-After` en 429 dans `service.ts` / `http.ts` à partir des tentatives existantes (sans changer les seuils ni les règles de sécurité), conserver `window.location.replace` et la liste fermée de destinations FEBADCO (`["/", "/activation", "/acces-refuse"]`) | `lib/febadco/auth/login-contract.ts`, `lib/febadco/auth/service.ts`, `lib/febadco/auth/http.ts`, `components/auth/login-form.tsx` | Tests unitaires `test:auth` + scénarios simulés 400/401/403/429/503/réseau/faux succès/double soumission |
| **7. Authentification, autorisations et charge** | Sécurité / Perf | `lib/febadco/auth/*` déjà validé : cookie `febadco_session`, scrypt, verrou par compte, 10 échecs / 30 min, audit, aucune lecture Google à l’affichage de `/login` | Préserver intégralement le backend FEBADCO, ses seuils, sa journalisation, son cookie, ses destinations et l’absence totale d’appel métier ou Google au chargement de `/login` | Aucun changement sur sessions, scrypt, droits, stockage Sheets ou proxy métier ; seul ajout des deux routes légales publiques dans `proxy.ts` et `app/layout.tsx` | `proxy.ts`, `app/layout.tsx` | Suite `npm run test:auth` + contrôle requêtes navigateur (zéro appel API au chargement) |

### Point technique de compatibilité du harnais existant

Le script existant `scripts/verify-febadco-auth-fixtures.mjs` bundle `components/auth/login-form.tsx` en mémoire avec `esbuild` et injecte les feuilles CSS issues de `.next/static`. Pour garantir une compatibilité parfaite entre Next.js et ce harnais sans toucher `app/globals.css`, les styles dédiés de la page de connexion seront placés dans `app/login/login.css` avec des classes préfixées `.febadco-login-*` et importés depuis `app/login/page.tsx`. Next.js les compile dans `.next/static` sans hachage de classes, et `components/auth/login-form.tsx` reste exempt d’import CSS pour `esbuild`.

---

## Journal d’implémentation et vérifications

### Fichiers créés et modifiés

- `lib/febadco/auth/login-contract.ts` *(nouveau)* : contrat public pur partagé client/serveur (validation e-mail/mot de passe en français sans troncature silencieuse, normalisation e-mail, classification sûre des codes HTTP 400/401/403/429/500/503 et réseau, calcul de l’heure locale de reprise depuis `Retry-After` sans inventer de délai, liste fermée des redirections autorisées `["/", "/activation", "/acces-refuse"]`).
- `app/login/login.css` *(nouveau)* : styles scopés `.febadco-login-*` reprenant fidèlement la composition validée FEBACO/COC (grille `1.22fr / minmax(430px, 0.78fr)`, fond clair `#f4f7fb` à gauche avec ligne tricolore 6 px en haut, grand logo centré + sigle `FEBADCO` + présentation badminton, panneau bleu nuit `#071c32` à droite avec ligne tricolore 4 px en bas, champs et bouton `48px`, mobile défilant avec logo circulaire `240px` sous `1024px`, badge `Design by DS Concept` respectant `prefers-reduced-motion`). Aucune modification de `app/globals.css`.
- `app/login/page.tsx` et `components/auth/login-form.tsx` : intégration du logo FEBADCO existant (`/Image%201.png`), `method="post"`, `noValidate`, validation française avec focus sur le premier champ invalide, `aria-invalid`, `aria-describedby`, `aria-controls`, `aria-pressed`, deux phases distinctes (`Connexion en cours…` puis `Redirection en cours…`), verrou synchrone contre la double soumission, région live `role="status"` hors `aria-busy`, slot de message stable pendant une nouvelle tentative, liens légaux (`prefetch={false}`), mention SNDS et signature DS Concept.
- `lib/febadco/auth/service.ts` et `lib/febadco/auth/http.ts` : calcul réel de `retryAfterSeconds` depuis la fenêtre de blocage de 30 minutes (omis en cas de verrou mémoire sans horodatage persistant), alignement des messages publics et retour structuré `400` (`fields`) avant toute lecture Google Sheets. Les règles de sécurité existantes (scrypt, cookie `febadco_session`, seuils 10 échecs / 30 min, audit, verrouillage des mutations métier) restent inchangées.
- `app/confidentialite/page.tsx` et `app/conditions-utilisation/page.tsx` *(nouveaux)* : pages publiques minimales FEBADCO (modèle COC annonçant la publication prochaine des textes officiels, sans recopier de clause d’une autre fédération).
- `proxy.ts` et `app/layout.tsx` : ouverture en lecture publique des routes `/confidentialite` et `/conditions-utilisation` sans session.
- `lib/febadco/auth/auth.test.ts` et `scripts/verify-febadco-auth-fixtures.mjs` : couverture unitaire du contrat de connexion et du calcul `Retry-After`, plus recette navigateur Playwright sur 5 formats.

### Vérifications réellement exécutées

| Contrôle | Résultat |
|---|---|
| `npm.cmd run test:auth` | **14/14 tests réussis** (dont le contrat public de connexion, validation, erreurs, `Retry-After` calculé à 600 s, et destinations fermées) |
| `node node_modules/typescript/bin/tsc --noEmit --incremental false` | **Réussi** (0 erreur) |
| ESLint ciblé (11 fichiers modifiés/créés) | **Réussi** (0 erreur, 0 avertissement) |
| `npm.cmd run verify:auth:fixtures` (Playwright headless, stockage mémoire synthétique) | **5 formats validés** (`1440×900`, `1024×600`, `390×844`, `320×568`, `844×390`) : fond clair `rgb(244, 247, 251)`, logo mobile `240px`, zéro débordement horizontal, zéro erreur JS, validation française + focus, toggle mot de passe, erreurs 503/429+heure/réseau/faux succès/401, anti-double soumission, activation, changement mot de passe, révocation et déconnexion |
| `node node_modules/next/dist/bin/next build --webpack` | **Réussi** (compilation Webpack, vérification TypeScript, 26/26 routes générées dont `/login`, `/confidentialite`, `/conditions-utilisation` et `Proxy`) |
| `git diff --check` sur les fichiers du lot | **Réussi** |

### Preuves visuelles (captures au repos sans données réelles)

- [Desktop 1440×900](performance/auth/login-harmonized-1440.png)
- [Desktop compact 1024×600](performance/auth/login-harmonized-1024.png)
- [Mobile 390×844](performance/auth/login-harmonized-390.png)
- [Petit mobile 320×568](performance/auth/login-harmonized-320.png)
- [Résultats JSON](performance/auth/fixture-checks.json)

### Limites restantes

- **Textes juridiques** : les pages `/confidentialite` et `/conditions-utilisation` sont en place et accessibles publiquement, mais leurs textes juridiques définitifs restent à rédiger et valider par la FEBADCO.
- **Recette sur compte réel** : aucune écriture Google Sheets/Drive et aucune connexion sur le compte super-administrateur réel n’ont été effectuées durant cette harmonisation (couvert par les tests synthétiques et la recette initiale consignée dans `docs/FEBADCO_AUTHENTIFICATION.md`).
- **État Git** : aucun commit, push, merge ou déploiement effectué ; travaux locaux préexistants préservés.
