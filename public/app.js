// public/app.js — Invoice Maker frontend
// Invoice data now syncs via Cloudflare D1 (storage.js), business profiles stay in localStorage.

import { getInvoices, getInvoice, saveInvoice, deleteInvoice } from './storage.js';
import { getQuotations, getQuotation, saveQuotation, deleteQuotation, convertQuotation } from './quotations-storage.js';
import { BUSINESS_CONFIG } from './config/business.js?v=20261110';

/* ======== BUSINESS PROFILES (localStorage — unchanged) ======== */
const STORAGE_KEYS = {
  businesses: "invoice-maker-businesses",
};

/* ======== Niche & Service Catalog ======== */
const NICHES = {
  photobooth: {
    label: "Event Photobooth",
    services: {
      "Pakej Rental": [
        "Photobooth Rental (1 Jam)",
        "Photobooth Rental (2 Jam)",
        "Photobooth Rental (3 Jam)",
        "Photobooth Rental (4 Jam)",
        "Photobooth Rental (5 Jam)",
        "Photobooth Rental (6 Jam)",
        "Photobooth Rental (Sehari Penuh)",
        "Photobooth Rental (Overnight)",
      ],
      "Jenis Booth": [
        "Open Air Booth",
        "Enclosed Booth",
        "Mirror Booth",
        "360 Spin Booth",
        "GIF / Boomerang Booth",
        "Green Screen Booth",
        "Roaming / iPad Booth",
      ],
      "Cetakan & Output": [
        "Cetakan Tanpa Had (4x6)",
        "Cetakan Tanpa Had (2x6 Strip)",
        "Softcopy Digital Gallery",
        "Custom Photo Template Design",
        "Branded Photo Frame Overlay",
        "Extra Print Copies (Per 100)",
        "Guest Book / Scrapbook",
      ],
      "Backdrop": [
        "Backdrop Standard",
        "Backdrop Premium",
        "Backdrop Custom Design",
        "Backdrop Double-Sided",
        "Red Carpet Setup",
        "Custom Backdrop Stand",
      ],
      "Props": [
        "Pakej Props Standard",
        "Pakej Props Premium",
        "Props Themed — Wedding",
        "Props Themed — Corporate",
        "Props Themed — Birthday",
        "Custom Props Set",
      ],
      "Crew & Operasi": [
        "Operator",
        "Assistant Operator",
        "On-site Coordinator",
        "MC / Host",
        "Setup & Dismantle",
      ],
      "Logistik & Add-on": [
        "Jam Tambahan",
        "Transport Dalam Bandar",
        "Transport Outstation",
        "Parking / Tol",
        "Outdoor Generator / Power Supply",
        "Lighting Add-on",
        "Tent / Canopy",
        "LED Marquee Sign",
        "Redemption Code / QR System",
      ],
      "Lain-lain": ["Custom"],
    },
  },
  media: {
    label: "Media Production",
    services: {
      "Pakej Video": [
        "Video Promo / Iklan (30 Saat)",
        "Video Promo / Iklan (60 Saat)",
        "Corporate Profile Video",
        "Event Highlight Video",
        "Full Event Documentation",
        "Interview / Testimonial Video",
        "Tutorial / How-to Video",
        "Music Video",
        "Documentary Short",
      ],
      "Photo Shoot": [
        "Photo Shoot — Produk",
        "Photo Shoot — Produk (White Background)",
        "Photo Shoot — Produk (Lifestyle)",
        "Photo Shoot — Food",
        "Photo Shoot — Fashion",
        "Photo Shoot — Portrait",
        "Photo Shoot — Headshot",
        "Photo Shoot — Event",
        "Photo Shoot — Architectural",
        "Photo Shoot — Group / Team",
      ],
      "Pra-Produksi": [
        "Scriptwriting",
        "Storyboard",
        "Location Recce",
        "Casting / Talent Coordination",
        "Wardrobe / Styling",
        "Production Planning",
      ],
      "Rakaman": [
        "Single Camera Shoot",
        "Multi Camera (2-Cam)",
        "Multi Camera (3-Cam+)",
        "Drone / Aerial Footage",
        "Gimbal / Steadicam Shoot",
        "Timelapse",
        "Slow Motion",
        "B-roll Coverage",
      ],
      "Post-Produksi": [
        "Video Editing (Basic)",
        "Video Editing (Premium)",
        "Color Grading",
        "Sound Design / Audio Mixing",
        "Voice Over / Narration",
        "Subtitle / Caption",
        "Motion Graphics",
        "Logo Animation",
        "Photo Retouching",
        "Batch Photo Editing",
      ],
      "Social Media": [
        "Reels / TikTok (1 Video)",
        "Reels Package (5 Video)",
        "Content Package Bulanan",
        "Thumbnail Design",
        "Social Media Management",
      ],
      "Live & Streaming": [
        "Live Streaming (Single Cam)",
        "Live Streaming (Multi Cam)",
        "IMAG / Projector Feed",
      ],
      Deliverables: [
        "Raw Footage Handover",
        "Project File Handover",
        "4K Master Export",
        "Format Vertical (9:16)",
        "Format Horizontal (16:9)",
      ],
      "Logistik & Caj": [
        "Equipment Rental",
        "Studio Rental",
        "Transport",
        "Overtime (Per Jam)",
        "Rush Delivery (24–48 Jam)",
      ],
      "Lain-lain": ["Custom"],
    },
  },
  jersey: {
    label: "Sublimation Jersey",
    services: {
      "Jenis Jersey": [
        "Jersey Sublimation Short Sleeve",
        "Jersey Sublimation Long Sleeve",
        "Jersey Sublimation Retro Long Sleeve",
        "Jersey Sublimation Polo Collar",
        "Jersey Sublimation V-Neck",
        "Jersey Sublimation Sleeveless / Singlet",
        "Jersey Sublimation Goalkeeper",
        "Jersey Sublimation Training",
        "Hoodie / Jacket Sublimation",
        "Windbreaker Sublimation",
      ],
      "Set Pakaian": [
        "Set Jersey + Short",
        "Set Jersey + Long Pants",
        "Full Set — Jersey + Short + Socks",
        "Full Set — Jersey + Track Pants",
      ],
      "Design & Printing": [
        "Custom Jersey Design",
        "Logo / Crest Printing",
        "Nama Printing",
        "Nombor Printing",
        "Set Nama + Nombor",
        "Patch / Badge",
        "Sponsor Logo Printing",
        "Typography / Font Custom",
        "Collar / Cuff Rib Custom",
        "Pattern / Gradient Custom",
      ],
      "Sample & Proses": [
        "Sample Jersey (Mock-up)",
        "Size Chart Preparation",
        "Colour Proof",
        "Design Revision (Per Pusingan)",
      ],
      "Pesanan & Tempoh": [
        "Penalti Pesanan Minimum",
        "Bulk Order Offset",
        "Rush Express (3 Hari)",
        "Rush Express (5 Hari)",
        "Rush Super Express (24–48 Jam)",
      ],
      "Saiz & Kualiti": [
        "Saiz Surcharge — 2XL",
        "Saiz Surcharge — 3XL",
        "Saiz Surcharge — 4XL",
        "Saiz Surcharge — 5XL",
        "Kids Size",
        "Fabric Upgrade Premium",
        "Fabric Moisture-Wicking",
      ],
      Aksesori: [
        "Socks Sublimation",
        "Cap Sublimation",
        "Arm Sleeve",
        "Bag Drawstring",
        "Towel Sublimation",
        "Bib Larian",
      ],
      "Penghantaran & Lain": [
        "Delivery / Courier",
        "Pos Laju",
        "Lalamove / Grab Delivery",
        "Pick-up Sendiri",
        "Re-print / Replacement",
        "Wrong Size Exchange Fee",
      ],
      "Lain-lain": ["Custom"],
    },
  },
  wedding: {
    label: "Wedding / Convocation Photography",
    services: {
      "Fotografi — Majlis": [
        "Fotografi Majlis Akad / Nikah",
        "Fotografi Majlis Sanding / Resepsi",
        "Fotografi Majlis Bertandang",
        "Fotografi Tasting / Dry Run",
        "Fotografi Sesi Henna / Makeup",
      ],
      "Fotografi — Konvokesyen": [
        "Fotografi Konvokesyen — VIP / Keluarga",
        "Fotografi Konvokesyen — Group Fakulti",
        "Fotografi Konvokesyen — Graduan Individu",
        "Fotografi Konvokesyen — Outdoor Portrait",
        "Fotografi Konvokesyen — Studio On-site",
      ],
      "Pakej Fotografi": [
        "Pakej Fotografi (2 Jam)",
        "Pakej Fotografi Separuh Hari (4 Jam)",
        "Pakej Fotografi (6 Jam)",
        "Pakej Fotografi Sehari Penuh (8 Jam)",
        "Pakej Full Wedding (2 Hari)",
        "Pakej Konvokesyen Separuh Hari",
        "Pakej Konvokesyen Sehari Penuh",
      ],
      "Pre-Wedding / Engagement": [
        "Pre-Wedding — Outdoor Session",
        "Pre-Wedding — Studio Session",
        "Pre-Wedding — Travel / Destination",
        "Engagement Session",
        "Same Day Edit Teaser",
      ],
      Videografi: [
        "Videografi Highlight Akad",
        "Videografi Highlight Sanding",
        "Videografi Full Wedding Film",
        "Videografi Cinematic Highlight",
        "Videografi Same Day Edit",
        "Videografi Teaser (1 Min)",
        "Videografi Instagram Reels",
        "Videografi Konvokesyen Highlight",
        "Videografi Konvokesyen Full Coverage",
      ],
      "Album & Cetakan": [
        "Album Cetakan (10 Muka Surat)",
        "Album Cetakan (20 Muka Surat)",
        "Album Cetakan (30 Muka Surat)",
        "Album Cetakan (40 Muka Surat)",
        "Album Cetakan (50 Muka Surat)",
        "Parent Album",
        "Canvas Print",
        "Framed Print",
        "Thank You Card",
        "Photo Book Digital",
      ],
      "Digital & Softcopy": [
        "Softcopy Edited (USB)",
        "Softcopy Edited (Google Drive)",
        "Online Gallery",
        "Unedited Raw Files",
        "Extra Selected Photos (Per 10)",
      ],
      "Add-on & Logistik": [
        "Second Shooter / Jurugambar Tambahan",
        "Videographer Tambahan",
        "Drone Coverage",
        "Photo Booth Mini (On-site)",
        "Live Screen Slideshow",
        "Instant Print On-site",
        "Jam Tambahan Fotografi",
        "Jam Tambahan Videografi",
        "Touch-up / Retouching (Per Foto)",
        "Makeup Artist Coordination",
        "Transport Outstation",
        "Penginapan Outstation",
      ],
      "Lain-lain": ["Custom"],
    },
  },
};

