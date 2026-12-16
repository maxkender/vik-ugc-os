# Étape 7 · propositions (rien n'est construit sans l'accord de Max)

Chaque idée part de ce qui existe déjà dans l'OS : générateur, recettes, moteur Remotion, assets, veille.

## 1. Lots : 1 idée → 10 histoires × 6 langues

- Dans le Générateur, un bloc « Lot » : une idée, 10 variantes d'histoire (accroche, déroulé, fin) écrites par Gemini,
  puis traduites dans les langues de l'app (`dev_app_settings.locales`). Soit 60 créas en file dans `gen_creas`, avec le même `lot`.
- Rendu par le worker Railway, validation en grille (garder / jeter par ligne ou par langue).
- **Bouton « Lancer ce lot »** : crée chez Meta (et TikTok plus tard) une campagne et les pubs **en pause**, sur clic de Max seulement.
  À construire uniquement après son oui ; aucune dépense tant que Max ne les active pas dans le Gestionnaire.

## 2. Formats chat rendus par le code

- Nouveaux styles Remotion dans `renderer/src/styles` : conversation iMessage / WhatsApp / DM Instagram, bulles qui apparaissent
  au rythme de la voix ou de la musique, clavier qui tape. Le texte vient de la recette (`ads_formats.recette`), donc traduisible.
- Aucun visuel de marque tiers : des bulles génériques dessinées par le code.

## 3. Carrousels et images fixes

- Rendu d'images par Remotion (`renderStill`) : 1 à 10 cartes 1080×1350 depuis une recette (titre, visuel, preuve, appel).
- Les cartes vont dans `ads_creas` (type image) et dans les assets ; traduction avec le même circuit que les vidéos.

## 4. Remplacement d'écran

- Sur une pub de la veille (Facebook ou TikTok) : repérer l'écran de téléphone (Gemini, boîte englobante par plan),
  y incruster une démo de notre app (Assets › Démos de l'app) avec Remotion, suivi image par image si le téléphone bouge.
- Usage : recréer une structure qui marche chez un concurrent avec notre produit, sans reprendre ses visuels.

## 5. Tunnel web quiz → paywall pour Artura

- Une page web hors App Store : quiz de 6 à 8 questions (goûts en art, objectif), résultat personnalisé, puis paywall Stripe
  ou lien App Store avec l'offre. Les pubs pointent vers le quiz ; on mesure quiz → achat sans dépendre de SKAdNetwork.
- Hébergé à part (sous-domaine Artura), jamais dans le dépôt de l'app. Paiement réel seulement après le oui de Max.

## Questions à trancher

- Sideshift : plan (Premium ou plus → MCP, sinon API) avant de brancher les créateurs Sideshift.
- TikTok Ads en écriture (création de pubs en pause) : même règle que Meta, sur oui explicite.
