# Mémoire · Ads OS

Journal daté des décisions de Max et de l'état du projet. Le plus récent en haut de chaque section.

## État

- **Étape 0 terminée** (16/12) et vérifiée en ligne : /pubs renvoie vers /connexion, la carte Maximilien demande le mot de passe
  de première connexion (comptes créés tout seuls).
- **Étape 1 terminée** (16/12) : migration `20261216000002_pubs.sql` appliquée (19 tables `ads_*`/`gen_*` + `apps`,
  `competitors`, `dev_app_settings`, reprises du schéma réel du QG ; RLS « membres : tout » partout, realtime,
  bucket privé `creas` + 4 policies). Prochaine : étape 2 (copie des données du QG).
- **Étape 2** (16/12) : lignes copiées depuis le QG (lecture seule) : apps 10, dev_app_settings 8, competitors 8, ads_veille 124,
  ads_ads 328, ads_daily 1 493, ads_assets 240, gen_creas 80, formats 17, hooks 20, etc. + rc_daily 658 et sync_runs Meta 10.
  `ads_jobs` non copiée (jetons éphémères). Fichiers du bucket `creas` : 1 279 fichiers, 6,2 Go copiés, vérifié (même nombre et même taille que le QG).
  Les 2 clés secrètes Supabase (QG en lecture, OS en écriture) sont des secrets réseau de l'environnement cloud « Default »
  (en-tête `apikey`, injectées par le proxy). Le projet est déjà en plan Pro (organisation « Sophia »).
- **Étape 3** (16/12) : code Pubs du QG copié tel quel (components/pubs, components/competitors, lib/pubs, lib/gen, API pubs,
  createurs, concurrents, appllama, sync Meta + RevenueCat, workflows GitHub render et artura-demo, renderer/).
  Adapté : adresses qg-vik → vik-os-ads / dépôt vik-ugc-os, textes « QG » visibles → « OS », lib/data et lib/types réduits,
  lib/dev/scan réduit à gh/repoOf, competitors sans dev_listings/dev_projects. Migration 3 : `sync_runs`, `rc_daily`.
  Vérifié en local (pilotage, générateur, assets, concurrents identiques au QG, vraies données).
- **Connexion en un clic** (16/12, demande de Max : « enlève les mots de passe ») : comme le QG, `AUTO_LOGIN_SECRET`
  (Vercel, sensible, aléatoire, jamais affiché) sert de mot de passe interne aux 2 comptes ; on clique sur son prénom et on entre.
  Supprimer la variable remet l'écran mot de passe. Limite : quiconque a l'adresse du site peut cliquer.
- **Étape 4** : moteur Remotion (`renderer/`) et workflows GitHub copiés ; le worker n'accepte que https://vik-os-ads.vercel.app.
  Reste à Max : déployer le service Railway (variables déjà en place).
- **Étape 5** : l'onglet Créateurs repris du QG couvre l'admin UGC (vidéos envoyées à valider, gigs, fiches + questionnaire,
  avenant signé, étoiles, Spark codes) dans la base de l'OS sophia (`OS_SUPABASE_*`). Menu « Créateurs » → cet onglet ; page Gigs retirée.
  Corrigé : la copie d'une vidéo acceptée vers les assets lit `SUPABASE_SECRET_KEY_2` (`secretKey()`). Sideshift : en attente du plan.
- **Étape 6** : page Bibliothèques, Facebook (bibliothèque du QG) + TikTok : Top Ads du Creative Center via Apify
  (`azzouzana~tiktok-creative-center-top-ads-scraper`, ~0,7 $ / 1 000 pubs), « garder » copie la vidéo dans `creas/veille/tt_*.mp4`
  et range la pub dans `ads_veille` (source `tiktok`). Comptes TikTok Ads en lecture si `TIKTOK_ACCESS_TOKEN` (compte 7675679952181493778).
- **Bibliothèque de créas** (16/12, demande de Max) : l'onglet Créas de Pubs réunit chaque pub Meta (reliée à sa créa du générateur
  par le nom, ex. ARTURA_homescreen_h5_fr_v1) et les créas gardées pas encore lancées. Vue grille ou lignes (mémorisée),
  filtres statut / verdict / campagne / format / langue / avec dépense, tri sur tous les chiffres (dépensé, impressions, clics,
  CTR, CPM, installs, coût/install, essais, coût/essai, achats, revenus, ROAS), mini-courbe par jour. Synchro Meta relancée
  à l'ouverture si > 30 min, puis realtime. Les créas importées à la main restent derrière « Créas importées ».
