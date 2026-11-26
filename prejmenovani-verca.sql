-- Přejmenování „Veru“ → „Verča“ v už existující tabulce úkolů.
-- Celý soubor zkopíruj do Supabase → SQL Editor → Run. Jde spustit opakovaně.

alter table public.ukoly drop constraint if exists ukoly_pro_check;
alter table public.ukoly drop constraint if exists ukoly_pridal_check;
alter table public.ukoly drop constraint if exists ukoly_hotovo_kdo_check;

update public.ukoly set pro = 'Verča' where pro = 'Veru';
update public.ukoly set pridal = 'Verča' where pridal = 'Veru';
update public.ukoly set hotovo_kdo = 'Verča' where hotovo_kdo = 'Veru';

alter table public.ukoly add constraint ukoly_pro_check check (pro in ('Verča', 'Míla', 'Oba'));
alter table public.ukoly add constraint ukoly_pridal_check check (pridal in ('Verča', 'Míla'));
alter table public.ukoly add constraint ukoly_hotovo_kdo_check check (hotovo_kdo in ('Verča', 'Míla'));
