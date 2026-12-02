/**
 * Romanian Market Comparables (Comps), tiered median/trimmed-mean fair price,
 * and deal-scoring engine — strictly isolating brands so Ford never gets Dacia comps.
 */

import { detectRiskSignals, isPlaceholderPrice, normalizeText } from './filters.js';

const STOP_WORDS = new Set([
  'vand', 'schimb', 'auto', 'masina', 'autoturism', 'urgent', 'pret', 'negociabil',
  'euro', 'eur', 'lei', 'ron', 'an', 'km', 'reali', 'proprietar', 'unic', 'stare',
  'buna', 'perfecta', 'impecabila', 'recent', 'adus', 'import', 'taxa', 'acte',
  'motor', 'cp', 'cai', 'tce', 'dci', 'tdi', 'tsi', 'fsi', 'hdi', 'cdti', 'cdi',
  'mpi', 'in', 'cu', 'fara', 'pe', 'de', 'la', 'din', 'pentru', 'sau', 'si',
  'euro4', 'euro5', 'euro6', 'garantie', 'credit', 'leasing', 'tva', 'deductibil'
]);

/**
 * Compute median of numeric values.
 * @param {number[]} values
 * @returns {number|null}
 */
export function median(values) {
  if (!Array.isArray(values) || values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

/**
 * Compute arithmetic mean of numeric values.
 * @param {number[]} values
 * @returns {number|null}
 */
export function mean(values) {
  if (!Array.isArray(values) || values.length === 0) return null;
  const sum = values.reduce((acc, n) => acc + n, 0);
  return Math.round(sum / values.length);
}

/**
 * Compute trimmed mean (removing top/bottom extremes) to prevent outliers from skewing the average.
 * @param {number[]} values
 * @param {number} trimRatio
 * @returns {number|null}
 */
export function trimmedMean(values, trimRatio = 0.1) {
  if (!Array.isArray(values) || values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const trimCount = sorted.length >= 5 ? Math.max(1, Math.floor(sorted.length * trimRatio)) : 0;
  const sliced = sorted.slice(trimCount, sorted.length - trimCount);
  return mean(sliced.length ? sliced : sorted);
}

/**
 * Extract vehicle identity tokens from a title when catalog brand/model is missing.
 * Excludes numeric-only tokens and generic engine/spec words.
 * @param {string} title
 * @returns {string[]}
 */
export function extractModelTokens(title) {
  return normalizeText(title)
    .replace(/\b(19|20)\d{2}\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok) && !/^\d+$/.test(tok))
    .slice(0, 4);
}

function sameCarModel(a, b) {
  if (a.brand && a.model && b.brand && b.model) {
    return a.brand === b.brand && a.model === b.model;
  }
  if (a.brand && b.brand && a.brand !== b.brand) {
    return false;
  }
  const tokA = extractModelTokens(a.title);
  const tokB = new Set(extractModelTokens(b.title));
  if (tokA.length < 2 || tokB.size < 2) return false;
  let hits = 0;
  for (const t of tokA) if (tokB.has(t)) hits += 1;
  return hits >= 2;
}

function similarKm(a, b) {
  return Boolean(
    typeof a.mileageKm === 'number' && a.mileageKm > 0 &&
    typeof b.mileageKm === 'number' && b.mileageKm > 0 &&
    b.mileageKm >= a.mileageKm * 0.6 &&
    b.mileageKm <= a.mileageKm * 1.4
  );
}

function similarYear(a, b, tolerance = 1) {
  return Boolean(
    typeof a.year === 'number' &&
    typeof b.year === 'number' &&
    Math.abs(b.year - a.year) <= tolerance
  );
}

/**
 * Compute aggregate stats across a cleaned comparison pool.
 * @param {object[]} listings
 * @returns {{count: number, medianEur: number|null, meanEur: number|null, trimmedMeanEur: number|null, medianYear: number|null, medianKm: number|null, withCompleteData: number}}
 */
export function computePoolStats(listings) {
  const valid = (listings || []).filter(
    (item) => item && !item.notACar && typeof item.priceEur === 'number' && !isPlaceholderPrice(item.priceEur)
  );
  const prices = valid.map((i) => i.priceEur);
  const years = valid.filter((i) => typeof i.year === 'number').map((i) => i.year);
  const kms = valid.filter((i) => typeof i.mileageKm === 'number').map((i) => i.mileageKm);
  const withCompleteData = valid.filter((i) => typeof i.year === 'number' && typeof i.mileageKm === 'number').length;

  return {
    count: valid.length,
    medianEur: median(prices),
    meanEur: mean(prices),
    trimmedMeanEur: trimmedMean(prices),
    medianYear: median(years),
    medianKm: median(kms),
    withCompleteData
  };
}

/**
 * Select the highest-precision comparable pool while strictly isolating brands.
 * @param {object} target
 * @param {object[]} cleanPool
 * @param {{allowCrossBrandFallback?: boolean}} options
 * @returns {{pool: object[], tier: string}}
 */
function selectComparablePool(target, cleanPool, options = {}) {
  const others = cleanPool.filter((o) => o.id !== target.id);

  // If brand is known, strictly keep comparables of the SAME brand so Ford never compares to Dacia
  const brandPool = target.brand ? others.filter((o) => o.brand === target.brand) : others;

  // Tier 0a: Same model + year (±2) + km (±40%)
  if (target.year && target.mileageKm) {
    const tier0a = brandPool.filter((o) => sameCarModel(target, o) && similarYear(target, o, 2) && similarKm(target, o));
    if (tier0a.length >= 3) return { pool: tier0a, tier: 'model_year_km' };
  }

  // Tier 0b: Same model + year (±2)
  const tier0b = brandPool.filter((o) => sameCarModel(target, o) && (!target.year || !o.year || similarYear(target, o, 2)));
  if (tier0b.length >= 2) return { pool: tier0b, tier: 'model_year' };

  // Tier 0c: Same model regardless of year (e.g., Ford Focus 2012 vs Ford Focus 2018 before falling back to other models)
  const tier0c = brandPool.filter((o) => sameCarModel(target, o));
  if (tier0c.length >= 2) return { pool: tier0c, tier: 'model_only' };

  // If brand is known, fallback ONLY within the same brand (never cross-brand!)
  if (target.brand) {
    if (target.year && target.mileageKm) {
      const tier1 = brandPool.filter((o) => similarYear(target, o, 1) && similarKm(target, o));
      if (tier1.length >= 2) return { pool: tier1, tier: 'brand_year_km' };
    }
    if (target.year) {
      const tier2 = brandPool.filter((o) => similarYear(target, o, 1));
      if (tier2.length >= 2) return { pool: tier2, tier: 'brand_year' };
    }
    if (brandPool.length >= 2) return { pool: brandPool, tier: 'brand_fallback' };
    return { pool: brandPool, tier: 'insufficient' };
  }

  // Unknown brand: only allow year/km fallback when pool is scoped to the active search
  if (options.allowCrossBrandFallback) {
    if (target.year && target.mileageKm) {
      const tier1 = others.filter((o) => similarYear(target, o, 1) && similarKm(target, o));
      if (tier1.length >= 2) return { pool: tier1, tier: 'year_km' };
    }
    if (target.year) {
      const tier2 = others.filter((o) => similarYear(target, o, 1));
      if (tier2.length >= 2) return { pool: tier2, tier: 'year_only' };
    }
    if (others.length >= 2) return { pool: others, tier: 'global_fallback' };
  }

  return { pool: [], tier: 'insufficient' };
}

/**
 * Compute comparable market prices (median + mean), score (1-10 & 0-100),
 * and net Romanian resale margin for a listing.
 * @param {object} target
 * @param {object[]} allListings
 * @param {object} settings
 * @param {{allowCrossBrandFallback?: boolean}} options
 * @returns {object}
 */
export function computeComps(target, allListings, settings = {}, options = {}) {
  const rarCost = Number(settings.rarCostEur ?? 250);
  const prepCost = Number(settings.prepCostEur ?? 300);
  const minDiscountPct = Number(settings.minDiscountPct ?? 12);
  const nowYear = new Date().getFullYear();

  if (!target || target.notACar || typeof target.priceEur !== 'number' || isPlaceholderPrice(target.priceEur)) {
    return {
      label: 'INSUFFICIENT_COMPS',
      tier: 'insufficient',
      sampleSize: 0,
      confidence: 'none',
      estimatedMarketEur: null,
      meanMarketEur: null,
      rawMeanEur: null,
      lowMarketEur: null,
      highMarketEur: null,
      diffEur: null,
      discountPct: null,
      estimatedProfitEur: null,
      pricePerYearEur: null,
      suspect: false,
      dealScore10: 1,
      dealScore: 0
    };
  }

  const cleanPool = (allListings || []).filter((item) => {
    if (!item || item.notACar) return false;
    if (typeof item.priceEur !== 'number' || isPlaceholderPrice(item.priceEur)) return false;
    return !detectRiskSignals(item).isDamaged;
  });

  const poolStats = computePoolStats(cleanPool);
  const { pool, tier } = selectComparablePool(target, cleanPool, options);

  if (pool.length < 2) {
    return {
      label: 'INSUFFICIENT_COMPS',
      tier: 'insufficient',
      sampleSize: pool.length,
      confidence: 'low',
      estimatedMarketEur: null,
      meanMarketEur: null,
      rawMeanEur: null,
      lowMarketEur: null,
      highMarketEur: null,
      diffEur: null,
      discountPct: null,
      estimatedProfitEur: null,
      pricePerYearEur: target.year ? Math.round(target.priceEur / Math.max(1, nowYear - target.year)) : null,
      suspect: false,
      dealScore10: 5,
      dealScore: 30
    };
  }

  const prices = pool.map((c) => c.priceEur).sort((a, b) => a - b);
  const estimatedMarketEur = median(prices);
  const meanMarketEur = trimmedMean(prices);
  const rawMeanEur = mean(prices);
  const lowMarketEur = prices[Math.floor(prices.length * 0.25)] ?? prices[0];
  const highMarketEur = prices[Math.min(prices.length - 1, Math.floor(prices.length * 0.75))];

  const diffEur = estimatedMarketEur - target.priceEur;
  const discountPct = Number(((diffEur / estimatedMarketEur) * 100).toFixed(1));
  const deltaFromFairPct = -discountPct;
  const estimatedProfitEur = Math.round(diffEur - rarCost - prepCost);
  const suspect = target.priceEur <= estimatedMarketEur * 0.5;
  const pricePerYearEur = target.year
    ? Math.round(target.priceEur / Math.max(1, nowYear - target.year))
    : null;

  let label = 'FAIR';
  if (discountPct >= minDiscountPct) {
    label = 'UNDER_MARKET';
  } else if (discountPct <= -10) {
    label = 'OVER_MARKET';
  }

  let discountScore = Math.max(1, Math.min(10, 5 - deltaFromFairPct / 6));
  let kmScore = 5;
  if (target.mileageKm && poolStats.medianKm) {
    kmScore = Math.max(1, Math.min(10, 5 + ((poolStats.medianKm - target.mileageKm) / poolStats.medianKm) * 5));
  }
  let yearScore = 5;
  if (target.year && poolStats.medianYear) {
    yearScore = Math.max(1, Math.min(10, 5 + (target.year - poolStats.medianYear) * 1.2));
  }
  const dealScore10 = Math.max(1, Math.min(10, Math.round(0.6 * discountScore + 0.2 * kmScore + 0.2 * yearScore)));

  const risk = detectRiskSignals(target);
  let dealScore = Math.round(dealScore10 * 10);
  if (!risk.isDealer) dealScore = Math.min(100, dealScore + 5);
  if (risk.isDamaged) dealScore = Math.max(0, dealScore - 40);

  const lowConfidenceTiers = new Set(['brand_fallback', 'year_only', 'global_fallback']);
  const confidence = lowConfidenceTiers.has(tier)
    ? 'low'
    : pool.length >= 8 ? 'high' : pool.length >= 3 ? 'medium' : 'low';

  return {
    label,
    tier,
    sampleSize: pool.length,
    confidence,
    estimatedMarketEur,
    meanMarketEur,
    rawMeanEur,
    lowMarketEur,
    highMarketEur,
    diffEur,
    discountPct,
    estimatedProfitEur,
    pricePerYearEur,
    suspect,
    dealScore10,
    dealScore
  };
}
