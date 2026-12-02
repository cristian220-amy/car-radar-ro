/**
 * Romanian Market Comparables (Comps), valuation, and deal-scoring engine.
 */

import { detectRiskSignals, isPlaceholderPrice, normalizeText } from './filters.js';

const STOP_WORDS = new Set([
  'vand', 'schimb', 'auto', 'masina', 'autoturism', 'urgent', 'pret', 'negociabil',
  'euro', 'eur', 'lei', 'ron', 'an', 'km', 'reali', 'proprietar', 'unic', 'stare',
  'buna', 'perfecta', 'impecabila', 'recent', 'adus', 'import', 'taxa', 'acte'
]);

/**
 * Extract vehicle identity tokens (brand/model hints) from a listing title.
 * @param {string} title
 * @returns {string[]}
 */
export function extractModelTokens(title) {
  return normalizeText(title)
    .replace(/\b(19|20)\d{2}\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok) && !/^\d{4,}$/.test(tok))
    .slice(0, 4);
}

function median(sorted) {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[mid]
    : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

function tokenOverlapCount(tokensA, tokensB) {
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  const setB = new Set(tokensB);
  let hits = 0;
  for (const tok of tokensA) {
    if (setB.has(tok)) hits += 1;
  }
  return hits;
}

/**
 * Compute comparable market prices and profit potential for a target car listing.
 * @param {object} target
 * @param {object[]} allListings
 * @param {object} settings
 * @returns {object}
 */
export function computeComps(target, allListings, settings = {}) {
  const rarCost = Number(settings.rarCostEur ?? 250);
  const prepCost = Number(settings.prepCostEur ?? 300);
  const minDiscountPct = Number(settings.minDiscountPct ?? 10);

  if (typeof target.priceEur !== 'number' || isPlaceholderPrice(target.priceEur)) {
    return {
      label: 'INSUFFICIENT_COMPS',
      sampleSize: 0,
      confidence: 'none',
      estimatedMarketEur: null,
      lowMarketEur: null,
      highMarketEur: null,
      diffEur: null,
      discountPct: null,
      estimatedProfitEur: null,
      dealScore: 0
    };
  }

  const targetTokens = extractModelTokens(target.title);
  const minOverlap = targetTokens.length >= 2 ? 2 : 1;

  const candidates = allListings.filter((item) => {
    if (!item || item.id === target.id) return false;
    if (typeof item.priceEur !== 'number' || isPlaceholderPrice(item.priceEur)) return false;
    const signals = detectRiskSignals(item);
    if (signals.isDamaged) return false;

    const overlap = tokenOverlapCount(targetTokens, extractModelTokens(item.title));
    if (overlap < minOverlap) return false;

    if (typeof target.year === 'number' && typeof item.year === 'number') {
      if (Math.abs(target.year - item.year) > 2) return false;
    }

    if (typeof target.mileageKm === 'number' && typeof item.mileageKm === 'number') {
      if (Math.abs(target.mileageKm - item.mileageKm) > 60000) return false;
    }

    return true;
  });

  if (candidates.length < 2) {
    return {
      label: 'INSUFFICIENT_COMPS',
      sampleSize: candidates.length,
      confidence: 'low',
      estimatedMarketEur: null,
      lowMarketEur: null,
      highMarketEur: null,
      diffEur: null,
      discountPct: null,
      estimatedProfitEur: null,
      dealScore: 30
    };
  }

  const prices = candidates.map((c) => c.priceEur).sort((a, b) => a - b);
  const estimatedMarketEur = median(prices);
  const lowMarketEur = prices[Math.floor(prices.length * 0.25)] ?? prices[0];
  const highMarketEur = prices[Math.min(prices.length - 1, Math.floor(prices.length * 0.75))];

  const diffEur = estimatedMarketEur - target.priceEur;
  const discountPct = Number(((diffEur / estimatedMarketEur) * 100).toFixed(1));
  const estimatedProfitEur = Math.round(diffEur - rarCost - prepCost);

  let label = 'FAIR';
  if (discountPct >= minDiscountPct) {
    label = 'UNDER_MARKET';
  } else if (discountPct <= -10) {
    label = 'OVER_MARKET';
  }

  const confidence = candidates.length >= 8 ? 'high' : candidates.length >= 3 ? 'medium' : 'low';
  const risk = detectRiskSignals(target);
  let dealScore = 50 + Math.round(discountPct * 2);
  if (!risk.isDealer) dealScore += 8;
  if (risk.isDamaged) dealScore -= 40;
  dealScore = Math.max(0, Math.min(100, dealScore));

  return {
    label,
    sampleSize: candidates.length,
    confidence,
    estimatedMarketEur,
    lowMarketEur,
    highMarketEur,
    diffEur,
    discountPct,
    estimatedProfitEur,
    dealScore
  };
}
