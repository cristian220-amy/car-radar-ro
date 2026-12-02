-- Seed initial: Volkswagen Golf (6, 7, 8) si Volkswagen Passat (B6, B7, B8) pana in 20.000 EUR
-- Ruleaza dupa supabase/schema.sql. Este idempotent (ON CONFLICT DO UPDATE).

insert into public.tracked_models (
  brand,
  model,
  generation,
  year_from,
  year_to,
  max_price_eur,
  aliases,
  olx_search_url,
  poll_interval_minutes,
  is_active,
  notes
)
values
  (
    'Volkswagen',
    'Golf',
    'Golf 6',
    2008,
    2013,
    20000,
    array['golf 6', 'golf vi', 'mk6', 'mk 6', '5k'],
    'https://www.olx.ro/auto-masini-moto-ambarcatiuni/autoturisme/volkswagen/q-golf-6/?search%5Bfilter_float_price:to%5D=20000&search%5Bfilter_float_year:from%5D=2008&search%5Bfilter_float_year:to%5D=2013',
    180,
    true,
    'Suprapunere cu Golf 7 in 2012-2013 (Variant/Cabrio pot aparea si in 2013).'
  ),
  (
    'Volkswagen',
    'Golf',
    'Golf 7',
    2012,
    2020,
    20000,
    array['golf 7', 'golf vii', 'golf 7.5', 'golf 7 facelift', 'mk7', 'mk 7', 'mk7.5', '5g'],
    'https://www.olx.ro/auto-masini-moto-ambarcatiuni/autoturisme/volkswagen/q-golf-7/?search%5Bfilter_float_price:to%5D=20000&search%5Bfilter_float_year:from%5D=2012&search%5Bfilter_float_year:to%5D=2020',
    180,
    true,
    'Include 7.5 facelift (2017-2020). Suprapunere cu Golf 6 (2012-2013) si Golf 8 (2019-2020).'
  ),
  (
    'Volkswagen',
    'Golf',
    'Golf 8',
    2019,
    2026,
    20000,
    array['golf 8', 'golf viii', 'mk8', 'mk 8', 'golf 8.5'],
    'https://www.olx.ro/auto-masini-moto-ambarcatiuni/autoturisme/volkswagen/q-golf-8/?search%5Bfilter_float_price:to%5D=20000&search%5Bfilter_float_year:from%5D=2019',
    180,
    true,
    'Suprapunere cu Golf 7 in 2019-2020.'
  ),
  (
    'Volkswagen',
    'Passat',
    'Passat B6',
    2005,
    2011,
    20000,
    array['passat b6', 'b6', '3c'],
    'https://www.olx.ro/auto-masini-moto-ambarcatiuni/autoturisme/volkswagen/q-passat-b6/?search%5Bfilter_float_price:to%5D=20000&search%5Bfilter_float_year:from%5D=2005&search%5Bfilter_float_year:to%5D=2011',
    180,
    true,
    'Suprapunere cu Passat B7 in 2010-2011.'
  ),
  (
    'Volkswagen',
    'Passat',
    'Passat B7',
    2010,
    2015,
    20000,
    array['passat b7', 'b7'],
    'https://www.olx.ro/auto-masini-moto-ambarcatiuni/autoturisme/volkswagen/q-passat-b7/?search%5Bfilter_float_price:to%5D=20000&search%5Bfilter_float_year:from%5D=2010&search%5Bfilter_float_year:to%5D=2015',
    180,
    true,
    'Suprapunere cu Passat B6 (2010-2011) si Passat B8 (2014-2015).'
  ),
  (
    'Volkswagen',
    'Passat',
    'Passat B8',
    2014,
    2023,
    20000,
    array['passat b8', 'b8', 'b8.5', 'passat b8 facelift', '3g'],
    'https://www.olx.ro/auto-masini-moto-ambarcatiuni/autoturisme/volkswagen/q-passat-b8/?search%5Bfilter_float_price:to%5D=20000&search%5Bfilter_float_year:from%5D=2014&search%5Bfilter_float_year:to%5D=2023',
    180,
    true,
    'Include B8.5 facelift (2019-2023). Suprapunere cu Passat B7 in 2014-2015.'
  )
on conflict (brand, model, generation) do update set
  year_from = excluded.year_from,
  year_to = excluded.year_to,
  max_price_eur = excluded.max_price_eur,
  aliases = excluded.aliases,
  olx_search_url = excluded.olx_search_url,
  poll_interval_minutes = excluded.poll_interval_minutes,
  is_active = excluded.is_active,
  notes = excluded.notes;
