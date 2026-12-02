/**
 * Free ($0) instant notifications via Telegram Bot API.
 */

/**
 * Format a car opportunity or price drop alert for Telegram.
 * @param {object} listing
 * @param {object|null} comp
 * @param {object|null} priceDrop
 * @returns {string}
 */
export function formatTelegramAlert(listing, comp = null, priceDrop = null) {
  const header = priceDrop
    ? `📉 SCADERE PRET (-${priceDrop.dropEur} € / -${priceDrop.dropPct}%)`
    : comp?.label === 'UNDER_MARKET'
      ? `🔥 OFERTA SUB PIATA (-${comp.discountPct}%)`
      : '🚗 ANUNT NOU OLX';

  const specs = [
    listing.year ? `An: ${listing.year}` : null,
    listing.mileageKm ? `${listing.mileageKm.toLocaleString('ro-RO')} km` : null,
    listing.location || null
  ].filter(Boolean).join(' • ');

  const lines = [
    header,
    listing.title,
    `Pret: ${listing.priceEur ? `${listing.priceEur.toLocaleString('ro-RO')} €` : 'N/A'}`
  ];

  if (comp?.estimatedMarketEur) {
    lines.push(`Estimare piata RO: ~${comp.estimatedMarketEur.toLocaleString('ro-RO')} € (Marja est.: ${comp.estimatedProfitEur >= 0 ? '+' : ''}${comp.estimatedProfitEur} €)`);
  }
  if (specs) lines.push(specs);
  if (listing.url) lines.push(listing.url);

  return lines.join('\n');
}

/**
 * Send a plain text alert via Telegram Bot API.
 * @param {string} botToken
 * @param {string} chatId
 * @param {string} text
 * @returns {Promise<{ok: boolean, error?: string}>}
 */
export async function sendTelegramMessage(botToken, chatId, text) {
  if (!botToken || !chatId) {
    return { ok: false, error: 'Lipsește TELEGRAM_BOT_TOKEN sau CHAT_ID.' };
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${encodeURIComponent(botToken)}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        disable_web_page_preview: false
      })
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}` };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || 'Eroare rețea Telegram' };
  }
}
