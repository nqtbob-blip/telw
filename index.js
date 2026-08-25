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

async function sendLeaderboard() {
  console.log('Fetching momentum leaderboard data...');

  try {
    const res = await fetch('https://chanfana-openapi-template.nqtbob.workers.dev');
    const data = await res.json();
    const sweeps = data.sweeps || [];

    let messageText = '';

    if (!sweeps.length) {
      messageText = '⚠️ <b>Alpha Leaderboard Alert</b>\n\nNo active sweep momentum detected in current pipeline window.';
    } else {
      // Sum volume per collection
      const totals = {};
      sweeps.forEach(s => {
        const slug = s.collection_slug;
        if (!slug) return;

        const asset = (s.currency || 'APE').toUpperCase();
        const rate = CONVERSION_RATES[asset] !== undefined ? CONVERSION_RATES[asset] : CONVERSION_RATES['APE'];
        const usdValue = (s.total_price || 0) * rate;

        if (!totals[slug]) {
          totals[slug] = {
            name: s.collection_name || slug,
            volumeUSD: 0,
            count: 0
          };
        }
        totals[slug].volumeUSD += usdValue;
        totals[slug].count += (s.items ? s.items.length : 1);
      });

      // Rank top 10 collections by total USD volume
      const ranked = Object.values(totals)
        .sort((a, b) => b.volumeUSD - a.volumeUSD)
        .slice(0, 10);

      if (!ranked.length) {
        messageText = '⚠️ <b>Alpha Leaderboard Alert</b>\n\nNo ranked collection volume found.';
      } else {
        // Build HTML formatted message
        messageText = '🏆 <b>TOP ALPHA MOMENTUM LEADERBOARD</b>\n\n';
        ranked.forEach((item, index) => {
          // Clean special XML characters from name
          const safeName = String(item.name).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
          messageText += `${index + 1}. <b>${safeName}</b>\n`;
          messageText += `   💰 Volume: <b>$${item.volumeUSD.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b> | Sweeps: ${item.count}\n\n`;
        });
      }
    }

    console.log('Sending message to Telegram...');

    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: messageText,
        parse_mode: 'HTML',
        disable_web_page_preview: true
      })
    });

    const telegramData = await response.json();
    console.log('Telegram Response:', telegramData);
  } catch (err) {
    console.error('Failed to process or send leaderboard:', err);
  }
}

sendLeaderboard();
