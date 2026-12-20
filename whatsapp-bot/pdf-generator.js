// Ported from app.js generatePDF() — Node.js version using jsPDF
const { jsPDF } = require("jspdf");
const { getBusiness } = require("./data");

// Uses jsPDF built-in Helvetica font — works for Malay (Latin script)
// To add custom fonts, load a base64-encoded .js font file from jsPDF font converter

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

function formatDatePDF(iso) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-");
  return `${d}.${m}.${y}`;
}

function drawBox(doc, x, y, w, h, fillRgb, borderRgb) {
  doc.setFillColor(...fillRgb);
  doc.setDrawColor(...borderRgb);
  doc.setLineWidth(0.5);
  doc.rect(x, y, w, h, "FD");
}

function generatePDFBuffer(invoiceData) {
  // Sanitize all inputs to prevent "e.replace is not a function" errors
  const data = {
    niche: String(invoiceData.niche || ""),
    invoiceNumber: String(invoiceData.invoiceNumber || ""),
    issueDate: String(invoiceData.issueDate || ""),
    dueDate: String(invoiceData.dueDate || ""),
    clientName: String(invoiceData.clientName || ""),
    clientEmail: String(invoiceData.clientEmail || ""),
    clientPhone: String(invoiceData.clientPhone || ""),
    clientAddress: String(invoiceData.clientAddress || ""),
    lineItems: (invoiceData.lineItems || []).map(item => ({
      description: String(item.description || ""),
      qty: Number(item.qty) || 0,
      rate: Number(item.rate) || 0,
      notes: String(item.notes || ""),
    })),
    taxRate: Number(invoiceData.taxRate) || 0,
    notes: String(invoiceData.notes || ""),
  };
  const business = getBusiness(data.niche);
  const subtotal = data.lineItems.reduce((sum, item) => sum + item.qty * item.rate, 0);
  const tax = subtotal * (data.taxRate / 100);
  const total = subtotal + tax;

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

  // Top green stripe
  doc.setFillColor(...green900);
  doc.rect(0, 0, pageW, 8, "F");

  // Business name
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(...green900);
  doc.text(business.name || "INVOICE", margin, y + 10);

  // Business details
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

  // INVOICE title right
  doc.setFont("helvetica", "bold");
  doc.setFontSize(28);
  doc.setTextColor(...green700);
  doc.text("INVOICE", pageW - margin, y + 8, { align: "right" });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(...green900);
  doc.text(`INVOICE NO. : ${data.invoiceNumber}`, pageW - margin, y + 30, { align: "right" });

  const ssmNo = business.ssmNo || "003629343-U";
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...slate);
  doc.text(`SSM: ${ssmNo}`, pageW - margin, y + 43, { align: "right" });

  y = Math.max(bizY, y + 60) + 10;

  // Date boxes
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

  // Total due box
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

  // Bill To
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

  // Table header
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

  // Line items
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

  // Totals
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

  // Notes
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

  // Bank info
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

  // Signature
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

  // Bottom stripe
  doc.setFillColor(...green900);
  doc.rect(0, pageH - 6, pageW, 6, "F");

  const pdfBuffer = Buffer.from(doc.output("arraybuffer"));
  return pdfBuffer;
}

module.exports = { generatePDFBuffer, formatMoney, formatMoneyPlain };