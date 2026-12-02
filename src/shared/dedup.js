/**
 * Deduplication and Price Drop tracker across scans.
 */

import { normalizeText } from './filters.js';

/**
 * Create a secondary content fingerprint to catch reposted listings with new IDs.
 * @param {object} listing
 * @returns {string}
 */
export function buildFingerprint(listing) {
  const titleNorm = normalizeText(listing.title)
    .replace(/\b(urgent|negociabil|nou|promotie)\b/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const year = listing.year ?? 'na';
  const kmBucket = typeof listing.mileageKm === 'number' ? Math.round(listing.mileageKm / 5000) * 5000 : 'na';
  const city = normalizeText((listing.location || '').split(',')[0]);
  return `${titleNorm}|${year}|${kmBucket}|${city}`;
}

/**
 * Merge incoming listings into the persisted store map, tracking new leads and price drops.
 * @param {Record<string, object>} existingById
 * @param {object[]} incomingListings
 * @returns {{nextById: Record<string, object>, newLeads: object[], priceDrops: object[]}}
 */
export function mergeListings(existingById, incomingListings) {
  const nextById = { ...(existingById || {}) };
  const fingerprintToId = new Map();
  for (const [id, item] of Object.entries(nextById)) {
    if (item?.fingerprint) {
      fingerprintToId.set(item.fingerprint, id);
    }
  }

  const newLeads = [];
  const priceDrops = [];
  const now = new Date().toISOString();

  for (const raw of incomingListings) {
    if (!raw || !raw.id) continue;
    const id = String(raw.id);
    const fingerprint = buildFingerprint(raw);
    const prevById = nextById[id];
    const matchedPrevId = prevById ? id : fingerprintToId.get(fingerprint);
    const prev = matchedPrevId ? nextById[matchedPrevId] : null;

    if (!prev) {
      const created = {
        ...raw,
        id,
        fingerprint,
        firstSeenAt: now,
        lastSeenAt: now,
        isRepost: false,
        crmStatus: 'nou',
        crmNotes: '',
        priceHistory: typeof raw.priceEur === 'number'
          ? [{ priceEur: raw.priceEur, at: now }]
          : []
      };
      nextById[id] = created;
      fingerprintToId.set(fingerprint, id);
      newLeads.push(created);
      continue;
    }

    const oldPriceEur = prev.priceEur;
    const newPriceEur = raw.priceEur;
    const history = Array.isArray(prev.priceHistory) ? [...prev.priceHistory] : [];
    let dropInfo = null;

    if (typeof oldPriceEur === 'number' && typeof newPriceEur === 'number' && newPriceEur !== oldPriceEur) {
      history.push({ priceEur: newPriceEur, at: now });
      if (newPriceEur < oldPriceEur) {
        const dropEur = oldPriceEur - newPriceEur;
        const dropPct = Number(((dropEur / oldPriceEur) * 100).toFixed(1));
        if (dropEur >= 100) {
          dropInfo = {
            id,
            previousPriceEur: oldPriceEur,
            newPriceEur,
            dropEur,
            dropPct,
            listing: { ...prev, ...raw, id }
          };
          priceDrops.push(dropInfo);
        }
      }
    }

    const isRepost = matchedPrevId !== id;
    nextById[id] = {
      ...prev,
      ...raw,
      id,
      fingerprint,
      firstSeenAt: prev.firstSeenAt || now,
      lastSeenAt: now,
      isRepost,
      lastDrop: dropInfo ? { dropEur: dropInfo.dropEur, dropPct: dropInfo.dropPct, at: now } : prev.lastDrop || null,
      priceHistory: history
    };

    if (isRepost && matchedPrevId) {
      fingerprintToId.set(fingerprint, id);
    }
  }

  return { nextById, newLeads, priceDrops };
}