const DEFAULT_BUSINESSES = {
  jersey: {
    defaultNotes:
      "1. Semua cek hendaklah dicross dan dibayar kepada akaun di atas atau direct bank-in.\n" +
      "2. Barangan yang dijual tidak boleh dipulangkan atau dibayar balik.\n" +
      "3. Bayaran deposit 50% diperlukan untuk semua pesanan sebelum pemprosesan.",
  },
};

/* ======== State ======== */
let currentTab = 'invoices';       // 'invoices' | 'quotations'
let currentInvoiceId = null;
let currentQuoteId = null;
let settingsNiche = "jersey";

/* ======== Helpers ======== */
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);

function formatMoney(amount) {
  const value = amount || 0;
  return (
    "RM" +
    value.toLocaleString("en-MY", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function formatMoneyPlain(amount) {
  return (amount || 0).toFixed(2);
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

function formatDatePDF(iso) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

/* ======== Business Profile Storage (localStorage — not synced to D1) ======== */
function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJSON(key, data) {
  localStorage.setItem(key, JSON.stringify(data));
}

function emptyBusiness() {
  return {
    name: "",
    email: "",
    phone: "",
    address: "",
    ssmNo: "",
    bankAccountName: "",
    bankName: "",
    bankAccountNo: "",
    defaultNotes: "",
    signerName: "",
    signatureData: "",
  };
}

function getBusinesses() {
  const stored = loadJSON(STORAGE_KEYS.businesses, {});
  const merged = {};
  Object.keys(NICHES).forEach((id) => {
    const saved = stored[id];
    const overrides = saved && typeof saved === "object" ? { ...saved } : {};
    Object.keys(overrides).forEach((key) => {
      if (typeof overrides[key] === "string" && !overrides[key].trim()) {
        delete overrides[key];
      }
    });
    merged[id] = {
      ...emptyBusiness(),
      ...BUSINESS_CONFIG,
      ...DEFAULT_BUSINESSES[id],
      ...overrides,
    };
  });
  return merged;
}

function saveBusinessForNiche(niche, profile) {
  const all = loadJSON(STORAGE_KEYS.businesses, {});
  all[niche] = profile;
  saveJSON(STORAGE_KEYS.businesses, all);
}

function getBusiness(niche) {
  return getBusinesses()[niche] || emptyBusiness();
}

/* ======== Invoice Number (based on D1 count) ======== */
async function suggestInvoiceNumber() {
  try {
    const invoices = await getInvoices();
    const num = invoices.length + 1;
    return `I-${String(num).padStart(4, "0")}`;
  } catch {
    return `I-${String(Date.now() % 10000).padStart(4, "0")}`;
  }
}

async function suggestQuoteNumber() {
  try {
    const quotes = await getQuotations();
    const num = quotes.length + 1;
    return `Q-${String(num).padStart(4, "0")}`;
  } catch {
    return `Q-${String(Date.now() % 10000).padStart(4, "0")}`;
  }
}

/* ======== Niche / Service Helpers ======== */
function getCurrentNiche() {
  return $("#business-niche").value;
}

function getServiceCatalog(niche) {
  return NICHES[niche]?.services || {};
}

function getServicesForNiche(niche) {
  const catalog = getServiceCatalog(niche);
  if (Array.isArray(catalog)) return catalog;
  return Object.values(catalog).flat();
}

function buildServiceOptionsHTML(niche, selected) {
  const catalog = getServiceCatalog(niche);
  const renderOption = (service) => {
    const sel = service === selected ? " selected" : "";
    return `<option value="${escapeAttr(service)}"${sel}>${escapeHTML(service)}</option>`;
  };

  if (Array.isArray(catalog)) {
    return catalog.map(renderOption).join("");
  }

  return Object.entries(catalog)
    .map(([group, items]) => {
      const opts = items.map(renderOption).join("");
      return `<optgroup label="${escapeAttr(group)}">${opts}</optgroup>`;
    })
    .join("");
}

function escapeAttr(str) {
  return String(str)
    .replace(/&/g, "\x26amp;")
    .replace(/"/g, "\x26quot;")
    .replace(/</g, "\x26lt;");
}

function escapeHTML(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

/* ======== Status Options ======== */
const STATUS_OPTIONS = {
  invoices: [
    { value: 'draft', label: 'Draf' },
    { value: 'sent', label: 'Dihantar' },
    { value: 'paid', label: 'Dibayar' },
    { value: 'overdue', label: 'Tertunggak' },
  ],
  quotations: [
    { value: 'draft', label: 'Draf' },
    { value: 'sent', label: 'Dihantar' },
    { value: 'accepted', label: 'Diterima' },
    { value: 'rejected', label: 'Ditolak' },
    { value: 'expired', label: 'Luput' },
  ],
};

function setStatusOptions(tab) {
  const select = $("#doc-status");
  if (!select) return;
  select.innerHTML = '';
  const options = STATUS_OPTIONS[tab] || STATUS_OPTIONS.invoices;
  options.forEach(opt => {
    const el = document.createElement('option');
    el.value = opt.value;
    el.textContent = opt.label;
    select.appendChild(el);
  });
}

/* ======== Line Items ======== */
function getLineDescription(row) {
  const select = row.querySelector(".line-service");
  const custom = row.querySelector(".line-custom");
  if (select.value === "Custom") {
    return custom?.value.trim() || "Custom";
  }
  return select.value;
}

function getLineItemsFromDOM() {
  const rows = $$("#line-items-body tr");
  return Array.from(rows).map((row) => ({
    description: getLineDescription(row),
    qty: parseFloat(row.querySelector(".line-qty").value) || 0,
    rate: parseFloat(row.querySelector(".line-rate").value) || 0,
    notes: (row.querySelector(".line-notes")?.value || "").trim(),
  }));
}

function calcTotals(items, taxRate) {
  const subtotal = items.reduce((sum, item) => sum + item.qty * item.rate, 0);
  const tax = subtotal * (taxRate / 100);
  const total = subtotal + tax;
  return { subtotal, tax, total };
}

function updateTotals() {
  const items = getLineItemsFromDOM();
  const taxRate = parseFloat($("#tax-rate").value) || 0;
  const { subtotal, tax, total } = calcTotals(items, taxRate);

  $("#subtotal-display").textContent = formatMoney(subtotal);
  $("#tax-display").textContent = formatMoney(tax);
  $("#total-display").textContent = formatMoney(total);

  $$("#line-items-body tr").forEach((row, i) => {
    const item = items[i];
    const amount = formatMoney(item.qty * item.rate);
    row.querySelector(".line-amount").textContent = amount;
    const mobileCard = $(`#line-items-mobile [data-row-id="${row.dataset.rowId}"]`);
    if (mobileCard) {
      mobileCard.querySelector(".mobile-line-amount").textContent = amount;
    }
  });
}

function toggleCustomInput(row) {
  const select = row.querySelector(".line-service");
  const custom = row.querySelector(".line-custom");
  const show = select.value === "Custom";
  custom.hidden = !show;
  if (!show) custom.value = "";
}

function createLineItemRow(item = { description: "", qty: 1, rate: 0 }, index = 0) {
  const niche = getCurrentNiche();
  const services = getServicesForNiche(niche);
  const selected = item.description
    ? services.includes(item.description)
      ? item.description
      : "Custom"
    : services[0];
  const isKnown = selected !== "Custom";
  const options = buildServiceOptionsHTML(niche, selected);

  const rowId = `row-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`;
  const tr = document.createElement("tr");
  tr.dataset.rowId = rowId;

  tr.innerHTML = `
    <td class="col-no"><span class="line-no">${index + 1}</span></td>
    <td class="line-desc-cell">
      <select class="line-service">${options}</select>
      <input type="text" class="line-custom" placeholder="Nyatakan perkhidmatan..." value="${escapeAttr(
        isKnown ? "" : item.description
      )}" ${selected === "Custom" ? "" : "hidden"}>
      <textarea class="line-notes" rows="2" placeholder="Details apa yang included (optional)">${escapeHTML(item.notes || "")}</textarea>
    </td>
    <td><input type="number" class="line-qty" min="0" step="1" inputmode="numeric" value="${item.qty}"></td>
    <td><input type="number" class="line-rate" min="0" step="0.01" inputmode="decimal" value="${item.rate}"></td>
    <td><span class="line-amount">${formatMoney(item.qty * item.rate)}</span></td>
    <td><button type="button" class="remove-line" title="Buang">&times;</button></td>
  `;

  tr.querySelector(".line-service").addEventListener("change", () => {
    toggleCustomInput(tr);
    updateTotals();
    syncMobileFromDesktop();
  });

  tr.querySelector(".remove-line").addEventListener("click", () => {
    tr.remove();
    if ($$("#line-items-body tr").length === 0) addLineItem();
    renumberRows();
    updateTotals();
    syncMobileFromDesktop();
  });

  tr.querySelectorAll("input").forEach((input) => {
    input.addEventListener("input", updateTotals);
  });

  return tr;
}

function renumberRows() {
  $$("#line-items-body tr").forEach((row, i) => {
    row.querySelector(".line-no").textContent = i + 1;
  });
}

function addLineItem(item) {
  const index = $$("#line-items-body tr").length;
  $("#line-items-body").appendChild(createLineItemRow(item, index));
  renumberRows();
  updateTotals();
  syncMobileFromDesktop();
}

function refreshLineItemServices() {
  const items = getLineItemsFromDOM();
  $("#line-items-body").innerHTML = "";
  (items.length ? items : [{ description: "", qty: 1, rate: 0 }]).forEach(addLineItem);
}

function syncMobileFromDesktop() {
  const container = $("#line-items-mobile");
  container.innerHTML = "";
  const rows = $$("#line-items-body tr");

  rows.forEach((row, i) => {
    const card = document.createElement("div");
    card.className = "line-item-card";
    card.dataset.rowId = row.dataset.rowId;

    const descCell = row.querySelector(".line-desc-cell");
    card.innerHTML = `
      <div class="line-item-card-header">
        <span class="line-item-no">#${i + 1}</span>
        <button type="button" class="remove-line" title="Buang">&times;</button>
      </div>
      <div class="mobile-desc-slot"></div>
      <div class="line-item-card-grid">
        <label>Qty
          <input type="number" class="line-qty-mobile" min="0" step="1" inputmode="numeric" value="${row.querySelector(".line-qty").value}">
        </label>
        <label>Kadar (RM)
          <input type="number" class="line-rate-mobile" min="0" step="0.01" inputmode="decimal" value="${row.querySelector(".line-rate").value}">
        </label>
        <div class="mobile-amount-wrap">
          <span>Jumlah</span>
          <strong class="mobile-line-amount">${row.querySelector(".line-amount").textContent}</strong>
        </div>
      </div>
    `;

    const slot = card.querySelector(".mobile-desc-slot");
    const serviceClone = descCell.querySelector(".line-service").cloneNode(true);
    const customClone = descCell.querySelector(".line-custom").cloneNode(true);
    customClone.hidden = descCell.querySelector(".line-custom").hidden;
    const notesClone = descCell.querySelector(".line-notes").cloneNode(true);
    slot.appendChild(serviceClone);
    slot.appendChild(customClone);
    slot.appendChild(notesClone);

    serviceClone.addEventListener("change", () => {
      descCell.querySelector(".line-service").value = serviceClone.value;
      toggleCustomInput(row);
      descCell.querySelector(".line-custom").hidden = customClone.hidden;
      descCell.querySelector(".line-custom").value = customClone.value;
      updateTotals();
    });

    customClone.addEventListener("input", () => {
      descCell.querySelector(".line-custom").value = customClone.value;
      updateTotals();
    });

    notesClone.addEventListener("input", () => {
      descCell.querySelector(".line-notes").value = notesClone.value;
      updateTotals();
    });

    card.querySelector(".line-qty-mobile").addEventListener("input", (e) => {
      row.querySelector(".line-qty").value = e.target.value;
      updateTotals();
    });

    card.querySelector(".line-rate-mobile").addEventListener("input", (e) => {
      row.querySelector(".line-rate").value = e.target.value;
      updateTotals();
    });

    card.querySelector(".remove-line").addEventListener("click", () => {
      row.querySelector(".remove-line").click();
    });

    container.appendChild(card);
  });
}

function applyDefaultNotes() {
  const niche = getCurrentNiche();
  const business = getBusiness(niche);
  if (business.defaultNotes && !$("#notes").value.trim()) {
    $("#notes").value = business.defaultNotes;
  }
}

function onNicheChange() {
  refreshLineItemServices();
  applyDefaultNotes();
}

function collectFormData() {
  return {
    id: currentTab === 'invoices' ? currentInvoiceId : currentQuoteId,
    niche: getCurrentNiche(),
    invoiceNumber: $("#invoice-number").value.trim(),
    issueDate: $("#issue-date").value,
    dueDate: $("#due-date").value,
    clientName: $("#client-name").value.trim(),
    clientEmail: $("#client-email").value.trim(),
    clientPhone: $("#client-phone").value.trim(),
    clientAddress: $("#client-address").value.trim(),
    lineItems: getLineItemsFromDOM(),
    taxRate: parseFloat($("#tax-rate").value) || 0,
    notes: $("#notes").value.trim(),
    status: $("#doc-status").value || 'draft',
  };
}

function validateForm() {
  if (!$("#invoice-number").value.trim()) {
    alert(currentTab === 'quotations' ? "No. sebut harga diperlukan." : "No. invois diperlukan.");
    return false;
  }
  if (!$("#client-name").value.trim()) {
    alert("Nama pelanggan diperlukan.");
    return false;
  }
  const items = getLineItemsFromDOM();
  if (items.length === 0 || items.every((i) => !i.description)) {
    alert("Tambah sekurang-kurangnya satu item.");
    return false;
  }
  return true;
}

/* ======== Tab Switching ======== */
function switchTab(tab) {
  currentTab = tab;
  const isInvoices = tab === 'invoices';

  // Toggle CSS active class on tab buttons
  $$('#tab-toggle .tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tab);
  });

  // Toggle sidebar sections
  $("#sidebar-section-invoices").hidden = !isInvoices;
  $("#sidebar-section-quotations").hidden = isInvoices;

  // Toggle editor UI
  $("#convert-btn").hidden = isInvoices;
  $("#download-pdf-btn").hidden = !isInvoices;
  $("#delete-btn").textContent = isInvoices ? 'Padam Invois' : 'Padam Sebut Harga';

  // Update date label text
  const dateLabel = $(".date-label-text");
  if (dateLabel) {
    dateLabel.textContent = isInvoices ? 'Tarikh Akhir Bayar' : 'Sah Sehingga';
  }

  // Update new-record button text
  $("#new-record-btn").textContent = isInvoices ? '+ Invois Baru' : '+ Sebut Harga Baru';

  // Populate status options for this tab
  setStatusOptions(tab);

  // Switch to appropriate new record
  if (isInvoices) {
    newInvoice();
  } else {
    newQuotation();
  }
}

/* ======== Save / Load / Delete via D1 ======== */
async function saveCurrentInvoice() {
  if (!validateForm()) return;

  const data = collectFormData();

  try {
    const saved = await saveInvoice(data);
    currentInvoiceId = saved.id;
    await renderInvoiceList();
    updateEditorMeta(saved);
    $("#delete-btn").hidden = false;
    flashSaveFeedback();
  } catch (err) {
    alert("Gagal menyimpan: " + err.message);
  }
}

function flashSaveFeedback() {
  const btn = $("#save-btn");
  const original = btn.textContent;
  btn.textContent = "Disimpan!";
  setTimeout(() => {
    btn.textContent = original;
  }, 1200);
}

async function loadInvoice(id) {
  try {
    const invoice = await getInvoice(id);
    if (!invoice) return;

    currentInvoiceId = invoice.id;
    currentQuoteId = null;
    currentTab = 'invoices';
    $("#business-niche").value = invoice.niche || "jersey";
    $("#invoice-number").value = invoice.invoiceNumber;
    $("#issue-date").value = invoice.issueDate;
    $("#due-date").value = invoice.dueDate || "";
    $("#client-name").value = invoice.clientName;
    $("#client-email").value = invoice.clientEmail || "";
    $("#client-phone").value = invoice.clientPhone || "";
    $("#client-address").value = invoice.clientAddress || "";
    $("#tax-rate").value = invoice.taxRate ?? 0;
    $("#notes").value = invoice.notes || "";

    setStatusOptions('invoices');
    $("#doc-status").value = invoice.status || 'draft';

    $("#line-items-body").innerHTML = "";
    (invoice.lineItems.length ? invoice.lineItems : [{ description: "", qty: 1, rate: 0 }]).forEach(addLineItem);

    $("#delete-btn").hidden = false;
    $("#editor-title").textContent = invoice.invoiceNumber;
    updateEditorMeta(invoice);
    await renderInvoiceList();
    updateTotals();
  } catch (err) {
    console.error("Failed to load invoice:", err);
    alert("Gagal memuatkan invois.");
  }
}

function updateEditorMeta(invoice) {
  const nicheLabel = NICHES[invoice.niche]?.label || "";
  const date = invoice.issueDate ? formatDatePDF(invoice.issueDate) : "";
  $("#editor-meta").textContent = [nicheLabel, invoice.clientName, date].filter(Boolean).join(" · ");
}

async function newInvoice() {
  currentTab = 'invoices';
  currentInvoiceId = null;
  currentQuoteId = null;
  $("#invoice-form").reset();
  $("#business-niche").value = "jersey";
  $("#issue-date").value = todayISO();
  $("#due-date").value = "";
  $("#invoice-number").value = await suggestInvoiceNumber();
  $("#line-items-body").innerHTML = "";
  addLineItem();
  $("#delete-btn").hidden = true;
  $("#convert-btn").hidden = true;
  $("#download-pdf-btn").hidden = false;
  $("#due-date").closest('label').hidden = false;
  const dateLabel = $(".date-label-text");
  if (dateLabel) dateLabel.textContent = 'Tarikh Akhir Bayar';
  $("#editor-title").textContent = "Invois Baru";
  $("#editor-meta").textContent = "Isi butiran di bawah";
  setStatusOptions('invoices');
  applyDefaultNotes();
  await renderInvoiceList();
  updateTotals();
}

async function newQuotation() {
  currentTab = 'quotations';
  currentInvoiceId = null;
  currentQuoteId = null;
  $("#invoice-form").reset();
  $("#business-niche").value = "jersey";
  $("#issue-date").value = todayISO();
  $("#due-date").value = todayISO(); // validUntil — reuse due-date field
  $("#invoice-number").value = await suggestQuoteNumber();
  $("#line-items-body").innerHTML = "";
  addLineItem();
  $("#delete-btn").hidden = true;
  $("#convert-btn").hidden = true;
  $("#download-pdf-btn").hidden = true;
  $("#due-date").closest('label').hidden = false;
  const dateLabel = $(".date-label-text");
  if (dateLabel) dateLabel.textContent = 'Sah Sehingga';
  $("#editor-title").textContent = "Sebut Harga Baru";
  $("#editor-meta").textContent = "Isi butiran di bawah";
  setStatusOptions('quotations');
  applyDefaultNotes();
  await renderQuotationList();
  updateTotals();
}

async function deleteCurrentInvoice() {
  if (currentInvoiceId == null) return;
  try {
    const invoice = await getInvoice(currentInvoiceId);
    if (!confirm(`Padam invois ${invoice?.invoiceNumber || ""}?`)) return;
    await deleteInvoice(currentInvoiceId);
  } catch (err) {
    console.error("Failed to delete:", err);
  }
  await newInvoice();
}

/* ======== Quotation CRUD ======== */
async function saveCurrentQuotation() {
  if (!validateForm()) return;

  const data = collectFormData();
  try {
    const saved = await saveQuotation({
      ...data,
      quoteNumber: data.invoiceNumber,
      validUntil: data.dueDate,
    });
    currentQuoteId = saved.id;
    $("#convert-btn").hidden = false;
    $("#delete-btn").hidden = false;
    $("#editor-title").textContent = saved.quoteNumber;
    updateEditorMeta({ ...saved, clientName: saved.clientName, niche: saved.niche, issueDate: saved.issueDate });
    await renderQuotationList();
    flashSaveFeedback();
  } catch (err) {
    alert("Gagal menyimpan: " + err.message);
  }
}

async function loadQuotation(id) {
  try {
    const quote = await getQuotation(id);
    if (!quote) return;

    currentQuoteId = quote.id;
    currentInvoiceId = null;
    currentTab = 'quotations';

    $("#business-niche").value = quote.niche || "jersey";
    $("#invoice-number").value = quote.quoteNumber;
    $("#issue-date").value = quote.issueDate || "";
    $("#due-date").value = quote.validUntil || "";
    $("#client-name").value = quote.clientName;
    $("#client-email").value = quote.clientEmail || "";
    $("#client-phone").value = quote.clientPhone || "";
    $("#client-address").value = quote.clientAddress || "";
    $("#tax-rate").value = quote.taxRate ?? 0;
    $("#notes").value = quote.notes || "";

    $("#line-items-body").innerHTML = "";
    (quote.lineItems.length ? quote.lineItems : [{ description: "", qty: 1, rate: 0 }]).forEach(addLineItem);

    // Update UI for quotation mode
    const dateLabel = $(".date-label-text");
    if (dateLabel) dateLabel.textContent = 'Sah Sehingga';
    $("#due-date").closest('label').hidden = false;
    $("#download-pdf-btn").hidden = true;

    setStatusOptions('quotations');
    $("#doc-status").value = quote.status || 'draft';

    const isConverted = quote.status === 'accepted' || !!quote.convertedInvoiceId;
    $("#convert-btn").hidden = isConverted;
    $("#delete-btn").hidden = false;
    $("#editor-title").textContent = quote.quoteNumber;
    updateEditorMeta({ ...quote, clientName: quote.clientName, niche: quote.niche, issueDate: quote.issueDate });
    await renderQuotationList();
    updateTotals();
  } catch (err) {
    console.error("Failed to load quotation:", err);
    alert("Gagal memuatkan sebut harga.");
  }
}

async function deleteCurrentQuotation() {
  if (currentQuoteId == null) return;
  try {
    const quote = await getQuotation(currentQuoteId);
    if (!confirm(`Padam sebut harga ${quote?.quoteNumber || ""}?`)) return;
    await deleteQuotation(currentQuoteId);
  } catch (err) {
    console.error("Failed to delete quotation:", err);
  }
  await newQuotation();
}

async function renderQuotationList() {
  const list = $("#quotation-list");
  list.innerHTML = "";

  let quotes;
  try {
    quotes = await getQuotations();
  } catch (err) {
    console.error("Failed to load quotation list:", err);
    quotes = [];
  }

  if (quotes.length === 0) {
    $("#empty-quote-list").hidden = false;
    return;
  }

  $("#empty-quote-list").hidden = true;

  quotes.forEach((q) => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    if (q.id === currentQuoteId) btn.classList.add("active");
    const niche = NICHES[q.niche]?.label || "";
    const statusBadge = q.status === 'accepted' ? ' ✓' : '';
    btn.innerHTML = `
      <span class="inv-number">${escapeHTML(q.quoteNumber)}${statusBadge}</span>
      <span class="inv-client">${escapeHTML(q.clientName)}</span>
      ${niche ? `<span class="inv-niche">${escapeHTML(niche)}</span>` : ""}
    `;
    btn.addEventListener("click", () => {
      switchTab('quotations');
      loadQuotation(q.id);
      closeSidebar();
    });
    li.appendChild(btn);
    list.appendChild(li);
  });
}

async function handleConvert() {
  if (!currentQuoteId) return;
  try {
    const quote = await getQuotation(currentQuoteId);
    if (!confirm(`Tukar sebut harga ${quote?.quoteNumber || ""} kepada invois?`)) return;
    const invoice = await convertQuotation(currentQuoteId);
    $("#convert-btn").hidden = true;
    alert(`Berjaya ditukar kepada invois ${invoice.invoice_number || ""}`);
    // Switch to invoices tab and load the new invoice
    switchTab('invoices');
    await loadInvoice(invoice.id);
  } catch (err) {
    alert("Gagal menukar: " + err.message);
  }
}

async function renderInvoiceList() {
  const list = $("#invoice-list");
  list.innerHTML = "";

  let invoices;
  try {
    invoices = await getInvoices();
  } catch (err) {
    console.error("Failed to load invoice list:", err);
    invoices = [];
  }

  if (invoices.length === 0) {
    $("#empty-list").hidden = false;
    return;
  }

  $("#empty-list").hidden = true;

  invoices.forEach((inv) => {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    if (inv.id === currentInvoiceId) btn.classList.add("active");
    const niche = NICHES[inv.niche]?.label || "";
    btn.innerHTML = `
      <span class="inv-number">${escapeHTML(inv.invoiceNumber)}</span>
      <span class="inv-client">${escapeHTML(inv.clientName)}</span>
      ${niche ? `<span class="inv-niche">${escapeHTML(niche)}</span>` : ""}
    `;
    btn.addEventListener("click", () => {
      loadInvoice(inv.id);
      closeSidebar();
    });
    li.appendChild(btn);
    list.appendChild(li);
  });
}

/* ======== PDF Generation (unchanged) ======== */
function drawBox(doc, x, y, w, h, fillRgb, borderRgb) {
  doc.setFillColor(...fillRgb);
  doc.setDrawColor(...borderRgb);
  doc.setLineWidth(0.5);
  doc.rect(x, y, w, h, "FD");
}

function generatePDF() {
  if (!validateForm()) return;

  const data = collectFormData();
  const business = getBusiness(data.niche);
  const { subtotal, tax, total } = calcTotals(data.lineItems, data.taxRate);

  const jsPDF = window.jspdf?.jsPDF || window.jsPDF;
  const doc = new jsPDF({ unit: "pt", format: "a4" });

  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 42;
  const contentW = pageW - margin * 2;
  let y = margin;

  const green900 = [5, 46, 22];
  const slate = [71, 85, 105];
  const green700 = [21, 128, 61];
  const light = [248, 250, 252];
  const border = [203, 213, 225];
  const lightGreen = [220, 252, 231];
  const lightGreenBorder = [167, 243, 208];

  doc.setFillColor(...green900);
  doc.rect(0, 0, pageW, 8, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(...green900);
  if (business.name) doc.text(business.name, margin, y + 10);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(...slate);
  const bizLines = [
    ...(business.address ? business.address.split("\n") : []),
    business.phone,
    business.email,
  ].filter(Boolean);
  let bizY = y + 24;
  bizLines.forEach((line) => {
    doc.text(line, margin, bizY);
    bizY += 12;
  });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(28);
  doc.setTextColor(...green700);
  doc.text("INVOICE", pageW - margin, y + 8, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...green900);
  doc.text(`INVOICE NO. : ${data.invoiceNumber}`, pageW - margin, y + 30, { align: "right" });

  const ssmNo = business.ssmNo;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...slate);
  if (ssmNo) doc.text(`SSM: ${ssmNo}`, pageW - margin, y + 43, { align: "right" });

  y = Math.max(bizY, y + 60) + 10;

  const boxH = 52;
  const boxW = (contentW - 16) / 2;
  drawBox(doc, margin, y, boxW, boxH, light, border);
  drawBox(doc, margin + boxW + 16, y, boxW, boxH, lightGreen, lightGreenBorder);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...slate);
  doc.text("DATE ISSUED", margin + 12, y + 16);
  doc.text("DUE DATE", margin + boxW + 28, y + 16);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...green900);
  doc.text(formatDatePDF(data.issueDate), margin + 12, y + 34);
  doc.text(formatDatePDF(data.dueDate), margin + boxW + 28, y + 34);

  y += boxH + 14;

  const payBoxW = contentW;
  const payBoxH = 58;
  drawBox(doc, margin, y, payBoxW, payBoxH, lightGreen, lightGreenBorder);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(6, 95, 70);
  doc.text("TOTAL DUE", margin + 12, y + 16);
  doc.text("PLEASE PAY", margin + payBoxW / 2 + 8, y + 16);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(...green900);
  doc.text(formatMoney(total), margin + 12, y + 42);
  doc.text(formatMoney(total), margin + payBoxW / 2 + 8, y + 42);

  y += payBoxH + 18;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.setTextColor(...green700);
  doc.text("BILL TO", margin, y);
  y += 14;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...green900);
  doc.text(data.clientName, margin, y);
  y += 13;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(...green900);
  const clientDetailLines = [
    ...(data.clientAddress ? data.clientAddress.split("\n") : []),
    data.clientPhone,
    data.clientEmail,
  ].filter(Boolean);

  clientDetailLines.forEach((line) => {
    doc.text(line, margin, y);
    y += 13;
  });

  y += 10;
  doc.setDrawColor(...border);
  doc.setLineWidth(0.75);
  doc.line(margin, y, pageW - margin, y);
  y += 16;

  const colNo = margin + 4;
  const colDesc = margin + 28;
  const colQty = pageW - margin - 175;
  const colRate = pageW - margin - 105;
  const colAmt = pageW - margin;

  doc.setFillColor(...light);
  doc.rect(margin, y - 10, contentW, 22, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(...slate);
  doc.text("NO.", colNo, y);
  doc.text("DESCRIPTION", colDesc, y);
  doc.text("QTY", colQty, y, { align: "right" });
  doc.text("RATE", colRate, y, { align: "right" });
  doc.text("AMOUNT", colAmt, y, { align: "right" });
  y += 14;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(...green900);

  data.lineItems.forEach((item, i) => {
    if (y > pageH - 160) {
      doc.addPage();
      y = margin;
    }
    const amount = item.qty * item.rate;
    doc.text(String(i + 1) + ".", colNo, y);
    const descLines = doc.splitTextToSize(item.description || "—", colQty - colDesc - 10);
    doc.text(descLines, colDesc, y);

    // Item notes as grey sub-text
    let notesY = y + (descLines.length * 12);
    if (item.notes) {
      doc.setFontSize(7.5);
      doc.setTextColor(...slate);
      doc.setFont("helvetica", "italic");
      const notesLines = doc.splitTextToSize(item.notes, colQty - colDesc - 10);
      doc.text(notesLines, colDesc, notesY);
      notesY += notesLines.length * 9;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9.5);
      doc.setTextColor(...green900);
    }

    y = Math.max(notesY, y + 16);
    doc.text(String(item.qty), colQty, y, { align: "right" });
    doc.text(formatMoneyPlain(item.rate), colRate, y, { align: "right" });
    doc.text(formatMoneyPlain(amount), colAmt, y, { align: "right" });
    y += 16;
  });

  y += 8;
  doc.setDrawColor(...border);
  doc.line(margin, y, pageW - margin, y);
  y += 16;

  const totalsX = pageW - margin - 170;
  doc.setFontSize(9.5);
  doc.setTextColor(...slate);
  doc.text("Subtotal", totalsX, y);
  doc.text(formatMoney(subtotal), colAmt, y, { align: "right" });
  y += 14;

  if (data.taxRate > 0) {
    doc.text(`SST / Cukai (${data.taxRate}%)`, totalsX, y);
    doc.text(formatMoney(tax), colAmt, y, { align: "right" });
    y += 14;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(...green700);
  doc.text("JUMLAH", totalsX, y);
  doc.text(formatMoney(total), colAmt, y, { align: "right" });
  y += 24;

  const notes = data.notes || business.defaultNotes;
  if (notes) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(...slate);
    doc.text("NOTES :", margin, y);
    y += 12;

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    const noteLines = doc.splitTextToSize(notes, contentW);
    doc.text(noteLines, margin, y);
    y += noteLines.length * 11 + 10;
  }

  if (business.bankName || business.bankAccountNo || business.bankAccountName) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(...green900);
    if (business.bankAccountName) {
      doc.text(`ACCOUNT NAME: ${business.bankAccountName}`, margin, y);
      y += 13;
    }
    if (business.bankName) {
      doc.text(`BANK: ${business.bankName}`, margin, y);
      y += 13;
    }
    if (business.bankAccountNo) {
      doc.text(`ACC NO: ${business.bankAccountNo}`, margin, y);
      y += 13;
    }
    y += 4;
  }

  const sigY = Math.min(Math.max(y + 30, pageH - 120), pageH - 90);

  if (business.signatureData) {
    try {
      doc.addImage(business.signatureData, "PNG", margin, sigY - 42, 160, 42);
    } catch {}
  }

  doc.setDrawColor(...border);
  doc.line(margin, sigY, margin + 180, sigY);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(...slate);
  doc.text(business.signerName || "Authorised Signature", margin, sigY + 12);
  doc.setFont("helvetica", "italic");
  doc.setFontSize(7);
  doc.setTextColor(...slate);
  doc.text("This is a computer-generated invoice – no physical signature required.", margin, sigY + 24);

  doc.setFillColor(...green900);
  doc.rect(0, pageH - 6, pageW, 6, "F");

  const filename = `${data.invoiceNumber.replace(/[^a-zA-Z0-9-_]/g, "_")}.pdf`;
  downloadPDF(doc, filename);
}

