// public/js/views/payments.js — every payment received, with receipts and CSV export

import { api, getSettings, resolveProfile } from '../api.js';
import { $, html, money, fmtDate, todayISO, normalizeSearch, debounce, toCSV, downloadBlob, monthKey, monthLabel, toast, confirmDialog } from '../util.js';
import { PAYMENT_METHODS } from '../status.js';
import { buildReceiptPDF, downloadPDF, offerPDF } from '../pdf.js';
import { hydrateIcons } from '../main.js';

export async function render(el) {
  const [payments, settings] = await Promise.all([api.get('payments'), getSettings()]);
  const today = todayISO();
  const months = [...new Set(payments.map((p) => monthKey(p.paid_at)).filter(Boolean))].sort().reverse();
  const state = { q: '', month: '', method: '' };

  el.innerHTML = html`
    <div class="page">
      <header class="page-header">
        <div>
          <h1>Bayaran &amp; Resit</h1>
          <p class="muted" id="pay-summary"></p>
        </div>
        <div class="page-actions">
          <button type="button" class="btn btn-ghost" id="pay-csv" data-icon="export">CSV</button>
        </div>
      </header>

      <div class="toolbar card">
        <label class="search"><span class="sr-only">Cari</span>
          <input type="search" id="p-q" placeholder="Cari pelanggan, no. invois atau resit…">
        </label>
        <select id="p-month" aria-label="Bulan">
          <option value="">Semua bulan</option>
          ${months.map((m) => html`<option value="${m}">${monthLabel(m)}</option>`)}
        </select>
        <select id="p-method" aria-label="Kaedah">
          <option value="">Semua kaedah</option>
          ${Object.entries(PAYMENT_METHODS).map(([v, l]) => html`<option value="${v}">${l}</option>`)}
        </select>
      </div>

      <div class="card table-card">
        <table class="table">
          <thead><tr><th>Tarikh</th><th>Resit</th><th>Pelanggan / Invois</th><th>Kaedah</th><th class="num">Jumlah</th><th></th></tr></thead>
          <tbody id="p-rows"></tbody>
        </table>
        <div class="empty" id="p-empty" hidden></div>
      </div>
    </div>`;

  function list() {
    const q = normalizeSearch(state.q);
    return payments.filter((p) =>
      (!state.month || monthKey(p.paid_at) === state.month) &&
      (!state.method || p.method === state.method) &&
      (!q || normalizeSearch(`${p.client_name} ${p.invoice_number} ${p.receipt_number} ${p.reference}`).includes(q)));
  }

  function draw() {
    const rows = list();
    const sum = rows.reduce((s, p) => s + p.amount, 0);
    const thisMonth = payments.filter((p) => monthKey(p.paid_at) === monthKey(today)).reduce((s, p) => s + p.amount, 0);
    $('#pay-summary', el).textContent = `${rows.length} bayaran · ${money(sum)} · Bulan ini ${money(thisMonth)}`;
    const empty = $('#p-empty', el);
    if (!rows.length) {
      $('#p-rows', el).innerHTML = '';
      empty.hidden = false;
      empty.innerHTML = payments.length
        ? 'Tiada bayaran sepadan.'
        : 'Belum ada bayaran. Buka mana-mana invois dan tekan <strong>Rekod</strong> di panel Bayaran untuk merekod deposit atau bayaran penuh.';
      return;
    }
    empty.hidden = true;
    $('#p-rows', el).innerHTML = rows.map((p) => html`
      <tr>
        <td data-label="Tarikh">${fmtDate(p.paid_at)}</td>
        <td data-label="Resit">${p.receipt_number || '—'}</td>
        <td data-label="Pelanggan" class="cell-main">
          <span class="cell-title">${p.client_name || '—'}</span>
          <a class="cell-sub" href="#/invoices/${p.invoice_id}">${p.invoice_number || 'Invois'}${p.invoice_title ? ` · ${p.invoice_title}` : ''}</a>
        </td>
        <td data-label="Kaedah">${PAYMENT_METHODS[p.method] || p.method}${p.reference ? html`<small class="cell-sub muted">${p.reference}</small>` : ''}</td>
        <td data-label="Jumlah" class="num amount-in"><strong>${money(p.amount)}</strong></td>
        <td class="row-actions">
          ${p.receipt_number ? html`<button type="button" class="btn btn-ghost btn-sm" data-receipt="${p.id}" data-icon="receipt">Resit</button>` : ''}
          <button type="button" class="btn btn-ghost btn-sm text-danger" data-del="${p.id}" aria-label="Padam bayaran" data-icon="trash"></button>
        </td>
      </tr>`.toString()).join('');
    hydrateIcons($('#p-rows', el));
  }

  $('#p-rows', el).addEventListener('click', async (e) => {
    const rb = e.target.closest('[data-receipt]');
    const db = e.target.closest('[data-del]');
    if (rb) {
      const p = payments.find((x) => x.id === rb.dataset.receipt);
      try {
        const inv = await api.get(`invoices/${p.invoice_id}`);
        const built = buildReceiptPDF(p, inv, resolveProfile(settings, inv.niche));
        if (!downloadPDF(built)) offerPDF(built);
      } catch (err) {
        toast(err.message, 'error');
      }
    }
    if (db) {
      const p = payments.find((x) => x.id === db.dataset.del);
      const ok = await confirmDialog(`Padam bayaran ${money(p.amount)} daripada ${p.client_name || 'pelanggan'} (${p.invoice_number})? Baki invois akan dikira semula.`, { danger: true, okLabel: 'Padam' });
      if (!ok) return;
      try {
        await api.del(`payments/${p.id}`);
        payments.splice(payments.indexOf(p), 1);
        toast('Bayaran dipadam.');
        draw();
      } catch (err) {
        toast(err.message, 'error');
      }
    }
  });

  $('#p-q', el).addEventListener('input', debounce((e) => { state.q = e.target.value; draw(); }, 150));
  $('#p-month', el).addEventListener('change', (e) => { state.month = e.target.value; draw(); });
  $('#p-method', el).addEventListener('change', (e) => { state.method = e.target.value; draw(); });
  $('#pay-csv', el).addEventListener('click', () => {
    const rows = list().map((p) => [p.paid_at, p.receipt_number, p.client_name, p.invoice_number, p.invoice_title, PAYMENT_METHODS[p.method] || p.method, p.reference, p.amount.toFixed(2), p.notes]);
    const csv = toCSV([['Tarikh', 'No. Resit', 'Pelanggan', 'No. Invois', 'Perkara', 'Kaedah', 'Rujukan', 'Jumlah', 'Catatan'], ...rows]);
    downloadBlob(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }), `bayaran-${today}.csv`);
  });

  hydrateIcons(el);
  draw();
}
