import type { Metadata } from "next";
import { AVenir } from "@/components/app/a-venir";

export const metadata: Metadata = { title: "Créateurs" };

export default function Page() {
  return <AVenir title="Créateurs" etape="étape 5" />;
}
