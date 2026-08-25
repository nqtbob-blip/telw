import fs from 'fs';

const HISTORY_FILE = './history.json';
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

// Read existing data from history.json
function loadHistory() {
    if (!fs.existsSync(HISTORY_FILE)) {
        return { rollingMints: {}, lastMessageId: null, lastMessageTimestamp: 0 };
    }
    try {
        const raw = fs.readFileSync(HISTORY_FILE, 'utf8');
        return JSON.parse(raw);
    } catch (e) {
        return { rollingMints: {}, lastMessageId: null, lastMessageTimestamp: 0 };
    }
}

// Save updated data back to history.json
function saveHistory(data) {
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(data, null, 2));
}

// Process 24-Hour Leaderboard Accumulation
export function accumulate24HourMints(freshMints) {
    const history = loadHistory();
    const database = history.rollingMints || {};
    const twentyFourHoursAgo = Date.now() - TWENTY_FOUR_HOURS_MS;

    if (freshMints && freshMints.length > 0) {
        freshMints.forEach(mint => {
            const slug = mint.collection_slug;
            if (!slug) return;

            if (!database[slug]) {
                database[slug] = {
                    slug: slug,
                    name: mint.collection_name || "Unknown",
                    image: mint.image || "https://placehold.co/100",
                    mintsLog: []
                };
            }

            const isDuplicate = database[slug].mintsLog.some(
                log => log.tx_hash === mint.tx_hash && log.token_id === mint.token_id
            );

            if (!isDuplicate) {
                database[slug].mintsLog.push({
                    tx_hash: mint.tx_hash,
                    token_id: mint.token_id,
                    timestamp: new Date(mint.timestamp).getTime() || Date.now()
                });
            }
        });
    }

    // Filter out mints older than 24 hours
    Object.keys(database).forEach(slug => {
        database[slug].mintsLog = database[slug].mintsLog.filter(
            log => log.timestamp >= twentyFourHoursAgo
        );
        if (database[slug].mintsLog.length === 0) {
            delete database[slug];
        }
    });

    history.rollingMints = database;
    saveHistory(history);
    return database;
}

// Update or Send Telegram Leaderboard Message
export async function sendOrUpdateTelegramMessage(bot, chatId, leaderboardText) {
    const history = loadHistory();
    const now = Date.now();
    const isExpired = (now - (history.lastMessageTimestamp || 0)) >= TWENTY_FOUR_HOURS_MS;

    // Send brand new message if no active message ID exists or 24h expired
    if (!history.lastMessageId || isExpired) {
        try {
            const sentMsg = await bot.sendMessage(chatId, leaderboardText, { parse_mode: 'HTML' });
            history.lastMessageId = sentMsg.message_id;
            history.lastMessageTimestamp = now;
            saveHistory(history);
        } catch (err) {
            console.error("Failed to send new leaderboard message:", err);
        }
        return;
    }

    // Try editing current message in Telegram
    try {
        await bot.editMessageText(leaderboardText, {
            chat_id: chatId,
            message_id: history.lastMessageId,
            parse_mode: 'HTML'
        });
    } catch (err) {
        const errorMsg = err.response?.body?.description || err.message || "";
        if (errorMsg.includes("message is not modified")) return;

        // Fallback: Post new message if editing fails or edit limit is reached
        try {
            const sentMsg = await bot.sendMessage(chatId, leaderboardText, { parse_mode: 'HTML' });
            history.lastMessageId = sentMsg.message_id;
            history.lastMessageTimestamp = now;
            saveHistory(history);
        } catch (sendErr) {
            console.error("Failed to post replacement message:", sendErr);
        }
    }
}
