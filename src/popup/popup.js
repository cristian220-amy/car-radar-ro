function safeHref(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.href : '#';
  } catch {
    return '#';
  }
}

async function renderPopup() {
  const res = await chrome.runtime.sendMessage({ type: 'GET_STATE' });
  if (!res?.ok) return;

  const { settings, listingsById } = res;
  const items = Object.values(listingsById || {});
  const passing = items.filter((x) => x.evaluation?.pass);
  const deals = passing.filter((x) => x.comp?.label === 'UNDER_MARKET');
  const drops = items.filter((x) => Boolean(x.lastDrop));
  const crm = items.filter((x) => x.crmStatus && x.crmStatus !== 'nou' && x.crmStatus !== 'ignorat');

  const pill = document.getElementById('status-pill');
  pill.textContent = settings.scannerPaused ? 'Pauză CAPTCHA' : 'Activ';
  pill.className = `pill ${settings.scannerPaused ? 'warn' : 'ok'}`;

  document.getElementById('stat-total').textContent = String(items.length);
  document.getElementById('stat-deals').textContent = String(deals.length);
  document.getElementById('stat-drops').textContent = String(drops.length);
  document.getElementById('stat-crm').textContent = String(crm.length);

  const listEl = document.getElementById('top-list');
  listEl.replaceChildren();

  const topItems = [...passing]
    .sort((a, b) => (b.comp?.dealScore || 0) - (a.comp?.dealScore || 0))
    .slice(0, 5);

  if (topItems.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'msg';
    empty.textContent = 'Deschide o căutare pe OLX.ro (Autoturisme) și apasă „Scanează tab OLX”.';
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
      ? `-${item.comp.discountPct}% sub piață`
      : `Scor ${item.comp?.dealScore ?? 50}`;

    meta.append(left, right);
    a.append(title, meta);
    listEl.appendChild(a);
  }
}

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
    await renderPopup();
  } catch {
    msg.textContent = 'Reîncarcă tab-ul OLX (F5) și încearcă din nou.';
  }
});

document.getElementById('dash-btn').addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

renderPopup();
