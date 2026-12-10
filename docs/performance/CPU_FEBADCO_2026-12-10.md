# Audit CPU FEBADCO — 10 décembre 2026

## Résultat et périmètre

Le nouvel audit révèle une régression introduite par le préchargement des formulaires : la liste et les formulaires lisaient les mêmes colonnes séparément et répétaient leurs références dans les propriétés transmises. Correction implémentée dans le parcours des pages acteurs, avec une représentation compacte pour l'édition des athlètes. La navigation désactive désormais le préchargement automatique par défaut.

Le travail porte sur les parcours FEBADCO raccordés, sans réécriture des services historiques hors navigation. Authentification, contrôles de droits, relecture après mutation, règles territoriales et formulaires disponibles sans requête à l'ouverture sont conservés. Aucun classeur réel n'a été modifié pour cet audit.

## Rapport d'écart

| Point contrôlé | Écart observé avant correction | Implémentation / état final |
| --- | --- | --- |
| Sources de la page Athlètes éditable | 12 batchs, 19 plages relues dans le même rendu | 6 batchs, aucune plage relue ; fusion des plages concurrentes par classeur |
| Données de référence des formulaires | Champs et listes de référence répétés pour chaque athlète | Champs et options partagés une seule fois ; valeurs rangées selon les champs communs et reconstituées uniquement à l'ouverture |
| Client Google de préchargement | Passage par le client d'écriture pour lire les formulaires, puis par le client de lecture pour la liste | Préchargement et liste utilisent exclusivement le lecteur autorisé de la page et son client readonly réutilisable |
| Durée de réutilisation des données | Pas de mutualisation entre ces deux parcours dans un rendu | Portée locale au rendu uniquement ; nouveau rendu = nouvelle lecture source, aucun TTL ni cache global de données personnelles |
| Navigation | Préchargement Next automatique laissé actif par défaut | `disablePrefetch = true` pour les liens de la barre latérale ; navigation au clic conservée |
| Filtres et tris | Index optimisé lors de l'audit précédent | Conservé ; tests d'équivalence des recherches/filtres/tris passent |
| Authentification | Principal déjà mutualisé par React dans le rendu ; contrôles frais lors des requêtes | Aucun cache de droits ajouté et aucune réduction des vérifications de session |
| Écriture | Révision, origine, droits WRITE et confirmation de persistance | Inchangés ; le lecteur de page n'est jamais utilisé par le service de mutation |
| Build et processus | Machine 8 Go, forte variabilité et ralentissements récents | Vérifications séquentielles, deux workers et plafond 2 Go pour le build ; aucun serveur supplémentaire lancé |

## Mesure reproductible

Commande initiale : `node --experimental-strip-types scripts/audit-febadco-cpu-v2.mjs --baseline --budget`. Échec attendu et observé : `19 !== 0`, au contrôle d'absence de relecture des mêmes plages. Le scénario appelle les vrais chargeurs de liste et de formulaires, avec le magasin synthétique utilisé par les tests d'édition.

Commande finale : `npm run audit:cpu:pages`. Cinq paires alternées ancien/nouveau dans un même processus, après préchauffage ; 2 000 athlètes et 32 ligues synthétiques. Le scénario mesure le traitement des projections, mappings, révisions, puis JSON.stringify et JSON.parse. La préparation des fixtures est exclue. Les modèles acteurs et l'expansion des formulaires compactés doivent être strictement équivalents à la référence avant de valider le résultat.

| Mesure | Référence précédente | Implémentation finale | Écart |
| --- | ---: | ---: | ---: |
| Batchs de lecture par page | 12 | 6 | −50 % |
| Plages lues plusieurs fois | 19 | 0 | supprimées |
| Cellules retournées par les lectures instrumentées | 44 186 | 26 093 | −40,9 % |
| Taille JSON du modèle complet | 5 073 818 octets | 1 041 681 octets | −79,5 % |
| CPU médian du scénario, cinq paires alternées | 125 ms | 47 ms | −62,4 % |

Preuves : [référence initiale](cpu-2026-12-10/page-before.json), [paires finales et compteurs](cpu-2026-12-10/page-after.json).

Les premières mesures séparées ont varié fortement avec la charge machine : elles ne servent pas à calculer le gain CPU. Le résultat retenu vient uniquement des paires alternées du fichier final. La résolution du compteur CPU Windows est grossière à cette échelle et le ramasse-miettes peut déplacer du coût entre échantillons. Les compteurs de plages/cellules et l'équivalence sont les preuves déterministes ; le gain CPU reste un résultat de ce scénario, pas une garantie universelle.

