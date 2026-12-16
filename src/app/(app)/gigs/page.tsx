import type { Metadata } from "next";
import { AVenir } from "@/components/app/a-venir";

export const metadata: Metadata = { title: "Gigs" };

export default function Page() {
  return <AVenir title="Gigs" etape="étape 5" />;
}
