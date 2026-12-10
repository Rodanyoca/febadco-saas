# Connexion utilisateurs FEBADCO — 9 décembre 2026

## Réinitialisation et diagnostic de connexion

L'accès initial a été activé puis oublié par son propriétaire. Sur sa demande explicite, le compte a été réinitialisé en conservant son identifiant, ses droits et son rôle. Le nouveau mot de passe temporaire est uniquement dans tmp/FEBADCO-acces-reinitialise.txt, avec obligation de le changer et expiration 24 heures après la réinitialisation. Ne plus utiliser l'ancien fichier de premier accès. La nouvelle version de session invalide les anciens cookies. L'opération a été confirmée par relecture du registre et ajout au journal.

Contrôles de cette intervention : 16 tests auth et lint ciblé réussis. Aucun build complet relancé ; TypeScript global interrompu pour limiter la charge, résultat non revendiqué.

Une session invalide est désormais traitée au début des pages protégées, avant leurs lecteurs, en plus du layout et des API : le test de régression constate une redirection /login sans erreur SESSION non gérée. Un POST 503 isolé n'a pas été reproduit ; deux essais ont répondu 200, puis l'ancien mot de passe temporaire a légitimement répondu 401 après activation. Les futurs 503 comportent un identifiant de corrélation ; le journal `[febadco-auth]` contient uniquement l'étape et une catégorie autorisée, sans erreur Google complète ou donnée sensible. Voir la section Incident de FEBADCO_TERRITOIRE.md pour les contrôles et limites.

## Références étudiées

Lecture seule des implémentations FEBACO et FEVOCO : `lib/auth*`, `lib/auth/`, `lib/users/`, routes `/api/auth`, pages de connexion et proxy. Aucune donnée utilisateur de ces fédérations lue ou copiée. Les deux systèmes utilisent un registre Sheets, des empreintes scrypt, une session signée de huit heures, des droits par bloc, un accès temporaire à activer et une vérification serveur des comptes.

FEBACO contient aussi des extensions territoriales et historiques qui ne sont pas reprises. Le classeur FEBADCO configuré a été inspecté avec le compte de service : titre FEBADCO et quatre onglets présents, avec les schémas suivants : USERS (13 colonnes), USER_AUTORISATIONS (6), AUTH_TENTATIVES (6), JOURNAL_OPERATIONS (9). Il ne contenait aucun compte. Le schéma réel, sans colonnes de délégation territoriale ou mot de passe en clair, définit cette adaptation.

## Configuration

Les valeurs déjà renseignées dans `.env.local` sont conservées, sans affichage ni remplacement :

- Secret : `AUTH_SECRET`, ou compatibilité `AUTH_SESSION_SECRET` / `SESSION_SECRET`. Au moins 32 caractères. Le secret déjà généré fonctionne.
- Classeur : `FEBADCO_USERS_SPREADSHEET_ID`, ou compatibilité `FEBADCO_UTILISATEURS_SPREADSHEET_ID`. Deux valeurs différentes renseignées sont refusées, sans repli sur une autre fédération.
- Compte de service : `GOOGLE_CLIENT_EMAIL` et `GOOGLE_PRIVATE_KEY` existants. Il doit pouvoir éditer le classeur utilisateurs ; l'accès a été démontré par la création et la relecture du compte demandé, puis une connexion réelle persistée.

`APP_URL` n'est pas nécessaire et n'est pas utilisée. L'origine est obtenue depuis la requête, suivant le modèle des références. Aucun OAuth Google utilisateur ni dossier Drive requis pour la connexion. Une sous-clé HMAC de journalisation est dérivée du secret avec un contexte FEBADCO spécifique ; pas de nouvelle variable de télémétrie à renseigner. `.env.example` est restauré avec des valeurs vides uniquement ; ne pas le recopier sur `.env.local`.

## Parcours livré

