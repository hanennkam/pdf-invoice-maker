// public/js/pdf.js — A4 PDF generation (invoice, quotation, official receipt) with jsPDF.
// Every block of free text is wrapped to its column and every block checks for a page
// break, so long client/business addresses and long item lists always print in full.

import { fmtDateDots, round2, safeFilename, downloadBlob, modal, html, toast } from './util.js';
import { PAYMENT_METHODS_EN, balanceOf } from './status.js';

const C = {
  ink: [15, 23, 42],
  green900: [5, 46, 22],
  green700: [21, 128, 61],
  green50: [240, 253, 244],
  green100: [220, 252, 231],
  green200: [187, 247, 208],
  slate: [71, 85, 105],
  slate400: [148, 163, 184],
  border: [226, 232, 240],
  light: [248, 250, 252],
  white: [255, 255, 255],
  red: [185, 28, 28],
};

const PAGE = { margin: 40, bottom: 56 };

const m2 = (n) => round2(n).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rm = (n) => `RM ${m2(n)}`;
const qtyText = (q) => (Number.isInteger(Number(q)) ? String(Number(q)) : String(round2(q)));

function jsPDFCtor() {
  const ctor = window.jspdf?.jsPDF || window.jsPDF;
  if (!ctor) throw new Error('Pustaka PDF belum dimuatkan. Semak sambungan internet dan muat semula.');
  return ctor;
}

/** jsPDF's built-in fonts only cover Latin-1/WinAnsi: swap the usual suspects so nothing prints as garbage. */
function clean(text) {
  return String(text ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, '-')
    .replace(/…/g, '...')
    .replace(/[   ]/g, ' ')
    .replace(/[^\n\x20-\x7E¡-ÿ]/g, '');
}

class Writer {
  constructor(meta) {
    const JsPDF = jsPDFCtor();
    this.doc = new JsPDF({ unit: 'pt', format: 'a4', compress: true });
    this.W = this.doc.internal.pageSize.getWidth();
    this.H = this.doc.internal.pageSize.getHeight();
    this.x0 = PAGE.margin;
    this.x1 = this.W - PAGE.margin;
    this.cw = this.x1 - this.x0;
    this.y = PAGE.margin;
    this.meta = meta; // { docLabel, number }
    this.doc.setProperties({ title: `${meta.docLabel} ${meta.number}`, creator: 'Invoice Maker' });
  }

  font(style = 'normal', size = 9.5, color = C.ink) {
    this.doc.setFont('helvetica', style);
    this.doc.setFontSize(size);
    this.doc.setTextColor(...color);
  }

  lines(text, width) {
    const t = clean(text);
    if (!t.trim()) return [];
    return this.doc.splitTextToSize(t, width);
  }

  lineH(size) {
    return size * 1.32;
  }

  /** Make sure `h` points fit on this page, else start a new one. Returns true if a page was added. */
  ensure(h, onNewPage) {
    if (this.y + h <= this.H - PAGE.bottom) return false;
    this.doc.addPage();
    this.y = PAGE.margin;
    this.continuationHeader();
    onNewPage?.();
    return true;
  }

  continuationHeader() {
    const { doc } = this;
    doc.setFillColor(...C.green900);
    doc.rect(0, 0, this.W, 5, 'F');
    this.font('bold', 9, C.slate);
    doc.text(clean(`${this.meta.docLabel} ${this.meta.number} (continued)`), this.x1, this.y, { align: 'right' });
    this.y += 18;
  }

  text(t, x, y, opts) {
    this.doc.text(t, x, y, opts);
  }

  image(dataUrl, x, y, maxW, maxH) {
    if (!dataUrl) return 0;
    try {
      const props = this.doc.getImageProperties(dataUrl);
      const scale = Math.min(maxW / props.width, maxH / props.height, 1.5);
      const w = props.width * scale;
      const h = props.height * scale;
      this.doc.addImage(dataUrl, props.fileType || 'PNG', x, y, w, h, undefined, 'FAST');
      return h;
    } catch {
      return 0;
    }
  }

  footers(note) {
    const { doc } = this;
    const pages = doc.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      doc.setDrawColor(...C.border);
      doc.setLineWidth(0.5);
      doc.line(this.x0, this.H - 34, this.x1, this.H - 34);
      this.font('normal', 7, C.slate400);
      doc.text(clean(note), this.x0, this.H - 22);
      doc.text(`Page ${i} of ${pages}`, this.x1, this.H - 22, { align: 'right' });
      doc.setFillColor(...C.green900);
      doc.rect(0, this.H - 6, this.W, 6, 'F');
    }
  }
}

