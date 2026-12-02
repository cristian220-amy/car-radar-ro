import { LEAD_STATUSES } from '../shared/schema.js';

let currentState = null;
let activeFilter = 'passing';

function safeHref(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : '#';
  } catch {
    return '#';
  }
}

function buildOfferDraft(item) {
  const ask = item.priceEur || 0;
  const offer = ask > 0 ? Math.round(ask * 0.88 / 50) * 50 : '';
  return `Salut! Am văzut anunțul pentru ${item.title}. Dacă mașina este în regulă la verificare și actele sunt pe loc, pot oferi ${offer} € cu plata imediată.`;
}

function populateBrandFilter(items) {
  const select = document.getElementById('feed-brand');
  const prev = select.value || 'all';
  const brands = [...new Set(items.map((x) => x.brand).filter(Boolean))].sort();
  select.replaceChildren();
  const allOpt = document.createElement('option');
  allOpt.value = 'all';
  allOpt.textContent = 'Toate mărcile';
  select.appendChild(allOpt);
  for (const b of brands) {
    const opt = document.createElement('option');
    opt.value = b;
    opt.textContent = b;
    if (b === prev) opt.selected = true;
    select.appendChild(opt);
  }
}

function renderFeed() {
  const grid = document.getElementById('feed-grid');
  grid.replaceChildren();
  const query = document.getElementById('feed-search').value.trim().toLowerCase();
  const brandFilter = document.getElementById('feed-brand').value || 'all';
  const sortMode = document.getElementById('feed-sort').value;

  let items = Object.values(currentState?.listingsById || {});
  items = items.filter((item) => {
    if (brandFilter !== 'all' && item.brand !== brandFilter) return false;
    if (activeFilter === 'passing' && !item.evaluation?.pass) return false;
    if (activeFilter === 'under_market' && (!item.evaluation?.pass || item.comp?.label !== 'UNDER_MARKET')) return false;
    if (activeFilter === 'drops' && !item.lastDrop) return false;
    if (activeFilter === 'blocked' && item.evaluation?.pass) return false;
    if (query) {
      const text = `${item.title} ${item.location}`.toLowerCase();
      if (!text.includes(query)) return false;
    }
    return true;
  });

  items.sort((a, b) => {
    if (sortMode === 'newest') return new Date(b.firstSeenAt || 0) - new Date(a.firstSeenAt || 0);
    if (sortMode === 'price_asc') return (a.priceEur || 999999) - (b.priceEur || 999999);
    return (b.comp?.dealScore || 0) - (a.comp?.dealScore || 0);
  });

  if (items.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = 'Niciun anunț pentru filtrul selectat. Deschide OLX.ro (Autoturisme) și scanează o căutare.';
    grid.appendChild(empty);
    return;
  }

  for (const item of items) {
    const card = document.createElement('article');
    card.className = 'card';

    if (item.imageUrl) {
      const img = document.createElement('img');
      img.src = safeHref(item.imageUrl);
      img.alt = item.title;
      card.appendChild(img);
    }

    const top = document.createElement('div');
    top.className = 'card-top';
    const price = document.createElement('span');
    price.className = 'price';
    price.textContent = item.priceEur ? `${item.priceEur.toLocaleString('ro-RO')} €` : 'Preț N/A';

    const tag = document.createElement('span');
    if (!item.evaluation?.pass) {
      tag.className = 'tag bad';
      tag.textContent = item.evaluation?.reasons?.[0] || 'Filtrat';
    } else if (item.comp?.label === 'UNDER_MARKET') {
      tag.className = 'tag good';
      tag.textContent = `Sub piață -${item.comp.discountPct}%`;
    } else if (item.lastDrop) {
      tag.className = 'tag good';
      tag.textContent = `Scădere -${item.lastDrop.dropEur} €`;
    } else {
      tag.className = 'tag neutral';
      tag.textContent = `Scor ${item.comp?.dealScore ?? 50}`;
    }
    top.append(price, tag);

    const title = document.createElement('strong');
    title.textContent = item.title;

    const specs = document.createElement('p');
    specs.className = 'muted';
    specs.textContent = [
      item.year ? `An ${item.year}` : null,
      item.mileageKm ? `${item.mileageKm.toLocaleString('ro-RO')} km` : null,
      item.location || null
    ].filter(Boolean).join(' • ') || 'Detalii parțiale';

    const compsLine = document.createElement('p');
    compsLine.className = 'muted';
    if (item.comp?.estimatedMarketEur) {
      const sign = item.comp.estimatedProfitEur >= 0 ? '+' : '';
      const meanTxt = item.comp.meanMarketEur ? ` · Medie ${item.comp.meanMarketEur.toLocaleString('ro-RO')} €` : '';
      const yrTxt = item.comp.pricePerYearEur ? ` · ${item.comp.pricePerYearEur} €/an` : '';
      compsLine.textContent = `Mediană: ${item.comp.estimatedMarketEur.toLocaleString('ro-RO')} €${meanTxt} (${item.comp.sampleSize} comps, ${item.comp.tier}) · Profit est.: ${sign}${item.comp.estimatedProfitEur} €${yrTxt}`;
    } else {
      compsLine.textContent = 'Comps insuficiente (scanează mai multe pagini similare)';
    }

    const actions = document.createElement('div');
    actions.className = 'card-actions';

    const openLink = document.createElement('a');
    openLink.className = 'btn secondary';
    openLink.href = safeHref(item.url);
    openLink.target = '_blank';
    openLink.rel = 'noopener noreferrer';
    openLink.textContent = 'Vezi OLX';

    const crmBtn = document.createElement('button');
    crmBtn.className = 'btn primary';
    crmBtn.textContent = item.crmStatus && item.crmStatus !== 'nou' ? `CRM: ${item.crmStatus}` : 'Mută în CRM';
    crmBtn.onclick = async () => {
      await chrome.runtime.sendMessage({
        type: 'UPDATE_CRM_LEAD',
        id: item.id,
        crmStatus: 'de_sunat'
      });
      await loadState();
    };

    actions.append(openLink, crmBtn);
    card.append(top, title, specs, compsLine, actions);
    grid.appendChild(card);
  }
}

