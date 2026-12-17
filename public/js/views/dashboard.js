// public/js/views/dashboard.js — business overview

import { api } from '../api.js';
import { html, money, moneyShort, todayISO, monthKey, monthLabel, fmtDate, addDays, MONTHS_FULL } from '../util.js';
import { invoiceState, quoteState, balanceOf, badge, dueHint } from '../status.js';
import { nicheLabel } from '../catalog.js';

export async function render(el) {
  const [invoices, quotations, payments] = await Promise.all([
    api.get('invoices'),
    api.get('quotations'),
    api.get('payments'),
  ]);

  const today = todayISO();
  const thisMonth = monthKey(today);
  const thisYear = today.slice(0, 4);
  const live = invoices.filter((i) => i.status !== 'draft' && i.status !== 'cancelled');

  const unpaid = live.filter((i) => ['sent', 'partial'].includes(i.status));
  const overdue = unpaid.filter((i) => invoiceState(i, today) === 'overdue');
  const outstanding = unpaid.reduce((s, i) => s + balanceOf(i), 0);
  const overdueSum = overdue.reduce((s, i) => s + balanceOf(i), 0);

  const collectedMonth = payments.filter((p) => monthKey(p.paid_at) === thisMonth).reduce((s, p) => s + p.amount, 0);
  const billedMonth = live.filter((i) => monthKey(i.issue_date) === thisMonth).reduce((s, i) => s + i.total, 0);
  const billedYear = live.filter((i) => (i.issue_date || '').startsWith(thisYear)).reduce((s, i) => s + i.total, 0);
  const collectedYear = payments.filter((p) => (p.paid_at || '').startsWith(thisYear)).reduce((s, p) => s + p.amount, 0);

  const openQuotes = quotations.filter((q) => ['sent', 'draft'].includes(quoteState(q, today)));
  const openQuoteSum = openQuotes.reduce((s, q) => s + q.total, 0);

  // Last 12 months: billed vs collected
  const months = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(`${today.slice(0, 7)}-01T00:00:00`);
    d.setMonth(d.getMonth() - i);
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  const billedBy = Object.fromEntries(months.map((m) => [m, 0]));
  const collectedBy = Object.fromEntries(months.map((m) => [m, 0]));
  live.forEach((i) => { const k = monthKey(i.issue_date); if (k in billedBy) billedBy[k] += i.total; });
  payments.forEach((p) => { const k = monthKey(p.paid_at); if (k in collectedBy) collectedBy[k] += p.amount; });
  const maxBar = Math.max(1, ...months.map((m) => Math.max(billedBy[m], collectedBy[m])));

  // Action list: overdue first, then due within 7 days
  const soon = addDays(today, 7);
  const action = unpaid
    .filter((i) => i.due_date && i.due_date <= soon)
    .sort((a, b) => (a.due_date || '').localeCompare(b.due_date || ''))
    .slice(0, 8);
  const drafts = invoices.filter((i) => i.status === 'draft').slice(0, 5);

  // Top clients this year (by billed amount)
  const byClient = new Map();
  live.filter((i) => (i.issue_date || '').startsWith(thisYear)).forEach((i) => {
    const key = i.client_id || i.client_name;
    const c = byClient.get(key) || { id: i.client_id, name: i.client_name, total: 0, count: 0 };
    c.total += i.total;
    c.count++;
    byClient.set(key, c);
  });
  const topClients = [...byClient.values()].sort((a, b) => b.total - a.total).slice(0, 5);

  // By category this year
  const byNiche = {};
  live.filter((i) => (i.issue_date || '').startsWith(thisYear)).forEach((i) => {
    byNiche[i.niche] = (byNiche[i.niche] || 0) + i.total;
  });
  const nicheRows = Object.entries(byNiche).sort((a, b) => b[1] - a[1]);
  const nicheMax = Math.max(1, ...nicheRows.map((r) => r[1]));

  const monthName = MONTHS_FULL[Number(today.slice(5, 7)) - 1];

  el.innerHTML = html`
    <div class="page">
      <header class="page-header">
        <div>
          <h1>Papan Pemuka</h1>
          <p class="muted">${fmtDate(today)} · Ringkasan perniagaan anda</p>
        </div>
        <div class="page-actions">
          <a class="btn btn-secondary" href="#/quotations/new" data-icon="quote">Sebut Harga</a>
          <a class="btn btn-primary" href="#/invoices/new" data-icon="plus">Invois Baru</a>
        </div>
      </header>

      <section class="kpis">
        <a class="kpi" href="#/invoices?status=unpaid">
          <span class="kpi-label">Belum Dibayar</span>
          <strong class="kpi-value">${money(outstanding)}</strong>
          <span class="kpi-sub">${unpaid.length} invois</span>
        </a>
        <a class="kpi ${overdue.length ? 'kpi-danger' : ''}" href="#/invoices?status=overdue">
          <span class="kpi-label">Tertunggak</span>
          <strong class="kpi-value">${money(overdueSum)}</strong>
          <span class="kpi-sub">${overdue.length ? `${overdue.length} invois lewat tarikh` : 'Tiada yang lewat 👍'}</span>
        </a>
        <a class="kpi kpi-success" href="#/payments">
          <span class="kpi-label">Diterima ${monthName}</span>
          <strong class="kpi-value">${money(collectedMonth)}</strong>
          <span class="kpi-sub">Jualan bulan ini ${money(billedMonth)}</span>
        </a>
        <a class="kpi" href="#/quotations?status=open">
          <span class="kpi-label">Sebut Harga Terbuka</span>
          <strong class="kpi-value">${money(openQuoteSum)}</strong>
          <span class="kpi-sub">${openQuotes.length} menunggu jawapan</span>
        </a>
      </section>

      <div class="grid-2">
        <section class="card">
          <header class="card-header">
            <h2>Jualan vs Kutipan (12 bulan)</h2>
            <div class="legend"><span class="dot dot-billed"></span>Invois <span class="dot dot-collected"></span>Diterima</div>
          </header>
          <div class="chart" role="img" aria-label="Carta jualan dan kutipan bulanan">
            ${months.map((m) => html`
              <div class="chart-col" title="${monthLabel(m)} — Invois ${money(billedBy[m])} · Diterima ${money(collectedBy[m])}">
                <div class="chart-bars">
                  <span class="bar bar-billed" style="height:${(billedBy[m] / maxBar) * 100}%"></span>
                  <span class="bar bar-collected" style="height:${(collectedBy[m] / maxBar) * 100}%"></span>
                </div>
                <span class="chart-label">${monthLabel(m).split(' ')[0]}</span>
              </div>`)}
          </div>
          <div class="chart-foot">
            <div><span class="muted">Jualan ${thisYear}</span><strong>${money(billedYear)}</strong></div>
            <div><span class="muted">Diterima ${thisYear}</span><strong>${money(collectedYear)}</strong></div>
          </div>
        </section>

        <section class="card">
          <header class="card-header">
            <h2>Perlu Tindakan</h2>
            <a href="#/invoices?status=unpaid" class="link">Semua</a>
          </header>
          ${action.length || drafts.length ? html`
            <ul class="mini-list">
              ${action.map((i) => html`
                <li><a href="#/invoices/${i.id}">
                  <span class="mini-main"><span><strong>${i.invoice_number}</strong> ${i.title ? html`<span class="muted">· ${i.title}</span>` : ''}</span><small>${i.client_name}</small></span>
                  <span class="mini-side"><strong>${money(balanceOf(i))}</strong>${badge('invoice', invoiceState(i, today))} <small class="muted">${dueHint(i, today)}</small></span>
                </a></li>`)}
              ${drafts.map((i) => html`
                <li><a href="#/invoices/${i.id}">
                  <span class="mini-main"><span><strong>${i.invoice_number}</strong> ${i.title ? html`<span class="muted">· ${i.title}</span>` : ''}</span><small>${i.client_name}</small></span>
                  <span class="mini-side"><strong>${money(i.total)}</strong>${badge('invoice', 'draft')} <small class="muted">belum dihantar</small></span>
                </a></li>`)}
            </ul>` : html`<p class="empty-inline">Semua invois terkawal. Tiada yang perlu dikejar minggu ini.</p>`}
        </section>
      </div>

      <div class="grid-3">
        <section class="card">
          <header class="card-header"><h2>Bayaran Terkini</h2><a href="#/payments" class="link">Semua</a></header>
          ${payments.length ? html`<ul class="mini-list">
            ${payments.slice(0, 6).map((p) => html`
              <li><a href="#/invoices/${p.invoice_id}">
                <span class="mini-main"><strong>${p.client_name || '—'}</strong><small class="muted">${fmtDate(p.paid_at)} · ${p.invoice_number || ''}</small></span>
                <span class="mini-side amount-in">+${money(p.amount)}</span>
              </a></li>`)}
          </ul>` : html`<p class="empty-inline">Belum ada bayaran direkodkan. Buka invois dan tekan <strong>Rekod Bayaran</strong>.</p>`}
        </section>

        <section class="card">
          <header class="card-header"><h2>Pelanggan Utama ${thisYear}</h2><a href="#/clients" class="link">Semua</a></header>
          ${topClients.length ? html`<ul class="mini-list">
            ${topClients.map((c) => html`
              <li><a href="${c.id ? `#/clients/${c.id}` : '#/clients'}">
                <span class="mini-main"><strong>${c.name}</strong><small class="muted">${c.count} invois</small></span>
                <span class="mini-side"><strong>${money(c.total)}</strong></span>
              </a></li>`)}
          </ul>` : html`<p class="empty-inline">Tiada data lagi tahun ini.</p>`}
        </section>

        <section class="card">
          <header class="card-header"><h2>Jualan ikut Kategori ${thisYear}</h2></header>
          ${nicheRows.length ? html`<ul class="hbar-list">
            ${nicheRows.map(([n, v]) => html`
              <li>
                <div class="hbar-top"><span>${nicheLabel(n)}</span><strong>${moneyShort(v)}</strong></div>
                <div class="hbar"><span style="width:${(v / nicheMax) * 100}%"></span></div>
              </li>`)}
          </ul>` : html`<p class="empty-inline">Tiada data lagi tahun ini.</p>`}
        </section>
      </div>
    </div>`;
}
