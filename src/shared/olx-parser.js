/**
 * Zero-dependency parser for OLX.ro car search pages and listing detail pages.
 */

import { normalizeListing } from './schema.js';

const BOT_CHALLENGE_PATTERNS = [
  'geo.captcha-delivery.com',
  'datadome',
  'cf-browser-verification',
  'verify you are human',
  'access denied'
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
 * Parse a human price string from OLX (e.g. "12 500 €", "45.000 lei", "8 900 EUR Negociabil").
 * @param {string} text
 * @returns {{price: number|null, currency: string, negotiable: boolean}}
 */
export function parsePriceText(text) {
  const raw = String(text || '');
  const negotiable = /negociabil/i.test(raw);
  const isLei = /\b(lei|ron)\b/i.test(raw);
  const currency = isLei ? 'RON' : 'EUR';
  const match = raw.match(/(\d[\d\s.,]{0,12})/);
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
 * Extract year and mileage (km) from OLX card subtitle or specs text (e.g. "2018 - 172 000 km").
 * @param {string} text
 * @returns {{year: number|null, mileageKm: number|null}}
 */
export function parseYearAndMileage(text) {
  const raw = String(text || '');
  const yearMatch = raw.match(/\b(19[89]\d|20[0-3]\d)\b/);
  const withoutYear = yearMatch ? raw.replace(yearMatch[0], ' ') : raw;
  const kmMatch = withoutYear.match(/\b(\d{1,3}(?:[\s.]\d{3})+|\d{1,6})\s*km\b/i);
  const year = yearMatch ? Number.parseInt(yearMatch[1], 10) : null;
  const mileageKm = kmMatch ? Number.parseInt(kmMatch[1].replace(/[^\d]/g, ''), 10) : null;
  return {
    year: Number.isFinite(year) ? year : null,
    mileageKm: Number.isFinite(mileageKm) ? mileageKm : null
  };
}

/**
 * Extract listing ID from an OLX URL (e.g. "...-ID1a2b3c.html").
 * @param {string} url
 * @returns {string}
 */
export function extractOlxIdFromUrl(url) {
  const clean = String(url || '').split('?')[0];
  const idMatch = clean.match(/ID([a-zA-Z0-9]+)\.html$/i);
  if (idMatch) return idMatch[1];
  return clean.replace(/[^a-zA-Z0-9]/g, '').slice(-16) || '';
}

function normalizeUrl(href) {
  if (!href) return '';
  if (href.startsWith('http://') || href.startsWith('https://')) return href.split('?')[0];
  return `https://www.olx.ro${href.startsWith('/') ? '' : '/'}${href}`.split('?')[0];
}

function findListingsArray(node, depth = 0) {
  if (!node || typeof node !== 'object' || depth > 7) return null;
  if (Array.isArray(node)) {
    const looksLikeAds = node.length > 0 && node.some((item) => item && typeof item === 'object' && item.title && (item.url || item.id));
    return looksLikeAds ? node : null;
  }
  for (const key of ['ads', 'listings', 'items', 'data']) {
    if (key in node) {
      const found = findListingsArray(node[key], depth + 1);
      if (found) return found;
    }
  }
  for (const value of Object.values(node)) {
    if (value && typeof value === 'object') {
      const found = findListingsArray(value, depth + 1);
      if (found) return found;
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
      const ads = findListingsArray(parsed);
      if (!ads) continue;
      return ads.map((ad) => mapOlxStateItem(ad, eurRateRon)).filter((x) => x.id && x.title);
    } catch {
      continue;
    }
  }
  return [];
}

function mapOlxStateItem(ad, eurRateRon) {
  const params = Array.isArray(ad.params) ? ad.params : [];
  const paramMap = new Map();
  for (const p of params) {
    const k = String(p.key || p.name || '').toLowerCase();
    const val = p.value?.label ?? p.value?.key ?? p.value ?? '';
    paramMap.set(k, String(val));
  }

  const regularPrice = ad.price?.regularPrice ?? ad.price ?? {};
  const amount = typeof regularPrice.value === 'number'
    ? regularPrice.value
    : parsePriceText(regularPrice.formatted || '').price;
  const currency = regularPrice.currency || (String(regularPrice.formatted || '').toLowerCase().includes('lei') ? 'RON' : 'EUR');

  const yearRaw = paramMap.get('year') || paramMap.get('an de fabricatie') || '';
  const mileageRaw = paramMap.get('milage') || paramMap.get('mileage') || paramMap.get('rulaj') || '';
  const parsedMeta = parseYearAndMileage(`${ad.title || ''} ${yearRaw} ${mileageRaw}`);

  const city = ad.location?.city?.name || '';
  const region = ad.location?.region?.name || '';
  const location = [city, region].filter(Boolean).join(', ');
  const firstPhoto = Array.isArray(ad.photos) && ad.photos[0]?.link
    ? ad.photos[0].link.replace('{width}', '640').replace('{height}', '480').replace('{quality}', '80')
    : '';

  const url = normalizeUrl(ad.url || '');
  return normalizeListing({
    id: ad.id || extractOlxIdFromUrl(url),
    title: ad.title,
    description: ad.description || '',
    price: amount,
    currency,
    negotiable: Boolean(ad.price?.negotiable),
    year: parsedMeta.year,
    mileageKm: parsedMeta.mileageKm,
    fuel: paramMap.get('petrol') || paramMap.get('combustibil') || null,
    transmission: paramMap.get('gearbox') || paramMap.get('cutie de viteze') || null,
    location,
    url,
    imageUrl: firstPhoto,
    sellerName: ad.user?.name || '',
    isBusiness: Boolean(ad.isBusiness),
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
  const cards = Array.from(doc.querySelectorAll('[data-cy="l-card"]'));
  const results = [];

  for (const card of cards) {
    const linkEl = card.querySelector('a[href*="/d/oferta/"], a[href]');
    if (!linkEl) continue;
    const url = normalizeUrl(linkEl.getAttribute('href') || '');
    if (!url.includes('/d/oferta/')) continue;

    const titleEl = card.querySelector('h4, h6, [data-cy="ad-card-title"] h6, [data-cy="ad-card-title"] h4');
    const title = (titleEl?.textContent || linkEl.textContent || '').trim();
    const priceEl = card.querySelector('[data-testid="ad-price"]');
    const priceParsed = parsePriceText(priceEl?.textContent || '');
    const locDateEl = card.querySelector('[data-testid="location-date"]');
    const locRaw = (locDateEl?.textContent || '').split(' - ')[0].trim();

    const metaText = Array.from(card.querySelectorAll('span, p'))
      .map((el) => el.textContent || '')
      .join(' ');
    const { year, mileageKm } = parseYearAndMileage(`${title} ${metaText}`);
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
      imageUrl
    }, eurRateRon));
  }
  return results;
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
  const vinMatch = fullBodyText.match(/\b([A-HJ-NPR-Z0-9]{17})\b/);

  return normalizeListing({
    id: extractOlxIdFromUrl(pageUrl),
    title,
    description: (descEl?.textContent || '').trim(),
    price: priceParsed.price,
    currency: priceParsed.currency,
    negotiable: priceParsed.negotiable,
    year,
    mileageKm,
    url: normalizeUrl(pageUrl),
    vin: vinMatch ? vinMatch[1] : ''
  }, eurRateRon);
}
