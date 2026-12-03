-- CarRadar RO — Supabase PostgreSQL Schema ($0 Free Tier)
-- Ruleaza acest script in Supabase Dashboard -> SQL Editor -> New Query.

-- 1. Modele si generatii urmarite (configurate manual de echipa)
create table if not exists public.tracked_models (
  id uuid primary key default gen_random_uuid(),
  brand text not null,
  model text not null,
  generation text not null,
  year_from integer not null check (year_from >= 1980 and year_from <= 2035),
  year_to integer not null check (year_to >= year_from and year_to <= 2035),
  max_price_eur integer not null default 20000 check (max_price_eur > 0),
  aliases text[] not null default '{}',
  olx_search_url text,
  poll_interval_minutes integer not null default 180 check (poll_interval_minutes >= 15),
  last_polled_at timestamptz,
  is_active boolean not null default true,
  notes text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tracked_models_unique_gen unique (brand, model, generation)
);

-- 2. Anunturi auto deduplicate (baza de date pentru calculul pretului de piata)
create table if not exists public.market_listings (
  id text primary key, -- format recomandat: 'olx:<external_id>' sau 'autovit:<external_id>'
  source text not null default 'olx',
  external_id text not null,
  tracked_model_id uuid references public.tracked_models(id) on delete set null,

  brand text,
  model text,
  generation text,
  generation_status text not null default 'untracked'
    check (generation_status in ('confirmed', 'inferred_by_year', 'ambiguous', 'manual', 'untracked')),
  candidate_generations text[] not null default '{}',

  title text not null,
  url text not null,
  image_url text default '',

  price_eur integer check (price_eur is null or price_eur > 0),
  price_raw integer,
  currency text not null default 'EUR',
  negotiable boolean not null default false,

  year integer check (year is null or (year >= 1980 and year <= 2035)),
  mileage_km integer check (mileage_km is null or (mileage_km >= 0 and mileage_km <= 2000000)),
  fuel text,
  engine_cc integer,
  engine_power_hp integer,
  transmission text,
  registered boolean, -- true = inmatriculata RO, false = neinmatriculata/import, null = necunoscut

  location text default '',
  seller_type text check (seller_type is null or seller_type in ('private', 'dealer')),
  is_junk boolean not null default false,
  junk_reason text default '',

  -- Camp extensibil pentru atribute viitoare (ex: euro_norm, tractiune, caroserie, fara_tva)
  extra_attrs jsonb not null default '{}'::jsonb,

  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  is_active boolean not null default true
);

create index if not exists idx_market_listings_model_gen
  on public.market_listings (brand, model, generation, year, mileage_km)
  where is_junk = false and is_active = true;

create index if not exists idx_market_listings_ambiguous
  on public.market_listings (generation_status, last_seen_at desc)
  where generation_status = 'ambiguous';

create index if not exists idx_market_listings_last_seen
  on public.market_listings (last_seen_at desc);

-- 3. Istoric de preturi per anunt (pentru detectarea scaderilor de pret)
create table if not exists public.listing_price_history (
  id bigserial primary key,
  listing_id text not null references public.market_listings(id) on delete cascade,
  price_eur integer not null check (price_eur > 0),
  recorded_at timestamptz not null default now()
);

create index if not exists idx_price_history_listing
  on public.listing_price_history (listing_id, recorded_at desc);

-- Trigger automat pentru updated_at pe tracked_models
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_tracked_models_updated_at on public.tracked_models;
create trigger trg_tracked_models_updated_at
before update on public.tracked_models
for each row execute function public.set_updated_at();

-- Trigger automat: salveaza in listing_price_history doar cand pretul e nou sau s-a schimbat
create or replace function public.log_listing_price_change()
returns trigger
language plpgsql
as $$
begin
  if new.price_eur is not null and (
    tg_op = 'INSERT'
    or old.price_eur is distinct from new.price_eur
  ) then
    insert into public.listing_price_history (listing_id, price_eur)
    values (new.id, new.price_eur);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_market_listings_price_history on public.market_listings;
create trigger trg_market_listings_price_history
after insert or update of price_eur on public.market_listings
for each row execute function public.log_listing_price_change();

-- Trigger anti-overwrite: nu suprascrie o generatie atribuita manual ('manual') la rescanari
create or replace function public.preserve_manual_generation()
returns trigger
language plpgsql
as $$
begin
  if old.generation_status = 'manual' and new.generation_status <> 'manual' then
    new.generation := old.generation;
    new.generation_status := old.generation_status;
    new.tracked_model_id := old.tracked_model_id;
    new.candidate_generations := '{}';
  end if;
  new.first_seen_at := least(old.first_seen_at, new.first_seen_at);
  return new;
end;
$$;

