/**
 * Buy Box filtering and Romanian automotive noise/risk signal detection.
 */

const PLACEHOLDER_EXACT_VALUES = new Set([
  1, 2, 5, 10, 11, 50, 99, 100, 111, 123, 500,
  999, 1000, 1111, 1234, 9999, 11111, 12345, 99999, 123456, 999999, 1234567
]);

const DAMAGED_OR_PARTS_KEYWORDS = [
  'avariat',
  'avariata',
  'accident',
  'lovit',
  'lovita',
  'dezmembrari',
  'dezmembrez',
  'pentru piese',
  'pt piese',
  'dauna totala',
  'volan dreapta',
  'fara acte',
  'radiat',
  'radiata',
  'nu porneste',
  'motor defect',
  'cutie defecta',
  'epava'
];

const DEALER_KEYWORDS = [
  'parc auto',
  'auto rulate',
  'dealer',
  'finantare',
  'rate fixe',
  'leasing',
  'tva deductibil',
  'se emite factura',
  'garantie',
  'buy back',
  'buy-back',
  'import germania',
  'numere provizorii incluse'
];

const AGGRESSIVE_DEALER_KEYWORDS = [
  'rate',
  'credit auto',
  'posibilitate',
  'stoc',
  'showroom',
  'srl',
  'oferta saptamanii',
  'km certificati'
];

/**
 * Normalize Romanian text (lowercase + strip diacritics) for reliable matching.
 * @param {string} input
 * @returns {string}
 */
export function normalizeText(input) {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Detect obviously fake / placeholder prices commonly used on Romanian classifieds.
 * @param {number|null} priceEur
 * @returns {boolean}
 */
export function isPlaceholderPrice(priceEur) {
  if (typeof priceEur !== 'number' || !Number.isFinite(priceEur) || priceEur <= 0) {
    return true;
  }
  if (priceEur < 350) {
    return true;
  }
  return PLACEHOLDER_EXACT_VALUES.has(Math.round(priceEur));
}

function findMatchedTerms(text, terms) {
  return terms.filter((term) => text.includes(term));
}

/**
 * Inspect a listing for risk, damage, placeholder price, and dealer signals.
 * @param {object} listing
 * @returns {{isPlaceholder: boolean, isDamaged: boolean, isDealer: boolean, isPossibleDealer: boolean, matchedDamaged: string[], matchedDealer: string[]}}
 */
export function detectRiskSignals(listing) {
  const haystack = normalizeText(`${listing.title || ''} ${listing.description || ''} ${listing.sellerName || ''}`);
  const matchedDamaged = findMatchedTerms(haystack, DAMAGED_OR_PARTS_KEYWORDS);
  const matchedDealerBase = findMatchedTerms(haystack, DEALER_KEYWORDS);
  const matchedDealerAggressive = findMatchedTerms(haystack, AGGRESSIVE_DEALER_KEYWORDS);

  const isPlaceholder = isPlaceholderPrice(listing.priceEur);
  const isDamaged = matchedDamaged.length > 0;
  const isDealer = Boolean(listing.isBusiness) || matchedDealerBase.length > 0;
  const isPossibleDealer = isDealer || matchedDealerAggressive.length >= 2;

  return {
    isPlaceholder,
    isDamaged,
    isDealer,
    isPossibleDealer,
    matchedDamaged,
    matchedDealer: [...matchedDealerBase, ...matchedDealerAggressive]
  };
}

/**
 * Evaluate whether a listing matches the user's Buy Box and quality toggles.
 * @param {object} listing
 * @param {object} buyBox
 * @returns {{pass: boolean, reasons: string[], signals: object}}
 */
export function evaluateBuyBox(listing, buyBox) {
  const signals = detectRiskSignals(listing);
  const reasons = [];
  const haystack = normalizeText(`${listing.title || ''} ${listing.description || ''}`);

  if (buyBox.blockPlaceholderPrice && signals.isPlaceholder) {
    reasons.push('Preț fals / placeholder');
  }
  if (buyBox.blockDamaged && signals.isDamaged) {
    reasons.push(`Risc / avariat (${signals.matchedDamaged[0]})`);
  }
  if (buyBox.blockDealers && signals.isDealer) {
    reasons.push('Parc auto / Dealer');
  } else if (buyBox.aggressiveDealerFilter && signals.isPossibleDealer) {
    reasons.push('Posibil dealer (filtru agresiv)');
  }

  if (typeof listing.priceEur === 'number') {
    if (typeof buyBox.minPriceEur === 'number' && buyBox.minPriceEur > 0 && listing.priceEur < buyBox.minPriceEur) {
      reasons.push(`Sub buget minim (${buyBox.minPriceEur} €)`);
    }
    if (typeof buyBox.maxPriceEur === 'number' && buyBox.maxPriceEur > 0 && listing.priceEur > buyBox.maxPriceEur) {
      reasons.push(`Peste buget maxim (${buyBox.maxPriceEur} €)`);
    }
  }

  if (typeof listing.year === 'number') {
    if (typeof buyBox.minYear === 'number' && buyBox.minYear > 0 && listing.year < buyBox.minYear) {
      reasons.push(`An sub ${buyBox.minYear}`);
    }
    if (typeof buyBox.maxYear === 'number' && buyBox.maxYear > 0 && listing.year > buyBox.maxYear) {
      reasons.push(`An peste ${buyBox.maxYear}`);
    }
  }

  if (typeof listing.mileageKm === 'number' && typeof buyBox.maxMileageKm === 'number' && buyBox.maxMileageKm > 0) {
    if (listing.mileageKm > buyBox.maxMileageKm) {
      reasons.push(`Rulaj peste ${buyBox.maxMileageKm.toLocaleString('ro-RO')} km`);
    }
  }

  if (buyBox.fuel && buyBox.fuel !== 'any' && listing.fuel) {
    if (!normalizeText(listing.fuel).includes(normalizeText(buyBox.fuel))) {
      reasons.push(`Combustibil diferit (${listing.fuel})`);
    }
  }

  if (buyBox.transmission && buyBox.transmission !== 'any' && listing.transmission) {
    if (!normalizeText(listing.transmission).includes(normalizeText(buyBox.transmission))) {
      reasons.push(`Transmisie diferită (${listing.transmission})`);
    }
  }

  if (buyBox.county) {
    const locNorm = normalizeText(listing.location);
    const countyNorm = normalizeText(buyBox.county);
    if (locNorm && !locNorm.includes(countyNorm)) {
      reasons.push(`Alt județ (${listing.location})`);
    }
  }

  if (buyBox.queryKeywords) {
    const groups = String(buyBox.queryKeywords)
      .split(',')
      .map((s) => normalizeText(s))
      .filter(Boolean);
    if (groups.length > 0 && !groups.some((term) => haystack.includes(term))) {
      reasons.push('Nu conține cuvintele-cheie cerute');
    }
  }

  if (buyBox.excludeKeywords) {
    const blocked = String(buyBox.excludeKeywords)
      .split(',')
      .map((s) => normalizeText(s))
      .filter(Boolean);
    const hit = blocked.find((term) => haystack.includes(term));
    if (hit) {
      reasons.push(`Cuvânt exclus: "${hit}"`);
    }
  }

  return {
    pass: reasons.length === 0,
    reasons,
    signals
  };
}