- **Synchro chaque matin à 6 h** (Meta + RevenueCat), `vercel.json` + `/api/cron/sync`, `CRON_SECRET` créé dans Vercel (aléatoire, sensible).
- **Synchros vérifiées en production (16/12)** : Meta ok (679 lignes), RevenueCat Artura ok. Les tables du QG
  `meta_spend_daily` et `rc_country_weekly` ne sont plus écrites (rien ne les lit dans l'OS) ; les apps sans clé RevenueCat sont ignorées.
- **Montage Railway vérifié (16/12)** : une créa test mise en file a été prise par Railway et rendue en ~5 min (vidéo dans `creas/gen/`).
- **Nouvelle navigation (16/12, demande de Max)** : rail Pubs (vue réunie, onglet « Toutes les créas » par défaut) · Idées
  (table `ads_idees`, par app : idée → brief prêt → lancée/abandonnée, « Générer depuis ce brief ») · Créer : Nouvelle,
  Depuis un type, Recréer, Copie fidèle, Itérer (une page par façon : formulaire, À valider avec l'éditeur de montage,
  puis ses créas) · Types de créa · Veille (Concurrents, Bibliothèques) · UGC. L'app choisie suit d'une page à l'autre.
  Colonne `gen_creas.origine` (remplie par l'API à la création ; les anciennes, vides, comptent comme « Depuis un type »).
  Étapes d'une créa : Non validée, Validée, En test (pub active chez Meta), Non performante (verdict Couper ou refusée),
  Arrêtée, Jetée. Traduction : bouton « Toutes les langues » et bouton Traduire sur chaque créa de la bibliothèque.
- **Bibliothèque** : toutes les pubs Meta (archivées comprises), périodes jusqu'à 365 j ; une période plus ancienne que
  les chiffres en base, ou un filtre sans résultat, relance une synchro Meta (`/api/sync?source=meta&since=`).
- **Plus d'écran de connexion (16/12, demande de Max)** : après un premier clic sur « Maximilien » ou « Adrien », un cookie
  d'appareil signé (HMAC avec `AUTO_LOGIN_SECRET`, 400 jours, httpOnly) reconnecte tout seul via `/auth/auto`. Un cookie
  falsifié est refusé (testé). « Se déconnecter » oublie l'appareil (`/auth/oublier`). Garde-fou anti-boucle dans le SessionProvider.
- **Concurrents (16/12)** : toute page dont une pub a été gardée devient concurrent (GenK ajouté pour Artura) ; coller un lien
  Facebook Ads Library (`view_all_page_id=` ou recherche `?q=`) dans « + Concurrent » lance l'ajout.
- **Étape 7** : propositions écrites dans `docs/propositions.md`, rien de construit.
- Test local : le proxy injecte la clé secrète aussi dans `Authorization`, ce qui écrase la session dans le navigateur.
  Pour les captures, on simule `/auth/v1/user` dans Playwright ; en production ce problème n'existe pas.
- Sur `main` depuis le 16/12. Domaine : vik-os-ads.vercel.app (vik-ugc-os.vercel.app reste branché).
- Fait : squelette Next 16 repris du QG (design, logo, composants shadcn, connexion, coque rail + barre mobile),
  sections vides (Pubs, Concurrents, Bibliothèques, Créateurs, Gigs), migration de base (profils, liste blanche,
  mot de passe), garde-fou contre les bases interdites (`src/lib/supabase/refs.ts`).
- Base de l'OS = projet Supabase `vik-ugc-os` (`lnytuhsgzkqrkehemasu`), vidé puis migration `base` appliquée.
- Les 2 comptes se créent tout seuls à la première connexion (`src/lib/membres-sync.ts`, depuis ALLOWED_EMAILS).

## Décisions

### 30 décembre 2026 : « Refaire dans le même style » (demande d'Adrien, sur la branche, pas encore en ligne)

- Bouton sur chaque pub vidéo de la Bibliothèque. On garde la recette de la pub (rythme, ambiance, place des textes), jamais ses images
  ni son son. Différence avec « Copie fidèle », qui garde l'ouverture et le son du concurrent.
- Déroulé : 1) le serveur de montage mesure les coupes (`renderer/coupes.ts`, travail `coupes`, gardé dans `veille/<id>.coupes.json`) ;
  2) Gemini dit ce qui arrête le pouce et propose 3 scènes (`src/lib/gen/style.ts`, gardé dans `veille/<id>.<app>.<langue>.style.json`) ;
  3) **choix d'image** (`src/lib/gen/style-scene.ts`) : 3 images, puis variantes, retouche ou 2e plan ; Veo anime la ou les 2 images choisies ;
  4) une image par image d'origine : une vraie œuvre de la bibliothèque si l'app en a (Artura), sinon une image IA (Pinterest en secours, droits à vérifier),
  notre démo, nos textes, une musique de la bibliothèque ; la créa part au rendu.
- Prix : 0,10 $ la seconde de Veo (fal, sans le son), donc 0,40 à 0,80 $ par scène, affiché sur le bouton. Une scène tournée est gardée
  (étiquettes `style-<id de la pub>` pour les vidéos, `style-img-<id>` pour les images) : rouvrir la fenêtre ou changer de langue ne repaie pas.
- Sans démo de l'app dans les Assets (Sophia aujourd'hui), le bouton refuse avant de dépenser.
- Mesuré sur la pub GenK du magicien : 6 images rapides entre 4,3 et 6,8 s, là où Gemini seul en voyait 2 (il regarde une image par seconde).
- `CopiePlan.media` : l'image ou la vidéo posée dans une bande sur fond uni (au lieu du plein écran). Le serveur Railway ne le connaît
  qu'une fois la branche sur `main`.
- La créa est rangée dans « Photos qui défilent », origine `exemple`, marquée `props.meme_style` (affichée « Même style »).
  Pas de type « Réaction » : il exige un clip de réaction.
- Testé d'abord à blanc en local (base Supabase d'essai, Docker), puis **vrai essai sur Artura** avec la pub GenK, lancé avec le oui d'Adrien :
  une scène Veo (0,60 $, prête en 46 s), 6 images (0,04 $ pièce), 2 analyses Gemini (0,11 $ et 0,06 $), soit 0,99 $ en tout. Vidéo de 11 s, même structure et mêmes places de
  textes que l'originale. Rien n'a été écrit dans la base en ligne. Gemini et les images sont passés par OpenRouter pour l'essai ;
  en ligne, ce sera la clé Gemini du site.
- Corrigé grâce à l'essai : Gemini rend les textes ligne par ligne (avant, les retours à la ligne sautaient) et la taille du texte est
  calculée depuis son cadre (avant, trop petite).