drop trigger if exists trg_preserve_manual_generation on public.market_listings;
create trigger trg_preserve_manual_generation
before update on public.market_listings
for each row execute function public.preserve_manual_generation();

-- 4. View: coada de anunturi din ani de suprapunere care necesita atribuire manuala
create or replace view public.v_ambiguous_listings as
select
  id,
  brand,
  model,
  year,
  mileage_km,
  price_eur,
  candidate_generations,
  title,
  url,
  last_seen_at
from public.market_listings
where generation_status = 'ambiguous'
  and is_junk = false
  and is_active = true
order by last_seen_at desc;

-- 5. View: sumar piata (ultimele 45 de zile) pe generatie
create or replace view public.v_generation_market_summary as
select
  brand,
  model,
  generation,
  count(*)::integer as sample_size,
  round(percentile_cont(0.25) within group (order by price_eur))::integer as p25_eur,
  round(percentile_cont(0.50) within group (order by price_eur))::integer as median_eur,
  round(percentile_cont(0.75) within group (order by price_eur))::integer as p75_eur,
  round(avg(price_eur))::integer as mean_eur,
  round(percentile_cont(0.50) within group (order by year))::integer as median_year,
  round(percentile_cont(0.50) within group (order by mileage_km))::integer as median_km,
  max(last_seen_at) as last_updated_at
from public.market_listings
where is_junk = false
  and is_active = true
  and price_eur is not null
  and price_eur >= 500
  and generation is not null
  and generation_status in ('confirmed', 'inferred_by_year', 'manual')
  and last_seen_at >= now() - interval '45 days'
group by brand, model, generation;

-- 6. Functie RPC: calculeaza pretul corect (mediana + medie) pentru un anunt dat
create or replace function public.compute_generation_comps(
  p_brand text,
  p_model text,
  p_generation text,
  p_year integer default null,
  p_mileage_km integer default null,
  p_fuel text default null,
  p_transmission text default null,
  p_window_days integer default 45,
  p_exclude_id text default null
)
returns table (
  tier text,
  sample_size integer,
  median_eur integer,
  mean_eur integer,
  p25_eur integer,
  p75_eur integer
)
language plpgsql
stable
as $$
declare
  v_count integer;