/* ------------------------------------------------------------------ */
/* Shared blocks                                                       */
/* ------------------------------------------------------------------ */

function drawHeader(w, profile, { title, metaRows, stamp }) {
  const { doc } = w;
  doc.setFillColor(...C.green900);
  doc.rect(0, 0, w.W, 8, 'F');

  const top = 34;
  const leftW = w.cw * 0.56;
  let ly = top;

  // Logo
  const logoH = w.image(profile.logo_data, w.x0, ly, 150, 54);
  if (logoH) ly += logoH + 8;

  // Business identity
  if (profile.name) {
    w.font('bold', 14, C.green900);
    const nameLines = w.lines(profile.name, leftW);
    w.text(nameLines, w.x0, ly + 11);
    ly += 11 + (nameLines.length - 1) * w.lineH(14) + 6;
  }
  w.font('normal', 8.5, C.slate);
  const bizLines = [
    ...w.lines(profile.address, leftW),
    ...[profile.phone && `Tel: ${profile.phone}`, profile.email].filter(Boolean).flatMap((t) => w.lines(t, leftW)),
    ...(profile.ssm_no ? w.lines(`SSM: ${profile.ssm_no}`, leftW) : []),
  ];
  bizLines.forEach((line) => {
    ly += w.lineH(8.5);
    w.text(line, w.x0, ly);
  });

  // Title + meta on the right
  let ry = top + 18;
  w.font('bold', 24, C.green700);
  w.text(clean(title), w.x1, ry, { align: 'right' });
  ry += 20;

  const labelX = w.x1 - 150;
  metaRows.forEach(([label, value]) => {
    w.font('normal', 8.5, C.slate);
    w.text(clean(label), labelX, ry);
    w.font('bold', 9.5, C.ink);
    w.text(clean(value || '-'), w.x1, ry, { align: 'right' });
    ry += 15;
  });

  if (stamp) {
    const sw = 92;
    const sx = w.x1 - sw;
    const sy = ry + 2;
    doc.setDrawColor(...stamp.color);
    doc.setLineWidth(1.4);
    doc.roundedRect(sx, sy, sw, 24, 3, 3, 'S');
    w.font('bold', 13, stamp.color);
    w.text(stamp.text, sx + sw / 2, sy + 16.5, { align: 'center' });
    ry += 34;
  }

  w.y = Math.max(ly, ry) + 18;
  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.75);
  doc.line(w.x0, w.y, w.x1, w.y);
  w.y += 18;
}

/** Client block on the left, highlighted amount box on the right. */
function drawPartyAndAmount(w, { partyLabel, doc: d, amountLabel, amount, amountSub }) {
  const { doc } = w;
  const leftW = w.cw * 0.55;
  const boxW = w.cw * 0.36;
  const boxX = w.x1 - boxW;
  const startY = w.y;

  // Client
  w.font('bold', 8, C.green700);
  w.text(clean(partyLabel), w.x0, startY);
  let ly = startY + 15;
  w.font('bold', 11, C.ink);
  const nameLines = w.lines(d.client_name, leftW);
  w.text(nameLines, w.x0, ly);
  ly += nameLines.length * w.lineH(11);
  w.font('normal', 9, C.slate);
  const detail = [
    ...w.lines(d.client_address, leftW),
    ...(d.client_phone ? w.lines(`Tel: ${d.client_phone}`, leftW) : []),
    ...(d.client_email ? w.lines(d.client_email, leftW) : []),
  ];
  detail.forEach((line) => {
    w.text(line, w.x0, ly);
    ly += w.lineH(9);
  });

  // Amount box
  const boxH = amountSub ? 66 : 54;
  doc.setFillColor(...C.green50);
  doc.setDrawColor(...C.green200);
  doc.setLineWidth(0.75);
  doc.roundedRect(boxX, startY - 10, boxW, boxH, 4, 4, 'FD');
  w.font('bold', 8, C.green700);
  w.text(clean(amountLabel), boxX + 14, startY + 6);
  w.font('bold', 19, C.green900);
  w.text(rm(amount), boxX + 14, startY + 30);
  if (amountSub) {
    w.font('normal', 8, C.slate);
    w.text(clean(amountSub), boxX + 14, startY + 46);
  }

  w.y = Math.max(ly, startY - 10 + boxH) + 14;
}

