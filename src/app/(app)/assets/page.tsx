import { Suspense } from "react";
import { AssetsView } from "@/components/pubs/assets-view";

// Assets des pubs : sons, vidéos, images, démos de l'app.
export default function AssetsPage() {
  return <Suspense fallback={null}><AssetsView /></Suspense>;
}
