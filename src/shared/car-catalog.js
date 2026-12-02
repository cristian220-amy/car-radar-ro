/**
 * Romanian automotive brand/model catalog and spare-part separator
 * adapted from olx-masini-filtru.
 */

export const CAR_CATALOG = [
  { brand: 'Dacia', aliases: [], models: ['Logan', 'Sandero', 'Duster', 'Dokker', 'Lodgy', 'Spring', 'Jogger'] },
  { brand: 'Volkswagen', aliases: ['vw'], models: ['Golf', 'Passat', 'Polo', 'Tiguan', 'Touran', 'Jetta', 'Bora', 'Sharan', 'Caddy', 'Arteon', 'T-Roc', 'Up'] },
  { brand: 'Opel', aliases: [], models: ['Astra', 'Corsa', 'Insignia', 'Vectra', 'Zafira', 'Meriva', 'Mokka', 'Combo', 'Antara'] },
  { brand: 'Skoda', aliases: ['škoda'], models: ['Octavia', 'Fabia', 'Superb', 'Rapid', 'Kodiaq', 'Karoq', 'Yeti', 'Scala'] },
  { brand: 'Ford', aliases: [], models: ['Focus', 'Fiesta', 'Mondeo', 'Kuga', 'Puma', 'EcoSport', 'Transit', 'C-Max', 'S-Max', 'Galaxy'] },
  { brand: 'Renault', aliases: [], models: ['Megane', 'Clio', 'Scenic', 'Laguna', 'Captur', 'Kadjar', 'Talisman', 'Fluence'] },
  { brand: 'Peugeot', aliases: [], models: ['208', '308', '3008', '5008', '508', '2008', '207', '407', '108'] },
  { brand: 'BMW', aliases: [], models: ['Seria 1', 'Seria 2', 'Seria 3', 'Seria 4', 'Seria 5', 'Seria 6', 'Seria 7', 'Seria 8', 'X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7', 'Z4'] },
  { brand: 'Audi', aliases: [], models: ['A1', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'Q2', 'Q3', 'Q5', 'Q7', 'Q8'] },
  {
    brand: 'Mercedes-Benz',
    aliases: ['mercedes', 'mb'],
    models: [
      { nume: 'Vito', re: '\\bvito\\b|\\bviano\\b|\\bv[-\\s]?class\\b|\\bclasa\\s?v\\b|\\bv\\s?(200|220|250|300)\\s?d?\\b' },
      { nume: 'Sprinter', re: '\\bsprinter\\b' },
      { nume: 'ML', re: '\\bml\\b|\\bml\\s?\\d{3}\\b' },
      { nume: 'GLA', re: '\\bgla\\b' },
      { nume: 'GLC', re: '\\bglc\\b' },
      { nume: 'GLE', re: '\\bgle\\b' },
      { nume: 'CLA', re: '\\bcla\\b' },
      { nume: 'CLS', re: '\\bcls\\b' },
      { nume: 'CLK', re: '\\bclk\\b' },
      { nume: 'SLK', re: '\\bslk\\b' },
      { nume: 'Clasa A', re: '\\ba[-\\s]?class\\b|\\bclasa\\s?a\\b|\\ba\\s?(140|150|160|170|180|200|220|250)\\s?d?\\b' },
      { nume: 'Clasa B', re: '\\bb[-\\s]?class\\b|\\bclasa\\s?b\\b|\\bb\\s?(150|160|170|180|200|220|250)\\s?d?\\b' },
      { nume: 'Clasa C', re: '\\bc[-\\s]?class\\b|\\bclasa\\s?c\\b|\\bc\\s?(160|180|200|220|230|240|250|270|280|300|320|350|400|450)\\s?d?\\b' },
      { nume: 'Clasa E', re: '\\be[-\\s]?class\\b|\\bclasa\\s?e\\b|\\be\\s?(200|220|230|240|250|260|270|280|290|300|320|350|400|420|430|450|500)\\s?d?\\b' },
      { nume: 'Clasa S', re: '\\bs[-\\s]?class\\b|\\bclasa\\s?s\\b|\\bs\\s?(250|280|300|320|350|400|420|430|450|500)\\s?d?\\b' }
    ]
  },
  { brand: 'Toyota', aliases: [], models: ['Corolla', 'Yaris', 'RAV4', 'Auris', 'Avensis', 'C-HR', 'Aygo'] },
  { brand: 'Hyundai', aliases: [], models: ['i10', 'i20', 'i30', 'Tucson', 'Santa Fe', 'ix35', 'Elantra'] },
  { brand: 'Kia', aliases: [], models: ['Sportage', 'Ceed', 'Rio', 'Sorento', 'Picanto'] },
  { brand: 'Fiat', aliases: [], models: ['Punto', 'Panda', '500', 'Tipo', 'Doblo', 'Bravo'] },
  { brand: 'Seat', aliases: [], models: ['Ibiza', 'Leon', 'Toledo', 'Alhambra', 'Arona', 'Ateca'] },
  { brand: 'Citroen', aliases: ['citroën'], models: ['C1', 'C2', 'C3', 'C4', 'C5', 'Berlingo', 'Picasso'] },
  { brand: 'Honda', aliases: [], models: ['Civic', 'Accord', 'CR-V', 'Jazz', 'HR-V'] },
  { brand: 'Nissan', aliases: [], models: ['Qashqai', 'Micra', 'Juke', 'X-Trail', 'Note'] },
  { brand: 'Mazda', aliases: [], models: ['Mazda2', 'Mazda3', 'Mazda6', 'CX-5', 'CX-3', 'CX-30'] },
  { brand: 'Volvo', aliases: [], models: ['S40', 'S60', 'V40', 'V60', 'XC60', 'XC90'] },
  { brand: 'Suzuki', aliases: [], models: ['Swift', 'Vitara', 'SX4', 'Jimny'] },
  { brand: 'Mitsubishi', aliases: [], models: ['Lancer', 'ASX', 'Outlander', 'Pajero'] },
  { brand: 'Chevrolet', aliases: [], models: ['Aveo', 'Cruze', 'Spark', 'Captiva'] }
];