function downloadPDF(doc, filename) {
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  if (isIOS) {
    const blob = doc.output("blob");
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    setTimeout(() => {
      window.open(url, "_blank");
    }, 300);

    setTimeout(() => URL.revokeObjectURL(url), 60000);
    return;
  }

  doc.save(filename);
}

/* ======== Settings (unchanged) ======== */
function populateNicheSelects() {
  const selects = [$("#business-niche"), $("#settings-niche")];
  selects.forEach((select) => {
    select.innerHTML = Object.entries(NICHES)
      .map(([id, n]) => `<option value="${id}">${escapeHTML(n.label)}</option>`)
      .join("");
  });
}

function loadSettingsForm(niche) {
  settingsNiche = niche;
  const business = getBusiness(niche);
  $("#settings-niche").value = niche;
  $("#business-name").value = business.name || "";
  $("#business-email").value = business.email || "";
  $("#business-phone").value = business.phone || "";
  $("#business-address").value = business.address || "";
  $("#ssm-no").value = business.ssmNo || "";
  $("#bank-account-name").value = business.bankAccountName || "";
  $("#bank-name").value = business.bankName || "";
  $("#bank-account-no").value = business.bankAccountNo || "";
  $("#default-notes").value = business.defaultNotes || "";
  $("#signer-name").value = business.signerName || "";
  loadSignaturePad(business.signatureData);
}

