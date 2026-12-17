"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";

const ICI = process.env.NEXT_PUBLIC_VERSION ?? "dev";

/**
 * Une page ouverte avant une mise en ligne garde l'ancien code (et ses bugs déjà corrigés).
 * Toutes les minutes et au retour sur l'onglet, on compare avec la version en ligne :
 * si elle a changé, la page se recharge d'elle-même dès qu'aucune fenêtre d'édition n'est ouverte,
 * sinon un bouton propose de recharger.
 */
export function NouvelleVersion() {
  const vue = useRef(false);
  useEffect(() => {
    if (ICI === "dev") return;
    let stop = false;
    async function verifier() {
      const r = await fetch("/api/version", { cache: "no-store" }).then((x) => x.json()).catch(() => null) as { version?: string } | null;
      if (stop || !r?.version || r.version === "dev" || r.version === ICI) return;
      // Fenêtre d'édition ouverte (dialogue plein écran) : on ne perd pas ce qui est en cours.
      const occupe = document.querySelector(".fixed.inset-0.z-50, [role=dialog]") || document.activeElement?.matches("input, textarea");
      if (!occupe) return void location.reload();
      if (vue.current) return;
      vue.current = true;
      toast("Nouvelle version de l'OS", { description: "Recharge pour avoir les dernières corrections.", duration: Infinity, action: { label: "Recharger", onClick: () => location.reload() } });
    }
    const t = setInterval(verifier, 60_000);
    const visible = () => { if (document.visibilityState === "visible") void verifier(); };
    document.addEventListener("visibilitychange", visible);
    void verifier();
    return () => { stop = true; clearInterval(t); document.removeEventListener("visibilitychange", visible); };
  }, []);
  return null;
}
