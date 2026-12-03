/**
 * Curated tracked models & generations registry + overlap-year generation resolver
 * and Supabase listing row mapper.
 */

import { detectBrandModel } from './car-catalog.js';
import { detectRiskSignals, isPlaceholderPrice, normalizeText } from './filters.js';

export const STARTER_TRACKED_MODELS = [
  {
    brand: 'Volkswagen',
    model: 'Golf',
    generation: 'Golf 6',
    yearFrom: 2008,
    yearTo: 2013,
    maxPriceEur: 20000,
    aliases: ['golf 6', 'golf vi', 'mk6', 'mk 6', '5k'],
    olxSearchUrl:
      'https://www.olx.ro/auto-masini-moto-ambarcatiuni/autoturisme/volkswagen/q-golf-6/?search%5Bfilter_float_price:to%5D=20000&search%5Bfilter_float_year:from%5D=2008&search%5Bfilter_float_year:to%5D=2013',
    pollIntervalMinutes: 180,
    isActive: true
  },
  {
    brand: 'Volkswagen',
    model: 'Golf',
    generation: 'Golf 7',
    yearFrom: 2012,
    yearTo: 2020,
    maxPriceEur: 20000,
    aliases: ['golf 7', 'golf vii', 'golf 7.5', 'golf 7 facelift', 'mk7', 'mk 7', 'mk7.5', '5g'],
    olxSearchUrl:
      'https://www.olx.ro/auto-masini-moto-ambarcatiuni/autoturisme/volkswagen/q-golf-7/?search%5Bfilter_float_price:to%5D=20000&search%5Bfilter_float_year:from%5D=2012&search%5Bfilter_float_year:to%5D=2020',
    pollIntervalMinutes: 180,
    isActive: true
  },
  {
    brand: 'Volkswagen',
    model: 'Golf',
    generation: 'Golf 8',
    yearFrom: 2019,
    yearTo: 2026,
    maxPriceEur: 20000,
    aliases: ['golf 8', 'golf viii', 'mk8', 'mk 8', 'golf 8.5'],
    olxSearchUrl:
      'https://www.olx.ro/auto-masini-moto-ambarcatiuni/autoturisme/volkswagen/q-golf-8/?search%5Bfilter_float_price:to%5D=20000&search%5Bfilter_float_year:from%5D=2019',
    pollIntervalMinutes: 180,
    isActive: true
  },
  {
    brand: 'Volkswagen',
    model: 'Passat',
    generation: 'Passat B6',
    yearFrom: 2005,
    yearTo: 2011,
    maxPriceEur: 20000,
    aliases: ['passat b6', 'b6', '3c'],
    olxSearchUrl:
      'https://www.olx.ro/auto-masini-moto-ambarcatiuni/autoturisme/volkswagen/q-passat-b6/?search%5Bfilter_float_price:to%5D=20000&search%5Bfilter_float_year:from%5D=2005&search%5Bfilter_float_year:to%5D=2011',
    pollIntervalMinutes: 180,
    isActive: true
  },
  {
    brand: 'Volkswagen',
    model: 'Passat',
    generation: 'Passat B7',
    yearFrom: 2010,
    yearTo: 2015,
    maxPriceEur: 20000,
    aliases: ['passat b7', 'b7'],
    olxSearchUrl:
      'https://www.olx.ro/auto-masini-moto-ambarcatiuni/autoturisme/volkswagen/q-passat-b7/?search%5Bfilter_float_price:to%5D=20000&search%5Bfilter_float_year:from%5D=2010&search%5Bfilter_float_year:to%5D=2015',
    pollIntervalMinutes: 180,
    isActive: true
  },
  {
    brand: 'Volkswagen',
    model: 'Passat',
    generation: 'Passat B8',
    yearFrom: 2014,
    yearTo: 2023,
    maxPriceEur: 20000,
    aliases: ['passat b8', 'b8', 'b8.5', 'passat b8 facelift', '3g'],
    olxSearchUrl:
      'https://www.olx.ro/auto-masini-moto-ambarcatiuni/autoturisme/volkswagen/q-passat-b8/?search%5Bfilter_float_price:to%5D=20000&search%5Bfilter_float_year:from%5D=2014&search%5Bfilter_float_year:to%5D=2023',
    pollIntervalMinutes: 180,
    isActive: true
  }
];

