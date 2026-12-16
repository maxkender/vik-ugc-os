"use client";

import { ViewHeader } from "@/components/app/shell";
import { Formats } from "@/components/pubs/formats";

/** Les types de créa (formats et leurs recettes), communs à toutes les apps. */
export function TypesView() {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <ViewHeader title="Types de créa" />
      <div className="flex flex-col gap-3 px-4 pb-24 md:px-6"><Formats /></div>
    </div>
  );
}