function drawSubject(w, title) {
  if (!title) return;
  const lines = w.lines(title, w.cw - 70);
  w.ensure(lines.length * 13 + 10);
  w.font('bold', 8, C.slate);
  w.text('SUBJECT', w.x0, w.y);
  w.font('bold', 10, C.ink);
  w.text(lines, w.x0 + 62, w.y);
  w.y += lines.length * w.lineH(10) + 8;
}

function drawItems(w, items) {
  const { doc } = w;
  const col = {
    no: w.x0 + 8,
    desc: w.x0 + 30,
    qty: w.x1 - 170,
    rate: w.x1 - 90,
    amt: w.x1 - 8,
  };
  const descW = col.qty - 40 - col.desc;

  const header = () => {
    doc.setFillColor(...C.green900);
    doc.rect(w.x0, w.y, w.cw, 22, 'F');
    w.font('bold', 8, C.white);
    const ty = w.y + 14.5;
    w.text('NO.', col.no, ty);
    w.text('DESCRIPTION', col.desc, ty);
    w.text('QTY', col.qty, ty, { align: 'right' });
    w.text('RATE (RM)', col.rate, ty, { align: 'right' });
    w.text('AMOUNT (RM)', col.amt, ty, { align: 'right' });
    w.y += 22;
  };

  w.ensure(60);
  header();

  items.forEach((it, i) => {
    w.font('normal', 9.5);
    const descLines = w.lines(it.description || '-', descW);
    w.font('italic', 8);
    const noteLines = w.lines(it.notes, descW);
    const rowH = 9 + descLines.length * w.lineH(9.5) + (noteLines.length ? noteLines.length * w.lineH(8) + 1 : 0) + 2;

    w.ensure(rowH, header);

    if (i % 2 === 1) {
      doc.setFillColor(...C.light);
      doc.rect(w.x0, w.y, w.cw, rowH, 'F');
    }
    let ty = w.y + 15;
    w.font('normal', 9.5, C.slate);
    w.text(`${i + 1}.`, col.no, ty);
    w.font('normal', 9.5, C.ink);
    w.text(descLines, col.desc, ty);
    const unit = it.unit ? ` ${clean(it.unit)}` : '';
    w.text(`${qtyText(it.qty)}${unit}`, col.qty, ty, { align: 'right' });
    w.text(m2(it.rate), col.rate, ty, { align: 'right' });
    w.font('bold', 9.5, C.ink);
    w.text(m2((Number(it.qty) || 0) * (Number(it.rate) || 0)), col.amt, ty, { align: 'right' });
    ty += descLines.length * w.lineH(9.5);
    if (noteLines.length) {
      w.font('italic', 8, C.slate);
      w.text(noteLines, col.desc, ty - 2);
    }
    w.y += rowH;
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.5);
    doc.line(w.x0, w.y, w.x1, w.y);
  });
  w.y += 14;
}

