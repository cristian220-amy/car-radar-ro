import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeListing } from '../src/shared/schema.js';
import { mergeListings } from '../src/shared/dedup.js';

test('mergeListings deduplicates reposts and records price drops', () => {
  const initial = normalizeListing({
    id: 'A1',
    title: 'BMW Seria 3 320d',
    price: 13500,
    currency: 'EUR',
    year: 2017,
    mileageKm: 178000,
    location: 'Brasov'
  });

  const firstRun = mergeListings({}, [initial]);
  assert.equal(firstRun.newLeads.length, 1);
  assert.equal(firstRun.priceDrops.length, 0);

  const dropped = normalizeListing({
    id: 'A1',
    title: 'BMW Seria 3 320d',
    price: 12100,
    currency: 'EUR',
    year: 2017,
    mileageKm: 178000,
    location: 'Brasov'
  });

  const secondRun = mergeListings(firstRun.nextById, [dropped]);
  assert.equal(secondRun.newLeads.length, 0);
  assert.equal(secondRun.priceDrops.length, 1);
  assert.equal(secondRun.priceDrops[0].dropEur, 1400);
  assert.equal(secondRun.nextById.A1.priceHistory.length, 2);

  const repost = normalizeListing({
    id: 'B2',
    title: 'BMW Seria 3 320d URGENT',
    price: 12100,
    currency: 'EUR',
    year: 2017,
    mileageKm: 179000,
    location: 'Brasov'
  });
  const thirdRun = mergeListings(secondRun.nextById, [repost]);
  assert.equal(thirdRun.newLeads.length, 0);
  assert.equal(thirdRun.nextById.B2.isRepost, true);
});
