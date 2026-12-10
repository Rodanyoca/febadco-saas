# FEBADCO — Système de gestion

Le profil badminton comprend désormais la structure territoriale Ligue → Entente → Club. Voir le [raccordement territorial et sa validation](docs/FEBADCO_TERRITOIRE.md), la [configuration](docs/FEBADCO_CONFIGURATION.md), les [schémas](docs/FEBADCO_SCHEMAS.md) et le [raccordement Acteurs](docs/FEBADCO_ACTEURS.md).

Les six listes Acteurs et le tableau de bord disposent de lecteurs FEBADCO. Les trois pages territoriales utilisent un lecteur dédié, sans acteurs ni autres blocs ; leur connexion locale attend FEBADCO_STRUCTURE_TERRITORIALE_SPREADSHEET_ID. Aucune démonstration ne remplace une panne Google.

Les écritures restent verrouillées. Les formulaires territoriaux sont consultables dans des panneaux latéraux en lecture seule ; aucune création, modification ou suppression n'est annoncée comme persistée. Aucun modèle d'authentification utilisateur n'est ajouté par cette copie.

Pour configurer, saisir soi-même les valeurs nécessaires dans .env.local à partir des noms et commentaires de .env.example. Le compte de service doit pouvoir lire les seuls classeurs FEBADCO concernés. Ne pas copier de configuration FEVOCO.

Démarrage local : npm run dev (port 3006). Les commandes de validation figurent dans package.json. Les documents FEACO_* décrivent un ancien portage et ne sont plus les règles métier courantes. Les licences restent gratuites, permanentes et sans renouvellement saisonnier ; aucun transfert ni équipe de club n'est ajouté avec le territoire.
