# PDF Invoice Maker

A dual-platform invoice management system featuring a **Cloudflare Workers web app** (with D1 database) and a **WhatsApp bot** for generating professional A4 PDF invoices from chat. No API keys, no Business API — just scan a QR code and start invoicing.

## Cloudflare Workers Web App (Backend)

The root directory contains the Cloudflare Workers application that provides the web-based invoice interface backed by D1 (Cloudflare's SQLite database).

### Backend Architecture

```
├── src/index.js             # Cloudflare Worker — API routes, D1 queries, invoice CRUD
├── schema.sql               # D1 database schema (clients, invoices, line items)
├── public/
│   ├── index.html           # SPA frontend
│   ├── app.js               # UI logic
│   ├── styles.css           # Styling
│   └── storage.js           # Client-side storage helpers
├── wrangler.jsonc           # Wrangler configuration (dev + deploy)
└── start.sh                 # Dev server launcher
```

### Deploy

```bash
npx wrangler deploy
# or with npm:
npm run deploy
```

### Local Development

```bash
npx wrangler dev
```

## WhatsApp Bot

A standalone Node.js application using `whatsapp-web.js` and `jsPDF` to generate and send A4 PDF invoices directly through WhatsApp.

### Quick Start

```bash
cd whatsapp-bot
npm install
npm start
```

> **First run:** WhatsApp Web will show a QR code. Scan it with your phone.
> **Subsequent runs:** Session is saved — no need to rescan.

### Commands

| Command | Purpose |
|---------|---------|
| `menu` | Start a new invoice |
| `batal` | Cancel current session anytime |
| `+` | Add a line item |
| `selesai` | Finish adding items, proceed |
| `padam 1` | Delete item #1 |
| `ya` | Confirm and generate PDF |
| `edit` | Edit invoice fields |

### Supported Niches (Jenis Perniagaan)

| # | Niche |
|---|-------|
| 1 | Jersey Printing |
| 2 | Copper & Logam |
| 3 | Printing & Signage |
| 4 | Sewing & Tailoring |
| 5 | Merch & Gifts |

You can quickly select a niche by typing its number from the main menu.

### Conversation Flow

```
menu → pilih niche → no. invois → tarikh → pelanggan → tambah item → cukai → nota → jana PDF
```

At any step, you can type `batal` to reset. The bot guides you through each field with clear Malay prompts.

### WhatsApp Bot Architecture

```
whatsapp-bot/
├── bot.js              # WhatsApp client, message routing, PDF sending
├── conversation.js     # State machine — all conversation logic
├── pdf-generator.js    # jsPDF — renders the A4 invoice PDF
├── data.js             # Niches, business profiles, service catalogs
├── package.json        # Dependencies
└── output/             # Temporary PDF output (auto-cleaned)
```

### Customisation

- **Niches & business data:** Edit `whatsapp-bot/data.js` to add/change niches, business names, addresses, bank details, and signature
- **Services catalog:** Edit `services` array inside each niche in `data.js`
- **Invoice design:** Edit `whatsapp-bot/pdf-generator.js` to customise colors, layout, and text
- **Conversation text:** Edit `whatsapp-bot/conversation.js` to change bot replies and prompts

## Dependencies

- [whatsapp-web.js](https://github.com/pedroslopez/whatsapp-web.js) — Unofficial WhatsApp Web client
- [jsPDF](https://github.com/parallax/jsPDF) — PDF generation in JavaScript
- [qrcode-terminal](https://github.com/gtanner/qrcode-terminal) — QR code display in terminal

## Troubleshooting

| Issue | Fix |
|-------|-----|
| QR doesn't scan | Ensure WhatsApp on phone is connected to internet. Try restarting the bot. |
| Stuck on "Loading..." | Delete `.wwebjs_auth/` folder and restart to get a fresh QR. |
| PDF has weird characters | The bot uses Helvetica (built-in). For Arabic/Jawi, add a custom font to jsPDF. |
| Puppeteer errors | Install Chromium: `npx puppeteer browsers install chromium` |

## License

MIT