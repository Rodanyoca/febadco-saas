# CPU globale FEBADCO — audit, écarts et correction du 10 décembre 2026

## Conclusion

L'audit couvre cette fois le processus serveur et ses workers, le CPU total de Windows, la mémoire disponible, une navigation réelle confirmée par l'utilisateur et un contrôle TypeScript complet à froid. Il complète l'[audit du parcours Athlètes](CPU_FEBADCO_2026-12-10.md), sans présenter son gain local comme un gain global.

Le problème reproductible le plus important trouvé est le chargement du catalogue complet Google APIs dans trois services de fichiers. Il alourdissait aussi le graphe TypeScript du projet. Ces services utilisent maintenant uniquement Drive, avec les mêmes constructeurs v3 et OAuth2. Le contrôle TypeScript à froid qui échouait sous une limite de 1 536 Mo passe désormais sous la même limite.

Les mesures serveur et les mesures navigateur ne sont pas interchangeables : les processus Node ne contiennent pas le CPU du navigateur. La charge Windows englobe aussi d'autres applications. Cet audit ne prétend donc pas attribuer toute la charge de la machine à FEBADCO.

## Méthode globale et protection des données

`scripts/audit-global-cpu.py` utilise les API natives Windows sans dépendance supplémentaire : inventaire des PID/parents, temps CPU processus/système et compteurs mémoire. Le serveur est identifié par le port 3006 ; sa chaîne de parents Node et ses descendants sont suivis. Les PID réutilisés sont distingués par leur date de création. Les processus qui commencent/finissent entre deux échantillons peuvent être manqués.

La machine expose **12 processeurs logiques et 7 835,6 Mio de RAM**. Le CPU serveur est exprimé en pourcentage de toute cette capacité : `CPU_processus / (durée × 12)`. Un processus saturant un seul cœur représente environ 8,33 % de cette capacité. La moyenne Windows provient des compteurs système, et non de l'addition de processus accessibles seulement.

Aucun nom d'athlète, contenu de page, cookie, token, identifiant de classeur, valeur d'environnement, titre de fenêtre ou ligne de commande privée n'est capturé. Aucun compte ni classeur n'a été modifié. Aucun processus d'une autre session n'a été arrêté. Les suites de tests fonctionnels, les contrôles TypeScript et les probes de chargement du SDK ont été exécutés hors des fenêtres de navigation confirmées. Un contrôle textuel du budget d'imports a été exécuté pendant la première fenêtre ; il n'a chargé aucun SDK ni lancé de requête et son coût éventuel fait partie du CPU Windows, hors arbre serveur.

## Mesures observées sur le système

| Fenêtre | Durée | CPU serveur cumulé | CPU serveur / capacité totale | CPU Windows moyen | RAM libre minimale | Pic mémoire privée arbre serveur |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Observation initiale, participation non confirmée | 120,009 s | 3 218,75 ms | 0,224 % | 20,125 % | 497,3 Mio | 2 193,4 Mio |
| Navigation connectée confirmée avant correction | 120,011 s | 10 046,875 ms | 0,698 % | 14,712 % | 632,7 Mio | 2 291,2 Mio |
| Second parcours connecté confirmé, après correction | 120,007 s | 16 203,125 ms | 1,125 % | 46,099 % | 351,4 Mio | 2 253,9 Mio |

La première fenêtre n'est pas un repos contrôlé : l'utilisateur peut avoir interagi et d'autres programmes étaient actifs. La fenêtre suivante correspond à la navigation demandée entre accueil, athlètes, ligues et autres acteurs. Aucun build, contrôle TypeScript ou suite fonctionnelle n'a été lancé par cet agent pendant cette fenêtre et aucun fichier applicatif n'a été modifié par cet agent ; le petit contrôle textuel décrit ci-dessus reste la seule vérification exécutée.

Les moyennes ne masquent pas les données : les valeurs par seconde, pics et nombres de processus sont conservés dans les JSON. Le CPU serveur reste une partie seulement du coût de l'application : navigateur, réseau et compilations distinctes doivent être considérés séparément. La très faible RAM disponible dans certaines fenêtres est un risque de ralentissement ; ces mesures ne suffisent pas à prouver un défaut de disque, une fuite mémoire ou la responsabilité d'une application particulière.

Le second parcours a été annoncé et confirmé séparément par l'utilisateur. La moyenne serveur a augmenté, et la charge Windows aussi. Les clics, caches, services Google et autres sessions n'étant pas identiques, **aucune réduction causale du CPU global ou du CPU de navigation n'est annoncée**. Ces observations ne constituent pas une preuve de régression fonctionnelle ni de gain. Le gain contrôlé ci-dessous concerne le chargement des dépendances et le résultat du contrôle à froid.

