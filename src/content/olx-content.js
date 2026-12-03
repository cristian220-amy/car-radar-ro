/**
 * CarRadar RO — Content Script for OLX.ro.
 * Reads live search cards + optional extra pages pool for accurate median/mean comps,
 * overlays deal badges, and provides quick Save-to-CRM & RAR Auto-Pass actions.
 */

(async () => {
  const parser = await import(chrome.runtime.getURL('src/shared/olx-parser.js'));
  const catalogMod = await import(chrome.runtime.getURL('src/shared/car-catalog.js'));
  const trackedMod = await import(chrome.runtime.getURL('src/shared/tracked-models.js'));
  const supabaseMod = await import(chrome.runtime.getURL('src/shared/supabase-client.js'));

  const BADGE_CLASS = 'carradar-ro-badge';
  const PANEL_ID = 'carradar-ro-detail-panel';
  const SYNC_TOAST_ID = 'carradar-ro-sync-toast';
  const EXTRA_POOL_TTL_MS = 5 * 60 * 1000;
  const TRACKED_MODELS_TTL_MS = 10 * 60 * 1000;

  let extraPoolCache = { baseUrl: null, pool: [], fetchedAt: 0 };
  let extraFetchInFlight = null;
  let trackedModelsCache = { models: null, fetchedAt: 0, url: '' };
  const syncedFingerprints = new Map();

  function showSyncToast(text, isError = false) {
    const existing = document.getElementById(SYNC_TOAST_ID);
    if (existing) existing.remove();
    const toast = document.createElement('div');
    toast.id = SYNC_TOAST_ID;
    toast.textContent = text;
    Object.assign(toast.style, {
      position: 'fixed',
      bottom: '18px',
      left: '18px',
      zIndex: '99998',
      padding: '8px 12px',
      borderRadius: '10px',
      fontSize: '12px',
      fontWeight: '600',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      backgroundColor: isError ? '#4c0519' : '#064e3b',
      color: isError ? '#fecdd3' : '#a7f3d0',
      border: `1px solid ${isError ? '#be123c' : '#10b981'}`,
      boxShadow: '0 8px 24px rgba(0,0,0,0.35)'
    });
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 4500);
  }

  async function getCachedTrackedModels(config) {
    const now = Date.now();
    if (
      trackedModelsCache.models &&
      trackedModelsCache.url === config.supabaseUrl &&
      now - trackedModelsCache.fetchedAt < TRACKED_MODELS_TTL_MS
    ) {
      return trackedModelsCache.models;
    }
    try {
      const remote = await supabaseMod.fetchTrackedModels(config);
      if (Array.isArray(remote) && remote.length > 0) {
        trackedModelsCache = { models: remote, fetchedAt: now, url: config.supabaseUrl };
        return remote;
      }
    } catch {
      // Fallback safely to starter models if remote catalog fetch fails
    }
    return trackedMod.STARTER_TRACKED_MODELS;
  }

  async function syncListingsToSupabase(rawListings, settings) {
    if (!settings?.supabaseSyncEnabled || !settings?.supabaseUrl || !settings?.supabaseAnonKey) {
      return { synced: 0, ambiguous: 0 };
    }
    const config = {
      supabaseUrl: settings.supabaseUrl,
      supabaseAnonKey: settings.supabaseAnonKey
    };
    try {
      const models = await getCachedTrackedModels(config);
      const rows = trackedMod.prepareTrackedSupabaseRows(rawListings, models);
      const pending = [];
      for (const row of rows) {
        const fp = [
          row.price_eur,
          row.year,
          row.mileage_km,
          row.fuel,
          row.transmission,
          row.engine_power_hp,
          row.registered,
          row.generation_status
        ].join('|');
        if (syncedFingerprints.get(row.id) !== fp) {
          pending.push({ row, fp });
        }
      }
      if (pending.length === 0) return { synced: 0, ambiguous: 0 };

      const payload = pending.map((p) => p.row);
      await supabaseMod.upsertMarketListings(config, payload);
      for (const p of pending) {
        syncedFingerprints.set(p.row.id, p.fp);
      }
      const ambiguousCount = payload.filter((r) => r.generation_status === 'ambiguous').length;
      const ambTxt = ambiguousCount > 0 ? ` (${ambiguousCount} ambigue pt. review)` : '';
      showSyncToast(`CarRadar DB: +${payload.length} anunțuri salvate în Supabase${ambTxt}`);
      return { synced: payload.length, ambiguous: ambiguousCount };
    } catch (err) {
      showSyncToast(`CarRadar DB: eroare sync Supabase (${String(err.message || err).slice(0, 60)})`, true);
      return { synced: 0, error: String(err.message || err) };
    }
  }

  function isChallengePage() {
    const bodyText = document.body?.innerText || '';
    if (parser.detectBotChallenge(bodyText)) {
      chrome.runtime.sendMessage({ type: 'BOT_CHALLENGE_DETECTED' });
      return true;
    }
    return false;
  }

  function baseSearchUrl() {
    const u = new URL(window.location.href);
    u.searchParams.delete('page');
    return u.toString();
  }

  function isExtraPoolFresh(base) {
    return extraPoolCache.baseUrl === base && Date.now() - extraPoolCache.fetchedAt < EXTRA_POOL_TTL_MS;
  }

  async function fetchExtraPages(base, maxPages, eurRate) {
    const pool = [];
    const cap = Math.min(5, Math.max(0, Number(maxPages) || 0));
    for (let p = 2; p <= cap + 1; p += 1) {
      try {
        const u = new URL(base);
        u.searchParams.set('page', String(p));
        const res = await fetch(u.toString(), { credentials: 'include' });
        if (!res.ok) break;
        const html = await res.text();
        if (parser.detectBotChallenge(html)) {
          chrome.runtime.sendMessage({ type: 'BOT_CHALLENGE_DETECTED' });
          break;
        }
        const doc = new DOMParser().parseFromString(html, 'text/html');
        let items = parser.parseOlxDomCards(doc, eurRate);
        if (items.length === 0) items = parser.parsePrerenderedState(html, eurRate);
        if (items.length === 0) break;
        pool.push(...items);
      } catch {
        break;
      }
    }
    return pool;
  }

  function ensureExtraPool(maxPages, eurRate) {
    if (!maxPages || maxPages <= 0) return;
    const base = baseSearchUrl();
    if (isExtraPoolFresh(base) || extraFetchInFlight === base) return;
    extraFetchInFlight = base;
    fetchExtraPages(base, maxPages, eurRate)
      .then((pool) => {
        extraPoolCache = { baseUrl: base, pool, fetchedAt: Date.now() };
      })
      .finally(() => {
        if (extraFetchInFlight === base) extraFetchInFlight = null;
        if (baseSearchUrl() === base) scanCurrentPage();
      });
  }

  function createBadgeElement(item) {
    const el = document.createElement('span');
    el.className = BADGE_CLASS;

    const comp = item.comp || {};
    const evalRes = item.evaluation || {};
    let label = `Scor ${comp.dealScore10 ?? 5}/10`;
    let bg = '#1e293b';
    let color = '#e2e8f0';
    let border = 'rgba(148, 163, 184, 0.35)';

    if (!evalRes.pass && evalRes.reasons?.length) {
      label = evalRes.reasons[0];
      bg = '#3f1d24';
      color = '#fda4af';
      border = '#be123c';
    } else if (comp.suspect) {
      label = `⚠ Preț suspect (-${comp.discountPct}%)`;
      bg = '#451a03';
      color = '#fcd34d';
      border = '#d97706';
    } else if (comp.label === 'UNDER_MARKET') {
      const sign = comp.estimatedProfitEur >= 0 ? '+' : '';
      label = `▼ -${comp.discountPct}% · Med ${comp.estimatedMarketEur}€ (${sign}${comp.estimatedProfitEur}€) · ${comp.dealScore10}/10`;
      bg = '#064e3b';
      color = '#6ee7b7';
      border = '#10b981';
    } else if (comp.label === 'OVER_MARKET') {
      label = `+${Math.abs(comp.discountPct)}% peste piață`;
      bg = '#451a03';
      color = '#fcd34d';
      border = '#d97706';
    } else if (item.lastDrop) {
      label = `Scădere -${item.lastDrop.dropEur} €`;
      bg = '#064e3b';
      color = '#6ee7b7';
      border = '#10b981';
    } else if (comp.estimatedMarketEur) {
      label = `Med ${comp.estimatedMarketEur}€ · Scor ${comp.dealScore10}/10`;
    }

    if (item.sellerType === 'dealer') {
      label += ' · Dealer';
    } else if (item.sellerType === 'private') {
      label += ' · Privat';
    }

    el.textContent = `CarRadar: ${label}`;
    Object.assign(el.style, {
      display: 'inline-block',
      marginTop: '6px',
      padding: '3px 8px',
      borderRadius: '999px',
      fontSize: '11px',
      fontWeight: '600',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      backgroundColor: bg,
      color,
      border: `1px solid ${border}`
    });
    return el;
  }

  function injectSearchBadges(enrichedMap) {
    const cards = document.querySelectorAll('div[data-cy="l-card"], [data-testid="l-card"], div[data-cy="ad-card"]');
    for (const card of cards) {
      const link = card.querySelector('a[href*="/d/oferta/"], a[href*="autovit.ro/"]');
      if (!link) continue;
      const id = parser.extractOlxIdFromUrl(link.getAttribute('href') || '');
      const enriched = enrichedMap[id];
      if (!enriched) continue;

      const old = card.querySelector(`.${BADGE_CLASS}`);
      if (old) old.remove();

      const badge = createBadgeElement(enriched);
      const priceEl = card.querySelector('[data-testid="ad-price"], [data-cy="ad-price"]');
      if (priceEl && priceEl.parentElement) {
        priceEl.parentElement.appendChild(badge);
      } else {
        card.appendChild(badge);
      }
    }
  }

  function renderDetailPanel(listing, evaluation, comp) {
    const existing = document.getElementById(PANEL_ID);
    if (existing) existing.remove();

    const panel = document.createElement('div');
    panel.id = PANEL_ID;
    Object.assign(panel.style, {
      position: 'fixed',
      bottom: '20px',
      right: '20px',
      zIndex: '99999',
      width: '340px',
      backgroundColor: '#0f172a',
      color: '#f8fafc',
      border: '1px solid #334155',
      borderRadius: '14px',
      padding: '14px 16px',
      boxShadow: '0 16px 36px rgba(0,0,0,0.45)',
      fontFamily: 'system-ui, -apple-system, sans-serif',
      fontSize: '13px',
      lineHeight: '1.45'
    });

    const header = document.createElement('div');
    Object.assign(header.style, { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' });
    const brand = document.createElement('strong');
    brand.textContent = 'CarRadar RO';
    brand.style.color = '#34d399';
    const closeBtn = document.createElement('button');
    closeBtn.textContent = '×';
    Object.assign(closeBtn.style, { background: 'none', border: 'none', color: '#94a3b8', fontSize: '18px', cursor: 'pointer' });
    closeBtn.onclick = () => panel.remove();
    header.append(brand, closeBtn);

    const summary = document.createElement('div');
    summary.style.marginBottom = '8px';
    if (comp?.estimatedMarketEur) {
      const sign = comp.estimatedProfitEur >= 0 ? '+' : '';
      summary.textContent = `Mediană piață: ${comp.estimatedMarketEur.toLocaleString('ro-RO')} € | Medie: ${comp.meanMarketEur?.toLocaleString('ro-RO') ?? '—'} € (${comp.sampleSize} comps, ${comp.tier})`;
    } else {
      summary.textContent = `Preț cerut: ${listing.priceEur ? `${listing.priceEur} €` : 'N/A'} • Scanează o căutare OLX pentru Comps.`;
    }

    const metrics = document.createElement('div');
    metrics.style.fontSize = '12px';
    metrics.style.marginBottom = '8px';
    metrics.style.color = '#cbd5e1';
    if (comp?.estimatedMarketEur) {
      const sign = comp.estimatedProfitEur >= 0 ? '+' : '';
      const perYr = comp.pricePerYearEur ? ` · ${comp.pricePerYearEur} €/an` : '';
      metrics.textContent = `Marjă est.: ${sign}${comp.estimatedProfitEur} € · Scor: ${comp.dealScore10}/10 (${comp.dealScore}/100)${perYr}`;
    }

    const riskLine = document.createElement('div');
    riskLine.style.fontSize = '12px';
    riskLine.style.marginBottom = '10px';
    riskLine.style.color = comp?.suspect ? '#fcd34d' : evaluation.pass ? '#34d399' : '#fda4af';
    riskLine.textContent = comp?.suspect
      ? '⚠ Preț suspect (sub 50% din piață — verifică atent)'
      : evaluation.pass
        ? `✓ Trece filtrele Buy Box${listing.sellerType ? ` (${listing.sellerType})` : ''}`
        : `⚠ Filtrat: ${evaluation.reasons.join(', ')}`;

    const actions = document.createElement('div');
    Object.assign(actions.style, { display: 'flex', gap: '8px' });

    const saveBtn = document.createElement('button');
    saveBtn.textContent = 'Salvează în CRM';
    Object.assign(saveBtn.style, {
      flex: '1', padding: '8px 10px', borderRadius: '8px', border: 'none',
      backgroundColor: '#10b981', color: '#052e16', fontWeight: '700', cursor: 'pointer'
    });
    saveBtn.onclick = async () => {
      await chrome.runtime.sendMessage({
        type: 'UPDATE_CRM_LEAD',
        id: listing.id,
        crmStatus: 'de_sunat',
        listingFallback: listing
      });
      saveBtn.textContent = '✓ Salvat';
      saveBtn.style.backgroundColor = '#334155';
      saveBtn.style.color = '#e2e8f0';
    };

    const rarLink = document.createElement('a');
    rarLink.href = 'https://www.rarom.ro';
    rarLink.target = '_blank';
    rarLink.rel = 'noopener noreferrer';
    rarLink.textContent = 'RAR Auto-Pass';
    Object.assign(rarLink.style, {
      padding: '8px 10px', borderRadius: '8px', border: '1px solid #475569',
      color: '#e2e8f0', textDecoration: 'none', fontWeight: '600', textAlign: 'center'
    });

    actions.append(saveBtn, rarLink);
    panel.append(header, summary, metrics, riskLine, actions);
    document.body.appendChild(panel);
  }

  async function scanCurrentPage() {
    if (isChallengePage()) return { ok: false, challenge: true };

    const stateRes = await chrome.runtime.sendMessage({ type: 'GET_STATE' });
    const settings = stateRes?.settings || {};
    const eurRate = settings.eurRateRon || 5.0;
    const extraPages = settings.extraPages ?? 2;
    const url = window.location.href;

    if (url.includes('/d/oferta/')) {
      const detail = parser.parseOlxDetailPage(document, url, eurRate);
      if (!detail) return { ok: false };
      const evalRes = await chrome.runtime.sendMessage({ type: 'EVALUATE_DETAIL', listing: detail });
      if (evalRes?.ok) {
        renderDetailPanel(detail, evalRes.evaluation, evalRes.comp);
      }
      const dbSync = await syncListingsToSupabase([detail], settings);
      return { ok: true, mode: 'detail', count: 1, dbSynced: dbSync.synced || 0 };
    }

    let listings = parser.parseOlxDomCards(document, eurRate);
    if (listings.length === 0) {
      listings = parser.parsePrerenderedState(document.documentElement.outerHTML, eurRate);
    }

    if (listings.length > 0) {
      const base = baseSearchUrl();
      const searchTitle = document.title.replace(/\s*[-–|]\s*OLX.*$/i, '').trim() || 'Căutare OLX';
      const extraPool = isExtraPoolFresh(base) ? extraPoolCache.pool : [];
      const res = await chrome.runtime.sendMessage({
        type: 'INGEST_LISTINGS',
        listings,
        extraPool,
        searchMeta: { searchUrl: base, searchTitle }
      });
      if (res?.ok && res.items) {
        injectSearchBadges(res.items);
      }
      const inCarCategory = /\/autoturisme(\/|$)/i.test(window.location.pathname);
      const markedForDb = catalogMod.markNonCars(listings.concat(extraPool), inCarCategory);
      const dbSync = await syncListingsToSupabase(markedForDb, settings);
      ensureExtraPool(extraPages, eurRate);
      return {
        ok: true,
        mode: 'search',
        count: listings.length,
        newLeads: res?.newLeads || 0,
        dbSynced: dbSync.synced || 0
      };
    }

    return { ok: true, mode: 'search', count: 0 };
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === 'RUN_PAGE_SCAN') {
      scanCurrentPage().then(sendResponse);
      return true;
    }
    return false;
  });

  setTimeout(() => {
    scanCurrentPage();
  }, 1200);
})();
