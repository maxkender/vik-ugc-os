-- Idées : une pub d'exemple (lien), une musique (asset) et les plans voulus, repris par « Générer depuis ce brief ».
alter table public.ads_idees add column if not exists exemple text, add column if not exists musique text, add column if not exists plans text;
