"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AppLogo } from "@/components/apps/shared";
import { adsAccountsStore, appsStore } from "@/lib/data";
import { useRows } from "@/lib/store";
import { cn } from "@/lib/utils";

const CLE = "os-app";

/** L'app choisie : ?app= dans l'adresse, sinon la dernière choisie (gardée d'une page à l'autre), sinon la première. */
export function useApp() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const apps = useRows(appsStore);
  const accounts = useRows(adsAccountsStore).filter((a) => a.actif);
  const [garde] = useState(() => (typeof window !== "undefined" ? localStorage.getItem(CLE) : null));
  const slugs = accounts.map((a) => a.app_slug);
  const slug = params.get("app") ?? (garde && slugs.includes(garde) ? garde : (slugs.sort((a, b) => a.localeCompare(b))[0] ?? ""));
  useEffect(() => { if (slug) localStorage.setItem(CLE, slug); }, [slug]);
  const choisir = (s: string) => {
    const q = new URLSearchParams(params.toString());
    q.set("app", s);
    router.replace(`${pathname}?${q}`, { scroll: false });
  };
  const liste = slugs.map((s) => apps.find((a) => a.slug === s) ?? { slug: s, name: s }).sort((a, b) => a.name.localeCompare(b.name));
  return { slug, choisir, liste, nom: liste.find((a) => a.slug === slug)?.name ?? slug };
}

/** Les puces d'app, en haut de chaque page de pubs. */
export function AppPicker({ app }: { app: ReturnType<typeof useApp> }) {
  const apps = useRows(appsStore);
  return (
    <div className="flex gap-1 rounded-lg border border-line p-0.5">
      {app.liste.map((a) => {
        const row = apps.find((x) => x.slug === a.slug);
        return (
          <button key={a.slug} type="button" aria-pressed={app.slug === a.slug} onClick={() => app.choisir(a.slug)} className={cn("inline-flex h-[28px] items-center gap-1.5 rounded-[7px] px-2 text-[12.5px] font-medium transition-colors duration-100", app.slug === a.slug ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>
            {row && <AppLogo app={row} size={16} />}{a.name}
          </button>
        );
      })}
    </div>
  );
}