function renderCrm() {
  const container = document.getElementById('crm-list');
  container.replaceChildren();
  const leads = Object.values(currentState?.listingsById || {})
    .filter((x) => x.crmStatus && x.crmStatus !== 'nou' && x.crmStatus !== 'ignorat');

  if (leads.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = 'Nu ai mașini salvate în CRM încă. Apasă „Mută în CRM” pe orice ofertă din Feed.';
    container.appendChild(empty);
    return;
  }

  for (const item of leads) {
    const row = document.createElement('div');
    row.className = 'crm-row';

    const info = document.createElement('div');
    const h = document.createElement('strong');
    h.textContent = `${item.title} (${item.priceEur || '?'} €)`;
    const sub = document.createElement('p');
    sub.className = 'muted';
    sub.textContent = `${item.location || 'RO'} • Estimare piață: ${item.comp?.estimatedMarketEur ? `${item.comp.estimatedMarketEur} €` : 'N/A'}`;
    const links = document.createElement('div');
    links.className = 'row-actions';
    const olxA = document.createElement('a');
    olxA.href = safeHref(item.url);
    olxA.target = '_blank';
    olxA.rel = 'noopener noreferrer';
    olxA.className = 'btn secondary';
    olxA.textContent = 'Deschide OLX';
    const rarA = document.createElement('a');
    rarA.href = 'https://www.rarom.ro';
    rarA.target = '_blank';
    rarA.rel = 'noopener noreferrer';
    rarA.className = 'btn secondary';
    rarA.textContent = 'RAR Auto-Pass';
    links.append(olxA, rarA);
    info.append(h, sub, links);

    const statusCol = document.createElement('div');
    const sel = document.createElement('select');
    for (const st of LEAD_STATUSES) {
      const opt = document.createElement('option');
      opt.value = st;
      opt.textContent = st.replace('_', ' ').toUpperCase();
      if (item.crmStatus === st) opt.selected = true;
      sel.appendChild(opt);
    }
    const notes = document.createElement('textarea');
    notes.rows = 3;
    notes.placeholder = 'Notițe apel / negocieri / VIN...';
    notes.value = item.crmNotes || '';
    const saveLeadBtn = document.createElement('button');
    saveLeadBtn.className = 'btn primary';
    saveLeadBtn.textContent = 'Salvează Lead';
    saveLeadBtn.onclick = async () => {
      await chrome.runtime.sendMessage({
        type: 'UPDATE_CRM_LEAD',
        id: item.id,
        crmStatus: sel.value,
        crmNotes: notes.value
      });
      await loadState();
    };
    statusCol.style.display = 'flex';
    statusCol.style.flexDirection = 'column';
    statusCol.style.gap = '8px';
    statusCol.append(sel, notes, saveLeadBtn);

    const msgCol = document.createElement('div');
    const draft = document.createElement('textarea');
    draft.rows = 4;
    draft.readOnly = true;
    draft.value = buildOfferDraft(item);
    const copyBtn = document.createElement('button');
    copyBtn.className = 'btn secondary';
    copyBtn.textContent = 'Copiază mesaj ofertă';
    copyBtn.onclick = async () => {
      await navigator.clipboard.writeText(draft.value);
      copyBtn.textContent = '✓ Copiat';
    };
    msgCol.style.display = 'flex';
    msgCol.style.flexDirection = 'column';
    msgCol.style.gap = '8px';
    msgCol.append(draft, copyBtn);

    row.append(info, statusCol, msgCol);
    container.appendChild(row);
  }
}