- `/login` : interface harmonisée sur le modèle validé FEBACO/COC (panneau gauche clair `#f4f7fb` avec grand logo FEBADCO centré, panneau droit bleu nuit `#071c32`, mobile défilant avec logo `240px`, validation française par champ avec focus, afficher/masquer, états « Connexion en cours… » / « Redirection en cours… », erreurs distinctes dont 429 avec heure locale calculée depuis `Retry-After`, protection synchrone contre la double soumission, liens légaux et signature DS Concept). Détails, rapport d’écart et captures dans `docs/FEBADCO_CONNEXION_HARMONISATION.md`.
- `/confidentialite` et `/conditions-utilisation` : pages publiques minimales sans session (textes définitifs FEBADCO à publier ultérieurement).
- `/activation` : changement obligatoire du mot de passe temporaire avant toute consultation métier. Accès temporaire de 24 heures ; le propriétaire choisit son mot de passe personnel.
- `/mon-compte` : identité du compte connecté et changement du mot de passe avec vérification du mot de passe actuel et confirmation.
- En-tête : harmonisé sur le modèle FEBACO (sans nom d’utilisateur affiché, bouton `Déconnexion` avec icône et texte). La déconnexion supprime le cookie local. Le changement de mot de passe incrémente `session_version` et révoque les anciennes sessions.
- `/acces-refuse` et `/service-indisponible` : refus explicites sans bascule vers des données fictives. `/service-indisponible` conserve la navigation confirmée (via le cookie signé d’affichage uniquement `febadco_navigation`, sans relire Google Sheets et sans préchargement), le bandeau `Header` et la destination de reprise `?retour=...` ; détails et preuves dans `docs/FEBADCO_SERVICE_INDISPONIBLE.md`.

Le premier super-administrateur demandé a été créé par `scripts/bootstrap-febadco-admin.mjs` et relu dans USERS ; journal d'amorçage confirmé. Ce script refuse de réamorcer un classeur qui contient déjà un compte. Identifiant utilisateur UUID stable, sans incidence sur les identifiants métier. Le mot de passe temporaire est conservé uniquement dans `tmp/FEBADCO-premier-acces.txt`, exclu de Git et jamais imprimé. Le fichier doit rester privé, puis être supprimé après l'activation. Ne pas le joindre à un ticket ou à une capture.

## Contrôles côté serveur

Le code est situé dans `lib/febadco/auth` : schéma/mapping, client Sheets, service, sessions, autorisations et adaptateur HTTP.

Cookie `febadco_session`, HttpOnly, SameSite=Lax, Secure en production, expiration huit heures. Le jeton HMAC SHA-256 contient seulement audience FEBADCO, identifiant, version et dates ; aucune permission n'est acceptée depuis le navigateur. Une signature d'une autre fédération est refusée même si un secret avait été réutilisé. Le compte actif, sa version, l'expiration de l'accès temporaire et ses autorisations sont relus côté serveur. Pas de cache persistant des comptes ; les lectures identiques simultanées sont mutualisées et les vérifications d'un rendu serveur utilisent le cache de requête React.

Le proxy vérifie le cookie et l'origine des mutations. Le layout contrôle l'accès aux pages et les lecteurs FEBADCO ainsi que les routes API raccordées recontrôlent les autorisations près de la source. Les anciens endpoints hors parcours FEBADCO autorisés sont refusés ; le client ne peut pas fournir de périmètre ou de rôle pour contourner ces contrôles. Le tableau de bord ne lit et ne sérialise que les blocs autorisés.

Profils ADMIN et VIEWER ; super-administrateur explicite. Les droits proviennent de USER_AUTORISATIONS, avec statut actif et dates inclusives en heure calendaire de Kinshasa : AUT-SPT pour acteurs/territoire/compétitions, AUT-ADM pour activités/documents, AUT-COM conservé comme référentiel d'autorisation. Sans affectation explicite, pas d'accès au bloc ; VIEWER ne reçoit pas de droit d'écriture. Aucun rattachement automatique à une ligue ou entente d'utilisateur ajouté.

Mots de passe scrypt au format des références : N=65536, r=8, p=1, clé 64 octets, sel aléatoire 16 octets. Vérification asynchrone et comparaison à temps constant ; au plus deux calculs scrypt simultanés par processus pour limiter les pics. Pas de migration automatique de mots de passe en clair. Les vérifications d'un utilisateur absent utilisent une empreinte synthétique afin de conserver un refus générique.

Dix échecs sur trente minutes bloquent la connexion temporairement ; les tentatives sont persistées et relues, avec identifiant/adresse pseudonymisés. Un verrou borné par processus évite les vérifications simultanées du même compte. Le changement de mot de passe possède aussi son compteur d'échecs. Les corps JSON sont limités à 8 Ko et les mutations exigent une origine identique. Aucun mot de passe, secret, jeton ou erreur Google brute n'est renvoyé dans les erreurs.