function openSettings() {
  loadSettingsForm(getCurrentNiche());
  $("#settings-dialog").showModal();
}

function saveSettings(e) {
  e.preventDefault();
  const niche = $("#settings-niche").value;
  saveBusinessForNiche(niche, {
    name: $("#business-name").value.trim(),
    email: $("#business-email").value.trim(),
    phone: $("#business-phone").value.trim(),
    address: $("#business-address").value.trim(),
    ssmNo: $("#ssm-no").value.trim() || BUSINESS_CONFIG.ssmNo,
    bankAccountName: $("#bank-account-name").value.trim(),
    bankName: $("#bank-name").value.trim(),
    bankAccountNo: $("#bank-account-no").value.trim(),
    defaultNotes: $("#default-notes").value.trim(),
    signerName: $("#signer-name").value.trim(),
    signatureData: getSignatureData(),
  });
  $("#settings-dialog").close();
  applyDefaultNotes();
}

function closeSidebar() {
  $("#sidebar").classList.remove("open");
  $("#sidebar-overlay").hidden = true;
}

function openSidebar() {
  $("#sidebar").classList.add("open");
  $("#sidebar-overlay").hidden = false;
}

/* ======== Signature Pad (unchanged) ======== */
let sigDrawing = false;
let sigLastX = 0;
let sigLastY = 0;
let sigBuf = null;
let sigBufCtx = null;

