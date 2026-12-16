import { Suspense } from "react";
import { BibliothequesView } from "@/components/bibliotheques/bibliotheques-view";

// Bibliothèques de pubs : Facebook (Meta Ad Library + Apify) et TikTok (Creative Center via Apify). Lecture seule.
export default function BibliothequesPage() {
  return (
    <Suspense fallback={null}>
      <BibliothequesView />
    </Suspense>
  );
}
