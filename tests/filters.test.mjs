import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeListing, DEFAULT_BUYBOX } from '../src/shared/schema.js';
import { evaluateBuyBox, isPlaceholderPrice } from '../src/shared/filters.js';

test('isPlaceholderPrice flags common fake Romanian listing prices', () => {
  assert.equal(isPlaceholderPrice(1), true);
  assert.equal(isPlaceholderPrice(999), true);
  assert.equal(isPlaceholderPrice(12345), true);
  assert.equal(isPlaceholderPrice(150), true);
  assert.equal(isPlaceholderPrice(7800), false);
});

test('evaluateBuyBox converts RON to EUR and filters out damaged or dealer listings', () => {
  const damaged = normalizeListing({
    id: '101',
    title: 'VW Golf 7 2015 avariat fata pentru piese',
    price: 15000,
    currency: 'RON',
    year: 2015,
    mileageKm: 180000
  }, 5.0);
  assert.equal(damaged.priceEur, 3000);
  const resDamaged = evaluateBuyBox(damaged, DEFAULT_BUYBOX);
  assert.equal(resDamaged.pass, false);
  assert.ok(resDamaged.reasons.some((r) => r.includes('avariat')));

  const dealer = normalizeListing({
    id: '102',
    title: 'Skoda Octavia 2018 Parc Auto Rate Fixe',
    price: 11500,
    currency: 'EUR',
    year: 2018,
    mileageKm: 145000,
    isBusiness: true
  });
  const resDealerBlocked = evaluateBuyBox(dealer, { ...DEFAULT_BUYBOX, blockDealers: true });
  assert.equal(resDealerBlocked.pass, false);

  const privateClean = normalizeListing({
    id: '103',
    title: 'Skoda Octavia 2018 Proprietar unic',
    price: 9800,
    currency: 'EUR',
    year: 2018,
    mileageKm: 155000,
    location: 'Cluj-Napoca, Cluj'
  });
  const resClean = evaluateBuyBox(privateClean, { ...DEFAULT_BUYBOX, county: 'Cluj', blockDealers: true });
  assert.equal(resClean.pass, true);
});
