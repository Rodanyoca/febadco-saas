# Comportement des interfaces en cas de service indisponible — FEBADCO (10 décembre 2026)

## 1. Sources de référence étudiées (lecture seule)

- **COC (`data/multisport/coc-managment`)** :
  - `docs/implementation/service-indisponible-navigation-2026-10-30.md` — spécification de référence : conservation du `Sidebar` et du `Header` sur `/service-indisponible`, paramètre `?retour=...` validé, cookie signé d’affichage uniquement (`coc_navigation`), repli minimal sur Tableau de bord seul sans menu confirmé, désactivation du préchargement (`disablePrefetch`), zéro lecture de la source en panne.
  - `app/service-indisponible/page.tsx`, `components/dashboard/service-unavailable.tsx`, `lib/navigation/snapshot.ts`, `proxy.ts`.
  - `docs/interfaces/harmonisation-fiches-acteurs-2026-11-30.md` — distinction panne / accès refusé / liste vide, bouton « Réessayer », aucun zéro ou donnée fictive sur panne.
- **FEVOCO (`data/monosport/fevoco-managment`)** :
  - `app/service-indisponible/page.tsx`, `components/dashboard/service-unavailable.tsx`, `app/error.tsx` — carte centrée avec icône `AlertTriangle` (`text-brand-gold`), titre « Service momentanément indisponible », message rassurant (« Votre session n’a pas été supprimée… »), bouton `Réessayer` avec `RefreshCw`, réutilisation du composant par `app/error.tsx`.
- **CNAC (`data/multisport/cnac-managment`)** :
  - `components/dashboard/service-unavailable.tsx` — même principe : `Header`, carte d’alerte, session préservée, bouton `Réessayer`.
- **FEBACO (`data/monosport/febaco-managment`)** :
  - `docs/reprise-febaco-2026-11-24/dashboard-harmonisation-2026-11-25.md` — distinction source indisponible vs source vide, aucun zéro fictif, messages sans fuite de détail technique.
- **FEBADCO (cible unique modifiée)** :
  - `AGENTS.md`, `docs/FEBADCO_AUTHENTIFICATION.md`, `docs/FEBADCO_TERRITOIRE.md`, `app/service-indisponible/page.tsx`, `app/error.tsx`, `proxy.ts`, `lib/febadco/auth/{server,http}.ts`, `components/dashboard/{header,sidebar,dashboard-layout}.tsx`, `components/auth/account-controls.tsx`, `components/territory/territory-page.tsx`, `components/actors/febadco-actors-page.tsx`, `app/page.tsx`.

---

## 2. Rapport d’écart avant implémentation

