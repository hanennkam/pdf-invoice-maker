// Conversation state machine for WhatsApp invoice bot
// Each user chat has a session that tracks what step they're on

const { NICHES, NICHE_IDS, getAllServices, getBusiness } = require("./data");
const { generatePDFBuffer, formatMoney } = require("./pdf-generator");

// Session store: phoneNumber -> session
const sessions = new Map();

const STEPS = {
  IDLE: "IDLE",
  MAIN_MENU: "MAIN_MENU",
  SELECT_NICHE: "SELECT_NICHE",
  INVOICE_NUMBER: "INVOICE_NUMBER",
  ISSUE_DATE: "ISSUE_DATE",
  DUE_DATE: "DUE_DATE",
  CLIENT_NAME: "CLIENT_NAME",
  CLIENT_EMAIL: "CLIENT_EMAIL",
  CLIENT_PHONE: "CLIENT_PHONE",
  CLIENT_ADDRESS: "CLIENT_ADDRESS",
  ADD_ITEMS_MENU: "ADD_ITEMS_MENU",
  SELECT_SERVICE: "SELECT_SERVICE",
  SELECT_SERVICE_CATALOG: "SELECT_SERVICE_CATALOG",
  ENTER_QTY: "ENTER_QTY",
  ENTER_RATE: "ENTER_RATE",
  TAX_RATE: "TAX_RATE",
  NOTES: "NOTES",
  CONFIRM: "CONFIRM",
};

function createSession() {
  return {
    step: STEPS.IDLE,
    niche: "jersey",
    invoiceNumber: "",
    issueDate: todayISO(),
    dueDate: "",
    clientName: "",
    clientEmail: "",
    clientPhone: "",
    clientAddress: "",
    lineItems: [],
    taxRate: 0,
    notes: "",
    // temp state for add-item flow
    addingItem: false,
    tempService: "",
    tempQty: 1,
    tempRate: 0,
    serviceCatalogPos: 0, // pagination for catalog
    serviceCatalogItems: [],
    // cached messages sent by bot (for editing)
    sentMsgIds: [],
  };
}

function getSession(phone) {
  if (!sessions.has(phone)) {
    sessions.set(phone, createSession());
  }
  return sessions.get(phone);
}

