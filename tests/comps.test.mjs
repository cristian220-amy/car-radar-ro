import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeListing } from '../src/shared/schema.js';
import { computeComps } from '../src/shared/comps.js';

test('computeComps identifies under-market opportunity and estimates Romanian net profit', () => {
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
    normalizeListing({ id: 'm4', title: 'Volkswagen Golf 7 2.0 TDI avariat', price: 3200, currency: 'EUR', year: 2016, mileageKm: 160000 })
  ];

  const comp = computeComps(target, market, { rarCostEur: 250, prepCostEur: 300, minDiscountPct: 10 });
  assert.equal(comp.sampleSize, 3);
  assert.equal(comp.estimatedMarketEur, 10200);
  assert.equal(comp.label, 'UNDER_MARKET');
  assert.equal(comp.estimatedProfitEur, 1850);
  assert.ok(comp.dealScore > 75);
});