| Axe | Catégorie | État constaté sur FEBADCO | Comportement attendu (références SNDS / COC / FEVOCO) | Correction prévue | Fichiers concernés | Vérification prévue |
|---|---|---|---|---|---|---|
| **1. Page `/service-indisponible` : coquille et navigation** | Interface / Navigation | Page brute isolée (`<main>` seul) sans `Sidebar`, sans `Header`, sans menu mobile et sans carte visuelle harmonisée ; renvoie uniquement vers `/login` | Réutiliser `Sidebar` (desktop + panneau mobile `Sheet`) et `Header` (`title="Service indisponible"`), carte centrée `Card` avec `AlertTriangle` (`text-brand-gold`), message indiquant que la session n’a pas été supprimée, bouton `Réessayer` (`RefreshCw`) | Créer `components/dashboard/service-unavailable.tsx` et brancher `app/service-indisponible/page.tsx` dessus | `components/dashboard/service-unavailable.tsx`, `app/service-indisponible/page.tsx`, `components/dashboard/header.tsx`, `components/auth/account-controls.tsx` | Contrôle Playwright 1440 et 390 px (Sidebar, Header, menu mobile, carte, bouton Réessayer) |
| **2. Conservation de la destination `?retour=...`** | Règle métier / Sécurité | `proxy.ts` et `guardPage` redirigent vers `/service-indisponible` sans conserver la page demandée ; le seul bouton pointe vers `/login` | Conserver chemin + paramètres dans `?retour=...` lors d’un 503 ; valider strictement la destination interne (refus URL externe, `//`, `\`, retours ligne, chemins hors périmètre ou `/login`/`/api`) ; repli sûr vers `/` | Ajouter `unavailableReturnPath` et `unavailableRedirectUrl` dans `lib/febadco/navigation-snapshot.ts` ; propager `retour` dans `proxy.ts` et `lib/febadco/auth/server.ts` | `lib/febadco/navigation-snapshot.ts`, `proxy.ts`, `lib/febadco/auth/server.ts` | Tests unitaires sur destinations valides, externes, `//`, `\`, `\r\n`, hors périmètre |
| **3. Menu d’affichage signé pendant une panne 503** | Sécurité / Performance | Aucun instantané de menu : soit la barre disparaît (état actuel), soit `Sidebar` avec `user === null` afficherait toutes les entrées (`!user` dans `permitted`) | Cookie signé `febadco_navigation` (`HttpOnly`, `SameSite=Lax`, `Secure` en prod, préfixe HMAC distinct, lié au hash SHA-256 de `febadco_session`, expirant avec la session, zéro donnée personnelle). Sur `/service-indisponible`, lecture purement locale **sans appeler Google Sheets** ; si absent/altéré/expiré, repli strict sur **Tableau de bord (`/`) uniquement** (aucune rubrique privilégiée inventée). Jamais utilisé pour autoriser une route/API/mutation | Créer `createNavigationSnapshot` / `readNavigationSnapshot`, poser/effacer le cookie dans `lib/febadco/auth/http.ts` lors de `login`/`activate`/`change-password`/`logout` (0 lecture Google supplémentaire), ajouter `navigationDisplay`, `fallbackHome` et `disablePrefetch` à `Sidebar` | `lib/febadco/navigation-snapshot.ts`, `lib/febadco/auth/http.ts`, `components/dashboard/sidebar.tsx`, `app/service-indisponible/page.tsx` | Tests unitaires intégrité, liaison session, expiration, refus VIEWER/activation, repli accueil seul ; test Playwright zéro requête Google |
| **4. Désactivation du préchargement pendant la panne** | Performance / Charge | Aucune option `disablePrefetch` dans `Sidebar` | Sur `/service-indisponible` et `app/error.tsx`, passer `prefetch={false}` sur tous les liens de navigation et sur `Réessayer` pour éviter d’amplifier la panne sur Google Sheets | Ajouter `disablePrefetch` dans `components/dashboard/sidebar.tsx` | `components/dashboard/sidebar.tsx`, `components/dashboard/service-unavailable.tsx` | Inspection DOM / props et test unitaire |
| **5. Frontière d’erreur applicative (`app/error.tsx`)** | Interface | Bandeau texte brut différent de `/service-indisponible`, sans icône ni carte harmonisée, utilisant `DashboardLayout` avec préchargement actif | Réutiliser le même composant `ServiceUnavailable` (`retry={reset}`, `disablePrefetch`, message clair sans jargon technique, aucune donnée fictive) | Harmoniser `app/error.tsx` sur `ServiceUnavailable` | `app/error.tsx` | Contrôle Playwright et TypeScript/lint |
| **6. Indisponibilité de source sur les pages métier (Territoire & Acteurs)** | Interface / Sécurité / HTML | `components/territory/territory-page.tsx` imbrique un second `<main>` dans `DashboardLayout` et **affiche le nom d’une variable `.env.local` (`FEBADCO_STRUCTURE_TERRITORIALE_SPREADSHEET_ID`) et « compte de service »** à l’utilisateur ; `febadco-actors-page.tsx` mentionne l’accès aux classeurs/en-têtes techniques | Aucune fuite de variable `.env.local` ou diagnostic technique dans l’interface utilisateur ; un seul repère `<main>` ; message clair d’indisponibilité + action Actualiser + aucun contenu fictif ; préserver la compatibilité avec `scripts/verify-febadco-territory-routes.mjs` | Retirer le `<main>` imbriqué et les détails `.env.local` dans `territory-page.tsx` (en conservant l’expression « Lecture du territoire indisponible. » attendue par le test) et épurer le message d’indisponibilité dans `febadco-actors-page.tsx` | `components/territory/territory-page.tsx`, `components/actors/febadco-actors-page.tsx` | Tests unitaires + `lint` + vérification HTML/alertes |
| **7. Cas déjà conformes conservés** | Compatibilité | `/api/*` retourne JSON 503 (jamais de redirection HTML) ; `401`, `403`, `/activation` et `login` conservent leurs politiques ; le tableau de bord (`app/page.tsx`) dégrade bloc par bloc sans zéro fictif | Préserver intégralement ces contrats | Aucune régression sur API JSON, `401`/`403`/`/activation`, login et dégradation partielle du dashboard | `proxy.ts`, `app/page.tsx`, `lib/febadco/auth/*` | Suite `npm run test:auth` + `npm run verify:auth:fixtures` |

---

## 3. Journal d’implémentation et vérifications

### Fichiers créés et modifiés

- `lib/febadco/navigation-snapshot.ts` *(nouveau)* :
  - Cookie d’affichage uniquement `febadco_navigation` signé en HMAC SHA-256 avec préfixe distinct `febadco-navigation-display-v1:`, lié à l’empreinte SHA-256 du jeton `febadco_session`, expirant avec la session, sans nom, e-mail, identifiant utilisateur ni donnée métier.
  - `createNavigationSnapshot` / `readNavigationSnapshot` : refuse toute altération, autre session, mauvais secret, taille excessive ou expiration ; refuse `superAdmin` si `VIEWER` ou `mustChangePassword`. **Ne sert jamais à autoriser une page, une API ou une mutation.**
  - `unavailableReturnPath` et `unavailableRedirectUrl` : valide strictement le paramètre `?retour=...` contre les routes internes FEBADCO (`routeBlocks`), refuse URL externes, `//`, `\`, caractères de contrôle, `/login`, `/service-indisponible`, `/api/*` et routes inconnues avec repli sûr vers `/`.
- `lib/febadco/auth/http.ts` : pose le cookie `febadco_navigation` (`HttpOnly`, `SameSite=Lax`, `Secure` en production) lors de `login`, `activate` et `change-password` sans aucune lecture Google supplémentaire, et l’efface lors de `logout`.
- `proxy.ts` et `lib/febadco/auth/server.ts` : propage `x-febadco-search` et redirige les pannes 503 de pages vers `/service-indisponible?retour=...` en conservant le chemin et la requête initiale. Les API continuent de retourner JSON 503 ; `401`, `403` et `/activation` conservent leurs politiques.
- `components/dashboard/sidebar.tsx` : ajout de `navigationDisplay`, `fallbackHome` (sans menu confirmé, affiche **Tableau de bord uniquement**, aucune rubrique privilégiée inventée) et `disablePrefetch` (`prefetch={false}` sur tous les liens pendant la panne).
- `components/dashboard/header.tsx` et `components/auth/account-controls.tsx` : prise en charge de `showLogout` / `forceShow` pour afficher le bouton `Déconnexion` sur `/service-indisponible` uniquement lorsqu’une session signée valide est présente.
- `components/dashboard/service-unavailable.tsx` *(nouveau)* : composant harmonisé réunissant la coquille COC (`Sidebar` desktop + panneau mobile `Sheet` sans préchargement, `Header`) et la carte centrale FEVOCO (`AlertTriangle` `text-brand-gold`, titre « Service momentanément indisponible », message rassurant indiquant que la session n’a pas été supprimée, bouton `Réessayer` avec `RefreshCw`, lien secondaire `Revenir à la connexion` uniquement hors session).
- `app/service-indisponible/page.tsx` : page serveur dynamique vérifiant localement `febadco_session` et `febadco_navigation` **sans aucune lecture Google Sheets**, et montant `<ServiceUnavailable />` avec la destination `returnTo` validée.
- `app/error.tsx` : frontière d’erreur globale harmonisée réutilisant `<ServiceUnavailable retry={reset} ... />`.
- `components/territory/territory-page.tsx` et `components/actors/febadco-actors-page.tsx` : suppression du `<main>` imbriqué dans `territory-page.tsx` et retrait de la variable `.env.local` (`FEBADCO_STRUCTURE_TERRITORIALE_SPREADSHEET_ID`) et du jargon technique (compte de service / en-têtes) des alertes utilisateur, tout en conservant le libellé attendu par `scripts/verify-febadco-territory-routes.mjs` et l’absence de donnée fictive.
- `lib/febadco/navigation-snapshot.test.ts` et `scripts/verify-febadco-service-unavailable.mjs` *(nouveaux)* : tests unitaires et recette Playwright dédiée.

### Vérifications réellement exécutées

| Contrôle | Résultat |
|---|---|
| `node --experimental-strip-types --test --test-concurrency=1 lib/febadco/navigation-snapshot.test.ts lib/febadco/auth/auth.test.ts lib/navigation.test.ts` | **26/26 tests réussis** (4 instantané/retour + 16 authentification + 6 navigation) |
| `node node_modules/typescript/bin/tsc --noEmit --incremental false` | **Réussi** (0 erreur) |
| ESLint ciblé (14 fichiers modifiés/créés) | **Réussi** (0 erreur, 0 avertissement) |
| `node scripts/verify-febadco-service-unavailable.mjs` (Playwright headless) | **Validé sur 1440×900 et 390×844** : Sidebar + menu mobile (`Escape`), Header avec `Déconnexion` sans nom d’utilisateur, conservation de `?retour=/athletes?statut=ACTIF`, repli anonyme strict sur Tableau de bord seul + `Revenir à la connexion`, callback `retry` de `app/error.tsx`, **0 appel API**, **0 débordement horizontal**, **0 erreur JS** |
| `git diff --check` sur les fichiers modifiés | **Réussi** |

### Preuves visuelles (captures synthétiques sans données réelles)

- [Service indisponible Desktop 1440×900](performance/auth/service-unavailable-1440.png)
- [Service indisponible Mobile 390×844](performance/auth/service-unavailable-390.png)
- [Résultats JSON](performance/auth/service-unavailable-checks.json)

### Ajustement post-retour utilisateur — continuité de la navigation sur session existante

- **Cause constatée** : une session déjà ouverte avant la pose du cookie `febadco_navigation` (ou un accès direct à `/service-indisponible` avant re-connexion) n’avait pas encore ce cookie, provoquant un repli excessif vers `Tableau de bord` seul.
- **Correction appliquée** :
  - `lib/febadco/auth/http.ts` : `GET /api/auth/session` et `GET /api/auth/me` posent automatiquement le cookie signé `febadco_navigation` lorsqu’il manque.
  - `app/layout.tsx` et `components/auth/session-context.tsx` : sur toute page authentifiée, `SessionProvider` conserve le dernier menu d’affichage confirmé (`sessionStorage`, purgé au `logout` et sur `/login`) et synchronise une seule fois le cookie signé via `/api/auth/session` s’il était absent.
  - `components/dashboard/service-unavailable.tsx` : tant qu’une session signée valide est présente (`hasSession`), la navigation ne disparaît jamais (menu confirmé prioritaire, jamais réduit au seul `Tableau de bord`) ; le repli minimal `Tableau de bord` seul reste strictement réservé aux accès sans session valide (`!hasSession`).
  - Recette Playwright complétée avec le scénario `session-no-cookie` (`1440×900` et `390×844`) : réussi, 0 appel API, 0 erreur JS.

### Limites restantes

- Aucun build Webpack complet supplémentaire n’a été relancé dans ce lot afin de limiter la charge mémoire sur la machine 8 Go (TypeScript complet `--noEmit --incremental false`, ESLint, tests unitaires et recette navigateur Playwright avec CSS applicatif sont tous passés).
- Aucune simulation de panne réelle sur les classeurs Google Sheets de production, aucune écriture réelle, aucun commit, push ou déploiement effectué.