function hydrateForms() {
  const bb = currentState?.buyBox || {};
  document.getElementById('bb-keywords').value = bb.queryKeywords || '';
  document.getElementById('bb-exclude').value = bb.excludeKeywords || '';
  document.getElementById('bb-min-price').value = bb.minPriceEur ?? '';
  document.getElementById('bb-max-price').value = bb.maxPriceEur ?? '';
  document.getElementById('bb-min-year').value = bb.minYear ?? '';
  document.getElementById('bb-max-year').value = bb.maxYear ?? '';
  document.getElementById('bb-max-km').value = bb.maxMileageKm ?? '';
  document.getElementById('bb-county').value = bb.county || '';
  document.getElementById('bb-fuel').value = bb.fuel || 'any';
  document.getElementById('bb-trans').value = bb.transmission || 'any';
  document.getElementById('bb-placeholder').checked = Boolean(bb.blockPlaceholderPrice);
  document.getElementById('bb-damaged').checked = Boolean(bb.blockDamaged);
  document.getElementById('bb-dealers').checked = Boolean(bb.blockDealers);
  document.getElementById('bb-aggressive').checked = Boolean(bb.aggressiveDealerFilter);

  const s = currentState?.settings || {};
  document.getElementById('set-rate').value = s.eurRateRon ?? 5.0;
  document.getElementById('set-discount').value = s.minDiscountPct ?? 10;
  document.getElementById('set-rar').value = s.rarCostEur ?? 250;
  document.getElementById('set-prep').value = s.prepCostEur ?? 300;
  document.getElementById('set-poll').value = s.pollMinutes ?? 3;
  document.getElementById('set-extrapages').value = s.extraPages ?? 2;
  document.getElementById('set-autorefresh').checked = Boolean(s.autoRefreshActiveTab);
  document.getElementById('set-paused').checked = Boolean(s.scannerPaused);
  document.getElementById('set-tg-enabled').checked = Boolean(s.telegramEnabled);
  document.getElementById('set-tg-token').value = s.telegramBotToken || '';
  document.getElementById('set-tg-chat').value = s.telegramChatId || '';

  document.getElementById('sidebar-status').textContent = s.scannerPaused ? 'Status: Pauză (CAPTCHA)' : 'Status: Activ';
  const last = currentState?.scanStats?.lastScanAt;
  document.getElementById('last-scan').textContent = last
    ? `Ultima scanare: ${new Date(last).toLocaleTimeString('ro-RO')}`
    : 'Ultima scanare: —';
}

