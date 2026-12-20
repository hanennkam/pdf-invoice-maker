# PDF Invoice Maker

A small business back-office for invoices, quotations, payments and clients:
a **Cloudflare Workers web app** (D1 database, no build step) plus a **WhatsApp bot**
that generates A4 PDF invoices from chat.

## Web App (Cloudflare Workers + D1)

### Features

- **Dashboard** — outstanding, overdue, collected this month, open quotations, 12-month billed vs collected chart, top clients, sales by category.
- **Invoices & quotations** — search, filter by status / category / period, CSV export, duplicate, quotation → invoice conversion.
- **Payments & receipts** — record deposits / partial / full payments; invoice status updates automatically (Belum Bayar → Separa → Dibayar); official receipt PDF with amount in words; bulk "mark as paid".
- **Clients** — built automatically from documents; autocomplete in the editor; per-client history and balance.
- **PDFs** — invoice, quotation and receipt; long addresses and item lists wrap and page-break correctly; logo, signature, discount, SST, balance due.
- **Sharing** — WhatsApp message with amount and bank details; on iPhone, share the PDF file directly.
- **Settings** — main business profile with per-category overrides, numbering prefixes, default terms, JSON backup.
- **Optional login** — set `APP_PASSWORD` as a Worker secret.

### Structure

```
├── src/index.js          # Worker: JSON API, auto schema migration, optional login
├── schema.sql            # Reference copy of the data model (applied automatically)
├── public/
│   ├── index.html        # SPA shell
│   ├── css/app.css
│   └── js/
│       ├── main.js       # boot, login, hash router
│       ├── api.js        # API client + cached settings/clients
│       ├── pdf.js        # jsPDF invoice / quotation / receipt
│       ├── catalog.js    # categories and suggested services
│       ├── status.js     # status labels, overdue/expired logic
│       ├── util.js       # formatting, dialogs, toasts
│       └── views/        # dashboard, documents, editor, payments, clients, settings
└── wrangler.jsonc
```

### Deploy

```bash
wrangler deploy
```

The database schema is created/upgraded on the first request after a deploy — no manual
migration. Recommended once: `wrangler secret put APP_PASSWORD` to require a login.

### Local development

```bash
wrangler dev
```

See [TUTORIAL.md](TUTORIAL.md) for the day-to-day guide (Bahasa Melayu).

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