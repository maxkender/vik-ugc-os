import type { Metadata } from "next";
import { AVenir } from "@/components/app/a-venir";

export const metadata: Metadata = { title: "Pubs" };

export default function Page() {
  return <AVenir title="Pubs" etape="étape 3" />;
}