- **Deuxième essai** (Adrien : « t'as pas compris le juice », le premier début était trop « film ») : l'analyse dit d'abord ce qui arrête le pouce (`declic`)
  et comment l'image est faite (`fabrication`), puis propose une scène au même déclic, avec tout le reste changé. La mesure des coupes regarde aussi le tiers du
  milieu (le changement de plan à 2,1 s dans la bande était raté) ; le début garde ses plans, pris d'un bout à l'autre de la scène Veo.
  Taille du texte limitée à la largeur. Coût : 0,95 $ (une scène à 0,60 $, 2 analyses, 2 images test).
- Veo invente de faux textes de caméscope, des bords sales et un écran en miroir : effacés à la main pour l'essai ; liste d'interdits (`negative_prompt`)
  ajoutée au bouton, **pas encore testée en vrai**. L'image test (0,04 $) était plus nette que la vidéo tirée du texte seul :
  d'où le choix d'image avant la vidéo (`fal-ai/veo3/fast/image-to-video`, même prix).
- **Troisième essai, validé par Adrien image par image** : une statue romaine en doudoune argentée qui fume au-dessus d'une avenue de peinture, 2 plans et un flash.
  Images 0,45 $, animation 0,80 $. Puis le même parcours testé dans l'app locale : vraie analyse et vraies images (0,33 $), Veo simulé avec les 2 plans déjà payés, montage rendu.
- La cigarette est permise dans la scène si l'original fume (demande d'Adrien ; la pub GenK tourne sur Meta depuis 107 jours avec). TikTok peut refuser : prévoir une version sans.
- **Les images du milieu doivent parler de l'app** (retour d'Adrien) : pour Artura, les vraies œuvres (étiquette `oeuvre`), choisies ensemble d'après le mot fort du texte
  (« cultivent leur œil » : les regards les plus connus), cadrées sur le visage juste sous le texte (`copie.zoom`). Le visage est trouvé une fois par Gemini (0,02 $) et gardé dans `meta.detail` de l'œuvre.
