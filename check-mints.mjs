const BLACKLISTED_SLUGS = new Set([
  "cargox-document-v2", "w3gg-sbt-2", "firephoenix-595437141", "vistory-collection-432606287",
  "objekt-2", "off-the-grid", "slipstream-position-nft-v1-3", "slipstream-position-nft-v1-2-1",
  "metawin-cyber-edition-2", "resonance-perk-333285475", "slipstream-position-nft-v1-168521464",
  "zenquant-987664384", "hydrexfi", "press-a-items", "podmanagerv2", "pyramid-61",
  "dinopolis-486640870", "axie-material", "wysaro_gaming-862063909",
  "0x49598aae06f8ed6d82cb9dfa503e731221fbf7e6", "fingogin-token", "dovera-943525555",
  "clober-orderbook-maker-order-908592802", "ratehopper-contest-930473371",
  "0x006f54f7f9a22e0000cc2ab60031000000ae9fef", "fishlands-fish-672434121",
  "slipstream-position-nft-v1-2-945353476", "courtyard-nft", "abstract-badges",
  "pharaoh-v3-non-fungible-position", "liquidity-book-token-911996454", "ragnarok-190173209",
  "veilsofeternity", "moody-madness-assets", "supertrip-land-items-524451521",
  "liquidity-book-token-820744238", "modhaus-2", "azurobet-nft-8", "layer3-cube",
  "true-early-believers-137541057", "algebra-positions-nft-v2-722473358"
]);

async function sendTelegramMessage(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    throw new Error("Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID in environment variables.");
  }

  console.log("Sending message to Telegram...");
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: text,
      parse_mode: "Markdown",
      disable_web_page_preview: true
    })
  });

  const data = await response.json();
  if (!data.ok) {
    throw new Error(`Telegram API Error [${data.error_code}]: ${data.description}`);
  }
  return data;
}

async function fetchAndPostFreeMints() {
  try {
    console.log("Fetching mint events from Reservoir API...");
    
    // Defaulting to Reservoir's public Ethereum endpoint
    const url = "https://api.reservoir.tools/events/mints/v1?limit=50";
    const headers = { "accept": "*/*" };
    if (process.env.RESERVOIR_API_KEY) {
      headers["x-api-key"] = process.env.RESERVOIR_API_KEY;
    }

    const response = await fetch(url, { headers });

    if (!response.ok) {
      throw new Error(`Reservoir HTTP Error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    const events = data.events || [];

    const mintCounts = {};
    for (const event of events) {
      const slug = event.collection?.id || event.collection?.slug;
      const name = event.collection?.name || slug;

      if (slug && !BLACKLISTED_SLUGS.has(slug)) {
        if (!mintCounts[slug]) {
          mintCounts[slug] = { name: name, slug: slug, count: 0 };
        }
        mintCounts[slug].count += 1;
      }
    }

    const topMints = Object.values(mintCounts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    let message = "🔥 *3-HOUR MINT LEADERBOARD*\n\n";
    if (topMints.length === 0) {
      message += "No non-blacklisted mints detected in recent activity.";
    } else {
      const medals = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣", "🔟"];
      topMints.forEach((item, idx) => {
        const medal = medals[idx] || `#${idx + 1}`;
        message += `${medal} *${item.name}*\n   └ Mints: *${item.count}* | [OpenSea](https://opensea.io/collection/${item.slug})\n\n`;
      });
    }

    await sendTelegramMessage(message);
    console.log("Leaderboard posted successfully!");
    process.exit(0);
  } catch (err) {
    console.error("Execution failed:", err.message);
    if (err.cause) {
      console.error("Underlying cause:", err.cause);
    }
    process.exit(1);
  }
}

fetchAndPostFreeMints();
