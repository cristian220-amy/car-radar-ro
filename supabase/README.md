# Setup Supabase ($0 Free Tier) — CarRadar RO

## 1. Creare proiect Supabase (gratuit)
1. Intră pe [supabase.com](https://supabase.com) și creează un proiect nou (regiune recomandată: **eu-central-1 / Frankfurt**).
2. Din **Project Settings → API**, copiază:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL` (în `.env.local`, **nu** pe GitHub!)
   - `anon public` key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`

## 2. Aplicare schemă și modele inițiale (VW Golf 6/7/8 + Passat B6/B7/B8)
În **Supabase Dashboard → SQL Editor → New Query**:
1. Rulează conținutul din [`schema.sql`](./schema.sql).
2. Rulează conținutul din [`seed-vw.sql`](./seed-vw.sql).

## 3. Verificare rapidă
Rulează în SQL Editor:
```sql
select brand, model, generation, year_from, year_to, max_price_eur
from public.tracked_models
order by brand, model, year_from;
```

## 4. Cum funcționează anii de suprapunere
- **Golf 6 vs Golf 7:** `2012–2013`
- **Golf 7 vs Golf 8:** `2019–2020`
- **Passat B6 vs Passat B7:** `2010–2011`
- **Passat B7 vs Passat B8:** `2014–2015`

Dacă un anunț din acești ani nu menționează explicit generația (ex. `Golf 7`, `Mk7`, `Passat B8`), intră automat cu `generation_status = 'ambiguous'` și **nu** distorsionează mediana niciunei generații. Le puteți vedea pe toate în view-ul `public.v_ambiguous_listings` și le puteți atribui manual — trigger-ul `preserve_manual_generation` garantează că o atribuire manuală nu mai este suprascrisă la rescanări.

## 5. Cum adăugați un model nou ulterior
Adăugați un nou `INSERT` în `public.tracked_models` (ex. `Audi A4 B8 / B9`, `BMW Seria 3 E90 / F30`) cu `year_from`, `year_to`, `max_price_eur` și `aliases`.
