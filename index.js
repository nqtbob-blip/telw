const token = process.env.TELEGRAM_BOT_TOKEN;
const chatId = process.env.TELEGRAM_CHAT_ID;

async function sendTest() {
  console.log('Sending test message...');
  
  const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text: '🤖 **Test Message!** If you read this, your Telegram connection is working 100%.'
    })
  });

  const data = await response.json();
  console.log('Telegram Response:', data);
}

sendTest();