Une observation native distincte du seul processus écoutant sur le port 3006 a relevé 0 ms CPU supplémentaires sur 3,14 secondes, 1 802 Mo de mémoire privée et 159,2 Mo de working set. Aucun trafic de test n'a été envoyé pendant cette fenêtre. Ce n'est ni un profil continu, ni une mesure des processus enfants, ni une comparaison avant/après ; HMR et d'autres sessions peuvent intervenir. La forte empreinte mémoire de développement reste un point de surveillance. Preuve : [observation serveur](cpu-2026-12-10/server-observation.json).

La taille JSON est un indicateur de répétition du modèle, **pas une mesure du trafic RSC Next**, qui possède son propre encodage et peut partager certaines références. Ni la latence Google, ni le CPU de l'authentification, ni le compilateur Next, ni le navigateur complet ne sont inclus dans ce pourcentage. Aucun gain de 62 % du CPU global, ni résultat de production, n'est revendiqué.

## Navigation et limites restantes

`prefetch={false}` empêche le préchargement au viewport et au survol dans l'App Router selon la [documentation Next.js Link](https://nextjs.org/docs/app/api-reference/components/link). Le gain réel dépend des routes/bornes de chargement et n'a pas été chiffré ici. Compromis : une première navigation peut attendre davantage après le clic. Le comportement métier et les liens disponibles ne changent pas.

Le préchargement de tous les formulaires reste linéaire en nombre d'athlètes, afin de respecter la demande d'ouverture immédiate sans requête. La compaction réduit son coût, sans le supprimer. Une pagination serveur demanderait de redéfinir ce comportement et la recherche globale. Les coordonnées des fiches restent chargées à la demande ; aucun polling continu ajouté. Les pages tableau de bord et territoire restent soumises à leurs projections existantes. Le CPU du compilateur de développement et les autres applications de la machine ne sont pas attribués au traitement métier sans mesure distincte.

## Validation

53 tests ciblés réussis au premier passage : chargeur de page, édition, acteurs, authentification, lecteur, CPU, navigation. Après la compaction supplémentaire des valeurs, les 16 tests de page et d'édition ont été relancés avec succès. Ils couvrent l'isolation entre rendus et classeurs, la fusion de lectures concurrentes, les erreurs et reprises, l'absence de préchargement des coordonnées pour un lecteur, l'équivalence des formulaires et des identifiants, et les contrôles d'enregistrement existants.

TypeScript autonome et lint global réussis. Un fichier de vérification ajouté ensuite a également passé son lint ciblé. Le build webpack à deux workers/plafond 2 Go a compilé le code avec succès en 51 secondes, puis sa phase TypeScript est restée sans résultat final pendant une forte dégradation des délais et une perte temporaire de connexion à l'outil. Le build a été interrompu par Ctrl+C dans sa propre session pour limiter la charge. Aucun build complet réussi n'est donc revendiqué pour cet audit ; aucun autre serveur n'a été arrêté, et la référence des types de développement a été restaurée.

Deux parcours de la liste réelle montée sur source synthétique passent à 1440 et 390 px : données compactées reconstruites, zéro GET à l'ouverture de l'éditeur, sauvegarde relue, identifiant stable, pseudo de ligue en liste et nom complet en détail, absence de débordement et d'erreur JavaScript. Le test inspecte aussi les propriétés `prefetch=false` transmises par Sidebar via un adaptateur de Link ; il ne simule pas le moteur de préchargement Next de production. Preuve : [interactions](cpu-2026-12-10/interactions.json).

Le scénario complet d'édition a également été relancé avec la représentation compacte : ordinateur/mobile, dates, double soumission, conflit et brouillon préservé, échec de persistance, droits, fermeture/Escape et restauration du focus passent. Pas de donnée réelle utilisée dans ces scénarios. `git diff --check` réussi.

## Rejouer

Exécuter séquentiellement `npm run test:cpu:pages`, `npm run test:cpu`, `npm run audit:cpu:pages`, puis les contrôles TypeScript/lint/build et `npm run verify:cpu:pages`. Le mode `--baseline` conserve l'ancien enchaînement ; `--budget` détecte toute relecture identique dans un rendu. Aucun identifiant de classeur, secret, cookie ni donnée personnelle n'est écrit dans les rapports.
