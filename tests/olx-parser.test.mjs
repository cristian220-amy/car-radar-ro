import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectBotChallenge,
  detectSellerFromText,
  extractOlxIdFromUrl,
  isCarListingUrl,
  parsePriceText,
  parseYearAndMileage,
  parsePrerenderedState
} from '../src/shared/olx-parser.js';

test('parsePriceText and parseYearAndMileage parse Romanian OLX strings', () => {
  assert.deepEqual(parsePriceText('11 900 € Negociabil'), { price: 11900, currency: 'EUR', negotiable: true });
  assert.deepEqual(parsePriceText('42.500 lei'), { price: 42500, currency: 'RON', negotiable: false });
  assert.deepEqual(parseYearAndMileage('2018 - 164 500 km'), { year: 2018, mileageKm: 164500 });
  assert.deepEqual(parseYearAndMileage('2017  218 000 km'), { year: 2017, mileageKm: 218000 });
  assert.deepEqual(parseYearAndMileage('Golf 2018 1.6 TDI 142 000 km'), { year: 2018, mileageKm: 142000 });
});

test('detectSellerFromText identifies private sellers and dealers heuristically', () => {
  assert.equal(detectSellerFromText('Persoană fizică · Cluj'), 'private');
  assert.equal(detectSellerFromText('Firmă · Parc auto rate fixe leasing'), 'dealer');
  assert.equal(detectSellerFromText('BMW 320d 2015 stare buna'), null);
});

test('isCarListingUrl and extractOlxIdFromUrl handle both OLX and Autovit cross-posted ads', () => {
  const olxUrl = 'https://www.olx.ro/d/oferta/ford-fiesta-ID1a2B3c.html?reason=extended';
  const autovitUrl = 'https://www.autovit.ro/autoturisme/anunt/ford-fiesta-ID7H8j9K.html';
  assert.equal(isCarListingUrl(olxUrl), true);
  assert.equal(isCarListingUrl(autovitUrl), true);
  assert.equal(extractOlxIdFromUrl(olxUrl), 'ID1A2B3C');
  assert.equal(extractOlxIdFromUrl(autovitUrl), 'ID7H8J9K');
});

test('detectBotChallenge flags DataDome/CAPTCHA pages safely', () => {
  assert.equal(detectBotChallenge('<script src="https://geo.captcha-delivery.com/captcha/"></script>'), true);
  assert.equal(detectBotChallenge('<div>Anunturi autoturisme OLX</div>'), false);
});

test('parsePrerenderedState extracts structured OLX ads from SSR script tag', () => {
  const sampleHtml = `
    <html><head><script>
      window.__PRERENDERED_STATE__ = ${JSON.stringify({
        listing: {
          ads: [
            {
              id: 998877,
              title: 'Dacia Duster 1.5 dCi 4x4',
              url: '/d/oferta/dacia-duster-IDabc123.html',
              price: { regularPrice: { value: 9500, currency: 'EUR', formatted: '9 500 €' }, negotiable: true },
              location: { city: { name: 'Pitesti' }, region: { name: 'Arges' } },
              params: [
                { key: 'year', value: { label: '2018' } },
                { key: 'milage', value: { label: '142 000 km' } },
                { key: 'petrol', value: { label: 'Diesel' } }
              ],
              isBusiness: false
            }
          ]
        }
      })};
    </script></head><body></body></html>
  `;
  const ads = parsePrerenderedState(sampleHtml, 5.0);
  assert.equal(ads.length, 1);
  assert.equal(ads[0].id, 'IDABC123');
  assert.equal(ads[0].brand, 'Dacia');
  assert.equal(ads[0].model, 'Duster');
  assert.equal(ads[0].priceEur, 9500);
  assert.equal(ads[0].year, 2018);
  assert.equal(ads[0].mileageKm, 142000);
  assert.equal(ads[0].location, 'Pitesti, Arges');
});
