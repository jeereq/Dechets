# BENIME CONGO Assainissement

Collecte des déchets des ménages à Kinshasa : site public, application des
ménages et des agents, back-office et API.

Ce dépôt est un **monorepo** : un front web et une API, qui partagent leurs
types.

```
apps/
  web/       site public (Next.js 15, App Router) — premier lot, en place
  api/       API REST (Fastify + Prisma + PostgreSQL)
packages/
  shared/    types et constantes partagés (communes, formules, modes de paiement)
```

## Ce qui est fait

- **Site public** en deux langues (français, anglais) : accueil, nos
  travaux, où nous passons, où vont vos déchets, formules et paiement,
  questions fréquentes.
- **API** : santé, communes, réglages publics, formulaire « prévenez-moi »,
  contact.
- **Schéma de données complet** du projet : ménages, équipes, personnel de
  terrain, demandes, passages, paiements, avis, réalisations, notifications,
  réglages.
- **Application des ménages « My BENIME »** (PWA, `/fr/espace` et `/en/espace`) :
  connexion par code SMS ou par mot de passe (facultatif, à créer depuis le profil, avec
  « mot de passe oublié » par code SMS), inscription, demande de passage (annulable, crédit
  remboursé), recharge du crédit par mobile money ou carte, suivi du paiement,
  reçus imprimables, messages (SMS et WhatsApp), profil et langue. Installable
  sur l'écran d'accueil, avec un service worker pour l'ouverture hors réseau.
- **Back-office** (`/fr/gestion`, réservé au personnel, connexion par mot de passe ou code SMS) :
  tableau de bord, abonnés (fiche détaillée), demandes de passage (planifier,
  terminer, annuler avec remboursement), tournées et équipes (préparer le jour,
  valider les passages), paiements (rapprochement des virements, encaissement
  espèces), zones (ouvrir une commune, prévenir par SMS ceux qui attendaient,
  messages du site), réalisations, équipe BENIME et réglages (prix, canaux).
  Trois niveaux : l'**administrateur** (direction) peut tout faire, et lui seul gère
  les comptes de direction et les réglages (prix, canaux) ; le **superviseur** pilote
  l'activité et le personnel de terrain ; l'agent de recouvrement voit les abonnés et
  les paiements. Le premier administrateur se crée tout seul au démarrage de l'API
  à partir de `ADMIN_TELEPHONE` (et `ADMIN_NOM`), avec `ADMIN_MOT_DE_PASSE` pour son
  mot de passe de départ (appliqué une seule fois, jamais écrasé ensuite) ; un ancien superviseur créé avec ce
  numéro est promu administrateur s'il n'y en a pas encore. Les communes et les ainsi que les communes et les
  réglages de départ sont créés de la même façon ; `pnpm db:seed` le fait à la demande.
  Mots de passe : jamais gardés en clair (scrypt), cinq échecs bloquent le numéro
  quinze minutes, et un code SMS de réinitialisation ne sert qu'à cela.
- **Application de terrain** (`/fr/terrain`, personnel, même code SMS et même
  session que le back-office, installable sur l'écran d'accueil) : le chauffeur
  ou l'éboueur voit la tournée de son équipe, note le résultat de chaque passage
  (collecté avec le nombre de sacs, accès impossible, etc.) et corrige tant que
  le superviseur n'a pas validé. Sans réseau, les résultats sont gardés sur le
  téléphone et envoyés au retour de la connexion ; la tournée déjà ouverte reste
  lisible. L'agent de recouvrement retrouve un abonné (numéro, nom, téléphone),
  encaisse en espèces ou note un virement, et suit sa caisse du jour. Les
  encaissements exigent toujours le réseau, pour ne jamais encaisser deux fois.
  Le superviseur voit toutes les équipes. API sous `/terrain`.
- **Site relié à la base** : les communes desservies (liste, carte, textes de l'accueil,
  des phases et des chiffres) suivent le statut des communes dans le back-office ; la
  section « Notre équipe » de l'accueil affiche la liste gérée dans « Équipe du site »,
  distincte du personnel de terrain (« Équipe terrain »). Les changements
  apparaissent sur le site en moins d'une minute. Pendant les chargements, des
  squelettes remplacent les « Chargement… ».