function initSignaturePad() {
  const pad = $("#signature-pad");
  const ctx = pad.getContext("2d");

  sigBuf = document.createElement("canvas");
  sigBuf.width = pad.width;
  sigBuf.height = pad.height;
  sigBufCtx = sigBuf.getContext("2d");
  sigBufCtx.lineWidth = 2.5;
  sigBufCtx.lineCap = "round";
  sigBufCtx.lineJoin = "round";
  sigBufCtx.strokeStyle = "#0f172a";

  function mirror() {
    ctx.clearRect(0, 0, pad.width, pad.height);
    ctx.drawImage(sigBuf, 0, 0);
  }

  function getPos(e) {
    const rect = pad.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return { x: clientX - rect.left, y: clientY - rect.top };
  }

  function onDown(e) {
    e.preventDefault();
    e.stopPropagation();
    sigDrawing = true;
    const p = getPos(e);
    sigLastX = p.x;
    sigLastY = p.y;
  }

  function onMove(e) {
    if (!sigDrawing) return;
    e.preventDefault();
    e.stopPropagation();
    const p = getPos(e);
    sigBufCtx.beginPath();
    sigBufCtx.moveTo(sigLastX, sigLastY);
    sigBufCtx.lineTo(p.x, p.y);
    sigBufCtx.stroke();
    sigLastX = p.x;
    sigLastY = p.y;
    mirror();
  }

  function onUp(e) {
    if (!sigDrawing) return;
    e.preventDefault();
    e.stopPropagation();
    sigDrawing = false;
    requestAnimationFrame(() => mirror());
  }

  function onLeave(e) {
    if (!sigDrawing) return;
    sigDrawing = false;
    requestAnimationFrame(() => mirror());
  }

  pad.addEventListener("mousedown", onDown);
  pad.addEventListener("mousemove", onMove);
  pad.addEventListener("mouseup", onUp);
  pad.addEventListener("mouseleave", onLeave);
  pad.addEventListener("touchstart", onDown, { passive: false });
  pad.addEventListener("touchmove", onMove, { passive: false });
  pad.addEventListener("touchend", onUp);
  pad.addEventListener("touchcancel", onLeave);

  mirror();

  $("#clear-signature").addEventListener("click", () => {
    sigBufCtx.clearRect(0, 0, sigBuf.width, sigBuf.height);
    mirror();
  });
}

