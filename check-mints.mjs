import fs from 'node:fs/promises';

const token = process.env.TELEGRAM_BOT_TOKEN;
const chatId = process.env.TELEGRAM_CHAT_ID;
const STATE_FILE = 'mint_state.json';
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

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

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function loadState() {
  try {
    const raw = await fs.readFile(STATE_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return { message_id: null, created_at: 0 };
  }
}

async function saveState(state) {
  await fs.writeFile(STATE_FILE, JSON.stringify(state, null, 2));
}

async function processAndSendMintLeaderboard() {
  if (!token || !chatId) {
    console.error("Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID.");
    return;
  }

  const state = await loadState();
  const now = Date.now();

  try {
    console.log("Fetching live mint data from Cloudflare Worker...");
    const res = await fetch("https://chanfana-openapi-template.nqtbob.workers.dev", {
      headers: { "X-Captcha-Duration": "1000" }
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Worker returned HTTP ${res.status}: ${errText}`);
    }

    const data = await res.json();
    const mints = data.mints || [];

    // Aggregate mint counts per collection
    const totals = {};
    mints.forEach(m => {
      const slug = String(m.collection_slug || m.collection_name || "").toLowerCase().trim();
      if (!slug || BLOCKED_COLLECTIONS.has(slug)) return;

      if (!totals[slug]) {
        totals[slug] = {
          slug: slug,
          name: m.collection_name || slug,
          count: 0,
          chain: m.chain || "ethereum"
        };
      }
      totals[slug].count += 1;
    });

    const ranked = Object.values(totals)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    const timeString = new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });
    let messageText = "";

    if (!ranked.length) {
      messageText = `⚡ <b>TOP MINT MOMENTUM LEADERBOARD</b>\n<i>Updated: ${timeString} UTC</i>\n\nNo unblocked mint activity in current window.`;
    } else {
      messageText = `⚡ <b>TOP MINT MOMENTUM LEADERBOARD</b>\n<i>Live Updates (Last: ${timeString} UTC)</i>\n\n`;
      ranked.forEach((item, index) => {
        const safeName = escapeHtml(item.name);
        const collectionUrl = `https://opensea.io/collection/${item.slug}`;
        messageText += `${index + 1}. <a href="${collectionUrl}"><b>${safeName}</b></a>\n`;
        messageText += `   🎨 Mints: <b>${item.count}</b> | Network: <code>${escapeHtml(item.chain.toUpperCase())}</code>\n\n`;
      });
    }

    const isUnder24Hours = state.message_id && (now - state.created_at < TWENTY_FOUR_HOURS_MS);

    // 1. EDIT existing leaderboard if within 24 hours
    if (isUnder24Hours) {
      console.log(`Editing active 24h leaderboard message (ID: ${state.message_id})...`);
      const editRes = await fetch(`https://api.telegram.org/bot${token}/editMessageText`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          message_id: state.message_id,
          text: messageText,
          parse_mode: "HTML",
          disable_web_page_preview: true
        })
      });

      const editData = await editRes.json();
      if (editData.ok) {
        console.log("Successfully edited 24h leaderboard message!");
        return;
      }
      console.log("Edit failed (message deleted or expired). Sending new message instead...", editData);
    }

    // 2. POST NEW leaderboard message (after 24 hours or on initial run)
    console.log("Posting fresh 24-hour mint leaderboard message...");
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
      
      // Save state with new message ID and current creation timestamp
      await saveState({
        message_id: newMsgId,
        created_at: now
      });
      console.log(`New 24-hour mint leaderboard posted & state saved (ID: ${newMsgId}).`);
    }

  } catch (err) {
    console.error("Mint leaderboard execution error:", err);
  }
}

processAndSendMintLeaderboard();