- **Exploitation du parc** (back-office « Planning du jour » et « Parc et équipements ») :
  véhicules et leur état, planning quotidien (équipe, véhicule, chauffeur, éboueurs) publié par
  SMS, départ et retour du véhicule depuis le téléphone (compteur, carburant, contrôles),
  problèmes signalés du terrain (SMS aux superviseurs, véhicule mis en panne), équipements remis
  nominativement et confirmés par la personne, entretien préventif avec échéances (kilométrage,
  date, assurance, contrôle technique), achats de carburant et rapport mensuel des coûts
  (coût au kilomètre, export Excel).
- **Devises** : plusieurs devises avec un taux, une devise par défaut utilisée par le tableau de
  bord et les rapports ; les montants restent stockés en francs congolais.
- **Inscription par l'équipe** : un abonné peut être ajouté depuis la page Abonnés (compte actif
  tout de suite, SMS de bienvenue), en plus de l'inscription libre validée par l'équipe.
- **Accès par poste** : le tableau de bord et les listes sont filtrés côté serveur ; l'agent de
  recouvrement ne reçoit que les abonnés et les paiements, le chauffeur et l'éboueur n'utilisent
  que l'application de terrain.
- **Assistant et visite guidée** : une bulle « Une question ? » sur le site, l'espace abonné, le
  back-office et l'application terrain répond aux questions sur les fonctionnalités (fiches dans
  `apps/web/src/lib/assistant/`, en français et en anglais pour le site et l'espace abonné), filtrées
  selon le poste, avec un bouton qui ouvre la bonne page ; sur le site, les prix et les communes
  desservies sont lus en direct. Aucun service externe : gratuit et utilisable sans réseau. Une
  visite guidée met en lumière, étape par étape, le menu et les actions principales ; elle se lance
  à la première visite (mémorisé sur l'appareil) et se relance depuis le compte, le profil, l'onglet
  « Moi » ou l'assistant. Pour enrichir l'assistant, ajouter une fiche (question, mots-clés, réponse)
  et un cas dans `moteur.test.ts`.
- **Couches d'intégration** FlexPay (mobile money et carte) et notifications
  (SMS, WhatsApp), en mode simulé tant que les identifiants ne sont pas
  fournis.

## Ce qui reste à faire

- Application de terrain : photos avant/après d'un passage (le stockage de
  fichiers n'existe pas encore), alerte à l'abonné quand son passage est fait.
- Back-office : rappels automatiques de la veille d'un passage, SMS aux superviseurs quand un
  entretien passe en retard (il faut une tâche planifiée quotidienne).
- Branchement réel de FlexPay, de la passerelle SMS et de WhatsApp.
- Carte interactive des communes (OpenStreetMap ou Google Maps) à la place du
  cadre actuel.

## Démarrer

Prérequis : Node.js 20+, pnpm 10+, Docker (pour PostgreSQL).

```bash
pnpm install                  # construit aussi packages/shared
cp .env.example .env          # puis remplir les valeurs
pnpm db:up                    # PostgreSQL dans Docker
pnpm --filter @benime/api prisma:migrate   # crée les tables
pnpm db:seed                  # 24 communes + réglages
pnpm dev                      # web sur :3000, api sur :4000
```

Le site fonctionne même si l'API est arrêtée : chaque lecture a une valeur de
repli, pour qu'une API en panne ne fasse jamais tomber le site public.

## Commandes

| Commande | Effet |
| --- | --- |
| `pnpm dev` | lance le web et l'API ensemble |
| `pnpm dev:web` / `pnpm dev:api` | lance l'un ou l'autre |
| `pnpm build` | compile shared, api puis web |
| `pnpm typecheck` | vérifie les types partout |
| `pnpm db:up` | démarre PostgreSQL |
| `pnpm db:migrate` | applique les migrations Prisma |
| `pnpm db:seed` | charge les communes et les réglages |

## Déploiement

### Le site (Vercel)

Le dépôt se construit que la racine du projet Vercel soit le dépôt entier ou
`apps/web` :

- **racine du dépôt** — `vercel.json` à la racine donne le framework, la
  commande de build et le dossier de sortie (`apps/web/.next`). Le
  `package.json` de la racine déclare `next` : sans cela, Vercel ne détecte
  pas le framework et s'arrête sur `NEXT_NO_VERSION`. Cette dépendance
  n'existe que pour la détection ; c'est `apps/web` qui construit le site.
- **`apps/web`** — `apps/web/vercel.json` prend alors le relais. Vercel
  installe quand même depuis la racine du dépôt, parce qu'il reconnaît
  l'espace de travail pnpm.

Si vous changez de réglage, gardez les deux fichiers : seul celui du dossier
racine choisi est lu.

### Le paquet partagé

`packages/shared` est compilé vers `dist/`, qui n'est pas versionné. Deux
garde-fous le construisent, quelle que soit la commande lancée :

- un `postinstall` à la racine, juste après `pnpm install` ;
- le `build` de `apps/web` et de `apps/api`, qui le recompile avant le sien.

### L'API (Render)

`render.yaml` à la racine est un **Blueprint** : sur Render, *New → Blueprint*, choisir ce
dépôt. Il crée la base PostgreSQL (`benime-db`, Francfort) et le service `benime-api`, les relie
(`DATABASE_URL`), génère `JWT_SECRET` et `FLEXPAY_CALLBACK_SECRET`, et demande à la création les
valeurs à fournir (adresses du site, premier administrateur, identifiants SMS, FlexPay,
Cloudinary). Rien de secret n'est écrit dans le fichier. À chaque démarrage, `start` applique
les migrations (`prisma migrate deploy`) ; `/health` vérifie l'API et la base.

Deux réglages du Blueprint sont volontaires : l'offre **starter** du service (l'offre gratuite
s'endort et les codes SMS arriveraient en retard) et l'offre **basic** de la base (la base
gratuite est supprimée au bout de 30 jours).

Sur une autre machine qui accepte un serveur Node :

```bash
pnpm install
pnpm --filter @benime/api build
node apps/api/dist/server.js
```

Avec `DATABASE_URL` vers votre PostgreSQL et `CORS_ORIGINS` contenant
l'adresse du site. Le site reste consultable si l'API est arrêtée.

## Mise en service

**Contrôle avant ouverture.** Sur le serveur (Render : onglet *Shell* du service) :

```bash
pnpm --filter @benime/api verifier:production
```

Il liste chaque réglage : « BLOQUANT » (mode, secret de session, SMS, adresses du site), « à voir »
(FlexPay, Cloudinary, WhatsApp, administrateur) ou « ok », sans jamais afficher un secret, et sort en
erreur tant qu'un point bloque. Les mêmes avertissements s'écrivent dans le journal au démarrage
en production.

Ce qui est vérifié : l'API contre une vraie base PostgreSQL (parcours des
ménages, back-office et application de terrain, y compris les envois en double
et simultanés) et l'interface contre cette API. Ce qui ne l'est pas encore : le
vrai fournisseur SMS et FlexPay, faute d'identifiants. À faire dans l'ordre :