function loadSignaturePad(dataUrl) {
  const pad = $("#signature-pad");
  const ctx = pad.getContext("2d");
  ctx.clearRect(0, 0, pad.width, pad.height);
  if (sigBufCtx) sigBufCtx.clearRect(0, 0, sigBuf.width, sigBuf.height);
  if (dataUrl) {
    const img = new Image();
    img.onload = () => {
      if (sigBufCtx) sigBufCtx.drawImage(img, 0, 0);
      ctx.drawImage(img, 0, 0);
    };
    img.src = dataUrl;
  }
}

function getSignatureData() {
  if (sigBufCtx && sigBuf) {
    const imageData = sigBufCtx.getImageData(0, 0, sigBuf.width, sigBuf.height);
    const hasDrawing = imageData.data.some((v) => v !== 0);
    return hasDrawing ? sigBuf.toDataURL("image/png") : "";
  }
  const pad = $("#signature-pad");
  return pad.toDataURL("image/png");
}

/* ======== Init ======== */
async function init() {
  populateNicheSelects();

  // Tab switching
  $$('#tab-toggle .tab-btn').forEach(btn => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  $("#new-record-btn").addEventListener("click", async () => {
    if (currentTab === 'quotations') {
      await newQuotation();
    } else {
      await newInvoice();
    }
    closeSidebar();
  });
  $("#save-btn").addEventListener("click", () => {
    if (currentTab === 'quotations') {
      saveCurrentQuotation();
    } else {
      saveCurrentInvoice();
    }
  });
  $("#convert-btn").addEventListener("click", handleConvert);
  $("#download-pdf-btn").addEventListener("click", generatePDF);
  $("#delete-btn").addEventListener("click", () => {
    if (currentTab === 'quotations') {
      deleteCurrentQuotation();
    } else {
      deleteCurrentInvoice();
    }
  });
  $("#add-line-btn").addEventListener("click", () => addLineItem());
  $("#tax-rate").addEventListener("input", updateTotals);
  $("#business-niche").addEventListener("change", onNicheChange);
  $("#settings-btn").addEventListener("click", openSettings);
  $("#settings-form").addEventListener("submit", saveSettings);
  $("#close-settings").addEventListener("click", () => $("#settings-dialog").close());
  $("#settings-niche").addEventListener("change", (e) => loadSettingsForm(e.target.value));
  $("#menu-btn").addEventListener("click", openSidebar);
  $("#sidebar-overlay").addEventListener("click", closeSidebar);

  await newInvoice();
  updateNetworkHint();

  initSignaturePad();

  const businesses = getBusinesses();
  const hasAnyProfile = Object.values(businesses).some((b) => b.name);
  if (!hasAnyProfile) {
    setTimeout(openSettings, 500);
  }
}

function updateNetworkHint() {
  const host = window.location.hostname;
  const port = window.location.port || "8080";
  if (host && host !== "localhost" && host !== "127.0.0.1") {
    $("#network-url").textContent = `${window.location.protocol}//${host}:${port}`;
    $("#network-hint").classList.add("connected");
  }
}

init();