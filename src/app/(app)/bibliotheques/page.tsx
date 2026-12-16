import type { Metadata } from "next";
import { AVenir } from "@/components/app/a-venir";

export const metadata: Metadata = { title: "Bibliothèques" };

export default function Page() {
  return <AVenir title="Bibliothèques" etape="étape 6" />;
}
