/**
 * Zero-dependency Supabase PostgREST client for Chrome Extension MV3 & Node.
 * Uses only standard `fetch` so it runs cleanly without bundlers or npm packages.
 */

function assertConfig(config) {
  const url = String(config?.supabaseUrl || '').replace(/\/+$/, '');
  const anonKey = String(config?.supabaseAnonKey || '').trim();
  if (!url || !anonKey) {
    throw new Error('Supabase configuration missing: set supabaseUrl and supabaseAnonKey.');
  }
  return { url, anonKey };
}

function buildHeaders(anonKey, extra = {}) {
  return {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
    'Content-Type': 'application/json',
    ...extra
  };
}

async function requestJson(endpoint, options, fetchImpl = globalThis.fetch) {
  const response = await fetchImpl(endpoint, options);
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Supabase HTTP ${response.status}: ${text.slice(0, 300)}`);
  }
  if (!text) return null;
  return JSON.parse(text);
}

/**
 * Fetch active tracked models & generations from Supabase.
 * @param {{supabaseUrl: string, supabaseAnonKey: string}} config
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<object[]>}
 */
export async function fetchTrackedModels(config, fetchImpl = globalThis.fetch) {
  const { url, anonKey } = assertConfig(config);
  const endpoint = `${url}/rest/v1/tracked_models?is_active=eq.true&order=brand.asc,model.asc,year_from.asc`;
  return requestJson(endpoint, { method: 'GET', headers: buildHeaders(anonKey) }, fetchImpl);
}

/**
 * Batch upsert deduplicated market listings into Supabase.
 * Manual generation assignments are preserved server-side via trigger.
 * @param {{supabaseUrl: string, supabaseAnonKey: string}} config
 * @param {object[]} rows
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<object[]>}
 */
export async function upsertMarketListings(config, rows, fetchImpl = globalThis.fetch) {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const { url, anonKey } = assertConfig(config);
  const endpoint = `${url}/rest/v1/market_listings?on_conflict=id`;
  return requestJson(
    endpoint,
    {
      method: 'POST',
      headers: buildHeaders(anonKey, {
        Prefer: 'resolution=merge-duplicates,return=representation'
      }),
      body: JSON.stringify(rows)
    },
    fetchImpl
  );
}

/**
 * Fetch overlap-year listings waiting for manual generation assignment.
 * @param {{supabaseUrl: string, supabaseAnonKey: string}} config
 * @param {number} [limit=50]
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<object[]>}
 */
export async function fetchAmbiguousListings(config, limit = 50, fetchImpl = globalThis.fetch) {
  const { url, anonKey } = assertConfig(config);
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 50));
  const endpoint = `${url}/rest/v1/v_ambiguous_listings?limit=${safeLimit}`;
  return requestJson(endpoint, { method: 'GET', headers: buildHeaders(anonKey) }, fetchImpl);
}

/**
 * Manually assign a confirmed generation to an ambiguous overlap-year listing.
 * @param {{supabaseUrl: string, supabaseAnonKey: string}} config
 * @param {string} listingId
 * @param {string} generation
 * @param {string|null} [trackedModelId=null]
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<object[]>}
 */
export async function assignListingGeneration(
  config,
  listingId,
  generation,
  trackedModelId = null,
  fetchImpl = globalThis.fetch
) {
  const { url, anonKey } = assertConfig(config);
  const encodedId = encodeURIComponent(String(listingId));
  const endpoint = `${url}/rest/v1/market_listings?id=eq.${encodedId}`;
  return requestJson(
    endpoint,
    {
      method: 'PATCH',
      headers: buildHeaders(anonKey, { Prefer: 'return=representation' }),
      body: JSON.stringify({
        generation,
        tracked_model_id: trackedModelId,
        generation_status: 'manual',
        candidate_generations: []
      })
    },
    fetchImpl
  );
}

/**
 * Query server-side tiered market comps (median, mean, P25, P75) via Supabase RPC.
 * @param {{supabaseUrl: string, supabaseAnonKey: string}} config
 * @param {{
 *   brand: string,
 *   model: string,
 *   generation: string,
 *   year?: number|null,
 *   mileageKm?: number|null,
 *   fuel?: string|null,
 *   transmission?: string|null,
 *   windowDays?: number,
 *   excludeId?: string|null
 * }} query
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<object|null>}
 */
export async function fetchGenerationComps(config, query, fetchImpl = globalThis.fetch) {
  const { url, anonKey } = assertConfig(config);
  const endpoint = `${url}/rest/v1/rpc/compute_generation_comps`;
  const data = await requestJson(
    endpoint,
    {
      method: 'POST',
      headers: buildHeaders(anonKey),
      body: JSON.stringify({
        p_brand: query.brand,
        p_model: query.model,
        p_generation: query.generation,
        p_year: query.year ?? null,
        p_mileage_km: query.mileageKm ?? null,
        p_fuel: query.fuel ?? null,
        p_transmission: query.transmission ?? null,
        p_window_days: query.windowDays ?? 45,
        p_exclude_id: query.excludeId ?? null
      })
    },
    fetchImpl
  );
  return Array.isArray(data) ? data[0] || null : data;
}

/**
 * Fetch aggregated 45-day market summaries per tracked generation.
 * @param {{supabaseUrl: string, supabaseAnonKey: string}} config
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<object[]>}
 */
export async function fetchMarketSummary(config, fetchImpl = globalThis.fetch) {
  const { url, anonKey } = assertConfig(config);
  const endpoint = `${url}/rest/v1/v_generation_market_summary?order=brand.asc,model.asc,generation.asc`;
  return requestJson(endpoint, { method: 'GET', headers: buildHeaders(anonKey) }, fetchImpl);
}

/**
 * Update last_polled_at timestamp for a tracked model after a scan cycle.
 * @param {{supabaseUrl: string, supabaseAnonKey: string}} config
 * @param {string} trackedModelId
 * @param {typeof fetch} [fetchImpl]
 * @returns {Promise<object[]>}
 */
export async function markTrackedModelPolled(config, trackedModelId, fetchImpl = globalThis.fetch) {
  const { url, anonKey } = assertConfig(config);
  const encodedId = encodeURIComponent(String(trackedModelId));
  const endpoint = `${url}/rest/v1/tracked_models?id=eq.${encodedId}`;
  return requestJson(
    endpoint,
    {
      method: 'PATCH',
      headers: buildHeaders(anonKey, { Prefer: 'return=representation' }),
      body: JSON.stringify({ last_polled_at: new Date().toISOString() })
    },
    fetchImpl
  );
}
