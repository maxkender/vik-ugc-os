import { Suspense } from "react";
import { CreerView } from "@/components/creer/creer-view";

export default function Page() {
  return <Suspense fallback={null}><CreerView mode="exemple" /></Suspense>;
}
