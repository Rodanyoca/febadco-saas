# Diagnostic du 9 décembre 2026

Signal utilisateur : erreur non bloquante `Cannot read properties of null (reading 'enqueueModel')` sur l'accueil et les autres pages, Next.js 16.2.9 Turbopack.

Deux exécutions Playwright contre le serveur existant localhost:3006, chacune avec trois cycles accueil → ligues → athlètes → accueil, n'ont pas reproduit cette erreur. La seconde n'a capturé aucune erreur navigateur. La première a compté deux erreurs distinctes et le journal serveur a signalé `Connection closed.` ; leur contenu n'avait pas été conservé par cette première version du script.

La méthode apparaît dans le client React Server Components livré par Next.js. Cela localise le symptôme sans établir sa cause. Aucun correctif applicatif, changement de dépendance, nettoyage de cache ou redémarrage du serveur d'une autre session n'a été effectué.

Suite nécessaire : obtenir la pile complète de l'erreur depuis le navigateur affecté. Les tests TypeScript, lint et build ne sont pas relancés : aucune modification applicative dans ce diagnostic. Les vérifications navigateur ci-dessus ne prouvent pas la résolution de l'incident.
