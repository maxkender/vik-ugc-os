-- Générations lancées en fond (Créer, D'après une pub, Copie fidèle) : suivies dans ads_jobs (kind « generation »), annulables.
alter table public.ads_jobs drop constraint ads_jobs_statut_check;
alter table public.ads_jobs add constraint ads_jobs_statut_check check (statut = any (array['file', 'lance', 'en_cours', 'fini', 'erreur', 'annule']));