/** Totals on the right, bank details on the left (side by side). */
function drawTotalsAndBank(w, d, profile, { showPaid }) {
  const { doc } = w;
  const rows = [['Subtotal', m2(d.subtotal)]];
  if (d.discount > 0) {
    const pct = d.discount_type === 'percent' ? ` (${round2(d.discount_value)}%)` : '';
    rows.push([`Discount${pct}`, `-${m2(d.discount)}`]);
  }
  if (d.tax_rate > 0) rows.push([`SST / Tax (${round2(d.tax_rate)}%)`, m2(d.tax)]);

  const paid = Number(d.amount_paid) || 0;
  const hasBank = profile.bank_name || profile.bank_account_no || profile.bank_account_name;
  const totalsH = rows.length * 16 + 30 + (showPaid && paid > 0 ? 44 : 0);
  const bankH = hasBank ? 78 : 0;
  w.ensure(Math.max(totalsH, bankH) + 10);

  const startY = w.y;
  const tx = w.x1 - 220;

  rows.forEach(([label, value]) => {
    w.font('normal', 9.5, C.slate);
    w.text(clean(label), tx, w.y);
    w.font('normal', 9.5, C.ink);
    w.text(value, w.x1 - 8, w.y, { align: 'right' });
    w.y += 16;
  });

  doc.setFillColor(...C.green900);
  doc.rect(tx - 8, w.y - 11, 228, 24, 'F');
  w.font('bold', 10.5, C.white);
  w.text('TOTAL', tx, w.y + 5);
  w.text(rm(d.total), w.x1 - 8, w.y + 5, { align: 'right' });
  w.y += 30;

  if (showPaid && paid > 0) {
    w.font('normal', 9.5, C.slate);
    w.text('Amount Paid', tx, w.y);
    w.font('normal', 9.5, C.ink);
    w.text(`-${m2(paid)}`, w.x1 - 8, w.y, { align: 'right' });
    w.y += 18;
    w.font('bold', 10.5, balanceOf(d) > 0 ? C.red : C.green700);
    w.text('BALANCE DUE', tx, w.y);
    w.text(rm(balanceOf(d)), w.x1 - 8, w.y, { align: 'right' });
    w.y += 22;
  }

  if (hasBank) {
    const bw = w.cw - 250;
    doc.setFillColor(...C.light);
    doc.setDrawColor(...C.border);
    doc.setLineWidth(0.5);
    doc.roundedRect(w.x0, startY - 11, bw, 70, 4, 4, 'FD');
    w.font('bold', 8, C.green700);
    w.text('PAYMENT DETAILS', w.x0 + 12, startY + 4);
    let by = startY + 20;
    [
      ['Bank', profile.bank_name],
      ['Account No.', profile.bank_account_no],
      ['Account Name', profile.bank_account_name],
    ].forEach(([label, value]) => {
      if (!value) return;
      w.font('normal', 8.5, C.slate);
      w.text(label, w.x0 + 12, by);
      w.font('bold', 9, C.ink);
      w.text(w.lines(value, bw - 100)[0] || '', w.x0 + 88, by);
      by += 14;
    });
    w.y = Math.max(w.y, startY - 11 + 70 + 14);
  }
  w.y += 6;
}

function drawNotes(w, label, notes) {
  const t = clean(notes).trim();
  if (!t) return;
  w.font('normal', 8.5);
  const lines = w.lines(t, w.cw);
  w.ensure(Math.min(lines.length, 4) * 12 + 22);
  w.font('bold', 8, C.green700);
  w.text(clean(label), w.x0, w.y);
  w.y += 13;
  w.font('normal', 8.5, C.slate);
  lines.forEach((line) => {
    w.ensure(12);
    w.text(line, w.x0, w.y);
    w.y += w.lineH(8.5);
  });
  w.y += 10;
}

function drawPaymentsTable(w, payments) {
  if (!payments?.length) return;
  w.ensure(40 + payments.length * 14);
  w.font('bold', 8, C.green700);
  w.text('PAYMENTS RECEIVED', w.x0, w.y);
  w.y += 14;
  payments.forEach((p) => {
    w.ensure(14);
    w.font('normal', 8.5, C.slate);
    w.text(fmtDateDots(p.paid_at), w.x0, w.y);
    w.text(clean(p.receipt_number || '-'), w.x0 + 70, w.y);
    w.text(clean(PAYMENT_METHODS_EN[p.method] || p.method), w.x0 + 150, w.y);
    w.text(clean(p.reference || ''), w.x0 + 270, w.y);
    w.font('bold', 8.5, C.ink);
    w.text(rm(p.amount), w.x1 - 8, w.y, { align: 'right' });
    w.y += 14;
  });
  w.y += 8;
}

function drawSignature(w, profile) {
  w.ensure(86);
  const { doc } = w;
  const y = Math.max(w.y + 50, w.y);
  if (profile.signature_data) w.image(profile.signature_data, w.x0, y - 46, 150, 44);
  doc.setDrawColor(...C.slate400);
  doc.setLineWidth(0.6);
  doc.line(w.x0, y, w.x0 + 180, y);
  w.font('bold', 8.5, C.ink);
  w.text(clean(profile.signer_name || 'Authorised Signature'), w.x0, y + 12);
  w.font('normal', 7.5, C.slate);
  w.text(clean(profile.name || ''), w.x0, y + 23);

  w.font('bold', 10, C.green700);
  w.text('Thank you for your business!', w.x1, y + 12, { align: 'right' });
  w.y = y + 36;
}

