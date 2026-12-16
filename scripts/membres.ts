/**
 * (La connexion le fait déjà toute seule : src/lib/membres-sync.ts.)
 * Remplit la liste blanche (allowed_emails) depuis ALLOWED_EMAILS et crée les 2 comptes.
 * À lancer une fois après la création du projet Supabase, avec les variables dans l'environnement :
 *   NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, ALLOWED_EMAILS
 * Les emails ne sont jamais écrits dans le code ni affichés.
 */
import { createClient } from "@supabase/supabase-js";
import { MEMBERS, parseAllowedEmails, type Who } from "../src/lib/members";
import { assertOwnProject } from "../src/lib/supabase/refs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SECRET_KEY_2;
if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL et SUPABASE_SECRET_KEY sont requis.");
assertOwnProject(url);

const allowed = parseAllowedEmails(process.env.ALLOWED_EMAILS);
const rows = (Object.keys(allowed) as Who[]).map((who) => ({
  email: allowed[who]!,
  short: who,
  name: MEMBERS[who].name,
  color: MEMBERS[who].color,
}));
if (rows.length !== 2) throw new Error("ALLOWED_EMAILS doit contenir les 2 emails (max:…,adrien:…).");

const db = createClient(url, key, { auth: { persistSession: false } });
const { error } = await db.from("allowed_emails").upsert(rows, { onConflict: "short" });
if (error) throw new Error(`Liste blanche : ${error.message}`);
const { data, error: e2 } = await db.rpc("qg_ensure_accounts");
if (e2) throw new Error(`Comptes : ${e2.message}`);
console.log(`Liste blanche à jour (2 membres). Comptes créés : ${data}.`);
