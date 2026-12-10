# FEBADCO — consignes locales

Modifier uniquement ce dépôt ; préserver les changements locaux existants. FEVOCO est la référence visuelle en lecture seule pour la structure territoriale.

Avant un changement territorial, lire docs/FEBADCO_TERRITOIRE.md (schéma inspecté, écarts, limites et validation). Le périmètre territorial est Ligue → Entente → Club depuis le 8 décembre 2026. Les documents FEACO_* sont historiques ; ils ne définissent pas les règles badminton actuelles.

Les parcours FEBADCO raccordés utilisent lib/febadco ; aucun fallback vers lib/local-demo.ts. Utiliser exclusivement les classeurs FEBADCO configurés, mapper par en-têtes et conserver les identifiants en chaînes avec leurs zéros initiaux. Configuration : docs/FEBADCO_CONFIGURATION.md et .env.example ; préserver .env.local et ne jamais afficher ses valeurs.

Conserver le verrou global des mutations tant que les services, l'allocation des identifiants et les droits serveur ne sont pas validés. Un succès implique une persistance réelle. Les formulaires territoriaux sont des aperçus explicites en lecture seule. Tout changement de parent doit préserver les identifiants stables ; aucun renommage en cascade implicite.

Les acteurs gardent leur date d'affiliation directe et leur numéro fédéral de licence gratuit à vie. Le territoire n'autorise ni transfert, ni licence saisonnière, ni équipe de club, ni rattachement automatique des acteurs, ni délégation multisports.

Réutiliser lib/compact-date.ts pour les dates : vide conservé, validation calendaire et séparateurs automatiques. Préserver clavier, tactile, mobile et fermeture/annulation des panneaux.

Exécuter les tests ciblés, TypeScript, lint, build et vérifications d'interaction séquentiellement ; consigner résultats et limites dans docs/FEBADCO_TERRITOIRE.md. Machine 8 Go : limiter les processus et conserver au plus un serveur utile sans arrêter ceux des autres sessions.

Aucun secret, donnée personnelle FEVOCO, changement manuel de classeur, suppression de structure, commit, push, merge ou déploiement sans demande explicite.
