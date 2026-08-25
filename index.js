const { generate3HourLeaderboard, formatTelegramMessage } = require('./leaderboard');
const TelegramBot = require('node-telegram-bot-api');

const bot = new TelegramBot(process.env.TELEGRAM_BOT_TOKEN);

async function run() {
  try {
    const mintLogs = await getRecentMintsFromAPI(); // Fetch your raw logs
    const top10 = generate3HourLeaderboard(mintLogs);
    const message = formatTelegramMessage(top10);

    await bot.sendMessage(process.env.TELEGRAM_CHAT_ID, message, {
      parse_mode: 'Markdown',
      disable_web_page_preview: true
    });

    console.log('Leaderboard sent successfully.');
    process.exit(0);
  } catch (err) {
    console.error('Workflow failed:', err);
    process.exit(1);
  }
}

run();