function resetSession(phone) {
  sessions.set(phone, createSession());
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function formatDateDisplay(iso) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

// ----- Main router -----
function handleMessage(phone, text) {
  const session = getSession(phone);
  const t = text.trim();

  // Global commands
  const lower = t.toLowerCase();
  if (lower === "menu" || lower === "/menu") {
    return showMainMenu(session, phone);
  }
  if (lower === "batal" || lower === "/batal" || lower === "cancel") {
    resetSession(phone);
    return {
      reply: "❌ Sesi dibatalkan.\n\nTaip *menu* untuk mula semula.",
      pdf: null,
      filename: null,
    };
  }

  // Route based on current step
  switch (session.step) {
    case STEPS.IDLE:
    case STEPS.MAIN_MENU:
      return handleMainMenuChoice(session, phone, t);

    case STEPS.SELECT_NICHE:
      return handleNicheSelection(session, t);

    case STEPS.INVOICE_NUMBER:
      return handleInvoiceNumber(session, t);

    case STEPS.ISSUE_DATE:
      return handleIssueDate(session, t);

    case STEPS.DUE_DATE:
      return handleDueDate(session, t);

    case STEPS.CLIENT_NAME:
      return handleClientName(session, t);

    case STEPS.CLIENT_EMAIL:
      return handleClientEmail(session, t);

    case STEPS.CLIENT_PHONE:
      return handleClientPhone(session, t);

    case STEPS.CLIENT_ADDRESS:
      return handleClientAddress(session, t);

    case STEPS.ADD_ITEMS_MENU:
      return handleAddItemsMenu(session, t);

    case STEPS.SELECT_SERVICE_CATALOG:
      return handleServiceCatalogChoice(session, t);

    case STEPS.SELECT_SERVICE:
      return handleServiceSelection(session, t);

    case STEPS.ENTER_QTY:
      return handleQty(session, t);

    case STEPS.ENTER_RATE:
      return handleRate(session, t);

    case STEPS.TAX_RATE:
      return handleTaxRate(session, t);

    case STEPS.NOTES:
      return handleNotes(session, t);

    case STEPS.CONFIRM:
      return handleConfirm(session, phone, t);

    default:
      return showMainMenu(session, phone);
  }
}

// ----- Step Handlers -----

function showMainMenu(session, phone) {
  resetSession(phone);
  const s = getSession(phone);
  s.step = STEPS.MAIN_MENU;

  const nicheList = NICHE_IDS.map(
    (id, i) => `${i + 1}. ${NICHES[id].label}`
  ).join("\n");

  return {
    reply:
      `📄 *Invoice Maker Bot*\n\n` +
      `Selamat datang! Saya akan bantu anda buat invois melalui WhatsApp.\n\n` +
      `Taip nombor untuk pilih langkah:\n\n` +
      `1. 🏷️ *Buat Invois Baru*\n` +
      `\n*Jenis Perniagaan:*\n${nicheList}\n\n` +
      `— Taip *batal* bila-bila untuk batalkan.`,
    pdf: null,
    filename: null,
  };
}

function handleMainMenuChoice(session, phone, text) {
  const t = text.trim();

  // Quick niche selection
  const nicheIdx = parseInt(t, 10);
  if (nicheIdx >= 1 && nicheIdx <= NICHE_IDS.length) {
    session.niche = NICHE_IDS[nicheIdx - 1];
    session.step = STEPS.INVOICE_NUMBER;
    session.invoiceNumber = suggestInvoiceNumber();
    const nicheLabel = NICHES[session.niche].label;
    return {
      reply:
        `✅ *Niche:* ${nicheLabel}\n\n` +
        `*No. Invois*\n` +
        `Saya cadangkan: *${session.invoiceNumber}*\n\n` +
        `Balas dengan nombor invois (atau taip *ok* untuk guna cadangan ini).`,
      pdf: null,
      filename: null,
    };
  }

  if (t === "1") {
    session.step = STEPS.SELECT_NICHE;
    const nicheList = NICHE_IDS.map(
      (id, i) => `${i + 1}. ${NICHES[id].label}`
    ).join("\n");
    return {
      reply: `Pilih *Jenis Perniagaan*:\n\n${nicheList}\n\nBalas dengan nombor (1-${NICHE_IDS.length}).`,
      pdf: null,
      filename: null,
    };
  }

  return {
    reply: "Sila pilih *1* untuk buat invois baru, atau taip nombor niche terus.",
    pdf: null,
    filename: null,
  };
}

function handleNicheSelection(session, text) {
  const idx = parseInt(text.trim(), 10);
  if (idx >= 1 && idx <= NICHE_IDS.length) {
    session.niche = NICHE_IDS[idx - 1];
    session.step = STEPS.INVOICE_NUMBER;
    session.invoiceNumber = suggestInvoiceNumber();
    return {
      reply:
        `✅ *Niche:* ${NICHES[session.niche].label}\n\n` +
        `*No. Invois*\nSaya cadangkan: *${session.invoiceNumber}*\n\n` +
        `Balas dengan nombor invois (atau *ok* untuk guna cadangan).`,
      pdf: null,
      filename: null,
    };
  }
  return {
    reply: `Sila pilih nombor 1-${NICHE_IDS.length}.`,
    pdf: null,
    filename: null,
  };
}

function handleInvoiceNumber(session, text) {
  const t = text.trim();
  if (t.toLowerCase() === "ok" || t.toLowerCase() === "yes" || t === "") {
    // Use suggested
  } else {
    session.invoiceNumber = t.toUpperCase();
  }
  session.step = STEPS.ISSUE_DATE;
  return {
    reply:
      `✅ No. Invois: *${session.invoiceNumber}*\n\n` +
      `*Tarikh Dikeluarkan*\nTaip tarikh dalam format *DD/MM/YYYY* (contoh: 14/06/2025)\n` +
      `atau taip *ok* untuk guna hari ini (${formatDateDisplay(todayISO())}).`,
    pdf: null,
    filename: null,
  };
}

function handleIssueDate(session, text) {
  const t = text.trim();
  if (t.toLowerCase() === "ok" || t === "") {
    session.issueDate = todayISO();
  } else {
    const parsed = parseDateDMY(t);
    if (parsed) {
      session.issueDate = parsed;
    } else {
      return {
        reply: "❌ Format tarikh tidak sah. Guna *DD/MM/YYYY* (contoh: 14/06/2025).",
        pdf: null,
        filename: null,
      };
    }
  }
  session.step = STEPS.DUE_DATE;
  return {
    reply:
      `✅ Tarikh dikeluarkan: *${formatDateDisplay(session.issueDate)}*\n\n` +
      `*Tarikh Akhir Bayar*\nTaip tarikh dalam format *DD/MM/YYYY*\n` +
      `atau taip *skip* untuk kosongkan.`,
    pdf: null,
    filename: null,
  };
}

function handleDueDate(session, text) {
  const t = text.trim();
  if (t.toLowerCase() === "skip" || t === "") {
    session.dueDate = "";
  } else {
    const parsed = parseDateDMY(t);
    if (parsed) {
      session.dueDate = parsed;
    } else {
      return {
        reply: "❌ Format tarikh tidak sah. Guna *DD/MM/YYYY* atau taip *skip*.",
        pdf: null,
        filename: null,
      };
    }
  }
  session.step = STEPS.CLIENT_NAME;
  return {
    reply:
      `✅ Tarikh akhir: *${formatDateDisplay(session.dueDate) || "—"}*\n\n` +
      `*Nama Pelanggan / Organisasi*\nTaip nama pelanggan.`,
    pdf: null,
    filename: null,
  };
}

function handleClientName(session, text) {
  const t = text.trim();
  if (!t) {
    return { reply: "❌ Nama pelanggan diperlukan.", pdf: null, filename: null };
  }
  session.clientName = t;
  session.step = STEPS.CLIENT_EMAIL;
  return {
    reply:
      `✅ Nama: *${session.clientName}*\n\n` +
      `*Emel Pelanggan*\nTaip emel (atau *skip*).`,
    pdf: null,
    filename: null,
  };
}

function handleClientEmail(session, text) {
  const t = text.trim();
  if (t.toLowerCase() === "skip") {
    session.clientEmail = "";
  } else {
    session.clientEmail = t;
  }
  session.step = STEPS.CLIENT_PHONE;
  return {
    reply:
      `✅ Emel: *${session.clientEmail || "—"}*\n\n` +
      `*Telefon Pelanggan*\nTaip nombor telefon (atau *skip*).`,
    pdf: null,
    filename: null,
  };
}

function handleClientPhone(session, text) {
  const t = text.trim();
  if (t.toLowerCase() === "skip") {
    session.clientPhone = "";
  } else {
    session.clientPhone = t;
  }
  session.step = STEPS.CLIENT_ADDRESS;
  return {
    reply:
      `✅ Telefon: *${session.clientPhone || "—"}*\n\n` +
      `*Alamat Pelanggan*\nTaip alamat (gunakan / untuk line baru, atau *skip*).\n` +
      `Contoh: AL-SULTAN ABDULLAH, 26600 / PEKAN, PAHANG`,
    pdf: null,
    filename: null,
  };
}

function handleClientAddress(session, text) {
  const t = text.trim();
  if (t.toLowerCase() === "skip") {
    session.clientAddress = "";
  } else {
    session.clientAddress = t.replace(/\s*\/\s*/g, "\n");
  }
  session.step = STEPS.ADD_ITEMS_MENU;
  return showAddItemsMenu(session);
}

function showAddItemsMenu(session) {
  const itemsSummary = session.lineItems.length > 0
    ? session.lineItems
        .map(
          (item, i) =>
            `  ${i + 1}. *${item.description}* — ${item.qty} x ${formatMoney(item.rate)} = ${formatMoney(item.qty * item.rate)}`
        )
        .join("\n")
    : "  *(tiada item)*";

  const subtotal = session.lineItems.reduce((sum, i) => sum + i.qty * i.rate, 0);

  return {
    reply:
      `📋 *Item / Perkhidmatan*\n\n` +
      `${itemsSummary}\n` +
      `💰 Jumlah Kecil: *${formatMoney(subtotal)}*\n\n` +
      `Balas:\n` +
      `  *+* — Tambah item baru\n` +
      `  *selesai* — Teruskan ke cukai & nota\n` +
      (session.lineItems.length > 0
        ? `  *padam <no>* — Padam item (contoh: padam 1)\n`
        : ""),
    pdf: null,
    filename: null,
  };
}

function handleAddItemsMenu(session, text) {
  const t = text.trim();
  const lower = t.toLowerCase();

  if (lower === "+" || lower === "tambah" || lower === "add") {
    session.addingItem = true;
    session.step = STEPS.SELECT_SERVICE_CATALOG;
    return showServiceCatalogPage(session, 0);
  }

  if (lower === "selesai" || lower === "done" || lower === "next") {
    if (session.lineItems.length === 0) {
      return {
        reply: "❌ Tambah sekurang-kurangnya satu item. Taip *+* untuk tambah.",
        pdf: null,
        filename: null,
      };
    }
    session.step = STEPS.TAX_RATE;
    return {
      reply:
        `*Kadar Cukai / SST (%)\n*Taip peratus (contoh: 6), atau *0* untuk tiada.`,
      pdf: null,
      filename: null,
    };
  }

  // Delete item: padam X
  if (lower.startsWith("padam ") || lower.startsWith("delete ")) {
    const num = parseInt(t.split(/\s+/)[1], 10);
    if (num >= 1 && num <= session.lineItems.length) {
      const removed = session.lineItems.splice(num - 1, 1)[0];
      return {
        reply: `✅ Dipadam: *${removed.description}*\n\n` + showAddItemsMenu(session).reply,
        pdf: null,
        filename: null,
      };
    }
    return {
      reply: `❌ Item #${num} tidak wujud.`,
      pdf: null,
      filename: null,
    };
  }

  return {
    reply: "Balas *+* untuk tambah item, *selesai* untuk teruskan, atau *padam <no>*.",
    pdf: null,
    filename: null,
  };
}

// ----- Service Catalog (paginated, grouped) -----

function showServiceCatalogPage(session, page) {
  const services = getAllServices(session.niche);
  // For grouped display, show 8 items per page
  const perPage = 8;
  const totalPages = Math.ceil(services.length / perPage);
  const p = Math.max(0, Math.min(page, totalPages - 1));
  const start = p * perPage;
  const pageItems = services.slice(start, start + perPage);
  session.serviceCatalogPos = p;
  session.serviceCatalogItems = services;

  const list = pageItems
    .map((svc, i) => `${start + i + 1}. ${svc}`)
    .join("\n");

  const nav =
    totalPages > 1
      ? `\n\n📄 Muka ${p + 1} / ${totalPages}` +
        (p > 0 ? `\nTaip *prev* untuk muka sebelum` : "") +
        (p < totalPages - 1 ? `\nTaip *next* untuk muka seterusnya` : "") +
        `\nTaip *custom* untuk perkhidmatan tersuai`
      : `\n\nTaip *custom* untuk perkhidmatan tersuai`;

  return {
    reply:
      `📋 *Pilih Perkhidmatan* — ${NICHES[session.niche].label}\n\n` +
      `${list}${nav}\n\nBalas dengan nombor.`,
    pdf: null,
    filename: null,
  };
}

function handleServiceCatalogChoice(session, text) {
  const t = text.trim();
  const lower = t.toLowerCase();
  const services = session.serviceCatalogItems;

  if (lower === "next" && session.serviceCatalogPos < Math.ceil(services.length / 8) - 1) {
    return showServiceCatalogPage(session, session.serviceCatalogPos + 1);
  }
  if (lower === "prev" && session.serviceCatalogPos > 0) {
    return showServiceCatalogPage(session, session.serviceCatalogPos - 1);
  }

  if (lower === "custom") {
    session.tempService = "";
    session.step = STEPS.SELECT_SERVICE;
    return {
      reply: "Taip nama perkhidmatan tersuai:",
      pdf: null,
      filename: null,
    };
  }

  const idx = parseInt(t, 10);
  if (idx >= 1 && idx <= services.length) {
    // Convert to 1-based display number
    session.tempService = services[idx - 1];
    session.step = STEPS.ENTER_QTY;
    return {
      reply:
        `✅ Perkhidmatan: *${session.tempService}*\n\n` +
        `Masukkan *Kuantiti* (contoh: 1):`,
      pdf: null,
      filename: null,
    };
  }

  return {
    reply: "Sila pilih nombor dari senarai, *next*, *prev*, atau *custom*.",
    pdf: null,
    filename: null,
  };
}

function handleServiceSelection(session, text) {
  session.tempService = text.trim();
  if (!session.tempService) {
    return { reply: "Sila taip nama perkhidmatan.", pdf: null, filename: null };
  }
  session.step = STEPS.ENTER_QTY;
  return {
    reply:
      `✅ Perkhidmatan: *${session.tempService}*\n\n` +
      `Masukkan *Kuantiti* (contoh: 1):`,
    pdf: null,
    filename: null,
  };
}

function handleQty(session, text) {
  const qty = parseFloat(text.trim().replace(/[^0-9.]/g, ""));
  if (isNaN(qty) || qty <= 0) {
    return {
      reply: "❌ Sila masukkan nombor kuantiti yang sah (contoh: 1, 2, 3).",
      pdf: null,
      filename: null,
    };
  }
  session.tempQty = qty;
  session.step = STEPS.ENTER_RATE;
  return {
    reply:
      `✅ Kuantiti: *${session.tempQty}*\n\n` +
      `Masukkan *Kadar / Harga Seunit* (RM) — contoh: 150.00 atau 150:`,
    pdf: null,
    filename: null,
  };
}

function handleRate(session, text) {
  const rate = parseFloat(text.trim().replace(/[^0-9.]/g, ""));
  if (isNaN(rate) || rate < 0) {
    return {
      reply: "❌ Sila masukkan kadar yang sah (contoh: 150).",
      pdf: null,
      filename: null,
    };
  }
  const qty = session.tempQty;
  const itemRate = rate;

  // Add item
  session.lineItems.push({
    description: session.tempService,
    qty: qty,
    rate: itemRate,
    notes: "",
  });

  const amount = qty * itemRate;
  const subtotal = session.lineItems.reduce((sum, i) => sum + i.qty * i.rate, 0);

  session.addingItem = false;
  session.tempService = "";
  session.tempQty = 1;
  session.tempRate = 0;
  session.step = STEPS.ADD_ITEMS_MENU;

  const newItem = session.lineItems[session.lineItems.length - 1];

  return {
    reply:
      `✅ Item ditambah: *${newItem.description}*\n` +
      `   ${newItem.qty} × ${formatMoney(newItem.rate)} = *${formatMoney(newItem.qty * newItem.rate)}*\n` +
      `   💰 Jumlah kecil: *${formatMoney(subtotal)}*\n\n` +
      showAddItemsMenu(session).reply,
    pdf: null,
    filename: null,
  };
}

function handleTaxRate(session, text) {
  const rate = parseFloat(text.trim().replace(/[^0-9.]/g, ""));
  if (isNaN(rate) || rate < 0 || rate > 100) {
    return {
      reply: "❌ Sila masukkan peratus cukai 0-100 (contoh: 6).",
      pdf: null,
      filename: null,
    };
  }
  session.taxRate = rate;
  session.step = STEPS.NOTES;

  const business = getBusiness(session.niche);
  const defaultNotes = business.defaultNotes;
  return {
    reply:
      `✅ Cukai: *${rate}%*\n\n` +
      `*Nota & Terma Bayaran*\nTaip nota (atau *default* untuk guna nota lalai, atau *skip*).\n\n` +
      `Nota lalai:\n${defaultNotes || "(tiada)"}`,
    pdf: null,
    filename: null,
  };
}

function handleNotes(session, text) {
  const t = text.trim();
  const lower = t.toLowerCase();

  if (lower === "skip") {
    session.notes = "";
  } else if (lower === "default") {
    const business = getBusiness(session.niche);
    session.notes = business.defaultNotes || "";
  } else {
    session.notes = t;
  }

  session.step = STEPS.CONFIRM;
  return showConfirmation(session);
}

function showConfirmation(session) {
  const business = getBusiness(session.niche);
  const subtotal = session.lineItems.reduce((sum, i) => sum + i.qty * i.rate, 0);
  const tax = subtotal * (session.taxRate / 100);
  const total = subtotal + tax;

  const itemsText = session.lineItems
    .map(
      (item, i) =>
        `  ${i + 1}. ${item.description} — ${item.qty} × ${formatMoney(item.rate)} = ${formatMoney(item.qty * item.rate)}`
    )
    .join("\n");

  return {
    reply:
      `📄 *Pengesahan Invois*\n\n` +
      `🏷️ *${NICHES[session.niche].label}*\n` +
      `📋 No. Invois: *${session.invoiceNumber}*\n` +
      `📅 Dikeluarkan: ${formatDateDisplay(session.issueDate)}\n` +
      `📅 Akhir Bayar: ${formatDateDisplay(session.dueDate) || "—"}\n\n` +
      `👤 *Pelanggan:*\n` +
      `  ${session.clientName}\n` +
      `${session.clientEmail ? `  ${session.clientEmail}\n` : ""}` +
      `${session.clientPhone ? `  ${session.clientPhone}\n` : ""}` +
      `${session.clientAddress ? `  ${session.clientAddress.replace(/\n/g, ", ")}\n` : ""}` +
      `\n📋 *Item:*\n${itemsText}\n\n` +
      `💰 Jumlah Kecil: ${formatMoney(subtotal)}\n` +
      `🧾 Cukai (${session.taxRate}%): ${formatMoney(tax)}\n` +
      `💵 *JUMLAH: ${formatMoney(total)}*\n\n` +
      `Balas:\n` +
      `  *ya* / *confirm* — Jana PDF\n` +
      `  *edit* — Ubah mana-mana bahagian\n` +
      `  *batal* — Batalkan`,
    pdf: null,
    filename: null,
  };
}

function handleConfirm(session, phone, text) {
  const t = text.trim();
  const lower = t.toLowerCase();

  if (lower === "ya" || lower === "yes" || lower === "confirm" || lower === "ok") {
    try {
      const data = {
        niche: session.niche,
        invoiceNumber: session.invoiceNumber,
        issueDate: session.issueDate,
        dueDate: session.dueDate,
        clientName: session.clientName,
        clientEmail: session.clientEmail,
        clientPhone: session.clientPhone,
        clientAddress: session.clientAddress,
        lineItems: session.lineItems,
        taxRate: session.taxRate,
        notes: session.notes,
      };

      const pdfBuffer = generatePDFBuffer(data);
      const filename = `${data.invoiceNumber.replace(/[^a-zA-Z0-9-_]/g, "_")}.pdf`;

      resetSession(phone);

      return {
        reply:
          `✅ *PDF berjaya dijana!*\n\n` +
          `📄 Fail: *${filename}*\n` +
          `📤 Saya hantar PDF sekarang.\n\n` +
          `Taip *menu* untuk buat invois baru.`,
        pdf: pdfBuffer,
        filename: filename,
      };
    } catch (err) {
      console.error("[pdf-error]", err);
      return {
        reply: `❌ Ralat menjana PDF: ${err.message}\n\nSila cuba lagi. Taip *menu* untuk mula semula.`,
        pdf: null,
        filename: null,
      };
    }
  }

  if (lower === "edit") {
    return showEditMenu(session);
  }

  return {
    reply: "Balas *ya* untuk jana PDF, *edit* untuk ubah, atau *batal* untuk batalkan.",
    pdf: null,
    filename: null,
  };
}

function showEditMenu(session) {
  session.step = STEPS.MAIN_MENU; // reset but keep data
  return {
    reply:
      `✏️ *Edit Invois*\n\n` +
      `Pilih apa nak ubah:\n` +
      `  1. Jenis Perniagaan\n` +
      `  2. No. Invois\n` +
      `  3. Tarikh\n` +
      `  4. Pelanggan\n` +
      `  5. Item\n` +
      `  6. Cukai\n` +
      `  7. Nota\n\n` +
      `Balas nombor (1-7).`,
    pdf: null,
    filename: null,
  };
}

// ----- Helpers -----

function parseDateDMY(str) {
  const parts = str.trim().split(/[/\-.\s]/);
  if (parts.length !== 3) return null;
  const d = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const y = parseInt(parts[2], 10);
  if (isNaN(d) || isNaN(m) || isNaN(y)) return null;
  if (d < 1 || d > 31 || m < 1 || m > 12) return null;
  const year = y < 100 ? 2000 + y : y;
  return `${String(year).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

let invoiceCounter = 1;
function suggestInvoiceNumber() {
  return `I-${String(invoiceCounter).padStart(4, "0")}`;
}

module.exports = { handleMessage, getSession, resetSession };