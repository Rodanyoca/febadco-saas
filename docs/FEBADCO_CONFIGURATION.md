# Configuration FEBADCO

## Connexion utilisateurs — 9 décembre 2026

Connexion raccordée au classeur utilisateurs FEBADCO déjà renseigné. Variables canoniques : AUTH_SECRET et FEBADCO_USERS_SPREADSHEET_ID. Compatibilité conservée avec SESSION_SECRET / AUTH_SESSION_SECRET et FEBADCO_UTILISATEURS_SPREADSHEET_ID, pour utiliser les valeurs existantes sans les réécrire. Secret minimum 32 caractères, un seul identifiant de classeur non ambigu. APP_URL non nécessaire et non utilisée. Compte de service existant, rôle Éditeur sur le classeur utilisateurs ; aucune permission OAuth utilisateur ou Drive supplémentaire requise pour se connecter. Le scope d'écriture est limité dans le code aux opérations du registre utilisateurs ; les lecteurs métier conservent leur scope lecture seule.

Le compte initial demandé a été créé et sa persistance confirmée. Son accès temporaire privé est dans tmp/FEBADCO-premier-acces.txt, exclu de Git ; activation sous /login, changement obligatoire et expiration 24 heures après création. Aucun secret affiché ou .env.local réécrit. Guide, comparaison des références, protection des sources, tests et limites : [FEBADCO_AUTHENTIFICATION.md](FEBADCO_AUTHENTIFICATION.md). Le verrou des formulaires métier ne se confond pas avec l'activation de la connexion.

## Ligue administrative des acteurs — 9 décembre 2026

Les acteurs peuvent porter une référence facultative `id_ligue`, saisie explicitement dans leur propre onglet. Le nom de cette ligue est lu dans LIGUES via la variable territoriale FEBADCO existante, uniquement quand une référence non vide doit être résolue. Aucune variable ajoutée, aucun fallback commun/FEVOCO. `date_affiliation` demeure celle de l'acteur directement affilié à la fédération. Les champs sont consultables dans les interfaces, sans déverrouillage de l'enregistrement.

## Structure territoriale — 8 décembre 2026

Mise à jour du raccordement Provinces/Responsables : le compte de service local a désormais été vérifié en lecture sur le classeur territorial. Celui-ci contient LIGUES, ENTENTES, CLUBS, PROVINCES et RESPONSABLES. Aucun changement de variable nécessaire pour ces deux nouvelles feuilles. `npm run check:territory` contrôle les cinq schémas sans ligne métier ; `npm run check:territory -- --data` vérifie le lecteur réel et affiche uniquement des compteurs. Les mentions d'absence et de validation à terminer ci-dessous décrivent l'intervention initiale. RESPONSABLES est prête à renseigner avec les désignations réelles ; le verrou des écritures de l'application reste actif.

Saisir manuellement dans `.env.local` :

| Variable exacte | Rôle |
|---|---|
| GOOGLE_CLIENT_EMAIL | Compte de service Google dédié/autorisé FEBADCO ; déjà présent localement |
| GOOGLE_PRIVATE_KEY | Clé du même compte ; déjà présente localement, ne jamais afficher |
| FEBADCO_STRUCTURE_TERRITORIALE_SPREADSHEET_ID | ID du nouveau classeur LIGUES/ENTENTES/CLUBS ; absent lors de l'intervention |

Classeur identifié : https://docs.google.com/spreadsheets/d/1UAjszf5VtTqIhmzRO_3mprlEspK_F2WtbiTBsyR8m9w/edit . Saisir son ID dans la variable dédiée et partager ce classeur avec le compte de service au rôle Lecteur. Activer l'API Sheets. Aucun OAuth/Drive ni variable NEXT_PUBLIC_ nécessaire. Aucun fallback sur un autre classeur si la variable manque. Le compte Éditeur sera nécessaire uniquement après validation d'un futur service d'écriture ; il ne débloque pas les mutations applicatives.

`.env.example` contient uniquement des valeurs vides, y compris les variables existantes des autres blocs. `.gitignore` exclut `.env.local` et `.env*`, avec exception pour `.env.example`. Ne pas écraser `.env.local` en copiant le modèle : ajouter seulement la variable territoriale. Le lecteur territorial exige uniquement ses trois variables, pas celles des autres blocs.

