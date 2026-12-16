import type { Metadata } from "next";
import { AVenir } from "@/components/app/a-venir";

export const metadata: Metadata = { title: "Concurrents" };

export default function Page() {
  return <AVenir title="Concurrents" etape="étape 3" />;
}
