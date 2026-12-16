/**
 * Projets Supabase qui ne sont PAS la base de l'OS des pubs.
 * - L'OS sophia (créateurs) se lit et s'écrit seulement par son client dédié (src/lib/os).
 * - Le QG et l'ancien vik-ugc-os ne servent que de sources à copier, en lecture.
 */
export const FORBIDDEN_REFS: Record<string, string> = {
  mbikecieskoobeizixig: "l'OS sophia",
  jvptwclrlxiyzahmqbbx: "le QG",
  lnytuhsgzkqrkehemasu: "l'ancien vik-ugc-os (données gardées intactes)",
};

/** Lève une erreur si l'adresse pointe vers une base interdite. */
export function assertOwnProject(url: string) {
  const hit = Object.keys(FORBIDDEN_REFS).find((ref) => url.includes(ref));
  if (hit) throw new Error(`Refusé : cette adresse est celle de ${FORBIDDEN_REFS[hit]}. L'OS des pubs a son propre projet.`);
}