Preuves : [observation initiale](cpu-global-2026-12-10/baseline-navigation.json), [navigation avant](cpu-global-2026-12-10/navigation-confirmee-before.json), [navigation après](cpu-global-2026-12-10/navigation-confirmee-after.json).

### Navigateurs et front-end

Une fenêtre supplémentaire de 45,004 secondes chevauche la seconde navigation. Sans lire aucun onglet, elle relève tous les processus accessibles Chrome/Edge/Firefox/Brave/WebView2 : **3,666 % de capacité CPU moyenne**, contre **1,938 % pour l'arbre serveur** et **51,849 % pour Windows** sur cette même fenêtre. Dix processus navigateurs/WebView2 ont été observés au maximum. RAM disponible minimale : 377,1 Mio.

Le chiffre navigateurs englobe les autres onglets et applications WebView2. Pour les navigateurs reconnus, c'est une borne supérieure du coût front-end FEBADCO, pas une attribution à son seul onglet. Les deux groupes serveur + navigateurs représentent 5,604 % de capacité pendant cette fenêtre ; le reste de la charge observée n'est pas attribué à ces groupes. Les applications embarquant d'autres moteurs, processus protégés ou travaux très courts ne sont pas exhaustivement attribués. Aucun arrêt d'application ou changement de protection Windows n'a été effectué.

Deux échantillonneurs natifs se chevauchaient pendant cette fenêtre ; leur CPU n'est pas ajouté à celui du serveur, mais fait partie de la charge Windows. Ils ne lancent ni requêtes HTTP, ni tests, ni compilation. Leurs relevés ne remplacent pas un profil JavaScript/CDP de l'onglet, qui reste indisponible. Une tentative distincte d'observation des processus les plus occupés n'a pas produit de rapport après des pertes de connexion à l'outil ; aucun classement de processus n'est inventé.

Preuve : [fenêtre serveur/navigateurs/système](cpu-global-2026-12-10/navigation-browser-overlap.json).

## Écart corrigé : dépendances Google

| Élément | Avant | Après |
| --- | --- | --- |
| Services concernés | `google-document-file`, `google-actor-avatar`, `google-club-logo` importaient la racine `googleapis` | Import direct `googleapis/build/src/apis/drive/index.js` |
| Catalogue complet dans ces services | 3 imports | 0, budget vérifié |
| Client/API | Drive v3, OAuth2, mêmes variables et paramètres | Même contrat conservé |
| Droits et mutations | Verrous du proxy et des services existants | Inchangés ; aucun service territorial ou de création activé |

Le test `node scripts/audit-google-imports.mjs --source-budget` a d'abord échoué (`3 !== 0`) puis passe après correction. Il complète une mesure de chargement réel de la version installée du SDK : trois paires alternées, chaque import dans un processus Node neuf, sans identifiants ni appel réseau.

| Chargement du SDK, médianes | Catalogue complet | Drive seul |
| --- | ---: | ---: |
| CPU du processus | 1 453 ms | 109 ms |
| Modules chargés | 1 077 | 132 |
| RSS du processus | 153 096 192 octets | 54 992 896 octets |
| Heap utilisé | 78 266 816 octets | 9 626 632 octets |

Le coût CPU de **cet import à froid** baisse d'environ 92,5 %. Ce n'est pas une réduction de 92,5 % du CPU de la navigation ni du système. Les exports ciblés correspondent aux mêmes classes du SDK ; le test de contrat confirme les constructeurs OAuth2/Drive v3, le transport de l'objet d'authentification et les méthodes get/create/update/delete, sans les appeler sur un vrai service.

Preuve : [mesure des imports](cpu-global-2026-12-10/google-imports.json).

## Contrôle global TypeScript à froid

Même commande avant/après : Node, heap limité à 1 536 Mo, `tsc --noEmit --incremental false --extendedDiagnostics`. Les caches incrémentaux ne servent pas à masquer le coût complet. Un seul compilateur est lancé et le contrôleur n'arrête que son propre enfant en cas de dépassement du délai borné. Les compteurs CPU finaux sont lus sur le handle de ce processus.

| Mesure | Avant | Après |
| --- | ---: | ---: |
| Résultat | Échec : heap out of memory, code 134 | Succès, code 0 |
| CPU dépensé par le compilateur | 93 390,625 ms avant échec | 32 781,25 ms pour contrôle complet |
| Fenêtre d'observation | 42,898 s | 23,541 s |
| Pic mémoire privée du compilateur échantillonné | 1 761,7 Mio | 694,3 Mio |
| Heap/mémoire TypeScript déclarée en fin de contrôle | Indisponible : arrêt avant diagnostics | 580 271 K |
| Fichiers contrôlés | Indisponible : arrêt avant diagnostics | 1 783 |

