"use client";

import { TableStore } from "@/lib/store";
import type { Profile } from "@/lib/types";

/** Les magasins de données (une table = un magasin, tenu à jour en temps réel). */
export const profilesStore = new TableStore<Profile>("profiles", "id");
