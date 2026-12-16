import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // L’OS est une app privée rendue dans le navigateur, derrière la connexion :
    // rien à valider pour le pré-rendu des pages.
    instantInsights: { validationLevel: "manual-warning" },
    // Le cache disque de compilation resservait une vieille feuille de style après un changement de CSS.
    turbopackFileSystemCacheForBuild: false,
  },
  turbopack: {
    // Une seule copie de React (l’aperçu Remotion de l’étape 3 ajoutera remotion ici).
    resolveAlias: { react: "./node_modules/react", "react-dom": "./node_modules/react-dom", "lucide-react": "./node_modules/lucide-react" },
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
