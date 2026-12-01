# Annuaire interactif

Annuaire autonome en **un seul fichier HTML** (`annuaire.html`) : aucune installation,
aucun serveur requis — tout se passe dans le navigateur. Les données sont embarquées
dans le fichier lui-même, les brouillons dans `localStorage`.

## Fonctionnalités

- **Colonnes de base** : `FONCTION`, `CELLULE`, `GRADE`, `Prénom et NOM`,
  `NUMERO DE TELEPHONE`, `ADRESSE E-MAIL`
- Ajout / suppression de **lignes** et de **colonnes** (noms personnalisés)
- **Protection par mot de passe** : PBKDF2-SHA-256 à 310 000 itérations avec sel
  aléatoire (les empreintes existantes à 120 000 itérations restent valides),
  délai progressif anti force brute, verrouillage automatique après 15 min d'inactivité
- **Import CSV** : modes de fusion, **déduplication** (clé normalisée e-mail →
  téléphone → nom), **rapport de conflits** (ajouts / mises à jour / conflits /
  doublons ignorés) et **annulation possible avant import**
- **Exports** :
  - CSV (avec garde anti-injection de formules `= + - @`)
  - **HTML de consultation** chiffré **AES-256-GCM** et signé **ECDSA P-256** (WebCrypto)
- Historique des 10 dernières versions, annuler / rétablir, rendu 100 % sécurisé
  contre les XSS (`textContent` uniquement)

## Utilisation

- Ouvrir `annuaire.html` dans un navigateur (double-clic). Un contexte sécurisé
  (`https:` ou `file:`) est recommandé pour activer PBKDF2 / WebCrypto ; sinon un
  repli sur hash faible est utilisé et un avertissement est affiché.
- **SharePoint Server 2019** : déposer le fichier renommé en `.aspx` — le code reste
  entièrement côté client et fonctionne tel quel (testé). Préférer un binding **HTTPS**
  pour bénéficier de la cryptographie forte.

## Fichiers du dépôt

| Fichier | Rôle |
|---|---|
| `annuaire.html` | L'annuaire complet (3138 lignes) — c'est celui à déployer |
| `test-annuaire.js` | Batterie de tests Node : `node test-annuaire.js` (14 tests) |
| `annuaire.patch` | Diff des améliorations par rapport à la version de base (`patch -p1 < annuaire.patch`) |

## Structure des données embarquées

- État courant : bloc `<script id="annuaire-data">` (JSON, `<` échappé en `\u003c`)
- Injection manuelle d'un CSV : zone de commentaires `<script id="annuaire-csv">`
- Brouillons : `localStorage` (clé `annuaire.v2`), par utilisateur et par navigateur

## Sécurité — à lire avant usage

- Le mot de passe protège contre les **accidents**, pas contre quelqu'un qui
  **télécharge le fichier** : l'empreinte PBKDF2 est alors exposée à une attaque par
  force brute hors ligne → utiliser un **mot de passe long (20+ caractères)**.
- Pour une confidentialité réelle, utiliser l'export « consultation » chiffré
  AES-256-GCM (clé dérivée du mot de passe) : le fichier HTML seul reste lisible.
- Sur SharePoint, le `localStorage` est **par utilisateur**, pas partagé : ce n'est
  pas un annuaire multi-utilisateurs. Pour du multi-utilisateurs, voir une liste
  SharePoint / Power Apps.

## Licence

Usage interne libre.
