import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeListing } from '../src/shared/schema.js';
import { detectBrandModel, markNonCars } from '../src/shared/car-catalog.js';
import { computeComps, median, mean, trimmedMean } from '../src/shared/comps.js';

test('stat helpers compute median, arithmetic mean, and trimmed mean accurately', () => {
  assert.equal(median([8000, 10000, 12000]), 10000);
  assert.equal(median([8000, 10000, 11000, 13000]), 10500);
  assert.equal(mean([8000, 10000, 12000]), 10000);
  // Trimmed mean removes extreme high/low outliers when >= 5 items
  assert.equal(trimmedMean([1000, 9500, 10000, 10500, 90000]), 10000);
});

test('detectBrandModel handles Romanian catalog and ordered Mercedes regexes', () => {
  assert.deepEqual(detectBrandModel('VW Golf 7 2.0 TDI 2016'), { brand: 'Volkswagen', model: 'Golf' });
  assert.deepEqual(detectBrandModel('Mercedes-Benz CLA 200 AMG'), { brand: 'Mercedes-Benz', model: 'CLA' });
  assert.deepEqual(detectBrandModel('Mercedes C 220 CDI Automat'), { brand: 'Mercedes-Benz', model: 'Clasa C' });
  assert.deepEqual(detectBrandModel('BMW Seria 3 320d xDrive'), { brand: 'BMW', model: 'Seria 3' });
});

test('markNonCars excludes spare parts before market calculation', () => {
  const mixed = [
    normalizeListing({ id: 'c1', title: 'Ford Fiesta 2014', price: 4800, currency: 'EUR', year: 2014, mileageKm: 145000 }),
    normalizeListing({ id: 'c2', title: 'Ford Fiesta 2015', price: 5200, currency: 'EUR', year: 2015, mileageKm: 130000 }),
    normalizeListing({ id: 'c3', title: 'Ford Fiesta 2014', price: 4900, currency: 'EUR', year: 2014, mileageKm: 160000 }),
    normalizeListing({ id: 'c4', title: 'Ford Fiesta 2015', price: 5100, currency: 'EUR', year: 2015, mileageKm: 150000 }),
    normalizeListing({ id: 'c5', title: 'Ford Fiesta 2016', price: 5500, currency: 'EUR', year: 2016, mileageKm: 120000 }),
    normalizeListing({ id: 'p1', title: 'Bancheta spate Ford Fiesta', price: 350, currency: 'EUR' })
  ];
  const marked = markNonCars(mixed, false);
  const part = marked.find((x) => x.id === 'p1');
  assert.equal(part.notACar, true);
});

test('computeComps uses tiered model+year+km comparison, returns mean+median and suspect flag', () => {
  const target = normalizeListing({
    id: 't1',
    title: 'Volkswagen Golf 7 2.0 TDI',
    price: 7800,
    currency: 'EUR',
    year: 2016,
    mileageKm: 165000
  });

  const market = [
    normalizeListing({ id: 'm1', title: 'Volkswagen Golf 7 2.0 TDI Highline', price: 10200, currency: 'EUR', year: 2016, mileageKm: 170000 }),
    normalizeListing({ id: 'm2', title: 'Volkswagen Golf 7 2016 TDI', price: 10500, currency: 'EUR', year: 2016, mileageKm: 155000 }),
    normalizeListing({ id: 'm3', title: 'Volkswagen Golf 7 2.0 TDI', price: 9900, currency: 'EUR', year: 2015, mileageKm: 180000 }),
    // Unrelated brand in general search should NOT pollute Golf comps
    normalizeListing({ id: 'other1', title: 'Dacia Logan 2016 1.5 dCi', price: 4200, currency: 'EUR', year: 2016, mileageKm: 165000 }),
    // Damaged Golf should be excluded
    normalizeListing({ id: 'm4', title: 'Volkswagen Golf 7 2.0 TDI avariat', price: 3200, currency: 'EUR', year: 2016, mileageKm: 160000 })
  ];

  const comp = computeComps(target, market, { rarCostEur: 250, prepCostEur: 300, minDiscountPct: 10 });
  assert.equal(comp.tier, 'model_year_km');
  assert.equal(comp.sampleSize, 3);
  assert.equal(comp.estimatedMarketEur, 10200);
  assert.equal(comp.meanMarketEur, 10200);
  assert.equal(comp.label, 'UNDER_MARKET');
  assert.equal(comp.estimatedProfitEur, 1850);
  assert.equal(comp.suspect, false);
  assert.ok(comp.dealScore10 >= 7);

  // Suspect check (< 50% of market)
  const tooCheap = normalizeListing({
    id: 't2',
    title: 'Volkswagen Golf 7 2.0 TDI',
    price: 4500,
    currency: 'EUR',
    year: 2016,
    mileageKm: 165000
  });
  const compSuspect = computeComps(tooCheap, market);
  assert.equal(compSuspect.suspect, true);
});