Les écritures utilisateurs utilisent uniquement le classeur configuré, des en-têtes vérifiés et `valueInputOption=RAW`. L'ajout est relu sur la plage exacte renvoyée par Google ; les cellules modifiées sont relues avant de confirmer un succès. L'identifiant utilisateur reste inchangé, y compris en présence de lignes vides. Les journaux sont ajoutés sans relire leur historique complet pour chaque append.

## Écritures métier et limites

Les écritures de connexion, d'amorçage et de changement de mot de passe sont opérationnelles. Ce travail ne constitue pas le raccordement des formulaires acteurs ou territoriaux : leur verrou métier reste actif conformément aux consignes locales tant que leurs services, allocations et droits d'écriture ne sont pas validés. Les pages en préparation gardent cet état. Aucun transfert, licence saisonnière, équipe de club ou délégation multisports ajouté.

Sheets ne fournit pas de transaction ou de compare-and-swap entre les appels utilisés ici. Les vérifications avant écriture et les verrous de processus ne garantissent pas l'exclusion mutuelle entre plusieurs instances serveur ou des modifications manuelles concurrentes du classeur. L'amorçage est une opération locale unique. Une erreur réseau après une écriture partielle reste un échec de confirmation ; aucun succès fictif n'est retourné. Le changement de mot de passe et son journal ne sont pas une transaction globale. Le journal des tentatives n'a pas de suppression automatique : sa rétention devra être définie avant une exploitation volumineuse. Aucun déploiement ou essai de charge distribué effectué.

## Validation

55 tests ciblés réussis, exécutés avec concurrence 1 : authentification, mots de passe, signatures/audience/expiration, révocation, profil bloqué, droits, doublons, panne source, échec de persistance, amorçage, CSRF, corps JSON, acteurs, lecteurs, dates, territoire, navigation, CPU et tableau de bord limité aux blocs autorisés. Mapping testé avec en-têtes réordonnés, identifiants à zéros et booléens natifs Google.

TypeScript, lint et build Webpack avec deux workers réussis. Vérification navigateur réelle sur localhost:3006 : redirection anonyme, API 401, origine étrangère 403, connexion du compte temporaire avec persistance, cookie HttpOnly/SameSite, session publique sans empreinte, activation imposée, refus des données avant activation, déconnexion et jeton altéré refusé. Aucun mot de passe personnel choisi à la place du propriétaire. Captures de l'écran de connexion vide à 1440×900 et 390×844 inspectées ; aucune donnée de compte ou secret dans ces captures.

Deux parcours complets sur comptes synthétiques, ordinateur/mobile, utilisent les vrais composants et services avec un stockage mémoire isolé : validation, panne/réessai, mauvais identifiants, double soumission, activation persistée, changement de mot de passe, révocation et déconnexion. Douze contrôles de fiches acteurs et six parcours territoriaux sur fixtures passent également. Aucun débordement ni erreur JavaScript détecté. Preuves dans `docs/performance/auth`, `actors` et `territory`.

La consultation métier réelle après activation reste à effectuer par le propriétaire avec son mot de passe personnel. Les anciens scripts HTTP historiques supposant un accès anonyme ou une configuration absente ne sont pas la validation de cette version. Les tests synthétiques ne modifient pas les classeurs. Le contrôle réel a seulement effectué la connexion et ses journaux attendus ; il n'a pas activé le vrai compte ni modifié son mot de passe personnel.

## Commandes

- `npm run check:auth` : métadonnées/en-têtes seulement ; `-- --accounts` ajoute des compteurs bornés, sans identités ni empreintes.
- `npm run test:auth` : tests synthétiques sans réseau.
- `npm run verify:auth:fixtures` : interactions sur stockage synthétique isolé.
- `npm run verify:auth` : contrôle réel réservé à l'accès temporaire initial ; lit le fichier privé sans l'imprimer et écrit les journaux de connexion. Ne pas rejouer après activation comme un test anonyme.

Références techniques : [authentification et contrôles près des données dans Next.js](https://nextjs.org/docs/app/guides/authentication), [scrypt et comparaison dans Node.js](https://nodejs.org/api/crypto.html).
