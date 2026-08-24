import fs from 'fs';

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT_ID = process.env.TELEGRAM_CHAT_ID;

const HISTORY_FILE = './history.json';
let history = fs.existsSync(HISTORY_FILE) 
  ? JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf-8')) 
  : [];

async function fetchAndPostFreeMints() {
  try {
    const response = await fetch(
      'https://api-base.reservoir.tools/collections/v7?includeTopBid=false&sortBy=1DayVolume&limit=20'
    );
    const data = await response.json();

    if (!data.collections) return;

    for (const col of data.collections) {
      const contract = col.id;
      
      const isFree = col.floorAsk?.price?.amount?.native === 0 || col.mintStages?.some(stage => stage.price?.amount?.native === 0);
      
      if (isFree && !history.includes(contract)) {
        const title = col.name || 'Unknown Collection';
        const mintUrl = `https://mint.fun/base/${contract}`;

        const message = `🚨 <b>FREE MINT ALERT</b> 🚨\n\n` +
                        `<b>Collection:</b> ${title}\n` +
                        `<b>Chain:</b> Base\n` +
                        `<b>Supply:</b> ${col.tokenCount || 'N/A'}\n\n` +
                        `🔗 <a href="${mintUrl}">Mint on Mint.fun</a>`;

        await fetch(`https://api.telegram.org/bot${BOT_TOKEN}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: CHAT_ID,
            text: message,
            parse_mode: 'HTML',
            disable_web_page_preview: false
          })
        });

        console.log(`Posted: ${title}`);
        history.push(contract);
      }
    }

    if (history.length > 200) history = history.slice(-200);
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2));

  } catch (error) {
    console.error('Error fetching mints:', error);
  }
}

fetchAndPostFreeMints();