-- Fotky k úkolům a možnost úkoly upravovat.
-- Celý soubor zkopíruj do Supabase → SQL Editor → Run. Jde spustit opakovaně (nic nesmaže).

alter table public.ukoly add column if not exists foto text check (char_length(foto) <= 1500000);         -- zmenšená fotka (data URL)
alter table public.ukoly add column if not exists foto_male text check (char_length(foto_male) <= 60000); -- náhled do seznamu

-- Upravovat jde název, popis, pro koho, termín, fotka a odškrtnutí
revoke update on public.ukoly from anon;
grant update (nazev, popis, pro, termin, foto, foto_male, hotovo_at, hotovo_kdo) on public.ukoly to anon;
