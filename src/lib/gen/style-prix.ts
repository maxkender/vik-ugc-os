/** Prix d'une seconde de Veo « fast » sans le son chez fal.ai (page tarifs, décembre 2026). */
const PRIX_SECONDE = 0.1;
export const dollars = (secondes: number) => `${(secondes * PRIX_SECONDE).toFixed(2).replace(".", ",")} $`;
