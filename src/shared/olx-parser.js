/**
 * Zero-dependency parser for OLX.ro search pages and listing detail pages,
 * hardened with battle-tested DOM selectors from olx-masini-filtru.
 */

import { normalizeListing } from './schema.js';

const NOW_YEAR = new Date().getFullYear();

const BOT_CHALLENGE_PATTERNS = [
  'geo.captcha-delivery.com',
  'datadome',
  'cf-browser-verification',
  'verify you are human',
  'access denied'
];

const DEALER_HINTS = [
  /\bdealer\b/i, /\bshowroom\b/i, /\bauto\s?rulate\b/i, /\bparc auto\b/i,
  /\bleasing\b/i, /\btva\s+(deductibil|inclus)\b/i, /\bgaran[tț]ie\b/i,
  /\bbuy\s?back\b/i, /\bfinan[tț]are\b/i, /\brate\s+fixe\b/i, /\bstoc\b/i
];

const DETAIL_SPEC_LABELS = [
  ['fuel', /^combustibil$/i],
  ['engineCc', /^capacitate\s+motor$/i],
  ['gearbox', /^cutie\s+de\s+viteze$/i],
  ['enginePower', /^putere$/i],
  ['modelParam', /^model$/i]
];

/**
 * Detect whether a response or page contains an anti-bot/CAPTCHA challenge.
 * Always pause cleanly when triggered — never attempt to bypass.
 * @param {string} htmlOrText
 * @returns {boolean}
 */
export function detectBotChallenge(htmlOrText) {
  const lower = String(htmlOrText || '').toLowerCase();
  return BOT_CHALLENGE_PATTERNS.some((pat) => lower.includes(pat));
}

/**
 * Detect seller type ("dealer" | "private" | null) from card/detail text.
 * @param {string} text
 * @returns {'dealer'|'private'|null}
 */
export function detectSellerFromText(text) {
  const lower = String(text || '').toLowerCase();
  if (/\bfirm[aă]\b/.test(lower)) return 'dealer';
  if (/\bprivat\b|persoan[aă] fizic[aă]/.test(lower)) return 'private';
  let score = 0;
  for (const rx of DEALER_HINTS) {
    if (rx.test(lower)) score += 1;
  }
  if (score >= 2) return 'dealer';
  if (/\bproprietar\b/.test(lower)) return 'private';
  return null;
}

/**
 * Parse a human price string from OLX (e.g. "12 500 €", "45.000 lei", "8 900 EUR Negociabil").
 * @param {string} text
 * @returns {{price: number|null, currency: string, negotiable: boolean}}
 */
export function parsePriceText(text) {
  const raw = String(text || '');
  const negotiable = /negociabil/i.test(raw);
  const isLei = /\b(lei|ron)\b/i.test(raw);
  const currency = isLei ? 'RON' : 'EUR';
  const match = raw.match(/(\d[\d\s.\u00a0]*\d|\d)/);
  if (!match) {
    return { price: null, currency, negotiable };
  }
  const digits = match[1].replace(/[^\d]/g, '');
  const value = Number.parseInt(digits, 10);
  return {
    price: Number.isFinite(value) && value > 0 ? value : null,
    currency,
    negotiable
  };
}

/**
 * Extract year and mileage (km) cleanly, preventing adjacent year+km concatenation bugs.
 * @param {string} text
 * @returns {{year: number|null, mileageKm: number|null}}
 */
export function parseYearAndMileage(text) {
  const raw = String(text || '');

  const readKm = (src) => {
    const m = src.match(/\b(\d{1,3}(?:[\s.\u00a0]\d{3})+|\d{1,6})\s*km\b/i);
    if (!m) return null;
    const km = Number.parseInt(m[1].replace(/[^\d]/g, ''), 10);
    return Number.isFinite(km) && km > 0 && km <= 1000000 ? km : null;
  };

  const withoutYear = raw.replace(/\b(19[89]\d|20[0-5]\d)\b/g, ' ');
  let mileageKm = readKm(withoutYear);
  if (mileageKm === null) {
    mileageKm = readKm(raw);
  }

  const withoutKm = raw.replace(/\b(\d{1,3}(?:[\s.\u00a0]\d{3})+|\d{1,6})\s*km\b/gi, ' ');
  const yearMatches = withoutKm.match(/\b(19[89]\d|20[0-5]\d)\b/g) || [];
  let year = null;
  for (const candidate of yearMatches) {
    const n = Number.parseInt(candidate, 10);
    if (n >= 1980 && n <= NOW_YEAR + 1) {
      year = n;
      break;
    }
  }

  return { year, mileageKm };
}

