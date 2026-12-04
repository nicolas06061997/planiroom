# Housekeeping Infinit

Nom de l'appli : « Housekeeping Infinit » (constante `NOM_APPLI` dans `src/config.ts`). Le dépôt s'appelle encore `planiroom`.

Appli de planning ménage (PWA) pour l'Hôtel du Casino de Dinant : 5 femmes de chambre + 1 gouvernante.
L'utilisateur parle français et n'est pas développeur : réponses courtes, en français, étape par étape.
Projet indépendant des autres dépôts (Céline, La Fine Crasse, Krinkels Plan…) : ne rien mélanger.
Le design s'inspire de l'appli Céline (carte d'accueil en dégradé, cartes très arrondies, gros textes, fenêtres du bas).

## Décisions en attente (ne rien faire sans accord)
- Firebase (partage entre téléphones) et publication : **seulement quand l'appli sera complètement terminée**,
  après réception de toutes les infos (liste des tâches avec fréquence et durée, vraies captures Shifter, etc.).
  En attendant : continuer en mode local, ne pas proposer de créer le projet Firebase.
- Une **version d'essai** est publiée sur GitHub Pages (branche `main`, sans Firebase) pour que l'utilisateur
  la teste sur son téléphone : https://nicolas06061997.github.io/planiroom/
  Le développement se fait sur la branche de travail ; copier sur `main` quand l'utilisateur veut voir les changements.
  Attention : l'environnement GitHub `github-pages` n'autorise que la branche `ccr-0b431f57-tu8ml3` à publier
  (règle créée automatiquement). Pour publier : lancer le workflow `publier.yml` à la main (workflow_dispatch)
  sur la ref `ccr-0b431f57-tu8ml3`, puis garder `main` identique. Le workflow ne se lance plus tout seul (workflow_dispatch uniquement).

## Exigences
- Très beau, propre, professionnel, rendu proche de Céline et de la maquette (terracotta, cartes arrondies). Police Inter. Congés en rose.
- Téléphone d'abord, boutons ≥ 44 px, champs en 16 px (pas de zoom iPhone). Emojis dans les titres OK ; icônes lucide-react pour les boutons.
- Doit marcher sur tous les téléphones : Tailwind **3** (pas 4 : il exige iOS 16.4+), cible iOS 15+ / Android.
  Pas de `dvh` sans repli, pas de `color-mix`, utiliser les classes de `globals.css` (`min-h-ecran`, `pb-nav`, `bottom-nav`, `verre`, `hero`).
- Tout en français. Rien de payant sans accord de l'utilisateur.

## Technique
- Next.js 15 en export statique (`output: "export"`), publié sur GitHub Pages par `.github/workflows/publier.yml` (lancé à la main).
  Pas de route serveur dans `src/app` ; pages à paramètre via `?date=` (`/repartition/?date=AAAA-MM-JJ`).
- `src/config.ts` : FIREBASE_URL, CODE_HOTEL, LECTURE_URL, BASE (sous-dossier Pages), VERSION.
- Données : `src/lib/store.tsx` (contexte React + localStorage `planiroom:donnees`), session locale `planiroom:session`.
- Partage : `src/lib/sync.ts`, Firebase Realtime Database REST + EventSource, nœud `hotels/<CODE_HOTEL>`.
  Chaque élément est un chemin séparé (`aplatir()`), envois en PATCH multi-chemins ; changements non confirmés gardés
  dans `planiroom:attente` et renvoyés au démarrage ; envoi `keepalive` à la fermeture.
  Tester avec un faux serveur Firebase (la session de développement ne joint pas Firebase).
- Chat : onglet « Messages » (`src/app/(app)/messages/`), aides dans `src/lib/messages.ts`. Groupe « Équipe » (id `groupe`,
  tout le monde) + conversations privées (`membres`, visibles seulement par eux : `peutVoir()`). Participant = id d'une fille
  ou `"gouvernante"`. Messages synchronisés en `messages/<conversation>/<message>`. « Lu » gardé sur chaque téléphone
  (`planiroom:lus`). Limite : avec la base Firebase ouverte, la confidentialité n'est garantie que par l'appli (pas par la base).
- Photos du chat : `src/lib/photos.ts`, rangées À PART (`photos/<CODE_HOTEL>/<id>` dans Firebase, IndexedDB sur le téléphone)
  pour ne pas alourdir la synchro ; le message ne garde que `photo: {id, l, h}`.
- Notifications : `src/lib/notifications.ts` (permission, abonnement push dans `push/<CODE>/<personne>/<id>`),
  `src/components/AlerteMessages.tsx` (bandeau si appli visible, notification si arrière-plan), `public/sw.js` (push + clic),
  `serveur/notifier.ts` (Web Push, à héberger ; `import * as webpush`). Push « appli fermée » seulement avec NOTIF_URL + VAPID_PUBLIQUE.
  Tests : Chromium headless refuse les notifications → `chromium.launch({ channel: "chromium" })`.
- Ne rien perdre si le téléphone est vidé (historique Chrome effacé) : les données vivent dans Firebase ; réglages perso
  (couleur, photo de fond, notifications, messages lus) dans `profils/<personne>` (`Profil`, `majProfil`, `RestaurerProfil`).
  Téléphone vide + partage actif → `attenteDonnees` : écran `EcranRecuperation` au lieu des données d'exemple (qui écraseraient
  les vraies). Sauvegarde / restauration JSON dans Réglages → Général.
