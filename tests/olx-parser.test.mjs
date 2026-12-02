import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectBotChallenge,
  parsePriceText,
  parseYearAndMileage,
  parsePrerenderedState
} from '../src/shared/olx-parser.js';

test('parsePriceText and parseYearAndMileage parse Romanian OLX strings', () => {
  assert.deepEqual(parsePriceText('11 900 € Negociabil'), { price: 11900, currency: 'EUR', negotiable: true });
  assert.deepEqual(parsePriceText('42.500 lei'), { price: 42500, currency: 'RON', negotiable: false });
  assert.deepEqual(parseYearAndMileage('2018 - 164 500 km'), { year: 2018, mileageKm: 164500 });
  assert.deepEqual(parseYearAndMileage('Golf 2018 1.6 TDI 142 000 km'), { year: 2018, mileageKm: 142000 });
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
  assert.equal(ads[0].id, '998877');
  assert.equal(ads[0].priceEur, 9500);
  assert.equal(ads[0].year, 2018);
  assert.equal(ads[0].mileageKm, 142000);
  assert.equal(ads[0].location, 'Pitesti, Arges');
});