function escapeRegex(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeTrackedEntry(entry) {
  return {
    id: entry.id || null,
    brand: entry.brand,
    model: entry.model,
    generation: entry.generation,
    yearFrom: Number(entry.yearFrom ?? entry.year_from),
    yearTo: Number(entry.yearTo ?? entry.year_to),
    maxPriceEur: Number(entry.maxPriceEur ?? entry.max_price_eur ?? 20000),
    aliases: Array.isArray(entry.aliases) ? entry.aliases : [],
    olxSearchUrl: entry.olxSearchUrl ?? entry.olx_search_url ?? '',
    pollIntervalMinutes: Number(entry.pollIntervalMinutes ?? entry.poll_interval_minutes ?? 180),
    isActive: entry.isActive ?? entry.is_active ?? true
  };
}

function matchesAlias(normalizedText, aliases) {
  for (const alias of aliases) {
    const cleanAlias = normalizeText(alias);
    if (!cleanAlias) continue;
    const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegex(cleanAlias)}([^a-z0-9]|$)`, 'i');
    if (pattern.test(normalizedText)) {
      return cleanAlias;
    }
  }
  return null;
}

/**
 * Detect Romanian registration status from title/description text.
 * @param {string} text
 * @returns {boolean|null} true = inmatriculata RO, false = neinmatriculata/import, null = necunoscut
 */
export function extractRegistrationStatus(text) {
  const norm = normalizeText(text);
  if (!norm) return null;

  const unregisteredRe =
    /\b(neinmatriculat[aăe]?|ne\s+inmatriculat[aăe]?|numere\s+rosii|nr\s+rosii|nerulat[aă]?\s+in\s+(ro|romania)|recent\s+adus[aă]?|adus[aă]?\s+recent|import\s+(germania|franta|italia|belgia|olanda|austria))\b/i;
  if (unregisteredRe.test(norm)) {
    return false;
  }

  const registeredRe =
    /\b(inmatriculat[aă]?\s*(in\s*)?(ro|romania)?|numere\s+de\s+romania|cumparat[aă]?\s+de\s+nou[aă]?\s+din\s+romania)\b/i;
  if (registeredRe.test(norm)) {
    return true;
  }

  return null;
}

/**
 * Resolve a car listing against the curated tracked models list.
 * Distinguishes explicit alias matches, unambiguous production years, and
 * overlap years that require manual generation assignment.
 *
 * @param {object} listing
 * @param {object[]} trackedModels
 * @returns {{
 *   matched: boolean,
 *   trackedModelId: string|null,
 *   brand: string|null,
 *   model: string|null,
 *   generation: string|null,
 *   generationStatus: 'confirmed'|'inferred_by_year'|'ambiguous'|'untracked',
 *   candidateGenerations: string[],
 *   withinBudget: boolean,
 *   matchedAlias: string|null
 * }}
 */
export function resolveTrackedGeneration(listing, trackedModels = STARTER_TRACKED_MODELS) {
  const entries = (trackedModels || [])
    .map(normalizeTrackedEntry)
    .filter((e) => e.isActive);

  const detected = listing?.brand && listing?.model
    ? { brand: listing.brand, model: listing.model }
    : detectBrandModel(listing?.title || '', listing?.modelParam || '');

  if (!detected?.brand || !detected?.model) {
    return {
      matched: false,
      trackedModelId: null,
      brand: detected?.brand || null,
      model: detected?.model || null,
      generation: null,
      generationStatus: 'untracked',
      candidateGenerations: [],
      withinBudget: true,
      matchedAlias: null
    };
  }

  const modelEntries = entries.filter(
    (e) =>
      e.brand.toLowerCase() === detected.brand.toLowerCase() &&
      e.model.toLowerCase() === detected.model.toLowerCase()
  );

  if (modelEntries.length === 0) {
    return {
      matched: false,
      trackedModelId: null,
      brand: detected.brand,
      model: detected.model,
      generation: null,
      generationStatus: 'untracked',
      candidateGenerations: [],
      withinBudget: true,
      matchedAlias: null
    };
  }

  const searchText = normalizeText(`${listing?.title || ''} ${listing?.description || ''}`);
  const year = Number.isInteger(listing?.year) ? listing.year : null;
  const priceEur = typeof listing?.priceEur === 'number' ? listing.priceEur : null;

  // 1) Explicit alias match (highest priority, e.g. "Golf 7", "Passat B8", "Mk6")
  const aliasHits = [];
  for (const entry of modelEntries) {
    const hit = matchesAlias(searchText, entry.aliases);
    if (hit) {
      aliasHits.push({ entry, hit });
    }
  }

  if (aliasHits.length === 1) {
    const { entry, hit } = aliasHits[0];
    // Sanity check: if listing has a year, allow ±1 tolerance for late registrations
    const yearCompatible = year === null || (year >= entry.yearFrom - 1 && year <= entry.yearTo + 1);
    if (yearCompatible) {
      return {
        matched: true,
        trackedModelId: entry.id,
        brand: entry.brand,
        model: entry.model,
        generation: entry.generation,
        generationStatus: 'confirmed',
        candidateGenerations: [],
        withinBudget: priceEur === null || priceEur <= entry.maxPriceEur,
        matchedAlias: hit
      };
    }
  }

  // 2) Year-based resolution (checks whether the year falls into 1 generation or an overlap)
  if (year !== null) {
    const yearMatches = modelEntries.filter((e) => year >= e.yearFrom && year <= e.yearTo);

    if (yearMatches.length === 1) {
      const entry = yearMatches[0];
      return {
        matched: true,
        trackedModelId: entry.id,
        brand: entry.brand,
        model: entry.model,
        generation: entry.generation,
        generationStatus: 'inferred_by_year',
        candidateGenerations: [],
        withinBudget: priceEur === null || priceEur <= entry.maxPriceEur,
        matchedAlias: null
      };
    }

    if (yearMatches.length > 1) {
      const maxBudget = Math.max(...yearMatches.map((e) => e.maxPriceEur));
      return {
        matched: true,
        trackedModelId: null,
        brand: detected.brand,
        model: detected.model,
        generation: null,
        generationStatus: 'ambiguous',
        candidateGenerations: yearMatches.map((e) => e.generation),
        withinBudget: priceEur === null || priceEur <= maxBudget,
        matchedAlias: null
      };
    }
  }

  // 3) Model is tracked, but neither alias nor production year matched a generation
  const maxBudget = Math.max(...modelEntries.map((e) => e.maxPriceEur));
  return {
    matched: false,
    trackedModelId: null,
    brand: detected.brand,
    model: detected.model,
    generation: null,
    generationStatus: 'untracked',
    candidateGenerations: [],
    withinBudget: priceEur === null || priceEur <= maxBudget,
    matchedAlias: null
  };
}

/**
 * Convert a normalized CarListing into a Supabase `market_listings` row ready for upsert.
 * Applies junk/placeholder-price detection and extracts registration status.
 *
 * @param {object} listing
 * @param {object[]} trackedModels
 * @returns {object}
 */
export function toSupabaseListingRow(listing, trackedModels = STARTER_TRACKED_MODELS) {
  const resolved = resolveTrackedGeneration(listing, trackedModels);
  const risk = detectRiskSignals(listing);
  const placeholder = isPlaceholderPrice(listing?.priceEur);

  const junkReasons = [];
  if (listing?.notACar) junkReasons.push('not_a_car');
  if (placeholder) junkReasons.push('placeholder_price');
  if (risk.isDamaged) junkReasons.push('damaged');
  if (!resolved.withinBudget) junkReasons.push('over_budget');

  const source = listing?.source || 'olx';
  const externalId = String(listing?.id || '');
  const compositeId = externalId.includes(':') ? externalId : `${source}:${externalId}`;

  const registered =
    typeof listing?.registered === 'boolean'
      ? listing.registered
      : extractRegistrationStatus(`${listing?.title || ''} ${listing?.description || ''}`);

  return {
    id: compositeId,
    source,
    external_id: externalId,
    tracked_model_id: resolved.trackedModelId,
    brand: resolved.brand,
    model: resolved.model,
    generation: resolved.generation,
    generation_status: resolved.generationStatus,
    candidate_generations: resolved.candidateGenerations,
    title: String(listing?.title || '').trim(),
    url: String(listing?.url || '').trim(),
    image_url: String(listing?.imageUrl || '').trim(),
    price_eur: typeof listing?.priceEur === 'number' ? Math.round(listing.priceEur) : null,
    price_raw: typeof listing?.price === 'number' ? Math.round(listing.price) : null,
    currency: listing?.currency || 'EUR',
    negotiable: Boolean(listing?.negotiable),
    year: Number.isInteger(listing?.year) ? listing.year : null,
    mileage_km: typeof listing?.mileageKm === 'number' ? Math.round(listing.mileageKm) : null,
    fuel: listing?.fuel || null,
    engine_cc: typeof listing?.engineCc === 'number' ? Math.round(listing.engineCc) : null,
    engine_power_hp: typeof listing?.enginePower === 'number' ? Math.round(listing.enginePower) : null,
    transmission: listing?.transmission || null,
    registered,
    location: String(listing?.location || '').trim(),
    seller_type: listing?.sellerType || (listing?.isBusiness ? 'dealer' : null),
    is_junk: junkReasons.length > 0,
    junk_reason: junkReasons.join(','),
    extra_attrs: {
      ...(listing?.extraAttrs && typeof listing.extraAttrs === 'object' ? listing.extraAttrs : {}),
      vin: listing?.vin || undefined,
      matchedAlias: resolved.matchedAlias || undefined
    },
    last_seen_at: listing?.fetchedAt || new Date().toISOString(),
    is_active: true
  };
}

/**
 * Deduplicate and filter a batch of parsed listings to only curated tracked models
 * ready for Supabase upsert. Excludes spare parts (notACar) and untracked vehicles.
 *
 * @param {object[]} listings
 * @param {object[]} trackedModels
 * @returns {object[]}
 */
export function prepareTrackedSupabaseRows(listings, trackedModels = STARTER_TRACKED_MODELS) {
  const byId = new Map();
  for (const raw of listings || []) {
    if (!raw || !raw.id || !raw.url || raw.notACar) continue;
    const resolved = resolveTrackedGeneration(raw, trackedModels);
    if (!resolved.matched) continue;

    const row = toSupabaseListingRow(raw, trackedModels);
    if (row.is_junk && row.junk_reason.includes('not_a_car')) continue;

    const prev = byId.get(row.id);
    if (!prev) {
      byId.set(row.id, row);
    } else {
      // Merge richer detail fields if the same listing appears both on search and detail
      byId.set(row.id, {
        ...prev,
        ...row,
        fuel: row.fuel || prev.fuel,
        engine_cc: row.engine_cc ?? prev.engine_cc,
        engine_power_hp: row.engine_power_hp ?? prev.engine_power_hp,
        transmission: row.transmission || prev.transmission,
        registered: row.registered ?? prev.registered,
        mileage_km: row.mileage_km ?? prev.mileage_km,
        year: row.year ?? prev.year
      });
    }
  }
  return Array.from(byId.values());
}