1. **Base de données.** Créer la base PostgreSQL, renseigner `DATABASE_URL`,
   puis `pnpm --filter @benime/api exec prisma migrate deploy` (la migration
   initiale est dans `apps/api/prisma/migrations`).
2. **Secrets.** `JWT_SECRET` (32 caractères au moins, aléatoire) est
   obligatoire en production. `NODE_ENV=production` empêche l'API de renvoyer
   le code SMS de test.
3. **Premier administrateur.** `ADMIN_TELEPHONE=+243XXXXXXXXX` (et `ADMIN_NOM`),
   puis `pnpm db:seed`. Cette personne ajoute ensuite le reste de l'équipe
   depuis le back-office.
4. **Passerelle SMS.** Sans elle, personne ne reçoit de code de connexion : c'est
   le point bloquant. Fournisseur branché : Dream Digital. Sur Render, renseigner
   `SMS_PROVIDER=dream-digital`, `SMS_API_URL=https://papi.dream-digital.info/api/SendSms`,
   `SMS_API_ID` (api_id), `SMS_API_KEY` (api_password) et `SMS_SENDER_ID=BENIMECONGO`
   (`apps/api/src/services/notifications.ts`), puis tester avec son propre numéro.
   Les identifiants ne vont jamais dans le dépôt.
   **Images (Cloudinary).** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`,
   `CLOUDINARY_API_SECRET` (et `CLOUDINARY_FOLDER`, `benime` par défaut). Le back-office
   envoie les photos (équipe du site, réalisations) directement à Cloudinary ; l'API ne
   fait que signer l'envoi. Seules les adresses `res.cloudinary.com` et les fichiers
   `/photos/…` du site sont acceptés. Sans ces variables, l'envoi est désactivé.
5. **FlexPay.** `FLEXPAY_MERCHANT`, `FLEXPAY_TOKEN`, `FLEXPAY_CALLBACK_URL`
   (adresse publique de l'API, `/webhooks/flexpay`) et `FLEXPAY_CALLBACK_SECRET`
   (ajouté à l'adresse de rappel sous la forme `?cle=…`). Faire un premier
   paiement de 500 FC avec un vrai compte avant d'ouvrir au public.
6. **Site.** `NEXT_PUBLIC_API_URL` vers l'API publique, `CORS_ORIGINS` de l'API
   vers l'adresse du site, `NEXT_PUBLIC_SITE_URL` vers le vrai domaine. `REVALIDATION_SECRET` :
   la même valeur sur Vercel et sur Render, pour que les actualités et tarifs publiés apparaissent
   tout de suite sur le site.

Tests contre une base **neuve** (`prisma db push --force-reset` puis
`pnpm db:seed`, sans `ADMIN_TELEPHONE`) :

```bash
pnpm --filter @benime/api test:e2e           # ménages : connexion, crédit, paiements
pnpm --filter @benime/api test:e2e:terrain   # back-office et terrain
pnpm --filter @benime/api test:e2e:auth      # rôles, mots de passe, réinitialisation
pnpm --filter @benime/api test:e2e:medias    # images : signature Cloudinary, adresses acceptées
pnpm --filter @benime/api test:e2e:inscription  # inscription libre, validation par l’équipe, ouverture de commune
```

Sur la base de travail (migrations + `pnpm db:seed` avec `ADMIN_TELEPHONE`) :

```bash
pnpm --filter @benime/api test:e2e:devises     # devises et devise par défaut
pnpm --filter @benime/api test:e2e:parc        # véhicules et planning du jour
pnpm --filter @benime/api test:e2e:exploitation  # départs, retours, problèmes signalés, équipements
pnpm --filter @benime/api test:e2e:entretien   # échéances d’entretien, carburant, rapport des coûts
pnpm --filter @benime/api test:e2e:tableau     # ce que chaque poste reçoit
pnpm --filter @benime/api test:e2e:abonnes     # inscription d’un abonné par l’équipe, filtres par zone
pnpm --filter @benime/api test:e2e:tarifs      # grille tarifaire, prix de référence, encaissement en devise
pnpm --filter @benime/api test:controle        # contrôle avant ouverture (sans base)
```

GitHub lance tout cela à chaque envoi sur `main` (`.github/workflows/ci.yml`) : types,
construction, puis chaque suite contre un vrai PostgreSQL.

## Points de vigilance

**Les prix viennent de la grille tarifaire, gérée dans le back-office** (Réglages › Tarifs,
table `Tarif`). La grille du 18/11/2026 est posée au premier démarrage, puis la direction
ajoute, modifie, masque ou réordonne les lignes ; chacune a sa devise, choisie dans la liste
des devises. Dans chaque formule, le tarif « de référence » (ménage simple) fixe le prix
appliqué aux abonnés de l'application : le prix d'un passage est débité en francs, converti au
taux du jour. Le site (grille, menu Tarification, formulaire de contact) lit `/tarifs` ; si l'API
ne répond pas, il affiche la grille du dictionnaire (`formules.grille`).

**Encaisser dans une autre devise.** L'agent choisit une devise de la liste ; l'API convertit
en francs au taux du jour (le crédit reste en francs) et garde le montant reçu.

**Une seule commune est ouverte**, Lingwala (le pilote). Le statut de chaque commune vit en
base ; le back-office l'ouvre ou la ferme, et le site suit.

**Les photos manquantes sont visibles.** Là où il n'y a pas encore de photo
(avant/après de chantier, installation énergie), le site affiche un cadre
« Photo à fournir » plutôt qu'une image qui ne correspond pas.

## Conventions

- Le code, les noms de modèles et les commentaires sont en français.
- Pas de secret dans le dépôt : tout passe par `.env`.
- Cibles tactiles de 48 px au minimum, texte à 17 px au minimum, contrastes
  vérifiés (vert d'action 6,6:1 sur blanc, vert foncé 12,5:1).

---

BENIME CONGO SARL — 65A Avenue Lubefu, Quartier Mososo, Limete, Kinshasa.
