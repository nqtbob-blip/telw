import fs from 'fs';

const HISTORY_FILE = './history.json';
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT_ID = process.env.TELEGRAM_CHAT_ID;

// Read database file
function loadHistory() {
    if (!fs.existsSync(HISTORY_FILE)) {
        return { rollingMints: {}, lastMessageId: null, lastMessageTimestamp: 0 };
    }
    try {
        return JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'));
    } catch (e) {
        return { rollingMints: {}, lastMessageId: null, lastMessageTimestamp: 0 };
    }
}

// Save database file
function saveHistory(data) {
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(data, null, 2));
}

// Send requests directly to Telegram API
async function sendTelegram(method, body) {
    const url = `https://api.telegram.org/bot${BOT_TOKEN}/${method}`;
    const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    return await res.json();
}

// Build 24-hour leaderboard display
function buildLeaderboardText(history) {
    const twentyFourHoursAgo = Date.now() - TWENTY_FOUR_HOURS_MS;
    const db = history.rollingMints || {};

    // Remove logs older than 24h
    Object.keys(db).forEach(slug => {
        if (db[slug].mintsLog) {
            db[slug].mintsLog = db[slug].mintsLog.filter(log => log.timestamp >= twentyFourHoursAgo);
            if (db[slug].mintsLog.length === 0) delete db[slug];
        }
    });

    const sorted = Object.values(db).sort((a, b) => (b.mintsLog?.length || 0) - (a.mintsLog?.length || 0));

    if (sorted.length === 0) {
        return "🏆 <b>24-HOUR MINT LEADERBOARD</b> 🏆\n\n<i>No mints logged in the past 24 hours.</i>";
    }

    let text = "🏆 <b>24-HOUR MINT LEADERBOARD</b> 🏆\n\n";
    sorted.slice(0, 10).forEach((item, index) => {
        const count = item.mintsLog ? item.mintsLog.length : 0;
        text += `${index + 1}. <b>${item.name || item.slug}</b> — ${count} mints\n`;
    });

    return text;
}

async function main() {
    if (!BOT_TOKEN || !CHAT_ID) {
        console.error("Missing TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID in GitHub Secrets!");
        process.exit(1);
    }

    const history = loadHistory();
    const leaderboardText = buildLeaderboardText(history);
    const now = Date.now();
    const isExpired = (now - (history.lastMessageTimestamp || 0)) >= TWENTY_FOUR_HOURS_MS;

    let updated = false;

    // Try editing current message if active
    if (history.lastMessageId && !isExpired) {
        const editRes = await sendTelegram('editMessageText', {
            chat_id: CHAT_ID,
            message_id: history.lastMessageId,
            text: leaderboardText,
            parse_mode: 'HTML'
        });

        if (editRes.ok || editRes.description?.includes("message is not modified")) {
            console.log("Leaderboard updated via edit.");
            updated = true;
        }
    }

    // Post new message if edit fails or 24 hours passed
    if (!updated) {
        const sendRes = await sendTelegram('sendMessage', {
            chat_id: CHAT_ID,
            text: leaderboardText,
            parse_mode: 'HTML'
        });

        if (sendRes.ok) {
            console.log("Posted fresh leaderboard message.");
            history.lastMessageId = sendRes.result.message_id;
            history.lastMessageTimestamp = now;
        } else {
            console.error("Telegram error:", sendRes.description);
        }
    }

    saveHistory(history);
}

main().catch(err => {
    console.error(err);
    process.exit(1);
});
