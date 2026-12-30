/** Prix d'une seconde de Veo « fast » sans le son chez fal.ai, et d'une image Nano Banana (constatés en décembre 2026). */
const PRIX_SECONDE = 0.1, PRIX_IMAGE = 0.04;
const dollars = (n: number) => `${n.toFixed(2).replace(".", ",")} $`;
export const prixVideo = (secondes: number) => dollars(secondes * PRIX_SECONDE);
/** Les 3 premières images, avec l'analyse de la pub par Gemini. */
export const prixProposer = dollars(0.25);
export const prixImages = (n: number) => dollars(n * PRIX_IMAGE);
