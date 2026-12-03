/**
 * Unified data schemas and defaults for CarRadar RO (OLX MVP).
 */

import { detectBrandModel } from './car-catalog.js';

export const LEAD_STATUSES = [
  'nou',
  'de_sunat',
  'negociere',
  'vizionat',
  'cumparat',
  'ignorat'
];

export const DEFAULT_SETTINGS = {
  eurRateRon: 5.0,
  pollMinutes: 3,
  extraPages: 2,
  rarCostEur: 250,
  prepCostEur: 300,
  minDiscountPct: 12,
  telegramBotToken: '',
  telegramChatId: '',
  telegramEnabled: false,
  supabaseUrl: '',
  supabaseAnonKey: '',
  supabaseSyncEnabled: false,
  autoRefreshActiveTab: false,
  scannerPaused: false
};

export const DEFAULT_BUYBOX = {
  id: 'default',
  name: 'Căutare principală',
  queryKeywords: '',
  excludeKeywords: '',
  minPriceEur: 1500,
  maxPriceEur: 25000,
  minYear: 2012,
  maxYear: 2026,
  maxMileageKm: 250000,
  fuel: 'any',
  transmission: 'any',
  county: '',
  blockPlaceholderPrice: true,
  blockDamaged: true,
  blockDealers: false,
  aggressiveDealerFilter: false
};

/**
 * Convert raw price and currency into EUR.
 * @param {number|null} amount
 * @param {string} currency
 * @param {number} eurRateRon
 * @returns {number|null}
 */
export function toEur(amount, currency = 'EUR', eurRateRon = 5.0) {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    return null;
  }
  const normCurrency = String(currency || 'EUR').toUpperCase();
  if (normCurrency === 'RON' || normCurrency === 'LEI') {
    const rate = eurRateRon > 0 ? eurRateRon : 5.0;
    return Math.round(amount / rate);
  }
  return Math.round(amount);
}

/**
 * Normalize a raw parsed OLX listing into the canonical CarListing format.
 * @param {object} raw
 * @param {number} eurRateRon
 * @returns {object}
 */
export function normalizeListing(raw, eurRateRon = 5.0) {
  const now = new Date().toISOString();
  const currency = String(raw.currency || 'EUR').toUpperCase() === 'LEI' ? 'RON' : String(raw.currency || 'EUR').toUpperCase();
  const rawPrice = typeof raw.price === 'number' && Number.isFinite(raw.price) ? raw.price : null;
  const priceEur = typeof raw.priceEur === 'number' ? raw.priceEur : toEur(rawPrice, currency, eurRateRon);
  const title = String(raw.title || '').trim();
  const bm = raw.brand
    ? { brand: raw.brand, model: raw.model || null }
    : detectBrandModel(title, raw.modelParam || '');

  return {
    id: String(raw.id || ''),
    source: 'olx',
    title,
    brand: bm?.brand || null,
    model: bm?.model || null,
    description: String(raw.description || '').trim(),
    price: rawPrice,
    currency,
    priceEur,
    negotiable: Boolean(raw.negotiable),
    year: Number.isInteger(raw.year) ? raw.year : null,
    mileageKm: typeof raw.mileageKm === 'number' && Number.isFinite(raw.mileageKm) ? Math.round(raw.mileageKm) : null,
    fuel: raw.fuel ? String(raw.fuel).toLowerCase() : null,
    transmission: raw.transmission ? String(raw.transmission).toLowerCase() : null,
    engineCc: typeof raw.engineCc === 'number' && Number.isFinite(raw.engineCc) ? raw.engineCc : null,
    enginePower: typeof raw.enginePower === 'number' && Number.isFinite(raw.enginePower) ? raw.enginePower : null,
    location: String(raw.location || '').trim(),
    url: String(raw.url || '').trim(),
    imageUrl: String(raw.imageUrl || '').trim(),
    sellerName: String(raw.sellerName || '').trim(),
    sellerType: raw.sellerType || (raw.isBusiness ? 'dealer' : null),
    isBusiness: Boolean(raw.isBusiness || raw.sellerType === 'dealer'),
    notACar: Boolean(raw.notACar),
    vin: raw.vin ? String(raw.vin).trim().toUpperCase() : '',
    postedAt: raw.postedAt || now,
    fetchedAt: raw.fetchedAt || now
  };
}
