import { Suspense } from "react";
import { IdeesView } from "@/components/creer/idees-view";

// Idées de pubs et briefs, par app.
export default function IdeesPage() {
  return <Suspense fallback={null}><IdeesView /></Suspense>;
}
