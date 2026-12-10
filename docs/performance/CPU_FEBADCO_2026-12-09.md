# Étude CPU FEBADCO — 9 décembre 2026

## Périmètre et méthode

Étude demandée sur la machine de développement de 8 Go. Analyse des parcours raccordés : tableau de bord, six listes/fiches acteurs, structure territoriale, navigation et pages en préparation ; inspection des imports, lectures Google, traitements navigateur, événements et workers de build. Aucun polling continu trouvé dans les composants actifs étudiés. Les modules historiques hors navigation ne sont pas considérés comme des parcours FEBADCO validés ; leurs services métier n'ont pas été réécrits dans cette optimisation.

Deux mesures distinctes :

- `scripts/benchmark-febadco-cpu.mjs` : 20 000 acteurs synthétiques, 40 recherches, cinq paires alternant ancien algorithme et nouveau dans le même processus. Comparaison des résultats et CPU du processus, préparation mesurée séparément. Pas de requête Google.
- `scripts/measure-febadco-server.ps1` : quatre routes réelles (`/`, `/athletes`, `/ligues`, `/medecins`) préchauffées, cinq secondes au repos puis deux cycles de quatre requêtes séquentielles. CPU cumulé des seuls processus serveur FEBADCO et worker identifiés, mémoire privée, statut, durée et taille de réponse. Aucun corps HTTP, nom d'acteur, secret ou jeton enregistré.

Le CPU cumulé est du temps processeur, pas le pourcentage CPU de toute la machine. Le temps HTTP inclut Google et le réseau. Aucun résultat de production ou Vercel n'est revendiqué.

## Constats et changements

1. **Authentification Google recréée pour chaque batch.** `sheets-server.ts` construisait un JWT et un client Sheets à chaque lecture, perdant la réutilisation du jeton par la bibliothèque. Le nouveau client est conservé par instance serveur tant que les identifiants sont identiques. Initialisation concurrente mutualisée ; changement de clé/compte recrée le client ; initialisation échouée réessayable. Seuls client et authentification sont conservés, aucune donnée de classeur. Scope Sheets lecture seule, plages projetées, timeout 15 secondes et absence de retry automatique conservés. Le bouton Actualiser continue à lire les sources.
2. **Filtres acteurs coûteux à chaque frappe.** Normalisation de la recherche répétée pour chaque acteur, normalisation complète des noms à chaque frappe, tri refait après chaque filtre et choix de filtres reconstruits lors des ouvertures de fiche. Désormais un index est préparé pour les données courantes ; le tri dépend seulement des données et du choix de tri ; la recherche est normalisée une fois. Les choix sont préparés une fois par jeu de données. Égalités de tri, accents, espaces, identifiants à zéros initiaux, filtres combinés et ordre des résultats restent équivalents.
3. **Rendus sans changement.** Le tableau acteurs et sa page de lignes sont mémorisés pour éviter leur reconstruction pendant la lecture des coordonnées ou l'ouverture des panneaux. Les callbacks sont stables. Une liste sans fiche sélectionnée n'est plus parcourue pour rechercher un identifiant vide. Le tableau générique mémorise ses résultats filtrés ; la pagination ne relance pas leur calcul. Les lignes territoriales sont triées seulement quand les données changent. Les clubs liés utilisent un ensemble d'identifiants au lieu d'une recherche imbriquée.
4. **Trop de workers de build pour la machine.** Le build précédent annonçait onze workers de génération. `experimental.cpus: 2` limite cette concurrence ; le build contrôlé confirme deux workers. Ce réglage expérimental est présent dans la version installée de Next et vise les pics de build, pas un pourcentage garanti de CPU serveur. Les contrôles TypeScript restent actifs.

Pas de cache partagé de données personnelles, de TTL masquant une modification de classeur, de suppression de contrôle métier ou de changement des sources. Les batchs projetés existants restent inchangés : huit pour le tableau de bord, quatre pour une liste acteurs, deux supplémentaires si une ligue doit être résolue, trois pour les coordonnées ciblées ; six pour le territoire complet. La mutualisation des lectures identiques simultanées est préservée. Pas de chargement des coordonnées par ligne, de nouvelle requête automatique ou de mutation ajoutée.

## Résultats

| Mesure | Ancien traitement | Nouveau traitement |
| --- | ---: | ---: |
| CPU médian, 40 recherches sur 20 000 acteurs, paires alternées | 1 171 ms | 16 ms |
| Préparation du nouvel index et tri initial | — | 47 ms CPU |
| Nombre cumulé de résultats des 40 recherches | 225 164 | 225 164 |
| Workers de génération pendant le build | 11 | 2 |

