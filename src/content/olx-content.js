/**
 * CarRadar RO — Content Script for OLX.ro.
 * Reads live search cards and listing detail pages without aggressive scraping,
 * overlays deal badges, and provides quick Save-to-CRM & RAR Auto-Pass actions.
 */

(async () => {
  const parser = await import(chrome.runtime.getURL('src/shared/olx-parser.js'));

  const BADGE_CLASS = 'carradar-ro-badge';
  const PANEL_ID = 'carradar-ro-detail-panel';

  function isChallengePage() {
    const bodyText = document.body?.innerText || '';
    if (parser.detectBotChallenge(bodyText)) {
      chrome.runtime.sendMessage({ type: 'BOT_CHALLENGE_DETECTED' });
      return true;
    }
    return false;
  }

  function createBadgeElement(item) {
    const el = document.createElement('span');
    el.className = BADGE_CLASS;

    const comp = item.comp || {};
    const evalRes = item.evaluation || {};
    let label = `Scor ${comp.dealScore ?? 50}`;
    let bg = '#1e293b';
    let color = '#e2e8f0';
    let border = 'rgba(148, 163, 184, 0.35)';

    if (!evalRes.pass && evalRes.reasons?.length) {
      label = evalRes.reasons[0];
      bg = '#3f1d24';
      color = '#fda4af';
      border = '#be123c';
    } else if (comp.label === 'UNDER_MARKET') {
      label = `Sub piață -${comp.discountPct}% (${comp.estimatedProfitEur >= 0 ? '+' : ''}${comp.estimatedProfitEur} €)`;
      bg = '#064e3b';
      color = '#6ee7b7';
      border = '#10b981';
    } else if (comp.label === 'OVER_MARKET') {
      label = `Peste piață +${Math.abs(comp.discountPct)}%`;
      bg = '#451a03';
      color = '#fcd34d';
      border = '#d97706';
    } else if (item.lastDrop) {
      label = `Scădere -${item.lastDrop.dropEur} €`;
      bg = '#064e3b';
      color = '#6ee7b7';
      border = '#10b981';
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
    const cards = document.querySelectorAll('[data-cy="l-card"]');
    for (const card of cards) {
      const link = card.querySelector('a[href*="/d/oferta/"]');
      if (!link) continue;
      const id = parser.extractOlxIdFromUrl(link.getAttribute('href') || '');
      const enriched = enrichedMap[id];
      if (!enriched) continue;

      const old = card.querySelector(`.${BADGE_CLASS}`);
      if (old) old.remove();

      const badge = createBadgeElement(enriched);
      const priceEl = card.querySelector('[data-testid="ad-price"]');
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
      width: '320px',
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
    summary.style.marginBottom = '10px';
    if (comp?.estimatedMarketEur) {
      const sign = comp.estimatedProfitEur >= 0 ? '+' : '';
      summary.textContent = `Piață estimată: ~${comp.estimatedMarketEur.toLocaleString('ro-RO')} € (${comp.sampleSize} comps) • Marjă est.: ${sign}${comp.estimatedProfitEur} € • Scor: ${comp.dealScore}/100`;
    } else {
      summary.textContent = `Preț cerut: ${listing.priceEur ? `${listing.priceEur} €` : 'N/A'} • Scanează mai multe căutări OLX pentru Comps exacte.`;
    }

    const riskLine = document.createElement('div');
    riskLine.style.fontSize = '12px';
    riskLine.style.marginBottom = '10px';
    riskLine.style.color = evaluation.pass ? '#34d399' : '#fda4af';
    riskLine.textContent = evaluation.pass
      ? '✓ Trece filtrele Buy Box'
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
    panel.append(header, summary, riskLine, actions);
    document.body.appendChild(panel);
  }

  async function scanCurrentPage() {
    if (isChallengePage()) return { ok: false, challenge: true };

    const stateRes = await chrome.runtime.sendMessage({ type: 'GET_STATE' });
    const eurRate = stateRes?.settings?.eurRateRon || 5.0;
    const url = window.location.href;

    if (url.includes('/d/oferta/')) {
      const detail = parser.parseOlxDetailPage(document, url, eurRate);
      if (!detail) return { ok: false };
      const evalRes = await chrome.runtime.sendMessage({ type: 'EVALUATE_DETAIL', listing: detail });
      if (evalRes?.ok) {
        renderDetailPanel(detail, evalRes.evaluation, evalRes.comp);
      }
      return { ok: true, mode: 'detail', count: 1 };
    }

    let listings = parser.parseOlxDomCards(document, eurRate);
    if (listings.length === 0) {
      listings = parser.parsePrerenderedState(document.documentElement.outerHTML, eurRate);
    }

    if (listings.length > 0) {
      const res = await chrome.runtime.sendMessage({ type: 'INGEST_LISTINGS', listings });
      if (res?.ok && res.items) {
        injectSearchBadges(res.items);
      }
      return { ok: true, mode: 'search', count: listings.length, newLeads: res?.newLeads || 0 };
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

  // Gentle initial scan after page load
  setTimeout(() => {
    scanCurrentPage();
  }, 1200);
})();
