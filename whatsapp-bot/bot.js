// WhatsApp Invoice Maker Bot
// Uses whatsapp-web.js to connect via QR code (no Business API needed)

const { Client, LocalAuth } = require("whatsapp-web.js");
const qrcode = require("qrcode-terminal");
const fs = require("fs");
const path = require("path");
const { handleMessage } = require("./conversation");

// ---- OWNER WHITELIST ----
// Only these numbers can use the bot.
// Format: "60123456789@c.us" (replace with YOUR number)
// To add more owners, just add to this array.
const OWNER_NUMBERS = [];
// When the bot starts, we auto-add the logged-in user's number
// so you don't have to type it manually.
// ---- END OWNER WHITELIST ----

// Create PDF output directory if needed
const outputDir = path.join(__dirname, "output");
if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir, { recursive: true });

// Initialize WhatsApp client with local auth (saves session so no rescan needed)
const client = new Client({
  authStrategy: new LocalAuth({
    dataPath: path.join(__dirname, ".wwebjs_auth"),
  }),
  puppeteer: {
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
    ],
  },
});

// Show QR code in terminal
client.on("qr", (qr) => {
  console.log("\n══════════════════════════════════════════");
  console.log("📱 Scan QR code below with WhatsApp:");
  console.log("══════════════════════════════════════════\n");
  qrcode.generate(qr, { small: true });
  console.log("\nOpen WhatsApp → Settings → Linked Devices → Link a Device");
  console.log("══════════════════════════════════════════\n");
});

client.on("ready", () => {
  // Auto-add the logged-in user's number to the whitelist
  if (OWNER_NUMBERS.length === 0 && client.info && client.info.wid) {
    OWNER_NUMBERS.push(client.info.wid._serialized);
    console.log("👤 Owner auto-added:", client.info.wid._serialized);
  }
  console.log("✅ WhatsApp Invoice Bot is ready!");
  console.log("👤 Owner:", OWNER_NUMBERS.join(", "));
  console.log("📄 Send 'menu' to start making an invoice.\n");
});

client.on("authenticated", () => {
  console.log("🔐 Authenticated with WhatsApp");
});

client.on("auth_failure", (msg) => {
  console.error("❌ Authentication failed:", msg);
});

client.on("disconnected", (reason) => {
  console.log("⚠️  Disconnected:", reason);
  console.log("Restart the bot to reconnect and scan QR again.");
});

// ----- Message Handler -----
client.on("message", async (msg) => {
  // Ignore broadcast/status messages — they cause errors with whatsapp-web.js
  const phone = msg.from;
  if (phone === "status@broadcast" || phone.includes("broadcast")) {
    return;
  }

  // Get chat info — skip message if this is a broadcast/status we can't handle
  let chat;
  try {
    chat = await msg.getChat();
  } catch (err) {
    // If we can't get chat info, it's likely a status/broadcast — skip
    console.log(`[${phone}] skipped — cannot get chat info`);
    return;
  }

  // In groups, only respond if mentioned with #invoice or the word "invoice"
  if (chat.isGroup) {
    const body = msg.body.toLowerCase();
    const mentioned = msg.mentionedIds && msg.mentionedIds.includes(client.info.wid._serialized);
    if (!mentioned && !body.startsWith("#invoice")) return;
  }

  const text = msg.body;

  // ---- OWNER CHECK ----
  // Skip messages from non-owners (reply once to let them know)
  if (!OWNER_NUMBERS.includes(phone)) {
    const normalized = phone.replace(/@.*$/, "");
    const textL = text.toLowerCase();
    // Only respond to non-owners if they say "menu" or "invoice" — give a polite decline
    if (textL === "menu" || textL === "invoice") {
      await msg.reply("❌ Maaf, bot ini hanya untuk kegunaan owner sahaja.");
    }
    // Log but don't process
    console.log(`[${phone}] (blocked) ${text}`);
    return;
  }

  console.log(`[${phone}] ${text}`);

  try {
    // Show typing indicator
    await chat.sendStateTyping();

    // Process message through conversation handler
    const result = handleMessage(phone, text);

    // Send text reply
    if (result.reply) {
      await msg.reply(result.reply);
    }

    // Send PDF if generated
    if (result.pdf && result.filename) {
      const pdfPath = path.join(outputDir, result.filename);
      fs.writeFileSync(pdfPath, result.pdf);

      await client.sendMessage(
        phone,
        {
          document: { url: pdfPath },
          mimetype: "application/pdf",
          fileName: result.filename,
        },
        { sendMediaAsDocument: true }
      );

      console.log(`📤 Sent PDF: ${result.filename} to ${phone}`);

      // Clean up after 5 minutes
      setTimeout(() => {
        try {
          fs.unlinkSync(pdfPath);
        } catch {}
      }, 5 * 60 * 1000);
    }
  } catch (err) {
    console.error(`[error] ${phone}:`, err.message);
    await msg.reply("❌ Maaf, berlaku ralat. Taip *menu* untuk cuba lagi.");
  }
});

// Start the bot
console.log("🤖 Starting WhatsApp Invoice Maker Bot...\n");
client.initialize();