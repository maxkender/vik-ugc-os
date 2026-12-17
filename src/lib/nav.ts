import { Copy, FolderOpen, Lightbulb, Library, Megaphone, Radar, Repeat2, Shapes, Shuffle, Sparkles, Telescope, Users, Wand2, type LucideIcon } from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; key?: string };
export type NavSection = { label: string; items: NavItem[] };

/** Les sections de l'OS. */
export const NAV_SECTIONS: NavSection[] = [
  {
    label: "Pubs",
    items: [
      { href: "/pubs", label: "Pubs", icon: Megaphone, key: "1" },
      { href: "/idees", label: "Idées", icon: Lightbulb, key: "2" },
      { href: "/assets", label: "Assets", icon: FolderOpen },
    ],
  },
  {
    label: "Créer",
    items: [
      { href: "/creer/nouvelle", label: "Nouvelle", icon: Sparkles, key: "3" },
      { href: "/creer/type", label: "Depuis un type", icon: Wand2, key: "4" },
      { href: "/creer/recreer", label: "D'après une pub", icon: Repeat2, key: "5" },
      { href: "/creer/copie", label: "Copie fidèle", icon: Copy, key: "6" },
      { href: "/creer/iterer", label: "Itérer", icon: Shuffle, key: "7" },
      { href: "/types", label: "Types de créa", icon: Shapes },
    ],
  },
  {
    label: "Veille",
    items: [
      { href: "/concurrents", label: "Concurrents", icon: Radar, key: "8" },
      { href: "/bibliotheques", label: "Bibliothèques", icon: Library, key: "9" },
      { href: "/eclaireur", label: "Éclaireur", icon: Telescope },
    ],
  },
  {
    label: "UGC",
    items: [
      { href: "/createurs", label: "Créateurs", icon: Users },
    ],
  },
];

export const NAV_ALL: NavItem[] = NAV_SECTIONS.flatMap((s) => s.items);
