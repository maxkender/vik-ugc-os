import { NextResponse, type NextRequest } from "next/server";
import { allowedEmails } from "@/lib/allowed";
import { COOKIE_APPAREIL, jetonAppareil, lireAppareil, optionsAppareil } from "@/lib/appareil";
import { syncMembres } from "@/lib/membres-sync";
import { supabaseServer } from "@/lib/supabase/server";

/** Appareil déjà reconnu : reconnexion sans écran, puis retour à la page demandée. */
export async function GET(request: NextRequest) {
  const suite = request.nextUrl.searchParams.get("suite") ?? "/";
  const cible = new URL(suite.startsWith("/") && !suite.startsWith("//") ? suite : "/", request.url);
  const who = lireAppareil(request.cookies.get(COOKIE_APPAREIL)?.value);
  const secret = process.env.AUTO_LOGIN_SECRET || process.env.QG_AUTO_LOGIN_SECRET;
  const echec = () => {
    const r = NextResponse.redirect(new URL("/connexion", request.url));
    r.cookies.delete(COOKIE_APPAREIL);
    return r;
  };
  if (!who || !secret) return echec();
  await syncMembres();
  const email = allowedEmails()[who];
  if (!email) return echec();
  const { error } = await (await supabaseServer()).auth.signInWithPassword({ email, password: secret });
  if (error) return NextResponse.redirect(new URL("/connexion", request.url));
  const r = NextResponse.redirect(cible);
  r.cookies.set(COOKIE_APPAREIL, jetonAppareil(who)!, optionsAppareil);
  return r;
}
