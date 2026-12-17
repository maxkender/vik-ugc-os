"use client";

import { ViewHeader } from "@/components/app/shell";
import { AppPicker, useApp } from "@/components/creer/app-picker";
import { Assets } from "@/components/pubs/assets";

export function AssetsView() {
  const app = useApp();
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <ViewHeader title="Assets"><AppPicker app={app} /></ViewHeader>
      <div className="px-4 pb-24 md:px-6">{app.slug && <Assets slug={app.slug} />}</div>
    </div>
  );
}