async function loadState() {
  const res = await chrome.runtime.sendMessage({ type: 'GET_STATE' });
  if (!res?.ok) return;
  currentState = res;
  populateBrandFilter(Object.values(res.listingsById || {}));
  renderFeed();
  renderCrm();
  hydrateForms();
}

document.querySelectorAll('.nav-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

document.querySelectorAll('.chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('.chip').forEach((c) => c.classList.remove('active'));
    chip.classList.add('active');
    activeFilter = chip.dataset.filter;
    renderFeed();
  });
});

document.getElementById('feed-search').addEventListener('input', renderFeed);
document.getElementById('feed-brand').addEventListener('change', renderFeed);
document.getElementById('feed-sort').addEventListener('change', renderFeed);

document.getElementById('buybox-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const buyBox = {
    queryKeywords: document.getElementById('bb-keywords').value.trim(),
    excludeKeywords: document.getElementById('bb-exclude').value.trim(),
    minPriceEur: Number(document.getElementById('bb-min-price').value) || 0,
    maxPriceEur: Number(document.getElementById('bb-max-price').value) || 0,
    minYear: Number(document.getElementById('bb-min-year').value) || 0,
    maxYear: Number(document.getElementById('bb-max-year').value) || 0,
    maxMileageKm: Number(document.getElementById('bb-max-km').value) || 0,
    county: document.getElementById('bb-county').value.trim(),
    fuel: document.getElementById('bb-fuel').value,
    transmission: document.getElementById('bb-trans').value,
    blockPlaceholderPrice: document.getElementById('bb-placeholder').checked,
    blockDamaged: document.getElementById('bb-damaged').checked,
    blockDealers: document.getElementById('bb-dealers').checked,
    aggressiveDealerFilter: document.getElementById('bb-aggressive').checked
  };
  await chrome.runtime.sendMessage({ type: 'SAVE_BUYBOX', buyBox });
  document.getElementById('bb-status').textContent = '✓ Salvat și recalculat!';
  await loadState();
});

document.getElementById('settings-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const settings = {
    eurRateRon: Number(document.getElementById('set-rate').value) || 5.0,
    minDiscountPct: Number(document.getElementById('set-discount').value) || 10,
    rarCostEur: Number(document.getElementById('set-rar').value) || 0,
    prepCostEur: Number(document.getElementById('set-prep').value) || 0,
    pollMinutes: Math.max(1, Number(document.getElementById('set-poll').value) || 3),
    extraPages: Math.min(5, Math.max(0, Number(document.getElementById('set-extrapages').value) || 0)),
    autoRefreshActiveTab: document.getElementById('set-autorefresh').checked,
    scannerPaused: document.getElementById('set-paused').checked,
    telegramEnabled: document.getElementById('set-tg-enabled').checked,
    telegramBotToken: document.getElementById('set-tg-token').value.trim(),
    telegramChatId: document.getElementById('set-tg-chat').value.trim()
  };
  await chrome.runtime.sendMessage({ type: 'SAVE_SETTINGS', settings });
  document.getElementById('set-status').textContent = '✓ Setări salvate!';
  await loadState();
});

document.getElementById('tg-test-btn').addEventListener('click', async () => {
  const statusEl = document.getElementById('set-status');
  statusEl.textContent = 'Trimit test...';
  const res = await chrome.runtime.sendMessage({
    type: 'TEST_TELEGRAM',
    botToken: document.getElementById('set-tg-token').value.trim(),
    chatId: document.getElementById('set-tg-chat').value.trim()
  });
  statusEl.textContent = res?.ok ? '✓ Mesaj trimis pe Telegram!' : `Eroare: ${res?.error || 'necunoscută'}`;
});

document.getElementById('clear-data-btn').addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'CLEAR_LISTINGS' });
  document.getElementById('set-status').textContent = '✓ Date șterse.';
  await loadState();
});

loadState();