Le résultat important est **échec → succès sous le même budget mémoire**, avec tous les contrôles actifs. Le travail « avant » s'étant interrompu, un pourcentage de réduction pour deux contrôles complets identiques serait trompeur ; aucun n'est présenté. La charge Windows concurrente n'est pas contrôlée, donc le temps écoulé ne constitue pas à lui seul une comparaison causale. La limite de heap est celle du test, pas une nouvelle limite imposée au serveur existant.

Preuves : [TypeScript avant](cpu-global-2026-12-10/typecheck-before.json), [TypeScript après](cpu-global-2026-12-10/typecheck-after.json). La catégorie d'échec est conservée sans publier le journal brut et ses traces mémoire.

## Validation et limites

Deux tests de contrat Drive et 53 tests ciblés passent : authentification, édition, lectures, chargeur de page, territoire et navigation. TypeScript complet à froid et lint global réussis après correction.

Le **build complet est réussi**, code de sortie 0, avec `NODE_OPTIONS=--max-old-space-size=1536`, `RAYON_NUM_THREADS=2` et deux workers Next. Phases annoncées : compilation 52 s, TypeScript 39,8 s, génération des 25 pages 4,3 s, puis optimisation et traces terminées. Il ne s'agit pas d'un profil CPU/RAM complet de tout le build ; aucune comparaison chiffrée de deux builds complets n'est déduite des tentatives précédentes interrompues. La référence `next-env.d.ts` des types de développement a été restaurée. Preuve : [résultat du build](cpu-global-2026-12-10/build-result.json).

Le scénario de liste, fiche et formulaire passe sur ordinateur (1440 px) et mobile (390 px) : ouverture sans GET des données déjà préchargées, sauvegarde confirmée sur magasin synthétique, mise à jour locale de la fiche, identifiant stable, pseudo en liste et nom complet en détail, aucun débordement et aucune erreur JavaScript. Le script a été adapté au préchargement des coordonnées déjà présent dans les changements locaux ; il ne réintroduit pas de requête supplémentaire. Preuve : [interactions après build](cpu-global-2026-12-10/interactions.json). Lint des scripts ajoutés/adaptés et `git diff --check` réussis.

L'accès automatisé au navigateur utilisateur étant indisponible, aucun profil précis du thread JavaScript de son onglet connecté n'est inventé. La participation utilisateur fournit le parcours réel, mais le nombre exact de clics, les temps Google et les pages déjà chaudes ne sont pas contrôlés. Aucun gain global de navigation en pourcentage ne doit être déduit de deux fenêtres manuelles.

## Réductions conservées et limites d'action

- La correction des imports élimine une cause mesurée de charge du processus à froid et de saturation du compilateur, pour tous les services concernés, sans modifier leurs droits.
- La fusion des lectures par rendu, la compaction des formulaires, les filtres indexés et l'absence de préchargement automatique de la navigation restent en place ; leurs preuves propres sont dans l'audit précédent.
- Les deux workers Next existants sont conservés. Aucun nouveau serveur n'a été créé pour l'étude. Le heap de 1 536 Mo ne concerne que les commandes contrôlées de cet audit.
- Le mode développement conserve ses coûts de compilation et de surveillance. Pour un usage de saisie/consultation, le mode `next start --port 3006` après build évite ces tâches de développement. Le serveur actuel appartenant à une autre session n'est pas remplacé automatiquement ; aucun gain de mode production n'est chiffré sans mesure dédiée.
- Le processus serveur actuel n'a pas été redémarré : il peut conserver des modules déjà chargés en mémoire. La réduction du chargement à froid et le graphe de dépendances allégé bénéficient pleinement aux nouveaux processus, comme ceux du contrôle TypeScript et du build exécutés ici. Une baisse immédiate garantie du heap du serveur existant n'est pas annoncée.
- La RAM totale de 8 Go et les autres applications actives restent une limite réelle. L'audit ne peut pas garantir un CPU minimal sur toute la machine en modifiant uniquement le dépôt FEBADCO, et n'arrête aucun autre logiciel.

## Rejouer sans saturer la machine

1. Garder un seul serveur utile et ne pas arrêter les serveurs d'autres sessions.
2. `npm run audit:cpu:global` pendant une fenêtre de navigation ou d'observation identifiée ; ajouter `--include-browsers` à l'appel Python pour obtenir la borne navigateurs.
3. `python scripts/audit-global-cpu.py --seconds 180 --label typecheck-controle --typecheck` pour le contrôle à froid et ses compteurs.
4. `npm run audit:cpu:imports`, puis `node scripts/audit-google-imports.mjs --source-budget`.
5. `npm run test:drive-imports`, les tests ciblés, lint et build, séparément des mesures de navigation.

Les fichiers JSON portent le libellé fourni ; utiliser un libellé nouveau pour préserver une référence historique. Ne pas mélanger benchmark, build, navigation et mesure de repos dans une même conclusion chiffrée.