begin
  -- Nivel 1: aceeasi generatie + an (±1) + km (±40%) + combustibil/cutie daca sunt disponibile
  if p_year is not null and p_mileage_km is not null and p_mileage_km > 0 then
    select count(*) into v_count
    from public.market_listings m
    where m.is_junk = false
      and m.is_active = true
      and m.price_eur >= 500
      and m.last_seen_at >= now() - make_interval(days => p_window_days)
      and (p_exclude_id is null or m.id <> p_exclude_id)
      and lower(m.brand) = lower(p_brand)
      and lower(m.model) = lower(p_model)
      and lower(m.generation) = lower(p_generation)
      and m.generation_status in ('confirmed', 'inferred_by_year', 'manual')
      and m.year between p_year - 1 and p_year + 1
      and m.mileage_km between round(p_mileage_km * 0.6) and round(p_mileage_km * 1.4)
      and (p_fuel is null or m.fuel is null or lower(m.fuel) = lower(p_fuel))
      and (p_transmission is null or m.transmission is null or lower(m.transmission) = lower(p_transmission));

    if v_count >= 5 then
      return query
      select
        'generation_year_km_specs'::text,
        count(*)::integer,
        round(percentile_cont(0.50) within group (order by m.price_eur))::integer,
        round(avg(m.price_eur))::integer,
        round(percentile_cont(0.25) within group (order by m.price_eur))::integer,
        round(percentile_cont(0.75) within group (order by m.price_eur))::integer
      from public.market_listings m
      where m.is_junk = false
        and m.is_active = true
        and m.price_eur >= 500
        and m.last_seen_at >= now() - make_interval(days => p_window_days)
        and (p_exclude_id is null or m.id <> p_exclude_id)
        and lower(m.brand) = lower(p_brand)
        and lower(m.model) = lower(p_model)
        and lower(m.generation) = lower(p_generation)
        and m.generation_status in ('confirmed', 'inferred_by_year', 'manual')
        and m.year between p_year - 1 and p_year + 1
        and m.mileage_km between round(p_mileage_km * 0.6) and round(p_mileage_km * 1.4)
        and (p_fuel is null or m.fuel is null or lower(m.fuel) = lower(p_fuel))
        and (p_transmission is null or m.transmission is null or lower(m.transmission) = lower(p_transmission));
      return;
    end if;
  end if;

  -- Nivel 2: aceeasi generatie + an (±2) + km (±40%)
  if p_year is not null and p_mileage_km is not null and p_mileage_km > 0 then
    select count(*) into v_count
    from public.market_listings m
    where m.is_junk = false
      and m.is_active = true
      and m.price_eur >= 500
      and m.last_seen_at >= now() - make_interval(days => p_window_days)
      and (p_exclude_id is null or m.id <> p_exclude_id)
      and lower(m.brand) = lower(p_brand)
      and lower(m.model) = lower(p_model)
      and lower(m.generation) = lower(p_generation)
      and m.generation_status in ('confirmed', 'inferred_by_year', 'manual')
      and m.year between p_year - 2 and p_year + 2
      and m.mileage_km between round(p_mileage_km * 0.6) and round(p_mileage_km * 1.4);

    if v_count >= 3 then
      return query
      select
        'generation_year_km'::text,
        count(*)::integer,
        round(percentile_cont(0.50) within group (order by m.price_eur))::integer,
        round(avg(m.price_eur))::integer,
        round(percentile_cont(0.25) within group (order by m.price_eur))::integer,
        round(percentile_cont(0.75) within group (order by m.price_eur))::integer
      from public.market_listings m
      where m.is_junk = false
        and m.is_active = true
        and m.price_eur >= 500
        and m.last_seen_at >= now() - make_interval(days => p_window_days)
        and (p_exclude_id is null or m.id <> p_exclude_id)
        and lower(m.brand) = lower(p_brand)
        and lower(m.model) = lower(p_model)
        and lower(m.generation) = lower(p_generation)
        and m.generation_status in ('confirmed', 'inferred_by_year', 'manual')
        and m.year between p_year - 2 and p_year + 2
        and m.mileage_km between round(p_mileage_km * 0.6) and round(p_mileage_km * 1.4);
      return;
    end if;
  end if;

  -- Nivel 3: aceeasi generatie + an (±2)
  if p_year is not null then
    select count(*) into v_count
    from public.market_listings m
    where m.is_junk = false
      and m.is_active = true
      and m.price_eur >= 500
      and m.last_seen_at >= now() - make_interval(days => p_window_days)
      and (p_exclude_id is null or m.id <> p_exclude_id)
      and lower(m.brand) = lower(p_brand)
      and lower(m.model) = lower(p_model)
      and lower(m.generation) = lower(p_generation)
      and m.generation_status in ('confirmed', 'inferred_by_year', 'manual')
      and m.year between p_year - 2 and p_year + 2;

    if v_count >= 3 then
      return query
      select
        'generation_year'::text,
        count(*)::integer,
        round(percentile_cont(0.50) within group (order by m.price_eur))::integer,
        round(avg(m.price_eur))::integer,
        round(percentile_cont(0.25) within group (order by m.price_eur))::integer,
        round(percentile_cont(0.75) within group (order by m.price_eur))::integer
      from public.market_listings m
      where m.is_junk = false
        and m.is_active = true
        and m.price_eur >= 500
        and m.last_seen_at >= now() - make_interval(days => p_window_days)
        and (p_exclude_id is null or m.id <> p_exclude_id)
        and lower(m.brand) = lower(p_brand)
        and lower(m.model) = lower(p_model)
        and lower(m.generation) = lower(p_generation)
        and m.generation_status in ('confirmed', 'inferred_by_year', 'manual')
        and m.year between p_year - 2 and p_year + 2;
      return;
    end if;
  end if;

  -- Nivel 4: intreaga generatie (ultimele p_window_days zile)
  return query
  select
    'generation_all'::text,
    count(*)::integer,
    round(percentile_cont(0.50) within group (order by m.price_eur))::integer,
    round(avg(m.price_eur))::integer,
    round(percentile_cont(0.25) within group (order by m.price_eur))::integer,
    round(percentile_cont(0.75) within group (order by m.price_eur))::integer
  from public.market_listings m
  where m.is_junk = false
    and m.is_active = true
    and m.price_eur >= 500
    and m.last_seen_at >= now() - make_interval(days => p_window_days)
    and (p_exclude_id is null or m.id <> p_exclude_id)
    and lower(m.brand) = lower(p_brand)
    and lower(m.model) = lower(p_model)
    and lower(m.generation) = lower(p_generation)
    and m.generation_status in ('confirmed', 'inferred_by_year', 'manual');
end;
$$;

-- 7. Permisiuni MVP pentru rolurile Supabase (anon / authenticated)
-- Nota: In Faza 3 (SaaS public), activati RLS + politici pe baza de auth.uid().
grant usage on schema public to anon, authenticated;
grant select, insert, update on public.tracked_models to anon, authenticated;
grant select, insert, update on public.market_listings to anon, authenticated;
grant select, insert on public.listing_price_history to anon, authenticated;
grant usage, select on sequence public.listing_price_history_id_seq to anon, authenticated;
grant select on public.v_ambiguous_listings to anon, authenticated;
grant select on public.v_generation_market_summary to anon, authenticated;
grant execute on function public.compute_generation_comps(
  text, text, text, integer, integer, text, text, integer, text
) to anon, authenticated;
