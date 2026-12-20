// public/js/status.js — document status labels and derived states (overdue / expired)

import { html, todayISO, daysBetween } from './util.js';

export const INVOICE_STATUS = {
  draft: { label: 'Draf', tone: 'muted' },
  sent: { label: 'Belum Bayar', tone: 'info' },
  partial: { label: 'Bayaran Separa', tone: 'warn' },
  paid: { label: 'Dibayar', tone: 'success' },
  overdue: { label: 'Tertunggak', tone: 'danger' },
  cancelled: { label: 'Dibatalkan', tone: 'muted' },
};

export const QUOTE_STATUS = {
  draft: { label: 'Draf', tone: 'muted' },
  sent: { label: 'Dihantar', tone: 'info' },
  accepted: { label: 'Diterima', tone: 'success' },
  converted: { label: 'Jadi Invois', tone: 'success' },
  rejected: { label: 'Ditolak', tone: 'danger' },
  expired: { label: 'Luput', tone: 'warn' },
};

export const PAYMENT_METHODS = {
  bank: 'Pindahan Bank',
  cash: 'Tunai',
  card: 'Kad',
  cheque: 'Cek',
  ewallet: 'e-Wallet / DuitNow QR',
  other: 'Lain-lain',
};

export const PAYMENT_METHODS_EN = {
  bank: 'Bank Transfer',
  cash: 'Cash',
  card: 'Card',
  cheque: 'Cheque',
  ewallet: 'e-Wallet / DuitNow QR',
  other: 'Other',
};

export function balanceOf(inv) {
  return Math.max(0, Math.round(((inv.total || 0) - (inv.amount_paid || 0)) * 100) / 100);
}

export function invoiceState(inv, today = todayISO()) {
  if ((inv.status === 'sent' || inv.status === 'partial') && inv.due_date && inv.due_date < today) return 'overdue';
  return inv.status || 'draft';
}

export function quoteState(q, today = todayISO()) {
  if (q.converted_invoice_id) return 'converted';
  if ((q.status === 'sent' || q.status === 'draft') && q.valid_until && q.valid_until < today) return 'expired';
  return q.status || 'draft';
}

export function badge(kind, state) {
  const map = kind === 'invoice' ? INVOICE_STATUS : QUOTE_STATUS;
  const s = map[state] || { label: state, tone: 'muted' };
  return html`<span class="badge badge-${s.tone}">${s.label}</span>`;
}

export function dueHint(inv, today = todayISO()) {
  if (!inv.due_date || !['sent', 'partial'].includes(inv.status)) return '';
  const d = daysBetween(today, inv.due_date);
  if (d < 0) return `Lewat ${-d} hari`;
  if (d === 0) return 'Tamat hari ini';
  return `${d} hari lagi`;
}