Vérification ciblée sans données personnelles : `npm run check:territory` après saisie. Elle vérifie les métadonnées FEBADCO et les en-têtes du seul classeur territorial avec le compte de service, sans ligne métier ni écriture. Le connecteur utilisateur a permis l'inspection du schéma mais ne prouve pas les droits du compte de service.

## Configuration des autres blocs (lot 1 historique)

Renseigner manuellement `C:/Projets/SNDS-RDC/data/monosport/febadco-managment/.env.local` ; ne jamais transmettre une clé dans la conversation. `.env.example` est un modèle fictif uniquement. Le code du contrôle charge `.env.local` avec @next/env et ne journalise aucune valeur. Aucun fichier local privé n'est créé ou rempli automatiquement.

## Sept variables nécessaires maintenant

| Nom exact | Rôle / valeur à renseigner soi-même |
|---|---|
| GOOGLE_CLIENT_EMAIL | client_email du compte de service Google dédié/autorisé FEBADCO |
| GOOGLE_PRIVATE_KEY | private_key du même compte, entre guillemets, retours sous forme de \n |
| FEBADCO_REFERENTIELS_SPREADSHEET_ID | 1B8-cgHcXKHUkVBu4VAPLfx0uxyEyZ2iaJ1PRg9Y7kJQ |
| FEBADCO_ACTEURS_SPREADSHEET_ID | 1aerzcCZCX1eYuiOOI6dez6doC8C591NdXp8X6GYWi6o |
| FEBADCO_COMPETITIONS_SPREADSHEET_ID | 1Mo9dvMT6oGY3pKAX4xZyWIWP8xwpJBI_GKX1JMNG6Wg |
| FEBADCO_ACTIVITES_SPREADSHEET_ID | 1V2PrlsxJccWOgJGsJCYnFuufq7YLPT6Sp4Ge3_SJkdA |
| FEBADCO_DOCUMENTS_SPREADSHEET_ID | 1tfOSVe5MFK1JGA_Kt-NkmyeiYYukuRBUVycBYk4qRjM |

Partager chacun de ces cinq classeurs avec l'adresse GOOGLE_CLIENT_EMAIL au rôle **Lecteur** pour le lot 1. Activer l'API Google Sheets dans le projet du compte de service. Le script demande uniquement spreadsheets.readonly ; aucune permission IAM globale ni accès aux anciens classeurs n'est requis. Les droits Éditeur ne seront nécessaires qu'après validation des mutations métier dans un lot ultérieur. L'accès du connecteur utilisateur ne démontre pas l'accès du compte de service.

Après confirmation de saisie seulement : `npm run check:google`. Attendu : cinq blocs OK, dix lectures maximum sans retry (5 métadonnées + 5 batchGet d'en-têtes), aucune ligne métier ni écriture. Le script vérifie le nom FEBADCO, les feuilles attendues et les en-têtes ; il ne valide pas encore tous les référentiels ni les mappings futurs. Configuration absente → arrêt avant appel ; panne/permission → échec, aucun repli vers la démonstration dans ce script.

## Variables préparées pour plus tard, facultatives au lot 1

GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN : OAuth Drive d'un compte dédié/autorisé FEBADCO ; à saisir seulement avant activation des médias. GOOGLE_DRIVE_ROOT_FOLDER_ID : dossier privé d'avatars selon le mécanisme existant ; GOOGLE_DRIVE_PASSPORTS_FOLDER_ID : dossier privé distinct prévu pour les passeports ; GOOGLE_DRIVE_DOCUMENTS_FOLDER_ID : pièces documentaires. Ces dossiers et leurs droits restent à inspecter avant utilisation ; aucun dossier créé ou lien public ajouté. L'application n'active pas les médias par la seule présence de ces variables. Donner au compte OAuth uniquement l'accès aux dossiers requis, lecture pour consultation puis édition pour les uploads validés. Ne pas confondre cet accès OAuth avec le compte de service Sheets.

La variable territoriale est décrite plus haut. Aucune variable d'affiliation historique, licence saisonnière ou équipe nationale n'est ajoutée. Aucun secret d'authentification factice : la protection des données reste à clarifier avant exposition privée.
