const token = process.env.TELEGRAM_BOT_TOKEN;
const chatId = process.env.TELEGRAM_CHAT_ID;

const CONVERSION_RATES = {
  ETH: 3500.00,
  WETH: 3500.00,
  POL: 0.55,
  APE: 1.25,
  USDC: 1.00,
  USDT: 1.00
};

async function sendTelegramMessage(text) {
  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: text,
        parse_mode: 'HTML',
        disable_web_page_preview: true
      })
    });
    const resData = await response.json();
    console.log('Telegram response:', resData);
  } catch (err) {
    console.error('Failed to send Telegram message:', err);
  }
}

async function run() {
  if (!token || !chatId) {
    console.error('Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID');
    return;
  }

  try {
    console.log('Fetching API...');
    const res = await fetch('https://chanfana-openapi-template.nqtbob.workers.dev');
    if (!res.ok) {
      throw new Error(`API returned HTTP status ${res.status}`);
    }

    const data = await res.json();
    
    // Safely extract sweeps array regardless of structure
    let sweeps = [];
    if (Array.isArray(data)) {
      sweeps = data;
    } else if (data && Array.isArray(data.sweeps)) {
      sweeps = data.sweeps;
    } else if (data && Array.isArray(data.data)) {
      sweeps = data.data;
    } else if (data && Array.isArray(data.result)) {
      sweeps = data.result;
    }

    if (!sweeps || sweeps.length === 0) {
      await sendTelegramMessage('⚠️ <b>Alpha Leaderboard Alert</b>\n\nAPI connected, but 0 sweeps were found in the current window.');
      return;
    }

    // Aggregate volume per collection
    const totals = {};
    for (const s of sweeps) {
      const slug = s.collection_slug || s.slug || s.collection;
      if (!slug) continue;

      const asset = String(s.currency || 'APE').toUpperCase();
      const rate = CONVERSION_RATES[asset] !== undefined ? CONVERSION_RATES[asset] : (CONVERSION_RATES['APE'] || 1.25);
      const rawPrice = Number(s.total_price || s.price || 0);
      const usdValue = rawPrice * rate;

      if (!totals[slug]) {
        totals[slug] = {
          name: s.collection_name || s.name || slug,
          volumeUSD: 0,
          count: 0
        };
      }
      totals[slug].volumeUSD += usdValue;
      totals[slug].count += (Array.isArray(s.items) ? s.items.length : 1);
    }

    const ranked = Object.values(totals)
      .sort((a, b) => b.volumeUSD - a.volumeUSD)
      .slice(0, 10);

    if (ranked.length === 0) {
      await sendTelegramMessage('⚠️ <b>Alpha Leaderboard Alert</b>\n\nSweeps exist but could not be ranked.');
      return;
    }

    let messageText = '🏆 <b>TOP ALPHA MOMENTUM LEADERBOARD</b>\n\n';
    ranked.forEach((item, index) => {
      const safeName = String(item.name)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      const formattedVol = item.volumeUSD.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });
      messageText += `${index + 1}. <b>${safeName}</b>\n`;
      messageText += `   💰 Volume: <b>$${formattedVol}</b> | Sweeps: ${item.count}\n\n`;
    });

    await sendTelegramMessage(messageText);

  } catch (err) {
    console.error('Error running bot:', err);
    // Report exact failure straight to Telegram chat
    await sendTelegramMessage(`⚠️ <b>Leaderboard Error Alert</b>\n\nFailed to process data:\n<code>${err.message}</code>`);
  }
}

run();