/**
 * Extract year and mileage directly from small OLX leaf elements (avoids full-card concatenation).
 * @param {Element} card
 * @returns {{year: number|null, mileageKm: number|null}}
 */
export function parseLeafCardParams(card) {
  const out = { year: null, mileageKm: null };
  if (!card || typeof card.querySelectorAll !== 'function') return out;

  const clean = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim();
  const validYear = (n) => n >= 1980 && n <= NOW_YEAR + 1;
  const validKm = (n) => Number.isFinite(n) && n > 0 && n <= 1000000;
  const toNum = (str) => Number.parseInt(String(str).replace(/[^\d]/g, ''), 10);

  const els = card.querySelectorAll('span, p, div, li');
  for (const el of els) {
    const t = clean(el);
    if (!t || t.length > 40) continue;
    const m = t.match(/^(\d{4})\s*[-–·]?\s*([\d.\s\u00a0]+)\s*km$/i);
    if (!m) continue;
    const y = Number.parseInt(m[1], 10);
    const k = toNum(m[2]);
    if (validYear(y)) out.year = y;
    if (validKm(k)) out.mileageKm = k;
    if (out.year !== null || out.mileageKm !== null) return out;
  }

  for (const el of els) {
    const t = clean(el);
    if (!t || t.length > 40) continue;
    if (out.mileageKm === null) {
      const mk = t.match(/^([\d.\s\u00a0]+)\s*km$/i);
      if (mk) {
        const k = toNum(mk[1]);
        if (validKm(k)) out.mileageKm = k;
      }
    }
    if (out.year === null) {
      const my = t.match(/^(19[89]\d|20[0-5]\d)$/);
      if (my) {
        const y = Number.parseInt(my[1], 10);
        if (validYear(y)) out.year = y;
      }
    }
    if (out.year !== null && out.mileageKm !== null) break;
  }
  return out;
}

/**
 * Extract stable listing ID from an OLX URL (e.g. "...-ID1a2b3c.html" -> "ID1A2B3C").
 * @param {string} url
 * @returns {string}
 */
export function extractOlxIdFromUrl(url) {
  const clean = String(url || '').split('?')[0].split('#')[0];
  const idMatch = clean.match(/-(ID[a-zA-Z0-9]+)(?:\.html)?$/i);
  if (idMatch) return idMatch[1].toUpperCase();
  const numMatch = clean.match(/(\d{6,})(?:\.html)?$/);
  if (numMatch) return `EXT_${numMatch[1]}`;
  return clean.replace(/[^a-zA-Z0-9]/g, '').slice(-16) || '';
}

export function isCarListingUrl(url) {
  const clean = String(url || '').toLowerCase();
  return clean.includes('/d/oferta/') || clean.includes('autovit.ro/');
}

function normalizeUrl(href) {
  if (!href) return '';
  if (href.startsWith('http://') || href.startsWith('https://')) return href.split('?')[0];
  return `https://www.olx.ro${href.startsWith('/') ? '' : '/'}${href}`.split('?')[0];
}

function looksLikeAd(obj) {
  return Boolean(
    obj &&
    typeof obj === 'object' &&
    !Array.isArray(obj) &&
    (typeof obj.id === 'number' || typeof obj.id === 'string') &&
    typeof obj.title === 'string' &&
    Array.isArray(obj.params)
  );
}

function findAdObjectsInState(root) {
  const out = [];
  if (!root || typeof root !== 'object') return out;
  const seen = new Set();
  const stack = [root];
  let guard = 0;

  while (stack.length && guard++ < 250000) {
    const node = stack.pop();
    if (!node || typeof node !== 'object' || seen.has(node)) continue;
    seen.add(node);
    if (Array.isArray(node)) {
      for (const item of node) stack.push(item);
      continue;
    }
    if (looksLikeAd(node)) {
      out.push(node);
      continue;
    }
    for (const val of Object.values(node)) stack.push(val);
  }
  return out;
}

function firstInt(str) {
  if (str == null) return null;
  const m = String(str).replace(/[.\s\u00a0]/g, '').match(/\d+/);
  if (!m) return null;
  const n = Number.parseInt(m[0], 10);
  return Number.isFinite(n) ? n : null;
}

function paramValue(ad, keys) {
  if (!Array.isArray(ad.params)) return null;
  for (const p of ad.params) {
    if (!p) continue;
    const k = String(p.key || p.name || '').toLowerCase();
    if (!keys.includes(k)) continue;
    const v = p.value;
    if (v == null) continue;
    if (typeof v === 'string' || typeof v === 'number') return String(v);
    if (typeof v === 'object') {
      const got = v.label ?? v.key ?? v.value;
      if (got != null) return String(got);
    }
  }
  return null;
}

