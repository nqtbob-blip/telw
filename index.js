const token = process.env.TELEGRAM_BOT_TOKEN;
const chatId = process.env.TELEGRAM_CHAT_ID;

const BLOCKED_COLLECTIONS = new Set([
  "cargox-document-v2","w3gg-sbt-2","firephoenix-595437141","vistory-collection-432606287",
  "objekt-2","off-the-grid","slipstream-position-nft-v1-3","slipstream-position-nft-v1-2-1",
  "metawin-cyber-edition-2","resonance-perk-333285475","slipstream-position-nft-v1-168521464",
  "zenquant-987664384","hydrexfi","press-a-items","podmanagerv2","pyramid-61",
  "dinopolis-486640870","axie-material","wysaro_gaming-862063909",
  "0x49598aae06f8ed6d82cb9dfa503e731221fbf7e6","fingogin-token","dovera-943525555",
  "clober-orderbook-maker-order-908592802","ratehopper-contest-930473371",
  "0x006f54f7f9a22e0000cc2ab60031000000ae9fef","fishlands-fish-672434121",
  "slipstream-position-nft-v1-2-945353476","courtyard-nft","abstract-badges",
  "pharaoh-v3-non-fungible-position","liquidity-book-token-911996454","ragnarok-190173209",
  "veilsofeternity","moody-madness-assets","supertrip-land-items-524451521",
  "liquidity-book-token-820744238","modhaus-2","azurobet-nft-8","layer3-cube",
  "true-early-believers-137541057","algebra-positions-nft-v2-722473358"
]);

async function getPinnedMessageId() {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/getChat?chat_id=${chatId}`);
    const data = await res.json();
    if (data.ok && data.result && data.result.pinned_message) {
      return data.result.pinned_message.message_id;
    }
  } catch (err) {
    console.error("Could not fetch pinned message ID:", err);
  }
  return null;
}

async function processAndSendLeaderboard() {
  if (!token || !chatId) {
    console.error("Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID.");
    return;
  }

  try {
    console.log("Fetching raw event data from Cloudflare Worker...");
    const res = await fetch("https://chanfana-openapi-template.nqtbob.workers.dev", {
      headers: { "X-Captcha-Duration": "1000" }
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Worker returned HTTP ${res.status}: ${errText}`);
    }

    const data = await res.json();
    const sweeps = data.sweeps || [];
    const rates = data.rates || { ETH: 3500, WETH: 3500, APE: 1.25, USDC: 1, USDT: 1 };

    if (!sweeps.length) {
      console.log("No sweeps found in current Worker window.");
      return;
    }

    const totals = {};
    sweeps.forEach(s => {
      const slug = String(s.collection_slug || s.collection_name || "").toLowerCase().trim();
      if (!slug || BLOCKED_COLLECTIONS.has(slug)) return;

      const currency = String(s.currency || "APE").toUpperCase().trim();
      const rate = rates[currency] !== undefined ? rates[currency] : (rates["APE"] || 1.25);
      const usdValue = (Number(s.total_price) || 0) * rate;

      if (!totals[slug]) {
        totals[slug] = {
          slug: slug,
          name: s.collection_name || slug,
          volumeUSD: 0,
          count: 0
        };
      }
      totals[slug].volumeUSD += usdValue;
      totals[slug].count += (Array.isArray(s.items) ? s.items.length : 1);
    });

    const ranked = Object.values(totals)
      .sort((a, b) => b.volumeUSD - a.volumeUSD)
      .slice(0, 10);

    let messageText = "";
    if (!ranked.length) {
      messageText = "⚠️ <b>Alpha Leaderboard Alert</b>\n\nNo sweep volume detected for unblocked collections.";
    } else {
      const timestamp = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
      messageText = `🏆 <b>TOP ALPHA MOMENTUM LEADERBOARD</b>\n<i>Live Updates (Last: ${timestamp} UTC)</i>\n\n`;
      
      ranked.forEach((item, index) => {
        const safeName = String(item.name)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;");
        const formattedVol = item.volumeUSD.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        });
        const collectionUrl = `https://opensea.io/collection/${item.slug}`;

        messageText += `${index + 1}. <a href="${collectionUrl}"><b>${safeName}</b></a>\n`;
        messageText += `   💰 Volume: <b>$${formattedVol}</b> | Sweeps: ${item.count}\n\n`;
      });
    }

    const pinnedMsgId = await getPinnedMessageId();

    // 1. Try updating the existing pinned message
    if (pinnedMsgId) {
      console.log(`Updating existing pinned message ID: ${pinnedMsgId}...`);
      const editRes = await fetch(`https://api.telegram.org/bot${token}/editMessageText`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          message_id: pinnedMsgId,
          text: messageText,
          parse_mode: "HTML",
          disable_web_page_preview: true
        })
      });

      const editData = await editRes.json();
      if (editData.ok) {
        console.log("Successfully updated existing Telegram leaderboard message!");
        return;
      }
      console.log("Message edit skipped or failed. Sending a new pinned post...", editData);
    }

    // 2. Fallback: Post a new message and pin it
    console.log("Posting fresh leaderboard message...");
    const sendRes = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: messageText,
        parse_mode: "HTML",
        disable_web_page_preview: true
      })
    });

    const sendData = await sendRes.json();
    if (sendData.ok && sendData.result?.message_id) {
      const newMsgId = sendData.result.message_id;
      
      // Pin the new message so future GitHub runs can detect and edit it
      await fetch(`https://api.telegram.org/bot${token}/pinChatMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          message_id: newMsgId,
          disable_notification: true
        })
      });
      console.log(`Leaderboard message pinned successfully (ID: ${newMsgId}).`);
    }

  } catch (err) {
    console.error("Pipeline calculation error:", err);
  }
}

processAndSendLeaderboard();
