import { computePoolStats } from '../shared/comps.js';

let scopeMode = 'tab';

function safeHref(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : '#';
  } catch {
    return '#';
  }
}

function normalizeSearchUrl(url) {
  try {
    const u = new URL(url);
    u.searchParams.delete('page');
    u.hash = '';
    return u.toString();
  } catch {
    return '';
  }
}

async function getActiveTabInfo() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return {
    tabId: tab?.id || null,
    url: tab?.url || '',
    searchUrl: normalizeSearchUrl(tab?.url || ''),
    title: String(tab?.title || '').replace(/\s*[-–|]\s*OLX.*$/i, '').trim()
  };
}

async function renderPopup() {
  const [res, activeTab] = await Promise.all([
    chrome.runtime.sendMessage({ type: 'GET_STATE' }),
    getActiveTabInfo()
  ]);
  if (!res?.ok) return;

  const { settings, listingsById, searchContexts } = res;
  const allItems = Object.values(listingsById || {});
  const ctx = activeTab.searchUrl ? searchContexts?.[activeTab.searchUrl] : null;
  const isOlxTab = activeTab.url.includes('olx.ro');

  let scopedItems = allItems;
  let activeStats = computePoolStats(allItems);

  if (scopeMode === 'tab' && isOlxTab && ctx && Array.isArray(ctx.listingIds)) {
    const idSet = new Set(ctx.listingIds);
    scopedItems = allItems.filter((x) => idSet.has(x.id));
    activeStats = ctx.poolStats || computePoolStats(scopedItems);
    document.getElementById('scope-label').textContent = `Tab: ${ctx.title || activeTab.title || 'OLX.ro'}`;
  } else if (scopeMode === 'tab' && isOlxTab) {
    scopedItems = [];
    activeStats = { count: 0, medianEur: null, trimmedMeanEur: null };
    document.getElementById('scope-label').textContent = `Tab: ${activeTab.title || 'OLX.ro'} (nescanat)`;
  } else {
    document.getElementById('scope-label').textContent = `Istoric total (${allItems.length} anunțuri)`;
  }

  document.getElementById('scope-tab-btn').classList.toggle('active', scopeMode === 'tab');
  document.getElementById('scope-all-btn').classList.toggle('active', scopeMode === 'all');
  document.getElementById('scope-all-btn').textContent = `Toate (${allItems.length})`;
  document.getElementById('list-heading').textContent = scopeMode === 'tab' && isOlxTab
    ? 'Top Oportunități (Tab curent)'
    : 'Top Oportunități (Toate salvate)';

  const passing = scopedItems.filter((x) => x.evaluation?.pass);
  const deals = passing.filter((x) => x.comp?.label === 'UNDER_MARKET' && !x.comp?.suspect);

  const pill = document.getElementById('status-pill');
  pill.textContent = settings.scannerPaused ? 'Pauză CAPTCHA' : 'Activ';
  pill.className = `pill ${settings.scannerPaused ? 'warn' : 'ok'}`;

  document.getElementById('stat-total').textContent = String(scopedItems.length);
  document.getElementById('stat-median').textContent = activeStats.medianEur ? `${activeStats.medianEur.toLocaleString('ro-RO')}€` : '—';
  document.getElementById('stat-mean').textContent = activeStats.trimmedMeanEur ? `${activeStats.trimmedMeanEur.toLocaleString('ro-RO')}€` : '—';
  document.getElementById('stat-deals').textContent = String(deals.length);

  const listEl = document.getElementById('top-list');
  listEl.replaceChildren();

  const topItems = [...passing]
    .filter((x) => !x.comp?.suspect)
    .sort((a, b) => (b.comp?.dealScore || 0) - (a.comp?.dealScore || 0))
    .slice(0, 6);

  if (topItems.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'msg';
    empty.textContent = isOlxTab
      ? 'Apasă „Scanează tab OLX” pentru a calcula mediana și ofertele de pe acest tab.'
      : 'Deschide o căutare pe OLX.ro (Autoturisme) și apasă „Scanează tab OLX”.';
    listEl.appendChild(empty);
    return;
  }

  for (const item of topItems) {
    const a = document.createElement('a');
    a.className = 'card';
    a.href = safeHref(item.url);
    a.target = '_blank';
    a.rel = 'noopener noreferrer';

    const title = document.createElement('div');
    title.className = 'card-title';
    title.textContent = item.title;

    const meta = document.createElement('div');
    meta.className = 'card-meta';

    const left = document.createElement('span');
    left.textContent = `${item.priceEur ? `${item.priceEur.toLocaleString('ro-RO')} €` : 'N/A'} • ${item.location || 'RO'}`;

    const right = document.createElement('span');
    right.className = 'badge';
    right.textContent = item.comp?.label === 'UNDER_MARKET'
      ? `-${item.comp.discountPct}% (Med ${item.comp.estimatedMarketEur}€)`
      : item.comp?.estimatedMarketEur
        ? `Med ${item.comp.estimatedMarketEur}€ · ${item.comp.dealScore10}/10`
        : `Scor ${item.comp?.dealScore10 ?? 5}/10`;

    meta.append(left, right);
    a.append(title, meta);
    listEl.appendChild(a);
  }
}

document.getElementById('scope-tab-btn').addEventListener('click', () => {
  scopeMode = 'tab';
  renderPopup();
});

document.getElementById('scope-all-btn').addEventListener('click', () => {
  scopeMode = 'all';
  renderPopup();
});

document.getElementById('scan-btn').addEventListener('click', async () => {
  const msg = document.getElementById('scan-msg');
  msg.textContent = 'Scanez tab-ul OLX curent...';
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !String(tab.url || '').includes('olx.ro')) {
    msg.textContent = 'Deschide mai întâi o pagină OLX.ro (Autoturisme).';
    return;
  }
  try {
    const res = await chrome.tabs.sendMessage(tab.id, { type: 'RUN_PAGE_SCAN' });
    if (res?.challenge) {
      msg.textContent = 'Detectat CAPTCHA/verificare pe OLX — scanare pusă pe pauză.';
    } else {
      msg.textContent = `Scanat: ${res?.count || 0} anunțuri (${res?.newLeads || 0} noi).`;
    }
    scopeMode = 'tab';
    await renderPopup();
  } catch {
    msg.textContent = 'Reîncarcă tab-ul OLX (F5) și încearcă din nou.';
  }
});

document.getElementById('dash-btn').addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

renderPopup();