/**
 * Parse listings from embedded SSR JSON (__PRERENDERED_STATE__ / __NEXT_DATA__ / __INITIAL_STATE__).
 * @param {string} html
 * @param {number} eurRateRon
 * @returns {object[]}
 */
export function parsePrerenderedState(html, eurRateRon = 5.0) {
  const src = String(html || '');
  const patterns = [
    /__PRERENDERED_STATE__\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/,
    /__INITIAL_STATE__\s*=\s*(\{[\s\S]*?\})\s*;?\s*<\/script>/,
    /<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/
  ];

  for (const rx of patterns) {
    const match = src.match(rx);
    if (!match) continue;
    try {
      const rawJson = match[1].trim().startsWith('"') ? JSON.parse(match[1].trim()) : match[1].trim();
      const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
      const ads = findAdObjectsInState(parsed);
      if (ads.length === 0) continue;
      return ads.map((ad) => mapOlxStateItem(ad, eurRateRon)).filter((x) => x.id && x.title);
    } catch {
      continue;
    }
  }
  return [];
}

function mapOlxStateItem(ad, eurRateRon) {
  const regularPrice = ad.price?.regularPrice ?? ad.price ?? {};
  const amount = typeof regularPrice.value === 'number'
    ? regularPrice.value
    : parsePriceText(regularPrice.formatted || '').price;
  const currency = regularPrice.currency || (String(regularPrice.formatted || '').toLowerCase().includes('lei') ? 'RON' : 'EUR');

  const year = firstInt(paramValue(ad, ['year', 'an', 'an_fabricatie', 'an de fabricatie']));
  const mileageKm = firstInt(paramValue(ad, ['rulaj_pana', 'mileage', 'milage', 'rulaj']));
  const parsedFallback = parseYearAndMileage(ad.title || '');

  const city = ad.location?.city?.name || ad.location?.cityName || '';
  const region = ad.location?.region?.name || '';
  const location = [city, region].filter(Boolean).join(', ');
  const firstPhoto = Array.isArray(ad.photos) && ad.photos[0]?.link
    ? ad.photos[0].link.replace('{width}', '640').replace('{height}', '480').replace('{quality}', '80')
    : '';

  const url = normalizeUrl(ad.url || ad.offer?.url || '');
  const id = extractOlxIdFromUrl(url) || (ad.id != null ? `OLX:${ad.id}` : '');

  return normalizeListing({
    id,
    title: ad.title,
    description: ad.description || '',
    price: amount,
    currency,
    negotiable: Boolean(ad.price?.negotiable),
    year: year && year >= 1980 && year <= NOW_YEAR + 1 ? year : parsedFallback.year,
    mileageKm: mileageKm && mileageKm > 0 && mileageKm <= 1000000 ? mileageKm : parsedFallback.mileageKm,
    fuel: paramValue(ad, ['petrol', 'fuel', 'combustibil']),
    transmission: paramValue(ad, ['gearbox', 'cutie', 'cutie de viteze', 'transmission']),
    engineCc: firstInt(paramValue(ad, ['enginesize', 'engine_size', 'capacitate'])),
    enginePower: firstInt(paramValue(ad, ['engine_power', 'power', 'putere'])),
    modelParam: paramValue(ad, ['model']) || '',
    location,
    url,
    imageUrl: firstPhoto,
    sellerName: ad.user?.name || '',
    isBusiness: Boolean(ad.isBusiness),
    sellerType: ad.isBusiness ? 'dealer' : detectSellerFromText(`${ad.title || ''} ${ad.description || ''}`),
    postedAt: ad.createdTime || ad.lastRefreshTime
  }, eurRateRon);
}

/**
 * Parse visible car cards directly from the live OLX search DOM.
 * @param {Document} doc
 * @param {number} eurRateRon
 * @returns {object[]}
 */
