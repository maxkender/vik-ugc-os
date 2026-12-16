import "server-only";
import { NextResponse } from "next/server";
import { MEMBERS, isWho, type Who } from "@/lib/members";
import { supabaseServer } from "@/lib/supabase/server";

/** Qui parle, avec sa session (donc ses droits) et la clé Gemini. Renvoie une réponse d'erreur sinon. Repris du QG. */
export async function assistantSession() {
  const db = await supabaseServer();
  const { data: auth } = await db.auth.getUser();
  if (!auth.user) return { error: NextResponse.json({ error: "Non connecté." }, { status: 401 }) };
  const { data: profile } = await db.from("profiles").select("id, short").eq("id", auth.user.id).maybeSingle();
  if (!profile || !isWho(profile.short)) return { error: NextResponse.json({ error: "Accès réservé à Max et Adrien." }, { status: 403 }) };
  const apiKey = (process.env.GEMINI_API_KEY_2 || process.env.GEMINI_API_KEY);
  if (!apiKey) return { error: NextResponse.json({ error: "L'assistant n'est pas encore branché : il manque la variable GEMINI_API_KEY dans Vercel." }, { status: 503 }) };
  return { db, me: profile.short as Who, name: MEMBERS[profile.short as Who].name, userId: auth.user.id, apiKey };
}
