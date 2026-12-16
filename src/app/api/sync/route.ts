import { NextResponse, type NextRequest } from "next/server";
import { requireMember } from "@/lib/sync/guard";
import { HISTORY_START } from "@/lib/sync/admin";
import { isSource, runSync, syncStatus } from "@/lib/sync/run";

export const maxDuration = 300;

// GET : ce qui est configuré (jamais une clé).
export async function GET() {
  const denied = await requireMember();
  if (denied) return denied;
  return NextResponse.json(syncStatus());
}

// POST ?source=qonto : un membre demande de rafraîchir une source maintenant.
export async function POST(request: NextRequest) {
  const denied = await requireMember();
  if (denied) return denied;
  const source = request.nextUrl.searchParams.get("source");
  if (!isSource(source)) return NextResponse.json({ error: "Source inconnue." }, { status: 400 });
  // ?since=AAAA-MM-JJ (Meta seulement) : remonter une période plus ancienne, jamais avant le début du suivi.
  const raw = request.nextUrl.searchParams.get("since");
  const since = raw && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? (raw < HISTORY_START ? HISTORY_START : raw) : undefined;
  return NextResponse.json(await runSync(source, "manuel", { since }));
}
