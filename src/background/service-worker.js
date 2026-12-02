/**
 * CarRadar RO — Background Service Worker (Manifest V3).
 * Coordinates OLX ingestion, Buy Box filtering, Comps evaluation, deduplication,
 * price-drop alerts, and safe optional tab refresh alarms.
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
  STATS: 'scanStats'
};

const ALARM_NAME = 'carradar_olx_poll';

async function getState() {
  const data = await chrome.storage.local.get([
    STORAGE_KEYS.SETTINGS,
    STORAGE_KEYS.BUYBOX,
    STORAGE_KEYS.LISTINGS,
    STORAGE_KEYS.STATS
  ]);
  return {
    settings: { ...DEFAULT_SETTINGS, ...(data[STORAGE_KEYS.SETTINGS] || {}) },
    buyBox: { ...DEFAULT_BUYBOX, ...(data[STORAGE_KEYS.BUYBOX] || {}) },
    listingsById: data[STORAGE_KEYS.LISTINGS] || {},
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

function enrichAllListings(listingsById, buyBox, settings, extraPool = []) {
  const marked = markNonCars(Object.values(listingsById), true);
  const comparisonPool = marked.concat(Array.isArray(extraPool) ? extraPool : []);
  const enriched = {};
  for (const item of marked) {
    const evaluation = evaluateBuyBox(item, buyBox);
    const comp = computeComps(item, comparisonPool, settings);
    enriched[item.id] = {
      ...item,
      evaluation,
      comp
    };
  }
  return { enriched, poolStats: computePoolStats(comparisonPool) };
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
    if (item?.evaluation?.pass && item?.comp?.label === 'UNDER_MARKET') {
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

async function handleIngestListings(incoming, extraPool = []) {
  const { settings, buyBox, listingsById, scanStats } = await getState();
  const { nextById, newLeads, priceDrops } = mergeListings(listingsById, incoming || []);
  const { enriched, poolStats } = enrichAllListings(nextById, buyBox, settings, extraPool);

  // Cap stored listings at 600 most recent to keep storage fast and lightweight
  const sortedEntries = Object.values(enriched)
    .sort((a, b) => new Date(b.lastSeenAt || 0) - new Date(a.lastSeenAt || 0))
    .slice(0, 600);
  const pruned = Object.fromEntries(sortedEntries.map((item) => [item.id, item]));

  const nextStats = {
    ...scanStats,
    lastScanAt: new Date().toISOString(),
    totalScans: (scanStats.totalScans || 0) + 1,
    poolStats
  };

  await chrome.storage.local.set({
    [STORAGE_KEYS.LISTINGS]: pruned,
    [STORAGE_KEYS.STATS]: nextStats
  });

  await notifyOpportunities(newLeads, priceDrops, pruned, settings);
  return {
    ok: true,
    ingested: incoming?.length || 0,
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
        const result = await handleIngestListings(message.listings || [], message.extraPool || []);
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
        const all = Object.values(listingsById);
        const evaluation = evaluateBuyBox(listing, buyBox);
        const comp = computeComps(listing, all, settings);
        sendResponse({ ok: true, evaluation, comp, settings });
        break;
      }
      case 'SAVE_BUYBOX': {
        const { settings, listingsById } = await getState();
        const nextBuyBox = { ...DEFAULT_BUYBOX, ...(message.buyBox || {}) };
        const { enriched } = enrichAllListings(listingsById, nextBuyBox, settings);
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
        const { enriched } = enrichAllListings(listingsById, buyBox, nextSettings);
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
        await chrome.storage.local.set({ [STORAGE_KEYS.LISTINGS]: {} });
        sendResponse({ ok: true });
        break;
      }
      default:
        sendResponse({ ok: false, error: 'Unknown message type' });
    }
  })();
  return true;
});
