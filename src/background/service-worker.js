/**
 * CarRadar RO — Background Service Worker (Manifest V3).
 * Coordinates OLX ingestion, per-tab search contexts (preventing brand cross-contamination),
 * Buy Box filtering, Comps evaluation, deduplication, and alerts.
 */

import { DEFAULT_BUYBOX, DEFAULT_SETTINGS } from '../shared/schema.js';
import { markNonCars } from '../shared/car-catalog.js';
import { evaluateBuyBox } from '../shared/filters.js';
import { computeComps, computePoolStats } from '../shared/comps.js';
import { mergeListings } from '../shared/dedup.js';
import { formatTelegramAlert, sendTelegramMessage } from '../shared/telegram.js';

const STORAGE_KEYS = {
  SETTINGS: 'settings',
  BUYBOX: 'buyBox',
  LISTINGS: 'listingsById',
  SEARCH_CONTEXTS: 'searchContexts',
  STATS: 'scanStats'
};

const ALARM_NAME = 'carradar_olx_poll';

async function getState() {
  const data = await chrome.storage.local.get([
    STORAGE_KEYS.SETTINGS,
    STORAGE_KEYS.BUYBOX,
    STORAGE_KEYS.LISTINGS,
    STORAGE_KEYS.SEARCH_CONTEXTS,
    STORAGE_KEYS.STATS
  ]);
  return {
    settings: { ...DEFAULT_SETTINGS, ...(data[STORAGE_KEYS.SETTINGS] || {}) },
    buyBox: { ...DEFAULT_BUYBOX, ...(data[STORAGE_KEYS.BUYBOX] || {}) },
    listingsById: data[STORAGE_KEYS.LISTINGS] || {},
    searchContexts: data[STORAGE_KEYS.SEARCH_CONTEXTS] || {},
    scanStats: data[STORAGE_KEYS.STATS] || { lastScanAt: null, totalScans: 0, lastChallengeAt: null }
  };
}

async function syncAlarm(settings) {
  await chrome.alarms.clear(ALARM_NAME);
  if (settings.autoRefreshActiveTab && !settings.scannerPaused) {
    const minutes = Math.max(1, Number(settings.pollMinutes) || 3);
    chrome.alarms.create(ALARM_NAME, { periodInMinutes: minutes });
  }
}

function enrichScopedListings(targetIds, allById, buyBox, settings, activePagePool = []) {
  const markedAll = markNonCars(Object.values(allById), true);
  const markedById = Object.fromEntries(markedAll.map((item) => [item.id, item]));
  const scopedIds = new Set(targetIds || []);
  const scopedPool = markNonCars(activePagePool, true);

  const nextMap = { ...markedById };
  for (const item of markedAll) {
    const evaluation = evaluateBuyBox(item, buyBox);
    const inActiveScope = scopedIds.size > 0 && scopedIds.has(item.id);

    // If evaluating items from the active search tab, build a clean pool:
    // active search items + extra pages + same-brand stored items (never Dacia into Ford!)
    let pool = markedAll;
    let allowCrossBrand = false;
    if (inActiveScope && scopedPool.length > 0) {
      const sameBrandStored = item.brand
        ? markedAll.filter((o) => o.brand === item.brand && !scopedIds.has(o.id))
        : [];
      pool = scopedPool.concat(sameBrandStored);
      allowCrossBrand = true;
    }

    const comp = computeComps(item, pool, settings, { allowCrossBrandFallback: allowCrossBrand });
    nextMap[item.id] = {
      ...item,
      evaluation,
      comp
    };
  }

  return {
    enriched: nextMap,
    poolStats: computePoolStats(scopedPool.length > 0 ? scopedPool : markedAll)
  };
}

