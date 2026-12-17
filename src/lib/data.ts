"use client";

import type { Competitor, DevAppSettings } from "@/lib/dev/types";
import { TableStore } from "@/lib/store";
import type {
  AdsAccount, AdsAd, AdsEclaireur, AdsIdee, AdsAsset, AdsConcurrent, AdsCrea, AdsDaily, AdsFormat, AdsImageCat, AdsJob, AdsPlan, AdsSetup,
  AdsTest, AdsVeille, AppRow, GenCrea, GenHook, Profile, RcDaily, SyncRun,
} from "@/lib/types";

// Une instance par table, partagée par toute l'app.
export const profilesStore = new TableStore<Profile>("profiles", "id");
export const appsStore = new TableStore<AppRow>("apps", "slug");
export const syncRunsStore = new TableStore<SyncRun>("sync_runs", "id");
export const rcDailyStore = new TableStore<RcDaily>("rc_daily", "date", (r) => `${r.date}|${r.app}`);

// Pubs
export const adsAccountsStore = new TableStore<AdsAccount>("ads_accounts", "app_slug");
export const adsAdsStore = new TableStore<AdsAd>("ads_ads", "id");
export const adsDailyStore = new TableStore<AdsDaily>("ads_daily", "date", (r) => `${r.date}|${r.ad_id}`);
export const adsCreasStore = new TableStore<AdsCrea>("ads_creas", "id");
export const adsTestsStore = new TableStore<AdsTest>("ads_tests", "id");
export const adsFormatsStore = new TableStore<AdsFormat>("ads_formats", "id");
export const adsPlansStore = new TableStore<AdsPlan>("ads_plans", "id");
export const genHooksStore = new TableStore<GenHook>("gen_hooks", "id");
export const genCreasStore = new TableStore<GenCrea>("gen_creas", "id");
export const adsImageCatsStore = new TableStore<AdsImageCat>("ads_image_cats", "id");
export const adsConcurrentsStore = new TableStore<AdsConcurrent>("ads_concurrents", "id");
export const adsSetupStore = new TableStore<AdsSetup>("ads_setup", "app_slug", (r) => `${r.app_slug}|${r.cle}`, "app_slug,cle");
export const adsJobsStore = new TableStore<AdsJob>("ads_jobs", "id");
export const adsAssetsStore = new TableStore<AdsAsset>("ads_assets", "id");
export const adsIdeesStore = new TableStore<AdsIdee>("ads_idees", "id");
export const adsVeilleStore = new TableStore<AdsVeille>("ads_veille", "id");
export const adsEclaireurStore = new TableStore<AdsEclaireur>("ads_eclaireur", "id");

// Concurrents et réglages des apps (pitch, langues) lus par le générateur.
export const devSettingsStore = new TableStore<DevAppSettings>("dev_app_settings", "app_slug");
export const competitorsStore = new TableStore<Competitor>("competitors", "id");