/* ------------------------------------------------------------------ */
/* Public builders                                                     */
/* ------------------------------------------------------------------ */

/**
 * @param {'invoice'|'quotation'} kind
 * @param {object} d   document row (snake_case, items array)
 * @param {object} profile resolved business profile
 */
export function buildDocumentPDF(kind, d, profile) {
  const isInvoice = kind === 'invoice';
  const number = isInvoice ? d.invoice_number : d.quote_number;
  const w = new Writer({ docLabel: isInvoice ? 'Invoice' : 'Quotation', number });

  const metaRows = isInvoice
    ? [['Invoice No.', number], ['Date Issued', fmtDateDots(d.issue_date)], ['Due Date', fmtDateDots(d.due_date)]]
    : [['Quotation No.', number], ['Date', fmtDateDots(d.issue_date)], ['Valid Until', fmtDateDots(d.valid_until)]];

  let stamp = null;
  if (isInvoice && d.status === 'paid') stamp = { text: 'PAID', color: C.green700 };
  if (isInvoice && d.status === 'cancelled') stamp = { text: 'CANCELLED', color: C.red };

  drawHeader(w, profile, { title: isInvoice ? 'INVOICE' : 'QUOTATION', metaRows, stamp });

  const balance = balanceOf(d);
  drawPartyAndAmount(w, {
    partyLabel: isInvoice ? 'BILL TO' : 'PREPARED FOR',
    doc: d,
    amountLabel: isInvoice ? (d.amount_paid > 0 ? 'BALANCE DUE' : 'TOTAL DUE') : 'QUOTED TOTAL',
    amount: isInvoice ? balance : d.total,
    amountSub: isInvoice
      ? (d.due_date ? `Please pay by ${fmtDateDots(d.due_date)}` : '')
      : (d.valid_until ? `Valid until ${fmtDateDots(d.valid_until)}` : ''),
  });

  drawSubject(w, d.title);
  drawItems(w, d.items || []);
  drawTotalsAndBank(w, d, profile, { showPaid: isInvoice });
  if (isInvoice) drawPaymentsTable(w, d.payments);
  drawNotes(w, isInvoice ? 'NOTES & PAYMENT TERMS' : 'TERMS & CONDITIONS', d.notes);
  drawSignature(w, profile);
  w.footers(`This is a computer-generated ${isInvoice ? 'invoice' : 'quotation'}. No physical signature is required.`);

  return { pdf: w.doc, filename: `${safeFilename(number)}${d.title ? `_${safeFilename(d.title)}` : ''}.pdf` };
}

export function buildReceiptPDF(payment, invoice, profile) {
  const w = new Writer({ docLabel: 'Receipt', number: payment.receipt_number });
  drawHeader(w, profile, {
    title: 'OFFICIAL RECEIPT',
    metaRows: [['Receipt No.', payment.receipt_number], ['Date', fmtDateDots(payment.paid_at)]],
  });

  drawPartyAndAmount(w, {
    partyLabel: 'RECEIVED FROM',
    doc: invoice,
    amountLabel: 'AMOUNT RECEIVED',
    amount: payment.amount,
    amountSub: PAYMENT_METHODS_EN[payment.method] || '',
  });

  const { doc } = w;
  w.font('italic', 9, C.slate);
  const words = w.lines(`Ringgit Malaysia: ${amountInWords(payment.amount)} Only`, w.cw);
  w.text(words, w.x0, w.y);
  w.y += words.length * w.lineH(9) + 12;

  const rows = [
    ['Payment For', `Invoice ${invoice.invoice_number}${invoice.title ? ` - ${invoice.title}` : ''}`],
    ['Payment Method', PAYMENT_METHODS_EN[payment.method] || payment.method],
    ['Reference', payment.reference || '-'],
    ['Invoice Total', rm(invoice.total)],
    ['Total Paid to Date', rm(invoice.amount_paid)],
    ['Balance Remaining', rm(balanceOf(invoice))],
  ];
  if (payment.notes) rows.splice(3, 0, ['Notes', payment.notes]);

  doc.setDrawColor(...C.border);
  doc.setLineWidth(0.5);
  rows.forEach(([label, value], i) => {
    const lines = w.lines(value, w.cw - 160);
    const h = Math.max(1, lines.length) * w.lineH(9.5) + 10;
    w.ensure(h);
    if (i % 2 === 0) {
      doc.setFillColor(...C.light);
      doc.rect(w.x0, w.y, w.cw, h, 'F');
    }
    w.font('normal', 9, C.slate);
    w.text(label, w.x0 + 10, w.y + 14);
    w.font(i >= rows.length - 1 ? 'bold' : 'normal', 9.5, C.ink);
    w.text(lines, w.x0 + 150, w.y + 14);
    w.y += h;
  });
  w.y += 16;

  if (balanceOf(invoice) <= 0) {
    w.font('bold', 11, C.green700);
    w.text('PAID IN FULL', w.x0, w.y + 4);
    w.y += 20;
  }

  drawSignature(w, profile);
  w.footers('This is a computer-generated receipt. No physical signature is required.');
  return { pdf: w.doc, filename: `${safeFilename(payment.receipt_number)}_${safeFilename(invoice.invoice_number)}.pdf` };
}

