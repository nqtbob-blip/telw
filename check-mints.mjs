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

const TARGET_CHAINS = [
  { identifier: "ethereum", name: "Ethereum" },
  { identifier: "base", name: "Base" },
  { identifier: "apechain", name: "ApeChain" }
];

async function sendTelegramMessage(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || !chatId) {
    throw new Error("Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID in environment secrets.");
  }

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

async function fetchOpenSeaMints(chain) {
  const apiKey = process.env.OPENSEA_API_KEY;
  if (!apiKey) {
    throw new Error("Missing OPENSEA_API_KEY in environment secrets.");
  }

  // Filter for events occurring in the last 24 hours
  const twentyFourHoursAgo = Math.floor((Date.now() - 24 * 60 * 60 * 1000) / 1000);
  const url = `https://api.opensea.io/api/v2/events/chain/${chain.identifier}?event_type=item_minted&after=${twentyFourHoursAgo}&limit=50`;

  const response = await fetch(url, {
    headers: {
      "accept": "application/json",
      "x-api-key": apiKey
    }
  });

  if (!response.ok) {
    throw new Error(`OpenSea API Error (${chain.name}): ${response.status} ${response.statusText}`);
  }

  const data = await response.json();
  return { chainName: chain.name, events: data.asset_events || [] };
}

async function fetchAndPostFreeMints() {
  try {
    console.log("Fetching 24-hour mint events via OpenSea API...");

    const results = await Promise.allSettled(TARGET_CHAINS.map(fetchOpenSeaMints));
    const mintCounts = {};

    results.forEach((res, idx) => {
      const chainName = TARGET_CHAINS[idx].name;
      if (res.status === "rejected") {
        console.warn(`[Warning] ${chainName} fetch failed:`, res.reason.message);
        return;
      }

      const events = res.value.events;
      console.log(`[${chainName}] Retrieved ${events.length} raw mint events.`);

      for (const event of events) {
        const slug = typeof event.collection === "string" 
          ? event.collection 
          : (event.collection?.slug || event.nft?.collection || event.collection_slug);

        const name = event.nft?.name || event.collection?.name || slug;

        if (slug && !BLACKLISTED_SLUGS.has(slug)) {
          if (!mintCounts[slug]) {
            mintCounts[slug] = { name: name, slug: slug, chain: chainName, count: 0 };
          }
          mintCounts[slug].count += Number(event.quantity || 1);
        }
      }
    });

    const topMints = Object.values(mintCounts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Skip sending Telegram message if no non-blacklisted mints exist
    if (topMints.length === 0) {
      console.log("No non-blacklisted mints detected in the last 24 hours. Skipping Telegram post.");
      process.exit(0);
    }

    let message = "🔥 *24-HOUR MINT LEADERBOARD*\n\n";
    const medals = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣", "6️⃣", "7️⃣", "8️⃣", "9️⃣", "🔟"];
    topMints.forEach((item, idx) => {
      const medal = medals[idx] || `#${idx + 1}`;
      message += `${medal} *${item.name}* (${item.chain})\n   └ Mints: *${item.count}* | [OpenSea](https://opensea.io/collection/${item.slug})\n\n`;
    });

    await sendTelegramMessage(message);
    console.log("24-hour mint leaderboard posted successfully!");
    process.exit(0);
  } catch (err) {
    console.error("Execution failed:", err.message);
    process.exit(1);
  }
}

fetchAndPostFreeMints();