const PART_RE = /\b(dezmembr|banchet|portier|electromotor|alternator|planetar|amortizoare|catalizator|chiulas|bloc motor)/i;
const PART_PRICE_CEILING_EUR = 5000;

function escapeRe(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Detect canonical brand and model from listing title and optional OLX model param.
 * @param {string} title
 * @param {string} modelParam
 * @returns {{brand: string, model: string|null}|null}
 */
export function detectBrandModel(title, modelParam = '') {
  const candidates = [String(title || '').trim(), `${title || ''} ${modelParam || ''}`.trim()].filter(Boolean);
  let fallbackBrand = null;

  for (const text of candidates) {
    const lower = text.toLowerCase();
    for (const entry of CAR_CATALOG) {
      const names = [entry.brand, ...entry.aliases];
      const brandHit = names.some((n) => new RegExp(`\\b${escapeRe(n.toLowerCase())}\\b`).test(lower));
      if (!brandHit) continue;

      if (!fallbackBrand) fallbackBrand = { brand: entry.brand, model: null };

      for (const model of entry.models) {
        if (typeof model === 'string') {
          if (new RegExp(`\\b${escapeRe(model.toLowerCase())}\\b`).test(lower)) {
            return { brand: entry.brand, model };
          }
        } else if (new RegExp(model.re, 'i').test(lower)) {
          return { brand: entry.brand, model: model.nume };
        }
      }
    }
  }

  return fallbackBrand;
}

/**
 * Mark non-car spare part listings so they never corrupt market medians/means.
 * @param {object[]} items
 * @param {boolean} inCarCategory
 * @returns {object[]}
 */
export function markNonCars(items, inCarCategory = false) {
  const withKm = items.filter((i) => i.mileageKm).length;
  const pageHasKm = items.length >= 5 && withKm / items.length >= 0.3;

  return items.map((item) => {
    const byWords = PART_RE.test(item.title || '');
    const priceEur = typeof item.priceEur === 'number' ? item.priceEur : 0;
    const byShape = pageHasKm && !item.mileageKm && priceEur > 0 && priceEur < PART_PRICE_CEILING_EUR;
    return {
      ...item,
      notACar: Boolean(byWords || (!inCarCategory && byShape))
    };
  });
}