- Apparence : couleur par téléphone (`src/lib/theme.ts`, variables CSS `--c-*` posées par un script dans <head>, terracotta
  par défaut), fond doux ou photo (`Apparence.tsx`). Les `Feuille` et l'écran d'installation passent par un portail (`document.body`).
- Emojis autorisés (demande de l'utilisateur, comme Céline) dans les titres ; icônes lucide pour les boutons.
- Répartition : `src/lib/repartition.ts`. Secteurs de chambres A–D (`Chambre.secteurs`, 002 = A ou B), une fille par secteur
  (elle garde de préférence le même), `CarteFille.secteur`. Tâches typées par `Tache.genre` : matin (une par fille, `heure`),
  une/tournante (`personnes`, rotation 28 jours, variantes liées par `groupe`), tous, secteur, calme (s'il reste du temps).
  Bâtiments (`BATIMENTS` dans types.ts) : Couvent = A+B, Wellness = C+D ; une étudiante (`Employee.statut`) toujours avec une fixe
  dans son bâtiment (choix des secteurs par essai de toutes les combinaisons, `alertesBatiments`). Gouvernante : `reglages.nomGouvernante`.
  « Chacune dans sa chambre » (`reglages.chacunSepare`, oui par défaut, interrupteur dans Réglages → Répartition) :
  l'auto-répartition met UNE seule personne par tâche (`n = 1` au lieu de `t.personnes`), personne ne travaille ensemble
  (les chambres vont déjà à une seule fille par les secteurs). Cécile peut en ajouter une à la main. Inclus dans `empreinte()`.
  Répartition AUTOMATIQUE (`repartitionsAuto` dans store.tsx, réglage `reglages.repartitionAuto`, oui par défaut) : aujourd'hui
  + 13 jours, envoyée directement ; `Repartition.auto` = `empreinte()` des infos ; refaite si elles changent, sauf si modifiée
  ou cochée (modifierCartes retire `auto`). Rotation : historique pondéré (récent compte plus) + `hasard()` déterministe.
  Journée type (docs) : pauses `reglages.pauseMatinMin` (dès 4 h) + `pauseMin` midi (dès 6 h).
  Liste réelle dans `docs/infos-gouvernante.md` et `tachesHotel()` ; anciennes données migrées via `Donnees.modele` (normaliser).
  Absence de dernière minute : bouton « X est absente » sur chaque carte (mode édition, ≥ 2 cartes) →
  `redistribuerAbsence(date, employeeId)` (store) → `redistribuerFille()` (repartition.ts) : passe la fille en congé,
  partage ses chambres/tâches entre les autres présentes (même bâtiment de préférence, saute les tâches « tous »,
  lâche les « calme » si plus de temps), retire sa carte, retire `auto`. Le reste de la répartition ne bouge pas.
- Images : toutes compressées sur le téléphone avant envoi (`src/lib/image.ts`, `preparerImage`). Chat 800 px / JPEG 70 %
  (`messages/conversation`), fond d'écran 1080 px / 70 % (`Apparence.tsx`). Captures Shifter gardées en plus haute
  résolution (lisibilité OCR, pas stockées dans Firebase). Nettoyage auto (store, 1×/jour via `planiroom:nettoyage`) :
  photos de chat de plus de 30 jours supprimées (`supprimerPhoto` : mémoire + IndexedDB + Firebase DELETE), le message
  garde « 📷 Photo expirée (gardée 30 jours) ».
- Rappel du dimanche : `semaineSuivanteVide(d, employeeId)` / `fillesSansHoraireSuivant(d)` (repartition.ts).
  Dans l'appli : bandeau dans `/horaire` dès vendredi si la semaine suivante est vide (filles seulement, pas admin).
  Vraie notification push « dimanche 18 h » : `serveur/rappel-horaire.ts` (Web Push, à héberger ; calcule lundi prochain
  en Europe/Brussels, envoie seulement aux filles sans envoi, anti-doublon `rappels-envoyes/`). Pas encore hébergé →
  seul le bandeau marche pour l'instant.
- Lecture des captures : `serveur/lire-horaire.ts` (API Claude vision, à héberger à part), client `src/lib/lecture.ts` (démo sans LECTURE_URL).
- Sans internet : `scripts/precache.mjs` (lancé par `npm run build`) écrit `out/precache.json` ; `public/sw.js` télécharge
  toute l'appli à l'installation, fichiers statiques depuis le téléphone, pages réseau 2,5 s puis téléphone
  (accueil en secours SEULEMENT si aucun réseau, sinon écran mélangé).
  Connu, sans effet visible : erreur React 418 occasionnelle quand une page est servie depuis le cache du téléphone
  (React refait l'affichage tout seul). Le HTML servi est identique ; pas le script de thème ; startTransition au
  chargement du store ne suffit pas. À creuser (une version de développement de react-dom casse le build). Bandeau `BandeauHorsLigne`,
  horloge sur les messages pas encore envoyés (`enAttente` du store, alimenté par `Synchro`).
- Mises à jour : `public/version.json` écrit au build ; l'appli recharge une fois par version, sinon bandeau. SW `public/sw.js?v=VERSION`.
- Installation : `src/components/Installation.tsx` (iPhone Safari / WhatsApp → x-safari-https, Android → invite ou intent Chrome), « Plus tard » = 24 h.
- Tutoriel guidé : `src/components/Tutoriel.tsx` (monté dans `Coquille`). Visite guidée qui ouvre la vraie page (router.push),
  assombrit le fond, entoure l'élément visé (trou + bordure blanche + flèche) et affiche une bulle. Deux parcours :
  `etapesChef` (gouvernante / admin) et `etapesFille`. Les éléments portent `data-tuto="…"` : `nav-horaire`/`nav-messages`
  (nav), `profil` (⚙️, shell.tsx), `modifier` (Repartition.tsx), `coche`/`note`/`mes-chambres` (mes-taches). Élément absent
  → bulle au centre (repli). Vu 1×/personne (`planiroom:tuto:<role>:<employeeId>`), relançable via ⚙️ → « Revoir le tutoriel »
  (`useTutoriel().demarrer`). `Carte` transmet maintenant les props HTML (pour `data-tuto`).

## Rôles
- Gouvernante (Cécile) = tous les droits DANS L'APPLI : tout (planning, répartition, réglages) ; dans la répartition elle peut déplacer, ajouter
  n'importe quelle tâche, changer / échanger le secteur d'une fille. `estChef(session)` = gouvernante ou admin.
- Nicolas (l'utilisateur, `role: "admin"`, participant `NICOLAS`) : accès discret = toucher 5 fois « Version bêta » sur l'écran
  de connexion. Mêmes droits + onglet « Suivi » (`/suivi/`) : signalements de l'équipe (`Donnees.signalements`, envoyés depuis
  ⚙️ → « Signaler un problème ou une idée », `components/Signalement.tsx`), vérifications (`lib/verifications.ts`),
  journal d'erreurs du téléphone (`lib/journal.ts`, `planiroom:erreurs`, 418 ignorée), chiffres, outils.

- Confidentialité des horaires : les filles ne voient QUE leurs propres horaires (pas d'onglet Planning, /planning redirige
  vers /horaire). `CarteSemaineEquipe` (un jour à la fois, liste avec heures + congés) seulement pour gouvernante / Nicolas.

## Vérifier avant de livrer
`npx tsc --noEmit`, `npx next build`, puis captures Playwright sur iPhone SE, iPhone 13 et Galaxy (servir `out/`).
