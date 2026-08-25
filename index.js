const token = process.env.TELEGRAM_BOT_TOKEN;

const CONVERSION_RATES = {
  ETH: 3500.00,
  WETH: 3500.00,
  POL: 0.55,
  APE: 1.25,
  USDC: 1.00,
  USDT: 1.00
};

async function fetchLeaderboardText() {
  try {
    const res = await fetch('https://chanfana-openapi-template.nqtbob.workers.dev');
    const data = await res.json();
    const sweeps = data.sweeps || [];

    if (!sweeps.length) {
      return '⚠️ <b>Alpha Leaderboard Alert</b>\n\nNo active sweep momentum detected right now.';
    }

    const totals = {};
    sweeps.forEach(s => {
      const slug = s.collection_slug;
      if (!slug) return;

      const asset = (s.currency || 'APE').toUpperCase();
      const rate = CONVERSION_RATES[asset] !== undefined ? CONVERSION_RATES[asset] : CONVERSION_RATES['APE'];
      const usdValue = (s.total_price || 0) * rate;

      if (!totals[slug]) {
        totals[slug] = { name: s.collection_name || slug, volumeUSD: 0, count: 0 };
      }
      totals[slug].volumeUSD += usdValue;
      totals[slug].count += (s.items ? s.items.length : 1);
    });

    const ranked = Object.values(totals)
      .sort((a, b) => b.volumeUSD - a.volumeUSD)
      .slice(0, 10);

    if (!ranked.length) {
      return '⚠️ <b>Alpha Leaderboard Alert</b>\n\nNo ranked collection volume found.';
    }

    let messageText = '🏆 <b>TOP ALPHA MOMENTUM LEADERBOARD</b>\n\n';
    ranked.forEach((item, index) => {
      const safeName = String(item.name).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      messageText += `${index + 1}. <b>${safeName}</b>\n`;
      messageText += `   💰 Volume: <b>$${item.volumeUSD.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b> | Sweeps: ${item.count}\n\n`;
    });

    return messageText;
  } catch (err) {
    console.error('Failed to build leaderboard:', err);
    return '⚠️ Error generating leaderboard. Please try again in a moment.';
  }
}

let offset = 0;

async function listenForTelegramCommands() {
  console.log('🤖 Bot is online and listening for Telegram commands (/leaderboard or /alpha)...');

  while (true) {
    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/getUpdates?offset=${offset}&timeout=30`);
      const data = await response.json();

      if (data.ok && data.result.length > 0) {
        for (const update of data.result) {
          offset = update.update_id + 1;

          const text = update.message?.text || '';
          const targetChatId = update.message?.chat?.id;

          // Trigger on /leaderboard, /alpha, or /top commands
          if (targetChatId && (text.startsWith('/leaderboard') || text.startsWith('/alpha') || text.startsWith('/top'))) {
            console.log(`Received command from chat ${targetChatId}. Replying with leaderboard...`);
            
            const leaderboardText = await fetchLeaderboardText();

            await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                chat_id: targetChatId,
                text: leaderboardText,
                parse_mode: 'HTML',
                disable_web_page_preview: true
              })
            });
          }
        }
      }
    } catch (err) {
      console.error('Connection issue, retrying in 5s...', err);
      await new Promise(res => setTimeout(res, 5000));
    }
  }
}

listenForTelegramCommands();
