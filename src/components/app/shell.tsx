"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogOut, Moon, Sun } from "lucide-react";
import { PersonAvatar } from "@/components/person-avatar";
import { logout, useMe } from "@/components/session-provider";
import { Logo } from "@/components/logo";
import { EnFond } from "@/components/app/en-fond";
import { DAYS_SHORT, MONTHS_SHORT, isoWeek } from "@/lib/dates";
import { NAV_ALL, NAV_SECTIONS, type NavItem } from "@/lib/nav";
import { useSync } from "@/lib/store";
import { cn } from "@/lib/utils";

/*
 * Coque reprise du QG (src/components/app/shell.tsx) : rail à gauche sur ordinateur,
 * barre en haut sur mobile. Sans le planning, la recherche ni l'ajout rapide du QG.
 */

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

export function AppShell({ children, extra }: { children: ReactNode; extra?: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  // Raccourcis : 1 à 9 = changer de section.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (document.querySelector("[role=dialog],[role=menu]")) return;
      const target = NAV_ALL.find((n) => n.key === e.key);
      if (target) {
        e.preventDefault();
        router.push(target.href);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  return (
    <div className="flex h-dvh flex-col md:flex-row">
      <Rail pathname={pathname} />
      <TopBar pathname={pathname} />
      <main className="flex min-h-0 min-w-0 flex-1 flex-col pb-[env(safe-area-inset-bottom)]">{children}</main>
      {extra}
      <EnFond />
    </div>
  );
}

function Today() {
  const [today] = useState(() => new Date());
  return (
    <p className="num mt-1.5 text-[11px] text-muted-foreground">
      {DAYS_SHORT[today.getDay()]} {today.getDate()} {MONTHS_SHORT[today.getMonth()]} · S{isoWeek(today)[1]}
    </p>
  );
}

// ----------------------------------------------------------------- le rail
function Rail({ pathname }: { pathname: string }) {
  return (
    <aside className="glass m-2 mr-0 hidden w-[232px] shrink-0 flex-col rounded-2xl md:flex">
      <div className="px-4 pt-4 pb-3">
        <Link href="/pubs" aria-label="Ads OS Vik Studios, accueil" className="flex items-center gap-2">
          <Logo className="h-[19px]" />
          <span className="eyebrow rounded-full bg-now-soft px-1.5 py-0.5 text-[9.5px] font-medium text-now">ADS</span>
        </Link>
        <Today />
      </div>

      <nav aria-label="Sections" className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-2.5 pb-2">
        {NAV_SECTIONS.map((sec) => (
          <NavGroup key={sec.label} label={sec.label} items={sec.items} pathname={pathname} />
        ))}
      </nav>

      <RailFooter />
    </aside>
  );
}

function NavLink({ n, pathname }: { n: NavItem; pathname: string }) {
  const active = isActive(pathname, n.href);
  return (
    <Link
      href={n.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group flex h-8 items-center gap-2.5 rounded-lg px-2 text-[13.5px] font-medium transition-colors duration-100",
        active ? "bg-accent text-foreground" : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
      )}
    >
      <n.icon className={cn("size-4 shrink-0", active ? "text-now" : "text-faint group-hover:text-muted-foreground")} aria-hidden />
      <span className="flex-1 truncate">{n.label}</span>
      {n.key && <kbd className="num text-[10.5px] text-faint opacity-0 group-hover:opacity-100">{n.key}</kbd>}
    </Link>
  );
}

function NavGroup({ label, items, pathname }: { label: string; items: NavItem[]; pathname: string }) {
  return (
    <>
      <p className="px-2 pt-3 pb-1 text-[10.5px] font-semibold tracking-[0.1em] text-faint uppercase">{label}</p>
      {items.map((n) => (
        <NavLink key={n.href} n={n} pathname={pathname} />
      ))}
    </>
  );
}

export function SyncDot({ withLabel }: { withLabel?: boolean }) {
  const s = useSync();
  const state = !s.online
    ? { tone: "bg-warn", label: "Hors ligne" }
    : s.error
      ? { tone: "bg-bad", label: s.error }
      : s.pending > 0
        ? { tone: "bg-info animate-pulse", label: "Enregistrement…" }
        : s.live
          ? { tone: "bg-good", label: "Synchronisé" }
          : { tone: "bg-faint", label: "Connexion…" };
  return (
    <span role="status" title={state.label} className="inline-flex min-w-0 items-center gap-1.5 text-[11.5px] text-faint">
      <span className={cn("size-1.5 shrink-0 rounded-full", state.tone)} aria-hidden />
      <span className={cn("truncate", !withLabel && "sr-only")}>{state.label}</span>
    </span>
  );
}

export function ThemeToggle() {
  // Rendu uniquement dans le navigateur (après la connexion) : on peut lire la page.
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  function toggle() {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    try {
      localStorage.setItem("qg-theme", next ? "dark" : "light");
    } catch {}
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", next ? "#0f1012" : "#f6f6f7");
  }
  return (
    <button
      type="button"
      onClick={toggle}
      title={dark ? "Passer en thème clair" : "Passer en thème sombre"}
      aria-label={dark ? "Passer en thème clair" : "Passer en thème sombre"}
      className="grid size-7 place-items-center rounded-lg text-muted-foreground transition-colors duration-100 hover:bg-accent hover:text-foreground"
    >
      {dark ? <Sun className="size-3.5" aria-hidden /> : <Moon className="size-3.5" aria-hidden />}
    </button>
  );
}

function RailFooter() {
  const me = useMe();
  return (
    <div className="flex items-center gap-2 border-t border-line p-2.5 px-3.5">
      <PersonAvatar who={me.short} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] leading-tight font-medium">{me.name}</p>
        <SyncDot withLabel />
      </div>
      <ThemeToggle />
      <button
        type="button"
        onClick={() => void logout()}
        title="Se déconnecter"
        aria-label="Se déconnecter"
        className="grid size-7 place-items-center rounded-lg text-muted-foreground transition-colors duration-100 hover:bg-accent hover:text-foreground"
      >
        <LogOut className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}

// ------------------------------------------------------ la barre sur mobile
function TopBar({ pathname }: { pathname: string }) {
  const me = useMe();
  return (
    <header className="glass sticky top-0 z-30 shrink-0 rounded-none border-x-0 border-t-0 pt-[env(safe-area-inset-top)] md:hidden">
      <div className="flex items-center gap-2 px-4 pt-2.5">
        <Link href="/pubs" aria-label="Ads OS Vik Studios, accueil" className="flex items-center gap-2">
          <Logo className="h-[17px]" />
          <span className="eyebrow rounded-full bg-now-soft px-1.5 py-0.5 text-[9.5px] font-medium text-now">ADS</span>
        </Link>
        <SyncDot />
        <span className="flex-1" />
        <ThemeToggle />
        <button type="button" onClick={() => void logout()} aria-label={`${me.name}, se déconnecter`} title="Se déconnecter">
          <PersonAvatar who={me.short} />
        </button>
      </div>
      <nav aria-label="Sections" className="flex gap-1 overflow-x-auto px-3 py-2 [scrollbar-width:none]">
        {NAV_ALL.map((n) => {
          const active = isActive(pathname, n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium whitespace-nowrap",
                active ? "bg-accent text-foreground" : "text-muted-foreground",
              )}
            >
              <n.icon className={cn("size-3.5", active && "text-now")} aria-hidden />
              {n.label}
            </Link>
          );
        })}
      </nav>
    </header>
  );
}

/** En-tête d'une vue : titre, sous-titre, actions à droite. */
export function ViewHeader({ title, sub, children, eyebrow }: { title: ReactNode; sub?: ReactNode; children?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-wrap items-end justify-between gap-x-4 gap-y-2.5 px-4 pt-3.5 pb-3 md:px-6 md:pt-6 md:pb-4">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1 font-heading text-[13px] font-semibold text-muted-foreground md:text-[14px]">{eyebrow}</p>}
        <h1 className="text-[24px] leading-[1.05] font-semibold md:text-[32px]">{title}</h1>
        {sub && <p className="mt-1.5 text-[13.5px] text-muted-foreground max-md:hidden">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}
