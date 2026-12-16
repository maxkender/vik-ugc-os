@AGENTS.md

# Ads OS · Vik Studios

À lire au début de chaque session, avec `docs/memoire.md` (journal des décisions et état du projet).
Réponds en français, court et clair. Montre le plan avant chaque étape ; à la fin de chaque étape,
lance l'app en local, vérifie qu'elle marche, mets `docs/memoire.md` à jour, commit et push.

## But

L'OS des pubs de Vik Studios : créer, monter et suivre les pubs des apps (Artura, Bovary, Sophia, Nutria…)
et piloter les créateurs UGC. Il remplace l'ancien vik-ugc-os (Vite) et reprend la partie Pubs du QG.

## Stack

- Next.js 16 (App Router, `src/proxy.ts` à la place du middleware), React 19, TypeScript strict.
- Tailwind v4 (pas de fichier de config, tout dans `src/app/globals.css`), shadcn (style radix-nova), Lucide.
- Supabase : un projet dédié à l'OS (nouveau, voir mémoire). pnpm. Hébergement Vercel (vik-ugc-os.vercel.app).
- Moteur de montage Remotion dans `renderer/`, worker séparé sur Railway (étape 4).

## Sources (lecture seule, jamais modifiées)

- QG : `maxkender/qg-vik` (Supabase `jvptwclrlxiyzahmqbbx`). Partie Pubs : `src/components/pubs`, `src/lib/pubs`,
  `src/lib/gen`, `src/app/api/pubs`, `renderer/`. On clone, on ne supprime rien.
- OS sophia : `maxkender/sophia-os` (Supabase `mbikecieskoobeizixig`). Les créateurs y restent (`/createur/gigs`) ;
  l'Ads OS fait l'admin des gigs en écrivant dans cette base, comme le QG.
- Ancien vik-ugc-os : Supabase `lnytuhsgzkqrkehemasu`. Données gardées intactes, on n'y touche pas.
- `src/lib/supabase/refs.ts` refuse ces 3 projets comme base de l'OS.

## Règles

- Aucun mot de passe ni aucune clé dans le code, la base, le stockage ou les logs. Les clés vont dans Vercel.
  Pour tester en local, les demander une par une avec le formulaire sécurisé, jamais dans le chat.
- Seuls Max et Adrien se connectent (`ALLOWED_EMAILS`, liste blanche `allowed_emails` en base). RLS sur toutes les tables
  (policy « membres : tout » avec `private.is_member()`), le serveur passe par `adminDb()`.
- Rien n'est publié, payé ou envoyé chez Meta, TikTok, Sideshift ou ailleurs sans le oui explicite de Max.
  Le bouton « Lancer ce lot » (pubs créées en pause) n'est construit qu'après son accord.
- Jamais de suppression de données du QG, de l'OS sophia ni de l'ancien vik-ugc-os. Ne pas modifier les dépôts des apps
  (artura, Bovary, sophia…). Ne supprimer aucune table ni donnée sans demander.
- Git : travail sur branche, passage sur `main` seulement avec l'accord de Max.

## Design (identique au QG, ne pas le réinventer)

- Repris tels quels du QG : `src/app/globals.css` (couleurs, rayons, ombres, thème sombre), `src/components/logo.tsx`,
  `src/components/ui` (shadcn du QG), structure de navigation (rail à gauche façon Timestripe, barre en haut sur mobile).
- Fond gris très clair, cartes blanches en verre dépoli (`.glass`), texte presque noir. Thème sombre neutre en option.
  Pas de bleu dominant, pas de dégradé violet.
- Geist pour les titres et le texte, Geist Mono (`.num`) pour les chiffres et les dates.
- Orange (`--now`) uniquement pour « maintenant » (aujourd'hui, semaine en cours) et l'action principale.
- Couleurs des personnes : Max en teal, Adrien en rose, « les deux » en gris.
- Icônes Lucide, jamais d'emoji en icône. Pas de sous-titres explicatifs ni de décoration inutile ;
  des cartes qui ne sont pas toutes identiques.
- Survols subtils, transitions < 150 ms, respect de `prefers-reduced-motion`.
  Dates en français (« mercredi 18 novembre », « S47 ») : `src/lib/dates.ts`.
- Les écrans de Pubs clonés doivent être visuellement identiques à ceux du QG.

## Ordre de construction

0. Base : mémoire, squelette Next 16, connexion Max/Adrien, design et coque du QG.
1. Schéma Pubs (tables `ads_*`, `gen_*`) repris de la base réelle du QG, RLS partout.
2. Copie des données et des fichiers du stockage du QG (lecture seule côté QG).
3. Interface Pubs : bibliothèque de concurrents, assets, formats et recettes, générateur en 3 blocs
   (Décrire, Depuis un format, D'après une pub, Copie fidèle, Itérer ; À valider ; Sources), éditeur, traduction,
   file `gen_creas`, créas gardées, dialogues internes.
4. Moteur de montage Remotion (`renderer/`) + worker Railway.
5. UGC (admin) : fiches créateurs, gigs, vidéos envoyées, avenant (base de l'OS sophia). Sideshift ensuite.
6. Bibliothèques de pubs : Facebook (Meta Ad Library + Apify), TikTok (Creative Center via Apify, comptes TikTok Ads en lecture).
7. À proposer : lots (1 idée → 10 histoires × 6 langues), formats chat rendus par le code, carrousels et images fixes,
   remplacement d'écran, tunnel web quiz → paywall pour Artura.

## Commandes

- `pnpm dev`, `pnpm build`, `pnpm typecheck`, `pnpm lint`.
- `pnpm membres` : remplit la liste blanche depuis `ALLOWED_EMAILS` et crée les 2 comptes (une fois par projet).
