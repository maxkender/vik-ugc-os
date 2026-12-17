import { NextResponse } from "next/server";

/** La version de l'OS en ligne (le commit déployé), pour qu'une page ouverte depuis longtemps sache qu'elle est périmée. */
export async function GET() {
  return NextResponse.json({ version: process.env.VERCEL_GIT_COMMIT_SHA ?? "dev" }, { headers: { "Cache-Control": "no-store" } });
}
