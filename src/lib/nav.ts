import { Clapperboard, Library, Megaphone, Radar, Users, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; key?: string };
export type NavSection = { label: string; items: NavItem[] };

/** Les sections de l'OS, dans l'ordre de construction. */
export const NAV_SECTIONS: NavSection[] = [
  {
    label: "Pubs",
    items: [
      { href: "/pubs", label: "Pubs", icon: Megaphone, key: "1" },
      { href: "/concurrents", label: "Concurrents", icon: Radar, key: "2" },
      { href: "/bibliotheques", label: "Bibliothèques", icon: Library, key: "3" },
    ],
  },
  {
    label: "UGC",
    items: [
      { href: "/createurs", label: "Créateurs", icon: Users, key: "4" },
      { href: "/gigs", label: "Gigs", icon: Clapperboard, key: "5" },
    ],
  },
];

export const NAV_ALL: NavItem[] = NAV_SECTIONS.flatMap((s) => s.items);
