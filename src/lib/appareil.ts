import { createHmac, timingSafeEqual } from "node:crypto";
import { isWho, type Who } from "@/lib/members";

/** Cookie « cet appareil est à Max (ou Adrien) » : signé avec AUTO_LOGIN_SECRET, impossible à fabriquer sans lui. */
export const COOKIE_APPAREIL = "os-appareil";
export const DUREE_APPAREIL = 400 * 24 * 3600;

const secret = () => process.env.AUTO_LOGIN_SECRET || process.env.QG_AUTO_LOGIN_SECRET || "";
const signe = (who: string) => createHmac("sha256", secret()).update(`appareil:${who}`).digest("hex");

export function jetonAppareil(who: Who): string | null {
  return secret() ? `${who}.${signe(who)}` : null;
}

export function lireAppareil(valeur: string | undefined): Who | null {
  if (!valeur || !secret()) return null;
  const [who, sig] = valeur.split(".");
  if (!isWho(who) || !sig) return null;
  const a = Buffer.from(sig), b = Buffer.from(signe(who));
  return a.length === b.length && timingSafeEqual(a, b) ? who : null;
}

export const optionsAppareil = { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/", maxAge: DUREE_APPAREIL };