export function parseOlxDomCards(doc, eurRateRon = 5.0) {
  if (!doc || typeof doc.querySelectorAll !== 'function') return [];
  const selectors = ['div[data-cy="l-card"]', '[data-testid="l-card"]', 'div[data-cy="ad-card"]'];
  let cards = [];
  for (const sel of selectors) {
    const found = doc.querySelectorAll(sel);
    if (found.length > 0) {
      cards = Array.from(found);
      break;
    }
  }

  const results = [];
  for (const card of cards) {
    const linkEl = card.querySelector('a[href*="/d/oferta/"], a[href*="autovit.ro/"], a[href]');
    if (!linkEl) continue;
    const url = normalizeUrl(linkEl.getAttribute('href') || '');
    if (!isCarListingUrl(url)) continue;

    const titleEl = card.querySelector('[data-cy="ad-card-title"] h4, h4, h6');
    const title = (titleEl?.textContent || linkEl.textContent || '').trim();
    const priceEl = card.querySelector('[data-testid="ad-price"], [data-cy="ad-price"]');
    const priceParsed = parsePriceText(priceEl?.textContent || '');
    const locDateEl = card.querySelector('[data-testid="location-date"]');
    const locRaw = (locDateEl?.textContent || '').split(' - ')[0].trim();

    const leafParams = parseLeafCardParams(card);
    const fullText = card.textContent || '';
    const fallbackParams = parseYearAndMileage(`${title} ${fullText}`);
    const year = leafParams.year ?? fallbackParams.year;
    const mileageKm = leafParams.mileageKm ?? fallbackParams.mileageKm;
    const sellerType = detectSellerFromText(fullText);

    const imgEl = card.querySelector('img');
    const imageUrl = imgEl?.getAttribute('src') || '';

    results.push(normalizeListing({
      id: extractOlxIdFromUrl(url),
      title,
      price: priceParsed.price,
      currency: priceParsed.currency,
      negotiable: priceParsed.negotiable,
      year,
      mileageKm,
      location: locRaw,
      url,
      imageUrl,
      sellerType,
      isBusiness: sellerType === 'dealer'
    }, eurRateRon));
  }
  return results;
}

/**
 * Extract human-readable spec rows from an OLX listing detail DOM.
 * @param {Document} doc
 * @returns {object}
 */
export function parseDetailSpecsFromDom(doc) {
  const out = {};
  if (!doc || typeof doc.querySelectorAll !== 'function') return out;

  const nodes = doc.querySelectorAll('p, li, span, div');
  for (const el of nodes) {
    const t = (el.textContent || '').trim();
    if (!t || t.length > 60) continue;
    const sep = t.indexOf(':');
    if (sep <= 0) continue;
    const label = t.slice(0, sep).trim();
    const value = t.slice(sep + 1).trim();
    if (!value) continue;
    for (const [key, rx] of DETAIL_SPEC_LABELS) {
      if (!out[key] && rx.test(label)) out[key] = value;
    }
  }

  if (Object.keys(out).length === 0) {
    for (const el of nodes) {
      const t = (el.textContent || '').trim();
      if (!t || t.length > 30) continue;
      for (const [key, rx] of DETAIL_SPEC_LABELS) {
        if (out[key] || !rx.test(t)) continue;
        const nextVal = (el.nextElementSibling?.textContent || '').trim();
        if (nextVal && nextVal.length < 40) out[key] = nextVal;
      }
    }
  }

  if (out.engineCc) out.engineCc = firstInt(out.engineCc);
  if (out.enginePower) out.enginePower = firstInt(out.enginePower);
  return out;
}

/**
 * Parse a single OLX listing detail page from live DOM.
 * @param {Document} doc
 * @param {string} pageUrl
 * @param {number} eurRateRon
 * @returns {object|null}
 */
export function parseOlxDetailPage(doc, pageUrl, eurRateRon = 5.0) {
  if (!doc || typeof doc.querySelector !== 'function') return null;
  const titleEl = doc.querySelector('[data-cy="ad_title"] h4, h1, h4');
  const priceEl = doc.querySelector('[data-testid="ad-price-container"] h3, [data-testid="ad-price"]');
  const descEl = doc.querySelector('[data-cy="ad_description"] div');
  const title = (titleEl?.textContent || '').trim();
  if (!title) return null;

  const priceParsed = parsePriceText(priceEl?.textContent || '');
  const fullBodyText = doc.body?.textContent || '';
  const { year, mileageKm } = parseYearAndMileage(`${title} ${fullBodyText}`);
  const specs = parseDetailSpecsFromDom(doc);
  const vinMatch = fullBodyText.match(/\b([A-HJ-NPR-Z0-9]{17})\b/);
  const sellerType = detectSellerFromText(fullBodyText);

  return normalizeListing({
    id: extractOlxIdFromUrl(pageUrl),
    title,
    description: (descEl?.textContent || '').trim(),
    price: priceParsed.price,
    currency: priceParsed.currency,
    negotiable: priceParsed.negotiable,
    year,
    mileageKm,
    fuel: specs.fuel || null,
    transmission: specs.gearbox || null,
    engineCc: specs.engineCc || null,
    enginePower: specs.enginePower || null,
    modelParam: specs.modelParam || '',
    sellerType,
    isBusiness: sellerType === 'dealer',
    url: normalizeUrl(pageUrl),
    vin: vinMatch ? vinMatch[1] : ''
  }, eurRateRon);
}
