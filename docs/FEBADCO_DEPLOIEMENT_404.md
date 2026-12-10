# Diagnostic du 404 Vercel — 6 novembre 2026

## Correction appliquée après autorisation explicite

L'utilisateur a autorisé le changement de preset et le redéploiement du seul projet febadco-saas-xcnz. Le paramètre framework de prj_6Y131rPvljZE4u11AutBAoih5cRW est passé de null à nextjs via la CLI Vercel authentifiée, après refus 403 du connecteur. Aucun autre paramètre ni projet modifié, aucun secret local transféré.

Déploiement de production relancé depuis dpl_HBKufcN6YaofT4Wy8Q47LouEt1Mj : nouveau dpl_8PiAcLTtk3eR8WKvi5QCaxSREF5r, URL febadco-saas-xcnz-6drpzzwwf-yoca-souleymane-s-projects.vercel.app, état Ready, alias public febadco-saas-xcnz.vercel.app. Les fonctions Next.js sont désormais présentes (index, routes et sorties RSC). Aucun nouveau commit ou push nécessaire ; vercel.json reste un correctif local préparé pour pérenniser ce preset lors d'une publication ultérieure.

Contrôle public avant : / et /athletes HTTP 404, x-vercel-error NOT_FOUND ; /Image%201.png HTTP 200. Contrôle après : / et /athletes HTTP 200, text/html, aucun x-vercel-error, titre « Système de gestion de la FEBADCO ». Les messages d'indisponibilité Google sont visibles comme attendu : le projet ne possède toujours aucune variable d'environnement. Les ajouter manuellement dans Vercel Production puis redéployer sera nécessaire pour les données ; ceci est distinct du 404 résolu. Aucun login, aucun test d'écriture métier ni donnée personnelle dans les preuves.

Projet signalé explicitement par l'utilisateur : febadco-saas-xcnz (prj_6Y131rPvljZE4u11AutBAoih5cRW), équipe team_f8eup9TubcHKCbP7dlKhD4sz. Source GitHub Rodanyoca/febadco-saas, branche main, commit 896414fba0c46e29523e8a2e7ff1821f50e67d0d. Production inspectée : dpl_HBKufcN6YaofT4Wy8Q47LouEt1Mj, état Ready, https://febadco-saas-xcnz.vercel.app.

Le projet utilise le preset Other (framework null), racine du dépôt et commandes/répertoire de sortie automatiques. Pour Other, le répertoire public est choisi quand il existe. L'inspection du déploiement ne liste aucune fonction Next.js. Le code contient pourtant app/page.tsx et des routes dynamiques, avec un build Next local réussi. Le second projet nommé febadco-saas est également mal configuré ; il n'est pas la cible de cette correction et n'a pas été modifié.

Correctif local préparé : vercel.json force framework=nextjs et buildCommand=npm run build, sans sortie statique public ni réécriture générale qui masquerait les erreurs. Référence officielle : https://vercel.com/docs/project-configuration/vercel-json#framework. Ce fichier ne contient ni secret, ni identifiant de projet, ni liaison au second projet.

Autre constat distinct : vercel env list --project febadco-saas-xcnz ne retourne aucune variable. Après restauration du routage Next, les données réelles resteront indisponibles tant que les variables Google et les cinq identifiants FEBADCO ne seront pas renseignés manuellement pour Production. Aucun secret local transféré. Voir FEBADCO_CONFIGURATION.md ; les variables OAuth/Drive sont facultatives pour les lectures actuellement raccordées.

À publier uniquement après instruction explicite : commit/push du correctif, puis vérifier le nouveau déploiement et son domaine. Attention : deux projets sont reliés au même dépôt, un push peut déclencher un build dans chacun. Si l'on veut limiter la correction au seul projet xcnz, modifier son Framework Preset en Next.js et redéployer son déploiement connu sans pousser le fichier commun. Ne pas modifier ni supprimer l'autre projet sans demande.

Contrôles après publication : domaine / et /athletes en HTTP 200, fonctions/routes Next dans l'inspection, titre FEBADCO, distinction des erreurs de source Google et des 404 de plateforme ; aucun login, écriture ou fichier métier de test. Ne pas annoncer la résolution tant que les codes HTTP ne sont pas vérifiés. Retour arrière ciblé : retirer vercel.json ou restaurer les paramètres du projet ; cela réintroduirait la mauvaise configuration, donc ne constitue pas une solution de service.
