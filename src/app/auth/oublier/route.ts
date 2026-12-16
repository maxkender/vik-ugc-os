import { NextResponse } from "next/server";
import { COOKIE_APPAREIL } from "@/lib/appareil";

/** Déconnexion volontaire : l'appareil n'est plus reconnu (sinon on serait reconnecté aussitôt). */
export async function POST() {
  const r = NextResponse.json({ ok: true });
  r.cookies.delete(COOKIE_APPAREIL);
  return r;
}