async function notifyOpportunities(newLeads, priceDrops, enrichedMap, settings) {
  const alertsToSend = [];

  for (const drop of priceDrops) {
    const item = enrichedMap[drop.id];
    if (item?.evaluation?.pass) {
      alertsToSend.push({ listing: item, comp: item.comp, priceDrop: drop });
    }
  }

  for (const lead of newLeads) {
    const item = enrichedMap[lead.id];
    if (item?.evaluation?.pass && item?.comp?.label === 'UNDER_MARKET' && !item?.comp?.suspect) {
      alertsToSend.push({ listing: item, comp: item.comp, priceDrop: null });
    }
  }

  if (alertsToSend.length === 0) return;

  const top = alertsToSend[0];
  const title = top.priceDrop
    ? `Scădere preț: -${top.priceDrop.dropEur} €`
    : `Sub piață (-${top.comp.discountPct}%): ${top.listing.title.slice(0, 40)}`;
  const message = `${top.listing.priceEur || '?'} € • ${top.listing.location || 'OLX.ro'}`;

  chrome.notifications.create(`deal_${top.listing.id}_${Date.now()}`, {
    type: 'basic',
    iconUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    title,
    message
  });

  if (settings.telegramEnabled && settings.telegramBotToken && settings.telegramChatId) {
    for (const alert of alertsToSend.slice(0, 3)) {
      const text = formatTelegramAlert(alert.listing, alert.comp, alert.priceDrop);
      await sendTelegramMessage(settings.telegramBotToken, settings.telegramChatId, text);
    }
  }
}

async function handleIngestListings(incoming, extraPool = [], searchMeta = {}) {
  const { settings, buyBox, listingsById, searchContexts, scanStats } = await getState();
  const list = Array.isArray(incoming) ? incoming : [];
  const { nextById, newLeads, priceDrops } = mergeListings(listingsById, list);

  const targetIds = list.map((item) => String(item.id)).filter(Boolean);
  const activePagePool = list.concat(Array.isArray(extraPool) ? extraPool : []);
  const { enriched, poolStats } = enrichScopedListings(targetIds, nextById, buyBox, settings, activePagePool);

  // Cap stored listings at 600 most recent to keep storage fast and lightweight
  const sortedEntries = Object.values(enriched)
    .sort((a, b) => new Date(b.lastSeenAt || 0) - new Date(a.lastSeenAt || 0))
    .slice(0, 600);
  const pruned = Object.fromEntries(sortedEntries.map((item) => [item.id, item]));

  const nextContexts = { ...searchContexts };
  if (searchMeta?.searchUrl) {
    nextContexts[searchMeta.searchUrl] = {
      url: searchMeta.searchUrl,
      title: searchMeta.searchTitle || 'Căutare OLX',
      listingIds: targetIds,
      poolStats,
      updatedAt: new Date().toISOString()
    };
    const ctxEntries = Object.entries(nextContexts)
      .sort((a, b) => new Date(b[1].updatedAt || 0) - new Date(a[1].updatedAt || 0))
      .slice(0, 15);
    for (const key of Object.keys(nextContexts)) delete nextContexts[key];
    for (const [k, v] of ctxEntries) nextContexts[k] = v;
  }

  const nextStats = {
    ...scanStats,
    lastScanAt: new Date().toISOString(),
    totalScans: (scanStats.totalScans || 0) + 1,
    poolStats
  };

  await chrome.storage.local.set({
    [STORAGE_KEYS.LISTINGS]: pruned,
    [STORAGE_KEYS.SEARCH_CONTEXTS]: nextContexts,
    [STORAGE_KEYS.STATS]: nextStats
  });

  await notifyOpportunities(newLeads, priceDrops, pruned, settings);
  return {
    ok: true,
    ingested: list.length,
    newLeads: newLeads.length,
    priceDrops: priceDrops.length,
    poolStats,
    items: pruned
  };
}

