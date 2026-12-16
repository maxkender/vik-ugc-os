"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { AppLogo } from "@/components/apps/shared";
import { ViewHeader } from "@/components/app/shell";
import { TiktokLibrary } from "@/components/bibliotheques/tiktok";
import { Library } from "@/components/pubs/library";
import { adsAccountsStore, appsStore } from "@/lib/data";
import { useRows } from "@/lib/store";
import { cn } from "@/lib/utils";

const SOURCES = [["facebook", "Facebook"], ["tiktok", "TikTok"]] as const;
type Source = (typeof SOURCES)[number][0];

/** Les bibliothèques de pubs : Facebook (Meta Ad Library + Apify, repris du QG) et TikTok (Creative Center). */
export function BibliothequesView() {
  const router = useRouter();
  const params = useSearchParams();
  const apps = useRows(appsStore);
  const nameOf = (slug: string) => apps.find((x) => x.slug === slug)?.name ?? slug;
  const accounts = useRows(adsAccountsStore).filter((a) => a.actif).sort((a, b) => nameOf(a.app_slug).localeCompare(nameOf(b.app_slug)));
  const slug = params.get("app") ?? accounts[0]?.app_slug ?? "";
  const source: Source = params.get("source") === "tiktok" ? "tiktok" : "facebook";
  const go = (patch: Record<string, string>) => {
    const q = new URLSearchParams(params.toString());
    Object.entries(patch).forEach(([k, v]) => q.set(k, v));
    router.replace(`/bibliotheques?${q}`, { scroll: false });
  };

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <ViewHeader title="Bibliothèques">
        <div className="flex gap-1 rounded-lg border border-line p-0.5">
          {accounts.map((a) => {
            const app = apps.find((x) => x.slug === a.app_slug);
            return (
              <button key={a.app_slug} type="button" aria-pressed={slug === a.app_slug} onClick={() => go({ app: a.app_slug })} className={cn("inline-flex h-[28px] items-center gap-1.5 rounded-[7px] px-2 text-[12.5px] font-medium transition-colors duration-100", slug === a.app_slug ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>
                {app && <AppLogo app={app} size={16} />}{app?.name ?? a.app_slug}
              </button>
            );
          })}
        </div>
      </ViewHeader>
      <nav className="mb-3 flex gap-1 overflow-x-auto px-4 md:px-6" aria-label="Sources">
        {SOURCES.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={source === k} onClick={() => go({ source: k })} className={cn("h-8 rounded-lg px-3 text-[13px] font-medium transition-colors duration-100", source === k ? "bg-foreground text-background" : "text-muted-foreground hover:bg-accent hover:text-foreground")}>{label}</button>
        ))}
      </nav>
      <div className="flex min-w-0 flex-col gap-3 px-4 pb-24 md:px-6">
        {source === "facebook" ? <Library slug={slug} /> : <TiktokLibrary slug={slug} />}
      </div>
    </div>
  );
}
