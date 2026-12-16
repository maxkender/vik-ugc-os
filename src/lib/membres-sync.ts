import "server-only";
import { allowedEmails } from "@/lib/allowed";
import { MEMBERS, type Who } from "@/lib/members";
import { adminDb } from "@/lib/sync/admin";

let done: Promise<void> | null = null;

/**
 * Tient la liste blanche (allowed_emails) à jour depuis ALLOWED_EMAILS et crée les 2 comptes s'ils manquent.
 * Appelée avant chaque connexion ; ne tourne qu'une fois par serveur. Les emails ne sortent jamais du serveur.
 */
export function syncMembres(): Promise<void> {
  done ??= (async () => {
    const allowed = allowedEmails();
    const rows = (Object.keys(allowed) as Who[]).map((who) => ({
      email: allowed[who]!,
      short: who,
      name: MEMBERS[who].name,
      color: MEMBERS[who].color,
    }));
    if (!rows.length) return;
    const db = adminDb();
    const { error } = await db.from("allowed_emails").upsert(rows, { onConflict: "short" });
    if (error) throw new Error(error.message);
    const { error: e2 } = await db.rpc("qg_ensure_accounts");
    if (e2) throw new Error(e2.message);
  })().catch((e) => {
    done = null; // on réessaiera à la prochaine connexion
    console.error("Liste blanche :", e instanceof Error ? e.message : "erreur");
  });
  return done;
}