chrome.runtime.onInstalled.addListener(async () => {
  const { settings, buyBox } = await getState();
  await chrome.storage.local.set({
    [STORAGE_KEYS.SETTINGS]: settings,
    [STORAGE_KEYS.BUYBOX]: buyBox
  });
  await syncAlarm(settings);
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== ALARM_NAME) return;
  const { settings } = await getState();
  if (settings.scannerPaused || !settings.autoRefreshActiveTab) return;

  const tabs = await chrome.tabs.query({ url: 'https://www.olx.ro/auto-masini-moto-ambarcatiuni/*' });
  if (tabs.length > 0 && tabs[0].id) {
    await chrome.tabs.reload(tabs[0].id);
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    switch (message?.type) {
      case 'GET_STATE': {
        const state = await getState();
        sendResponse({ ok: true, ...state });
        break;
      }
      case 'INGEST_LISTINGS': {
        const result = await handleIngestListings(
          message.listings || [],
          message.extraPool || [],
          message.searchMeta || {}
        );
        sendResponse(result);
        break;
      }
      case 'EVALUATE_DETAIL': {
        const { settings, buyBox, listingsById } = await getState();
        const listing = message.listing;
        if (!listing) {
          sendResponse({ ok: false });
          break;
        }
        const all = markNonCars(Object.values(listingsById), true);
        const evaluation = evaluateBuyBox(listing, buyBox);
        const comp = computeComps(listing, all, settings, { allowCrossBrandFallback: false });
        sendResponse({ ok: true, evaluation, comp, settings });
        break;
      }
      case 'SAVE_BUYBOX': {
        const { settings, listingsById } = await getState();
        const nextBuyBox = { ...DEFAULT_BUYBOX, ...(message.buyBox || {}) };
        const { enriched } = enrichScopedListings([], listingsById, nextBuyBox, settings);
        await chrome.storage.local.set({
          [STORAGE_KEYS.BUYBOX]: nextBuyBox,
          [STORAGE_KEYS.LISTINGS]: enriched
        });
        sendResponse({ ok: true, buyBox: nextBuyBox });
        break;
      }
      case 'SAVE_SETTINGS': {
        const { buyBox, listingsById } = await getState();
        const nextSettings = { ...DEFAULT_SETTINGS, ...(message.settings || {}) };
        const { enriched } = enrichScopedListings([], listingsById, buyBox, nextSettings);
        await chrome.storage.local.set({
          [STORAGE_KEYS.SETTINGS]: nextSettings,
          [STORAGE_KEYS.LISTINGS]: enriched
        });
        await syncAlarm(nextSettings);
        sendResponse({ ok: true, settings: nextSettings });
        break;
      }
      case 'UPDATE_CRM_LEAD': {
        const { listingsById } = await getState();
        const { id, crmStatus, crmNotes, listingFallback } = message;
        const target = listingsById[id] || listingFallback;
        if (!target) {
          sendResponse({ ok: false, error: 'Anunțul nu a fost găsit.' });
          break;
        }
        listingsById[id] = {
          ...target,
          crmStatus: crmStatus ?? target.crmStatus ?? 'nou',
          crmNotes: crmNotes ?? target.crmNotes ?? '',
          crmUpdatedAt: new Date().toISOString()
        };
        await chrome.storage.local.set({ [STORAGE_KEYS.LISTINGS]: listingsById });
        sendResponse({ ok: true, item: listingsById[id] });
        break;
      }
      case 'BOT_CHALLENGE_DETECTED': {
        const { settings, scanStats } = await getState();
        const nextSettings = { ...settings, scannerPaused: true, autoRefreshActiveTab: false };
        await chrome.storage.local.set({
          [STORAGE_KEYS.SETTINGS]: nextSettings,
          [STORAGE_KEYS.STATS]: { ...scanStats, lastChallengeAt: new Date().toISOString() }
        });
        await syncAlarm(nextSettings);
        sendResponse({ ok: true, paused: true });
        break;
      }
      case 'TEST_TELEGRAM': {
        const { settings } = await getState();
        const token = message.botToken ?? settings.telegramBotToken;
        const chatId = message.chatId ?? settings.telegramChatId;
        const res = await sendTelegramMessage(
          token,
          chatId,
          '✅ CarRadar RO: conexiunea cu Telegram Bot funcționează!'
        );
        sendResponse(res);
        break;
      }
      case 'CLEAR_LISTINGS': {
        await chrome.storage.local.set({
          [STORAGE_KEYS.LISTINGS]: {},
          [STORAGE_KEYS.SEARCH_CONTEXTS]: {}
        });
        sendResponse({ ok: true });
        break;
      }
      default:
        sendResponse({ ok: false, error: 'Unknown message type' });
    }
  })();
  return true;
});