- **La démo de fin** (retour d'Adrien : « bizarre et mal coupée ») : l'écran du téléphone en entier (`copie.media.telephone`), notre texte au-dessus, et les passages dans l'ordre de l'app, sans retour en arrière.
- Le flash entre les plans du début est mesuré par le serveur de montage (`renderer/coupes.ts`), plus deviné par Gemini.
- Reste : passage sur `main` (accord de Max). Les musiques « À vérifier (son TikTok) » peuvent être choisies : droits à régler avant de publier.
- Constaté : `pnpm membres` échoue en local (await au premier niveau) ; sans effet, la connexion crée déjà les comptes.

### 17 décembre 2026 : monteur Claude Code

- Max veut que **Claude Code monte les pubs à la place de Gemini**, sur **son abonnement** (pas de clé API).
  Seulement les **nouvelles créas** (Nouvelle, Idée, Depuis un type, D'après une pub, Copie fidèle).
  Traductions, itérations et variantes restent sur Gemini (la créa est déjà validée).
- Comment : le worker Railway lance `claude -p` (CLI Claude Code, installé dans `renderer/Dockerfile`) avec
  `CLAUDE_CODE_OAUTH_TOKEN` (jeton de `claude setup-token`, **dans Railway seulement**). Boucle `renderer/monteur.ts`,
  une créa à la fois, modèle `MONTEUR_MODELE` (opus par défaut), 15 min max par session.
- Claude n'agit que par `renderer/outil.mjs` : `contexte`, `images rendu|original` (images ffmpeg qu'il lit),
  `monter changes.json "note"` (mêmes changements que l'éditeur, relance le rendu), `conclure "verdict"`.
  API `src/app/api/pubs/monteur/route.ts` (secret du worker), logique `src/lib/gen/monteur.ts`.
- `props.monteur` : a_monter → en_cours → en_rendu → a_revoir → … → fait ; 4 tours max. Une créa « a_monter » ne part pas
  au rendu (`attendLeMonteur`), sauf oubliée depuis 20 min. Monteur absent (pas de signe de vie depuis 5 min, table
  `ads_reglages`) : les créas sont rendues comme avant. Une modif à la main arrête le monteur sur la créa.
- Carte de la créa : badge « Monteur · n tours » avec ses notes, et champ « Demander au monteur… » (créa rendue ou gardée :
  elle repasse dans sa file avec la consigne et 4 nouveaux tours ; action `monteur` de `/api/pubs/gen`).
- 17/12 : jeton mis par Max, monteur en ligne. 1er test réel : créa revue en 40 s (fondus → coupes, accroche plus longue). Gemini garde le contrôle qualité (indices pour Claude).
- Testé en local (réservation, contexte, images, monter sans changement, conclure, fin) ; pas encore avec la vraie CLI.
- Test local : lancer `next dev` avec `NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=/root/.ccr/ca-bundle.crt
  SUPABASE_SECRET_KEY=sb_secret_dummy` (le proxy met la vraie clé ; la clé de `.env.local` est périmée).

### 16 décembre 2026 (suite)

- Max : « on s'en fout des données » de l'ancien vik-ugc-os → **projet réutilisé** au lieu d'en créer un neuf.
  Fait : 13 tâches pg_cron arrêtées, schéma `public` supprimé puis recréé (49 tables, 52 fonctions), 2 comptes supprimés.
  Reste : 14 fonctions serveur (Edge Functions) à supprimer dans le tableau de bord (l'API refuse ce droit à Claude) ;
  7 anciens buckets (≈ 600 Mo) pas encore vidés.
- Vercel (équipe kenders-projects) : clés en variables partagées d'équipe liées au projet. `SUPABASE_SECRET_KEY_2` =
  clé secrète de la base de l'OS (une variable sensible ne se renomme pas : le code lit `SUPABASE_SECRET_KEY` puis `_2`).
  `OS_SUPABASE_SECRET_KEY` = clé de l'OS sophia (gigs). `ALLOWED_EMAILS` recopiée de qg-vik.
- join.vikstudios.com est sur le projet Vercel `join-test`, pas sur vik-ugc-os : rien ne casse en passant sur main.
- Connexion Max/Adrien gardée (Max ne voulait pas de comptes ; gardée pour ne pas exposer les clés payantes et les gigs).
- CRON_SECRET : pas utile tant qu'il n'y a pas de synchro automatique.

### 16 décembre 2026

- Brief initial : nouvel OS des pubs dans `maxkender/vik-ugc-os`, on repart de zéro (l'ancien code reste dans l'historique git).
- Données de l'ancien vik-ugc-os (Supabase `lnytuhsgzkqrkehemasu` : ~1 608 vidéos, 25 000 codes promo, candidatures,
  campagnes Meta) : **gardées intactes**. Le nouvel OS a **son propre projet Supabase** (pas de schéma séparé).
  Proposé : nom `vik-ads-os`, région `eu-west-3` (Paris, comme le QG). En attente du feu vert.
- Code : construit sur une branche ; passage sur `main` seulement à la fin de l'étape 0, après que Max a vérifié
  que plus personne n'utilise les pages publiques de l'ancienne app (`/join`, `/apply`, `/sign`…).
  Le domaine join.vikstudios.com est peut-être branché sur le projet Vercel.
- IA : on garde **Gemini** comme dans le QG (`GEMINI_API_KEY`, `GEMINI_API_KEY_2` en secours optionnel).
- Créateurs : ils restent sur `/createur/gigs` dans l'OS sophia (page en ligne, annoncée sur Slack).
  L'Ads OS fait seulement l'admin, comme le QG aujourd'hui. Déplacement de l'espace créateur plus tard si besoin.
- Sideshift : MCP si plan Premium ou plus, sinon API ; partie laissée pour la fin en attendant la réponse.
- Design : identique au QG (voir CLAUDE.md, section Design). Écrans Pubs visuellement identiques à ceux du QG.
- Périmètre Pubs v1 = la liste du brief. Onglets du QG laissés de côté pour l'instant : Pilotage, Campagnes,
  Résultats, Coach, Photos, Tests, Enregistreur (à rajouter si Max le demande).

- Marque posée dès l'insertion de la créa (`prepare(..., marque)`) : origine, `props.job` et `props.monteur` à l'état `prepa`.
  Si la génération est coupée (limite Vercel 300 s), le monteur la prend quand même après 6 min. Cause du blocage de ARTURA_reaction_b1_fr_v3.
- Générations en fond : Décrire, Depuis un type, D'après une pub, Copie fidèle envoient `fond: true`. La route crée un job
  `ads_jobs` (kind `generation`, statut en_cours → fini / erreur / annule) et travaille dans `after()` ; la page peut être quittée.
  Panneau « n générations en cours » en bas à droite sur toutes les pages (`src/components/app/en-fond.tsx`), avec Annuler et Voir.
  Annuler : job `annule` + créas du job (`props->>job`) jetées, sans leçon pour le monteur. Migration `generations_fond` (statut annule).
- Copie fidèle refaite (la 1re version ne reprenait que le découpage : images, son et mise en page venaient d'un format).
  Gemini (`decouper`, cache `.decoupe2.json`) juge chaque plan : `app` → notre démo (nos enregistrements, un passage différent par plan),
  `reutilisable` → la vidéo d'origine au même moment, son texte caché (masque couleur de sa boîte, ou flou), `a_refaire` → image du même
  genre via Pinterest (`imageSimilaire`, asset tag « fidele », droits à vérifier). Notre texte va dans la zone d'origine, même style, même taille.
  Nouveau style de plan `copie` (renderer/src/styles/Copie.tsx), son d'origine de la pub (`props.fidele.son = "original"`, `musique_brute` :
  pas de silence coupé, `#son` pour ne pas confondre avec la vidéo). Pas d'outro, pas de monteur (il réécrivait les textes).
  Textes : la phrase d'origine, seul ce qui est propre au concurrent change. Test du moteur : cas `copie` ajouté (9/9).
- Choix de la pub (D'après une pub, Copie fidèle) : concurrents en pastilles, vignettes 9:16 lues au survol (les plus durables d'abord,
  toutes les pubs, 24 par 24), aperçu de la pub choisie avec le son (`ChoixPub` dans generator.tsx). Remplace la liste déroulante.
- File de générations : une ligne `ads_jobs` kind `generation`, statut `file`, avec `resultat.demande` (corps de `/api/pubs/gen`)
  est reprise par `/api/pubs/worker` (appelé par Railway) puis lancée en fond (`src/lib/gen/generation.ts`). Sert à relancer
  une génération depuis la base sans passer par l'app.
- Page qui plante (17/12) : `src/app/(app)/error.tsx` et `src/app/global-error.tsx` affichent l'erreur exacte et la gardent
  dans `ads_reglages` (clé `erreur_page` : message, pile, page). Cause trouvée : l'aperçu de l'éditeur réappliquait le montage
  d'une copie fidèle avec des fonds « orig » / « rec:id » non résolus ; `renderProps` renvoie maintenant `liens` (référence → lien signé).
- Depuis un type (17/12, demande de Max) : pour les formats à réaction, choix de l'émotion (amazed, shocked, excited, sad-wtf,
  happy, crying), de la personne (femme/homme) et d'un clip précis (`reaction_tags` / `reaction` → `prepare`). Musique : catégories
  en pastilles + liste des morceaux à écouter (▶) et à imposer (`son`). `src/components/pubs/choix-serie.tsx`.
- Format `ugc-texte` « UGC sans voix + gros texte » : 1 plan de réaction (7 s, coupé à la longueur du clip), texte centré
  taille 1,6 en contour, sans démo ni fin. La recette accepte `outro: false` et `texte` (réglage par défaut des créas).
- Page qui plante après une mise en ligne (anciens morceaux de code disparus) : rechargement automatique une fois.
- Vraie cause des plantages (17/12) : les mises à jour en direct (realtime) n'envoient pas `props` quand il n'a pas changé
  (jsonb « TOAST ») ; le store remplaçait la ligne et `props` devenait vide → « reading 'traduction' ». Le store fusionne
  maintenant avec la ligne déjà là, et les cartes lisent `props ?? {}`.
- Modifs : un seul champ « Demander une modif… » sur chaque carte. Monteur branché → c'est lui (demande prioritaire, ajoutée
  s'il travaille déjà, possible pendant le rendu) ; sinon Gemini comme avant. La dernière note du monteur est visible sur la carte.
  Pour une copie fidèle, il peut changer les fonds (`asset:<id>` d'`images_dispo`, les tableaux) et enlever le flou (`masques: []`).
- Texte des vidéos (17/12, demande de Max) : réglage `police` (classique = façon Instagram, moderne, fort, machine, éditeur,
  néon ; polices libres @fontsource dans renderer et aperçu), `interligne`, `lettres`, et le fond (« Fond blanc », « Fond noir »,
  « Sans fond », « Contour »). Dans l'éditeur, appliqué à toute la créa. Tests renderer « polices » et « neon ».
- Consignes permanentes au monteur Claude : champ « Consignes au monteur Claude » sous le bloc Créer (`ads_reglages`
  « consignes_monteur »), envoyées dans son contexte (`consignes_permanentes`) et appliquées à chaque créa.

## Constats de la lecture du code (16 décembre 2026)

- QG Pubs = une page `/pubs` à 11 onglets (`?app=&onglet=`) + `/concurrents`. ~7 500 lignes + ~4 300 de socle commun.
  IA : Gemini partout ; ElevenLabs (voix), Apify, fal, Meta (Ad Library, Marketing API), GitHub (enregistrement Artura).
- Les migrations du QG ne décrivent pas toute la base réelle (ex. `gen_creas.rendu_job`, `rendu_claim`) :
  le schéma de l'étape 1 sera repris de la base réelle.
- Stockage Pubs du QG : bucket `creas` ≈ 5,9 Go (assets 4,8 Go, gen 0,6 Go, veille 0,5 Go) → plan Supabase Pro nécessaire.
- `qg-vik.vercel.app` est écrit en dur à 3 endroits (worker, enregistrement) : à remplacer par l'adresse de l'OS.
- Gigs (OS sophia) : tables `gigs`, `gig_createurs`, `gig_livraisons`, `gig_signatures`, `gig_questionnaires`,
  bucket `gigs`, RPC `gig_decider` (service_role) qui crée le bonus. Avenant `AVENANT_VERSION = "v1"` dupliqué
  en TypeScript et en SQL. Contrôle des vidéos uniquement dans le navigateur. Aucune trace de Sideshift.
- Proxy de cette session : seuls Supabase, Vercel, ElevenLabs, RevenueCat et Stripe sont injectés.
  Pas de Meta, Apify, fal, Brevo ni Gemini. Le connecteur Apify ne se connecte pas.

## À faire par Max

- [ ] Supprimer les 14 Edge Functions de l'ancien projet (Supabase → Edge Functions) et vider les anciens buckets.
- [x] Plan Supabase Pro (déjà actif).
- [x] Clés secrètes Supabase du QG et de l'OS dans le formulaire sécurisé (étape 2).
- [x] `REVENUECAT_KEY_ARTURA` (16/12). [ ] Les autres apps si besoin : `REVENUECAT_KEY_<APP>` pour les revenus par app (comme dans le QG), `APPLLAMA_*` si besoin.
- [x] Vercel : `META_ADLIB_TOKEN` renouvelé (16/12) (expiré, la recherche Facebook renvoie une erreur ; les visuels Apify marchent).
- [ ] Vercel : `TIKTOK_ACCESS_TOKEN` pour lire les comptes TikTok Ads.
- [ ] GitHub : `GITHUB_TOKEN` doit pouvoir lancer les workflows du dépôt vik-ugc-os (enregistrement Artura, rendu GitHub).
- [ ] Clés dans Vercel (projet vik-ugc-os), au fil des étapes : `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `ALLOWED_EMAILS`, `GEMINI_API_KEY`, `META_ADLIB_TOKEN`,
  `META_ACCESS_TOKEN`, `APIFY_TOKEN`, `FAL_KEY`, `ELEVENLABS_API_KEY`, `GITHUB_TOKEN`, `OS_SUPABASE_URL`,
  `OS_SUPABASE_SECRET_KEY`, `RENDER_WORKER_SECRET`.
- [x] Railway (étape 4, fait le 16/12) : service depuis ce dépôt, Dockerfile `renderer/Dockerfile` construit depuis la racine,
  variables `QG_URL=https://vik-os-ads.vercel.app`, `RENDER_WORKER_SECRET`, `RENDER_CONCURRENCY=3`.
- [ ] Sideshift : quel plan ?
- [ ] Monteur Claude Code : sur ton ordi `claude setup-token`, puis Railway → service → Variables →
  `CLAUDE_CODE_OAUTH_TOKEN` = le jeton (jamais dans le chat). Optionnel : `MONTEUR_MODELE=sonnet` pour économiser le quota.
- Éditeur : choix de la musique avec écoute (▶ sur chaque piste, par catégorie) ; la piste choisie joue dans l'aperçu en direct avant d'enregistrer.
- Enregistrements d'Artura (Mac de GitHub, gratuit car dépôt public) : 10 parcours par langue écrits par `.github/maestro/parcours.py`
  (œuvre du jour, fil, 3 leçons dont une avec zoom, 2 recherches d'artiste, test des cartes de l'accueil, widget, explorer).
  Réinstallation avant chaque parcours (leçon gratuite du jour libre, pas de paywall). Graine = semaine : œuvres et recherches changent.
  Tags d'asset = nom du parcours. Lancement auto chaque lundi (cron `/api/cron/demos`) : fr, en + une langue qui tourne.
  Pas filmables sans Pro : quiz, jeux (il faudrait un drapeau Debug « -demoPro » dans Artura, à demander à Adrien).
  Les fichiers Maestro n'avaient jamais été copiés du QG : le travail n'avait jamais tourné depuis l'OS.
- Éditeur, copie fidèle : chaque plan copié montre son texte d'origine (la timeline les appelait « Démo écran » avec un champ vide).
  Le changer cache l'original sous un masque (couleur de sa boîte ou flou) ; le remettre à l'identique enlève le masque.
- Copie fidèle, écran verrouillé : un plan copié peut être refait en vrai écran verrouillé (`ecran: "lockscreen"` : heure, date,
  widget « Mot\nDéfinition ») sur un nouveau tableau, au lieu de l'image nue avec un petit texte. Bouton « Écran verrouillé » dans l'éditeur.
  Le monteur doit l'utiliser dès qu'il change le fond d'un plan d'écran verrouillé, et ne change que ce qui est demandé (apparence des plans gardée).
- Page périmée : une page ouverte avant une mise en ligne gardait l'ancien code (bugs déjà corrigés, aperçu faux).
  `NouvelleVersion` compare la version de la page à `/api/version` (commit Vercel) chaque minute et au retour sur l'onglet :
  rechargement automatique si aucune fenêtre d'édition n'est ouverte, sinon bouton « Recharger ».
- Éditeur, copie fidèle : le champ Accroche et le texte du plan d'accroche copié sont liés (changer l'un change l'autre et l'aperçu).
- Réaction rallongée au-delà de sa vidéo : la vidéo ralentit (jusqu'à ×0,7) puis boucle, au lieu de rester figée (clip_secondes, Reaction.tsx).
- Enregistrements Artura mis en pause à la demande de Max : passage annulé, cron du lundi retiré de vercel.json (code gardé).
- Convertisseur TikTok / Insta → mp3 : dans l'éditeur, sous « Importer un son », « Son d'un lien TikTok / Insta » (vidéo, page son TikTok ou Reel).
  Le son est récupéré par Apify (son-lien.ts) et choisi pour la créa ; s'il n'est pas déjà en mp3, le serveur de montage le convertit
  (ffmpeg, étape « convertir » de /api/pubs/job, action « converti »), l'ancien fichier est gardé dans meta.avant_mp3.
- Bovary : 3 enregistrements d'écran de Max ajoutés (fil, quiz, sprint, `assets/bovary/enregistrements/manuel-2026-12-17/`).
  4 créas « écran verrouillé » façon Proust (lot proust-1217) clonées de BOVARY_lockscreen_h1 : 4 accroches de Max, 8 mots rares chacune,
  tableaux sombres différents, musiques classiques différentes (Thaïs, Clair de lune, Träumerei, Gymnopédie), son d'origine remplacé.
- File de génération : action « son_lien » (lien TikTok / Insta + créa optionnelle) pour importer un son sans passer par l'écran.
- Réaction : réglage texte `voile` (0 à 0,6), voile noir sur la vidéo pour lire le texte ; 0,3 par défaut pour « UGC gros texte ».
- Proust Bovary : accroche agrandie (taille 0,038) et centrée (cadre 0,16–0,84, mi-hauteur), comme la pub Proust.
- Toutes les créas : rangée « Langue » en pastilles (choix retenu par app), badge de langue sur chaque carte, étapes à 0 masquées, verdict et « Avec dépense » masqués tant que rien n'est chez Meta. Bibliothèque : langue en pastilles, formats sans pub masqués.
- Traduction : la pub est adaptée au pays (la langue dont elle parle devient la langue cible, auteurs et références locaux, mots d'écran d'accueil remplacés par des mots rares de la langue cible). Les 3 traductions DE/ES/IT de ugc-texte_b1 corrigées et relancées.
- Éclaireur de formats (`/eclaireur`, table `ads_eclaireur`) : à la demande seulement (bouton Chercher, pas de cron). Apify ramène Facebook (phrase exacte, pubs actives ≥ 21 j ou ≥ 3 variantes, pubs d'apps seulement, 3 niches au hasard ou les mots donnés) et TikTok Top Ads (mot « app », 2 pays, installations ou secteurs d'apps) ; 1 pub par annonceur, 12 FB + 10 TT max. La recherche est un `ads_jobs` kind `eclaireur` lancé par `/api/pubs/worker` ; chaque pub est copiée dans `creas/veille/` puis lue par Gemini (2 à la fois) : nom, structure, pourquoi, nouveau ou non, note, recette. Boutons : Ajouter à mes formats (ads_formats + veille), Essayer pour une app (D'après une pub), Pas pour nous.
- Idées et Nouvelle : bloc « Exemple, musique, plans » (lien Facebook/TikTok/Reel importé dans la veille par `pub-lien.ts` puis repris comme « D'après une pub » ; musique choisie, importée ou tirée d'un lien ; plans un par ligne) et micro pour dicter (reconnaissance vocale du navigateur). Colonnes `ads_idees.exemple/musique/plans`.
- Format « Photos qui défilent » (`defile-photos`, d'après le TikTok de Sophia) : style montage `look: "diapo"` (coupes nettes à rythme fixe, photos dans un cadre 4:3/1:1/4:5/3:4/plein sur une couleur, accroche au centre en contour de couleur). Réglages texte `couleur`, `contour`, `photo`, `fond_couleur` (rythme dès 0,2 s). Dans « Depuis un type » : recherche Pinterest → catégorie `pin-<recherche>` (`photosPinterest`, Gemini écarte texte/filigrane/nudité), couleurs, cadre, vitesse, taille. Pub par lien en file : `ads_jobs` kind `pub_lien`.
- Format « Explainer illustré » (`explainer-illustre`, d'après la pub Blinkist 1127757959704473) : style `explainer` (renderer/src/styles/Explainer.tsx : scènes en fondu, zoom lent, lueur orange, lignes d'écran, grain, sous-titres mot par mot en Noto Serif). `src/lib/gen/explainer.ts` : Gemini écrit 9 à 13 scènes (voix + image en anglais), personnage de référence par app (asset `explainer-perso`, clé = style + perso imposé), Nano Banana dessine chaque scène (4 à la fois) dans `gen/explainer/<crea>/`, ElevenLabs `with-timestamps` donne les mots → `props.explainer`. Fait dans `prepare` (4 vidéos max, 2 à la fois). Voix « Auto » = une voix de narration du compte. Test prod Photos qui défilent OK.
- Nouveaux styles : `chat` (conversation WhatsApp iOS, une ligne par message, « > » = envoyé par moi, « écrit… » avant les messages reçus ; Chat.tsx) et `notes` (note iPhone : 1re ligne titre, « - » puces, « mot : définition » en gras ; Notes.tsx). Tweet sans image : centré, plus gros, date et compteurs. `props.avatar` (chemin stockage) = photo de profil du tweet ou du contact (avatars Bovary dans `assets/bovary/avatars/`, tirés de nos vidéos UGC). Formats `chat-whatsapp`, `note-iphone` et `tweet-seul` (statiques, sans musique ni fin), `ugc-demo` (réaction + démo d'un seul plan : recette `demo: "un_plan"` → démo filmée en physique si l'app en a, sinon enregistrement plein cadre). writeTexts écrit de vraies conversations et notes pour ces formats. Explainer : images plein cadre sans bande vide.
- Lot bovary-1217b / artura-1217b (17 déc.) : 2 conversations « c'est fini entre nous » (Lucas, Camille), tweet « pusillanime » statique + vidéo avec démo, note « 4 mots » (mots seuls / avec définitions), UGC + démo un plan Bovary (« la langue n'est pas morte », enregistrement plein cadre, pas de démo filmée Bovary) et Artura (« j'ai trouvé une solution », démo filmée IMG). Textes des pubs et légendes organiques : `docs/textes-pubs-1217.md`. Rien n'est posté.
- Accroches écrites par l'IA coupées à 160 caractères : limite passée à 400 (les longs textes UGC de Max étaient tronqués).
- Bovary lancé en génération : UGC gros texte ×2 (Douce France ; Great Gig à poser par Max avec le lien TikTok, provisoirement Amélie),
  réaction → démo (enregistrements Bovary, Passacaglia), histoires ×2.
- Statiques WhatsApp : plan `statique: true` (style chat, tout le fil d'un coup, sans « écrit… »), format `chat-whatsapp-statique` ; BOVARY_chat_fini1/2_statique_fr. Statique = l'aperçu jpg de la créa.
- Assets : page à part dans la barre (`/assets`, sélecteur d'app ; l'ancien onglet de Pubs y renvoie). Son depuis un lien : TikTok, Reel Instagram ou pub de la bibliothèque Facebook (sa vidéo, convertie en mp3 par le serveur de montage), bouton « Depuis un lien » dans Sons.
- ARTURA_ugc-demo_solution_fr refaite : texte sans fond (contour, centre), sans fin, démo filmée bien verticale (IMG_7958) en 3 passages coupés net et accélérés ×1,3 (fil, tableau et détail, quiz) via `props.montage`.
- Lot artura-1217c (17 déc.) : 28 tableaux Artura en assets (`artura:<slug>`, tags oeuvre/fond). Formats `ecran-tableaux-demo` (accroche sur un tableau → 9 écrans verrouillés d'1 s → démo, rythme Proust), `ugc-ecran-tableaux-demo` (réaction → écrans → démo), `accueil-tableaux-demo` (widget d'écran d'accueil → démo). Créas : prof d'histoire de l'art, « rêve des amoureux de l'Art », « nouvelle MAJ iPhone », date au musée, histoire de la Joconde volée (refaite, avec démo), défilé photos h4 en 9:16 avec la musique du TikTok Sophia. Démo filmée IMG_7958 = interface en anglais (la QA le signale).
- Pub par lien : un carrousel photo TikTok est importé image par image (`veille/<id>-<n>.jpg`) avec son son (`veille/<id>.mp3`).
- « Moi quand qqn me parle d'Art » (TikTok gerardomejiaam) : pas d'images de la célébrité, notre UGC réaction + même son, texte noir contour blanc, « grâce à l'appli Artura ». « Mon rêve à moi » (studyavec_lea) refait pour Artura et Bovary en photos qui défilent derrière un bloc de texte, même son.
- Écran verrouillé (formats tableaux → démo) : même fond d'écran tout du long, le tableau du jour est dans le widget (`vignette: "asset:id"` dans `props.montage`, rendu par LockScreen), coupes sèches sans fondu ni apparition. Widget d'écran d'accueil réel : coupes sèches aussi (plus de fondu ni de zoom).
- Photos qui défilent : réglage `voile` (noir derrière le texte) pour les longs textes (« Mon rêve »).
- Un seul endroit pour les créas : l'onglet **Créas** (ex « Toutes les créas »), filtres À valider · Gardées · En test · Non performantes · Arrêtées · Jetées · Toutes ; s'ouvre sur À valider s'il y en a (`?etape=`). À valider = les cartes vidéo du générateur (Garder, modifier, itérer, traduire, jeter). Le générateur ne garde plus les vidéos : une ligne « N en montage · N à valider · N gardées → Voir dans Créas ».
- B-roll dans les montages : éditeur › « B-roll » (catégories, survol = lecture, clic = plan ajouté après le plan choisi, ou remplacé si c’est déjà un B-roll). Plan = `{base:-1, copie:{masques:[],style:"blanc_contour"}, fond:{type:"video",url:"asset:<id>"}, debut, duree, texte}` (rendu par Copie). Le monteur Claude reçoit `broll_dispo` (par catégorie) et la forme du plan.
- Générateur : « N à valider » et « N gardées » sont cliquables et ouvrent Créas sur le bon filtre (`?etape=`, suivi même si l’onglet est déjà ouvert).
- Assets : onglet **B-roll** (vidéos taguées `b-roll`, rangées à part des Vidéos, une catégorie par plan).
- B-roll importé (lot `broll-1217`) : 1 vidéo Drive de 26 min découpée en 249 plans (30 i/s, sans son, 407 Mo, `assets/commun/broll/`), triés en 15 catégories : fitness, cuisine, cocooning, ville, bain, mode, travail, café, soin, lecture, voyage, maison, silhouette, nature, couple. Communs à toutes les apps.
- Styles d'après les pubs Blinkist (17 déc.) : `affiche` (Affiche.tsx, façon « Explained Like You're 5 » : fond illustré dessins sur les bords, titre Fredoka, sous-titre rouge, paragraphe ; texte = titre\nsous-titre\nparagraphe), `liste` (Liste.tsx, looks `carte` = titre + sous-titre + « Jour 1. … » en 2 colonnes, « | 2 min » = durée + défilement ; `bandeau` = « me: idk how bro… » bande blanche + liste numérotée sur noir ; `pile` = lignes empilées sur des images en coupe sèche, `rythme`), `cinetique` (Cinetique.tsx : une ligne = un écran, « / » = retour, *mot* = grand, mots colorés un par un sur tableaux assombris). Formats `affiche-eli5` (statique), `affiche-eli5-video`, `liste-bro` (2e plan = `props.texte2`), `liste-jours`, `cinetique`. Fonds affiche générés (ElevenLabs, ~1,7 ct) : assets tag `fond-affiche`.
- Blinkist (lot blinkist-1217) : chaque créa garde la musique d'origine de sa pub (mp3 tiré de veille/<id>.mp4, assets « Son de la pub Blinkist · xxxx », tag blinkist). Listes : texte agrandi (bandeau 52/56, pile 56, carte 2 colonnes calée sur la hauteur, 30–40).
- Vocabulary (pub 1776756383364368) : 5 créas Bovary lot vocab-1217 (BOVARY_lockscreen_broll1..5_fr) = intro B-roll fille (lecture/cocooning/café, 3 s, boîte blanche « Si tu …, Bovary a sa place sur ton écran de verrouillage. ») puis écran de verrouillage façon Proust (mots qui défilent) ; son d'origine de la pub (asset « Son de la pub Vocabulary · 4368 »). Rendu : un seul serveur, les vidéos passent une par une.
- Écran verrouillé refait (montage, `ecran: lockscreen`) : le code impose le même fond que le 1er écran, chaque écran = le jour suivant avec une heure différente (plan.ts), widget affiché d'emblée (anim « aucune », plus de fondu) ; coupes sèches. Accroche du 1er plan : durée = temps de lecture (≈ 0,85 × temps de lecture : mots ÷ 3,3 + 0,8 s). Bovary proust1-4 et broll1-5 + Artura ecran-demo refaits.
- Temps de lecture (plan.ts) : affiche vidéo = 0,8 × lecture + 1 s, liste « pile » 0,9× / « bandeau » 0,6× (+0,5 s), cinétique 1,1× + 1 s, story 0,75× + 2 s (max 24 s) ; le splash de fin n'arrive plus avant la fin de la lecture.
- Fonds « Nuance » (zip de Max, 30 peintures XIXe 9:16, 15 scènes × cadrage large/serré) : ads_assets tags nuance+fond, `assets/commun/nuance/`, catégorie d'images `nuance` (choisissable comme fonds dans « Depuis un type »). Pas taguées « tableau » (ce ne sont pas de vraies œuvres). Mises en fond d'écran verrouillé des 9 Bovary lockscreen (broll1-5 : Nuance 1,3,7,9,11 ; proust1-4 : 13,15,17,21).
- Éditeur de créa (17/12) : changer la musique marchait côté serveur (testé sur une copie de broll1 : base + rendu OK), mais fermer l'éditeur sans « Re-rendre » (clic à côté, Annuler) perdait le choix sans rien dire. Désormais, fermer avec des changements demande « Les garder et re-rendre ? ».
- Bovary lockscreen broll1-5 (17/12) : musiques Proust (Clair de lune, Amélie, Mariage d'amour, Träumerei) + « Vienna · Billy Joel (piano) » (asset 6ac558e8, tags musique/proust/tiktok, tiré du TikTok @tombolopiano via pub_lien puis ffmpeg). La clé Apify n'est que sur Vercel : depuis la session, passer par un job pub_lien.
- Traduction Artura en 13 langues (21/12) : les 10 meilleures créas FR (originaux intacts) × it, hu, de, es, el, fi, ja, nl, sv, nb, sk, lv, en (US) = 130 créas `origine 'traduire'`, nom `_fr` → code langue, statut `rendu`. Titres d'œuvres officiels courts, noms d'artistes, années, Artura, App Store gardés. Tout le texte visible traduit (widgets, jours, dates, icônes, listes, fins).
  - Leçon : une créa avec `asset_id` passe en `gardee` au rendu (worker : `asset_id ? "gardee" : "rendu"`) ; pour rester en `rendu`, pas d'asset_id.
  - Polices : `fonts-noto-cjk` sur le serveur de montage pour le japonais ; replis de plan.ts pour les écrans sans capture dans la langue (écran d'accueil dessiné, la vraie capture n'existe qu'en FR).
  - Grec en capitales sans accents (ΣΤΑΜΑΤΑ, pas ΣΤΑΜΆΤΑ) : à écrire tel quel dans la 1re ligne.
  - Liste : taille auto pour que les titres longs tiennent (le FR d'origine était coupé aussi) ; widget d'écran d'accueil ajusté.
  - Aide au rendu depuis la session : worker local (job `en_cours`, jeton en variable de shell, RENDER_CONCURRENCY=2) ; 1 onglet Chromium par vidéo obligatoire (RENDER_PAR=1), sinon dock / widget vides sur les écrans floutés (backdrop-filter). Railway rend juste.
  - Limites : la démo filmée (fin de ecran-demo / accueil-demo) reste en anglais (seuls fr/en filmés) ; certains sous-titres de liste passent à 2 lignes (de « Tag », nl « dag ») ; coupures de lignes japonaises un peu libres.
- Créas Meta US Artura (30/12, lot `us-1230`, langue `en-US` pour passer l'index unique (app, langue, mot) des traductions `en` ; slice(0,2) reste `en`). 6 vidéos gardées (= « prêt ») avec accroche, durée et note QA dans `ads_assets.meta` et `props.qa` : ELI5 gagnante (identique, affiche raccourcie `durees {"0":25}` pour finir sous 30 s), homescreen h1 (6 œuvres, `durees {"1":10}`), histoire x (texte réécrit en anglais US, une seule promesse, « Try it free »), écran démo prof (outro ajoutée au montage `{base:3}` pour l'appel à l'action), + 2 nouvelles : ELI5 « How to sound smart in front of any painting » (nouveau fond ElevenLabs Vermeer / Hokusai / Monet) et homescreen h11 « This widget made me the art person in my friend group ». Musiques d'origine gardées (accord de Max).
  - Écran verrouillé en 9:16 : date, heure et widget descendus de 60 px (la date sortait de la zone sûre des 250 px du haut).
  - Rendu local depuis la session : le worker Railway reprend un job silencieux > 2 min et change son jeton (« Travail inconnu ou terminé ») ; pinger sans trou, ou laisser Railway rendre. Le serveur passe le job en `fini` quand il n'y a plus rien à rendre.
  - Déposer un fichier sans clé de stockage : `envoi_rendu` d'une créa réservée donne un lien d'envoi signé (chemin horodaté, sans collision), puis `liberer`.
