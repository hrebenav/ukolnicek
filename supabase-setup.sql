-- Verča & Míla: společný seznam úkolů – nastavení databáze
-- Celý soubor zkopíruj do Supabase → SQL Editor → Run.
-- Skript jde spustit opakovaně (nic nesmaže).

create table if not exists public.ukoly (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  nazev text not null check (char_length(btrim(nazev)) between 1 and 80),
  popis text not null default '' check (char_length(popis) <= 200),
  pro text not null check (pro in ('Verča', 'Míla', 'Oba')),          -- čí je úkol
  pridal text not null check (pridal in ('Verča', 'Míla')),           -- kdo ho přidal
  termin date,                                                       -- nepovinný termín
  hotovo_at timestamptz,                                             -- kdy byl odškrtnut (null = zbývá)
  hotovo_kdo text check (hotovo_kdo in ('Verča', 'Míla'))
);

alter table public.ukoly add column if not exists foto text check (char_length(foto) <= 1500000);         -- zmenšená fotka (data URL)
alter table public.ukoly add column if not exists foto_male text check (char_length(foto_male) <= 60000); -- náhled do seznamu

alter table public.ukoly enable row level security;

drop policy if exists "cteni" on public.ukoly;
drop policy if exists "pridavani" on public.ukoly;
drop policy if exists "odskrtavani" on public.ukoly;
drop policy if exists "mazani" on public.ukoly;

create policy "cteni" on public.ukoly for select to anon using (true);
create policy "pridavani" on public.ukoly for insert to anon with check (hotovo_at is null);
create policy "odskrtavani" on public.ukoly for update to anon using (true) with check (true);
create policy "mazani" on public.ukoly for delete to anon using (true);

-- Práva pro veřejnou stránku
grant usage on schema public to anon;
grant select, insert, delete on public.ukoly to anon;
revoke update on public.ukoly from anon;
grant update (nazev, popis, pro, termin, foto, foto_male, hotovo_at, hotovo_kdo) on public.ukoly to anon;

-- Živé aktualizace: když jeden něco změní, druhému se to hned ukáže
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'ukoly'
  ) then
    alter publication supabase_realtime add table public.ukoly;
  end if;
end $$;
