import { Suspense } from "react";
import { EclaireurView } from "@/components/eclaireur/eclaireur-view";

// Éclaireur de formats : des pubs qui marchent (Facebook, TikTok), lues par Gemini, à la demande.
export default function EclaireurPage() {
  return <Suspense fallback={null}><EclaireurView /></Suspense>;
}