Le gain médian des recherches préchauffées est d'environ **98,6 % sur ce traitement synthétique**. En ajoutant les 47 ms de préparation au traitement des 40 recherches, l'écart reste d'environ 94,6 %. Ce n'est pas une baisse de 98,6 % du CPU global de l'application.

Le premier relevé serveur a cumulé 17 484 ms CPU / 38 166 ms écoulées pour huit réponses 200 ; le relevé final 2 750 ms CPU / 19 988 ms pour huit réponses 200. Mémoire privée finale : 1 297,5 Mo pour les deux processus suivis. CPU au repos sur cinq secondes : 578 ms au premier relevé, 219 ms au dernier. **Ces relevés ne constituent pas une comparaison causale contrôlée** : les processus ont changé après le redémarrage automatique de Next consécutif à la configuration, des fichiers d'interface ont été modifiés pendant la période initiale, et HMR, compilation, réseau et autres utilisateurs peuvent intervenir. Aucune réduction globale en pourcentage n'en est déduite. Le benchmark alterné des filtres est la comparaison contrôlée disponible.

Preuves brutes : `cpu-2026-12-09/filters-before.json`, `filters-after.json`, `server-before.json`, `server-after.json`. Le premier benchmark isolé `filters-before.json` était plus variable ; seule la référence alternée conservée dans `filters-after.json` est utilisée pour le gain chiffré.

## Validation et limites

41 tests ciblés réussis : acteurs/dates, lecteur, dashboard, territoire, navigation et CPU. Les tests CPU couvrent le client partagé, la rotation des identifiants, la concurrence, les erreurs d'initialisation et 192 combinaisons de recherche/filtres/tri comparées à l'algorithme précédent. Tests du lecteur confirmant toujours l'absence de cache de données après une lecture et l'absence de fallback.

TypeScript, lint complet et build Webpack réussis. Douze parcours acteurs (six catégories × ordinateur/mobile), douze contrôles de fiche/formulaire et six parcours territoriaux réussis : recherche, filtres, tri, pagination, fiche, retour/focus, Annuler/Échap, réessai, rejet des coordonnées tardives, mutation verrouillée, absence de liens de rattachement et de débordement. Le scénario de fermeture attend maintenant la restauration effective du focus après la transition du panneau plutôt qu'une assertion immédiate. Zéro mutation et zéro erreur JavaScript sur ces fixtures. Captures et JSON actualisés dans `actors/` et `territory/` ; fiche Athlètes ordinateur inspectée.

Le bandeau supérieur demandé est préservé : nom/statut, date d'affiliation, ligue, licence et ID BWF, sans répétition en dessous et sans la mention « Gratuite et permanente ». La règle métier n'est pas modifiée par la suppression du libellé.

Les optimisations de navigateur sont mesurées sur données synthétiques ; le relevé serveur lit les sources réelles sans enregistrer leurs lignes. Pas de profil de production, de charge multi-utilisateur contrôlée ou de garantie de minimum CPU universel. La mémoire du serveur Next dev et son compilateur reste importante. Aucun serveur d'une autre session arrêté manuellement ; Next a lui-même rechargé sa configuration. Aucun classeur, `.env.local`, dépendance, secret, commit, push ou déploiement modifié.

## Rejouer

`npm run test:cpu`, puis `npm run benchmark:cpu`. Le benchmark compare toujours la référence conservée et l'algorithme applicatif courant. Pour le serveur : identifier en lecture seule ses PID actuels, puis sous PowerShell `./scripts/measure-febadco-server.ps1 -Label controle -ServerIds @(PID_SERVEUR, PID_WORKER)` ; ne pas réutiliser les PID historiques sans vérification. Garder les autres contrôles séquentiels pour éviter de fausser la mesure.

Références techniques consultées : [réduction mémoire des builds Next](https://nextjs.org/docs/app/guides/memory-usage), [configuration de génération statique](https://nextjs.org/docs/app/api-reference/config/next-config-js/staticGeneration), [clients GoogleAuth et réutilisation](https://googleapis.dev/nodejs/google-auth-library/latest/interfaces/GoogleAuthOptions.html). Le comportement exact de `experimental.cpus` a aussi été vérifié dans `node_modules/next/dist/build/index.js` de la version installée.