/* ------------------------------------------------------------------ */
/* Output helpers                                                      */
/* ------------------------------------------------------------------ */

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Returns false when the browser blocked the new tab (e.g. iOS after an async save). */
export function downloadPDF({ pdf, filename }) {
  const blob = pdf.output('blob');
  if (isIOS()) {
    // iOS Safari ignores the download attribute for blobs; open it so the user can Share/Save.
    const url = URL.createObjectURL(blob);
    const win = window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 300000);
    return !!win;
  }
  downloadBlob(blob, filename);
  return true;
}

/** Fallback when the browser blocked opening/sharing after the save: one more tap gives it a fresh gesture. */
export function offerPDF(built, text) {
  const url = pdfURL(built);
  modal({
    title: 'PDF sedia',
    body: html`
      <p class="confirm-text">${built.filename}</p>
      <div class="side-actions">
        ${text ? html`<button type="button" class="btn btn-primary btn-block" id="offer-share">Kongsi PDF</button>` : ''}
        <a class="btn ${text ? 'btn-secondary' : 'btn-primary'} btn-block" href="${url}" target="_blank" rel="noopener" download="${built.filename}">Buka PDF</a>
      </div>`.toString(),
    hideSubmit: true,
    cancelLabel: 'Tutup',
    onOpen: (dlg, close) => {
      dlg.querySelector('#offer-share')?.addEventListener('click', async () => {
        try {
          await sharePDF(built, text);
          close();
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    },
  }).then(() => setTimeout(() => URL.revokeObjectURL(url), 60000));
}

export function canSharePDF() {
  try {
    const f = new File([new Blob(['x'], { type: 'application/pdf' })], 'x.pdf', { type: 'application/pdf' });
    return !!navigator.canShare?.({ files: [f] });
  } catch {
    return false;
  }
}

export async function sharePDF({ pdf, filename }, text) {
  const file = new File([pdf.output('blob')], filename, { type: 'application/pdf' });
  try {
    await navigator.share({ files: [file], text, title: filename });
    return true;
  } catch (err) {
    if (err.name === 'AbortError') return false;
    throw err;
  }
}

export function pdfURL({ pdf }) {
  return URL.createObjectURL(pdf.output('blob'));
}

/* ------------------------------------------------------------------ */
/* Amount in words (for receipts)                                      */
/* ------------------------------------------------------------------ */

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function under1000(n) {
  const parts = [];
  if (n >= 100) {
    parts.push(`${ONES[Math.floor(n / 100)]} Hundred`);
    n %= 100;
  }
  if (n >= 20) {
    parts.push(TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : ''));
  } else if (n > 0) {
    parts.push(ONES[n]);
  }
  return parts.join(' ');
}

export function amountInWords(amount) {
  const total = Math.round((Number(amount) || 0) * 100);
  let ringgit = Math.floor(total / 100);
  const sen = total % 100;
  if (ringgit === 0 && sen === 0) return 'Zero';
  const scales = ['', 'Thousand', 'Million', 'Billion'];
  const chunks = [];
  let i = 0;
  while (ringgit > 0) {
    const c = ringgit % 1000;
    if (c) chunks.unshift(`${under1000(c)}${scales[i] ? ` ${scales[i]}` : ''}`);
    ringgit = Math.floor(ringgit / 1000);
    i++;
  }
  let out = chunks.join(' ');
  if (sen) out += `${out ? ' and ' : ''}Cents ${under1000(sen)}`;
  return out;
}
