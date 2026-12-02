import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STARTER_TRACKED_MODELS,
  extractRegistrationStatus,
  resolveTrackedGeneration,
  toSupabaseListingRow
} from '../src/shared/tracked-models.js';
import {
  assignListingGeneration,
  fetchGenerationComps,
  fetchTrackedModels,
  upsertMarketListings
} from '../src/shared/supabase-client.js';

test('resolveTrackedGeneration confirms explicit aliases even in overlap years', () => {
  const golf7Overlap = resolveTrackedGeneration({
    title: 'VW Golf VII 1.6 TDI 105cp Euro 5',
    year: 2013,
    priceEur: 7400
  });
  assert.equal(golf7Overlap.matched, true);
  assert.equal(golf7Overlap.generation, 'Golf 7');
  assert.equal(golf7Overlap.generationStatus, 'confirmed');
  assert.equal(golf7Overlap.withinBudget, true);

  const passatB8Overlap = resolveTrackedGeneration({
    title: 'Volkswagen Passat B8 2.0 TDI DSG',
    year: 2015,
    priceEur: 12900
  });
  assert.equal(passatB8Overlap.matched, true);
  assert.equal(passatB8Overlap.generation, 'Passat B8');
  assert.equal(passatB8Overlap.generationStatus, 'confirmed');
});

test('resolveTrackedGeneration infers generation unambiguously for non-overlap years', () => {
  const golf7 = resolveTrackedGeneration({
    title: 'Vand VW Golf 2.0 TDI Highline',
    year: 2016,
    priceEur: 9800
  });
  assert.equal(golf7.generation, 'Golf 7');
  assert.equal(golf7.generationStatus, 'inferred_by_year');

  const golf8 = resolveTrackedGeneration({
    title: 'Volkswagen Golf 1.5 TSI',
    year: 2022,
    priceEur: 18500
  });
  assert.equal(golf8.generation, 'Golf 8');
  assert.equal(golf8.generationStatus, 'inferred_by_year');

  const passatB6 = resolveTrackedGeneration({
    title: 'VW Passat 2.0 TDI 140cp',
    year: 2008,
    priceEur: 3900
  });
  assert.equal(passatB6.generation, 'Passat B6');
  assert.equal(passatB6.generationStatus, 'inferred_by_year');
});

test('resolveTrackedGeneration flags overlap years without explicit alias as ambiguous', () => {
  const golfOverlap = resolveTrackedGeneration({
    title: 'VW Golf 1.6 TDI 2012',
    year: 2012,
    priceEur: 6200
  });
  assert.equal(golfOverlap.matched, true);
  assert.equal(golfOverlap.generation, null);
  assert.equal(golfOverlap.generationStatus, 'ambiguous');
  assert.deepEqual(golfOverlap.candidateGenerations, ['Golf 6', 'Golf 7']);

  const passatOverlap = resolveTrackedGeneration({
    title: 'Vand Volkswagen Passat 2.0 TDI',
    year: 2014,
    priceEur: 9900
  });
  assert.equal(passatOverlap.generation, null);
  assert.equal(passatOverlap.generationStatus, 'ambiguous');
  assert.deepEqual(passatOverlap.candidateGenerations, ['Passat B7', 'Passat B8']);
});

test('resolveTrackedGeneration enforces 20000 EUR budget and ignores untracked models', () => {
  const overBudget = resolveTrackedGeneration({
    title: 'VW Golf 8 GTI 2023',
    year: 2023,
    priceEur: 28900
  });
  assert.equal(overBudget.generation, 'Golf 8');
  assert.equal(overBudget.withinBudget, false);

  const untracked = resolveTrackedGeneration({
    title: 'Audi A4 2.0 TDI 2017',
    year: 2017,
    priceEur: 14500
  });
  assert.equal(untracked.matched, false);
  assert.equal(untracked.generationStatus, 'untracked');
});

test('extractRegistrationStatus detects Romanian registered vs imported listings', () => {
  assert.equal(extractRegistrationStatus('VW Golf 7 inmatriculat RO, acte la zi'), true);
  assert.equal(extractRegistrationStatus('Passat B8 recent adus din Germania, numere rosii'), false);
  assert.equal(extractRegistrationStatus('VW Passat B7 2.0 TDI 140cp'), null);
});

test('toSupabaseListingRow maps fields cleanly and marks over-budget/damaged as junk', () => {
  const cleanRow = toSupabaseListingRow({
    id: '12345',
    source: 'olx',
    title: 'VW Passat B8 2.0 TDI DSG inmatriculat',
    price: 13200,
    priceEur: 13200,
    currency: 'EUR',
    year: 2017,
    mileageKm: 198000,
    fuel: 'diesel',
    enginePower: 150,
    transmission: 'automata',
    url: 'https://www.olx.ro/d/oferta/passat-b8-ID12345.html'
  });

  assert.equal(cleanRow.id, 'olx:12345');
  assert.equal(cleanRow.brand, 'Volkswagen');
  assert.equal(cleanRow.model, 'Passat');
  assert.equal(cleanRow.generation, 'Passat B8');
  assert.equal(cleanRow.generation_status, 'confirmed');
  assert.equal(cleanRow.registered, true);
  assert.equal(cleanRow.is_junk, false);

  const overBudgetRow = toSupabaseListingRow({
    id: '99999',
    title: 'VW Golf 8 R-Line 2023',
    priceEur: 24500,
    year: 2023,
    url: 'https://www.olx.ro/d/oferta/golf-8-ID99999.html'
  });
  assert.equal(overBudgetRow.is_junk, true);
  assert.match(overBudgetRow.junk_reason, /over_budget/);
});

test('supabase-client builds valid PostgREST requests for models, upsert, assignment and RPC', async () => {
  const calls = [];
  const fakeFetch = async (url, options) => {
    calls.push({ url, options });
    return {
      ok: true,
      status: 200,
      async text() {
        return JSON.stringify([{ ok: true }]);
      }
    };
  };

  const cfg = { supabaseUrl: 'https://demo.supabase.co/', supabaseAnonKey: 'anon-test-key' };

  await fetchTrackedModels(cfg, fakeFetch);
  await upsertMarketListings(cfg, [{ id: 'olx:1', title: 'VW Golf 7' }], fakeFetch);
  await assignListingGeneration(cfg, 'olx:1', 'Golf 7', 'uuid-1', fakeFetch);
  await fetchGenerationComps(cfg, { brand: 'Volkswagen', model: 'Golf', generation: 'Golf 7', year: 2016 }, fakeFetch);

  assert.equal(calls.length, 4);
  assert.equal(calls[0].url, 'https://demo.supabase.co/rest/v1/tracked_models?is_active=eq.true&order=brand.asc,model.asc,year_from.asc');
  assert.equal(calls[1].url, 'https://demo.supabase.co/rest/v1/market_listings?on_conflict=id');
  assert.equal(calls[2].options.method, 'PATCH');
  assert.equal(calls[3].url, 'https://demo.supabase.co/rest/v1/rpc/compute_generation_comps');
  assert.equal(STARTER_TRACKED_MODELS.length, 6);
});
