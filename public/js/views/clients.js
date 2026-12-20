// public/js/views/clients.js — client directory and client detail (history, balance)

import { api, getClients, invalidate } from '../api.js';
import { $, html, raw, money, fmtDate, todayISO, normalizeSearch, debounce, toast, modal, confirmDialog, waPhone } from '../util.js';
import { invoiceState, quoteState, balanceOf, badge } from '../status.js';
import { hydrateIcons } from '../main.js';

function clientForm(c = {}) {
  return html`
    <label class="field"><span>Nama Pelanggan / Organisasi</span>
      <input name="name" value="${c.name || ''}" required autofocus>
    </label>
    <div class="form-grid cols-2">
      <label class="field"><span>Telefon</span><input type="tel" name="phone" value="${c.phone || ''}" placeholder="012-345 6789"></label>
      <label class="field"><span>Emel</span><input type="email" name="email" value="${c.email || ''}"></label>
    </div>
    <label class="field"><span>Alamat</span><textarea name="address" rows="3">${c.address || ''}</textarea></label>
    <label class="field"><span>Catatan dalaman <small class="muted">(tidak dicetak)</small></span><textarea name="notes" rows="2" placeholder="cth: PIC, saiz kegemaran, syarat khas…">${c.notes || ''}</textarea></label>`.toString();
}

const readForm = (f) => ({
  name: f.name.value.trim(),
  phone: f.phone.value.trim(),
  email: f.email.value.trim(),
  address: f.address.value.trim(),
  notes: f.notes.value.trim(),
});

export async function render(el, { id }) {
  if (id) return renderDetail(el, id);

  const clients = await getClients(true);
  let q = '';

  el.innerHTML = html`
    <div class="page">
      <header class="page-header">
        <div><h1>Pelanggan</h1><p class="muted">${clients.length} pelanggan</p></div>
        <div class="page-actions"><button type="button" class="btn btn-primary" id="c-add" data-icon="plus">Pelanggan Baru</button></div>
      </header>
      <div class="toolbar card">
        <label class="search"><span class="sr-only">Cari</span><input type="search" id="c-q" placeholder="Cari nama, telefon atau emel…"></label>
      </div>
      <div class="card table-card">
        <table class="table">
          <thead><tr><th>Pelanggan</th><th>Hubungi</th><th class="num">Invois</th><th class="num">Jumlah Dibil</th><th class="num">Belum Bayar</th><th>Terakhir</th></tr></thead>
          <tbody id="c-rows"></tbody>
        </table>
        <div class="empty" id="c-empty" hidden></div>
      </div>
    </div>`;

  function draw() {
    const nq = normalizeSearch(q);
    const rows = clients.filter((c) => !nq || normalizeSearch(`${c.name} ${c.phone} ${c.email} ${c.address}`).includes(nq));
    $('#c-empty', el).hidden = rows.length > 0;
    $('#c-empty', el).textContent = clients.length ? 'Tiada pelanggan sepadan.' : 'Belum ada pelanggan. Pelanggan ditambah automatik bila anda simpan invois.';
    $('#c-rows', el).innerHTML = rows.map((c) => html`
      <tr data-id="${c.id}" tabindex="0">
        <td data-label="Pelanggan" class="cell-main"><span class="cell-title">${c.name}</span><small class="cell-sub muted">${(c.address || '').split('\n')[0]}</small></td>
        <td data-label="Hubungi">${c.phone || '—'}${c.email ? html`<small class="cell-sub muted">${c.email}</small>` : ''}</td>
        <td data-label="Invois" class="num">${c.invoice_count || 0}</td>
        <td data-label="Jumlah Dibil" class="num">${money(c.total_billed)}</td>
        <td data-label="Belum Bayar" class="num ${c.outstanding > 0 ? 'text-danger' : ''}"><strong>${c.outstanding > 0 ? money(c.outstanding) : '—'}</strong></td>
        <td data-label="Terakhir">${fmtDate(c.last_invoice)}</td>
      </tr>`.toString()).join('');
  }

  $('#c-rows', el).addEventListener('click', (e) => {
    const tr = e.target.closest('tr');
    if (tr) location.hash = `#/clients/${tr.dataset.id}`;
  });
  $('#c-rows', el).addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.closest('tr')) location.hash = `#/clients/${e.target.closest('tr').dataset.id}`;
  });
  $('#c-q', el).addEventListener('input', debounce((e) => { q = e.target.value; draw(); }, 150));
  $('#c-add', el).addEventListener('click', async () => {
    const created = await modal({
      title: 'Pelanggan Baru',
      body: clientForm(),
      onSubmit: (f) => api.post('clients', readForm(f)),
    });
    if (created) {
      invalidate('clients');
      toast('Pelanggan ditambah.');
      location.hash = `#/clients/${created.id}`;
    }
  });

  hydrateIcons(el);
  draw();
}

async function renderDetail(el, id) {
  const c = await api.get(`clients/${id}`);
  const today = todayISO();
  const live = c.invoices.filter((i) => !['draft', 'cancelled'].includes(i.status));
  const billed = live.reduce((s, i) => s + i.total, 0);
  const paid = c.payments.reduce((s, p) => s + p.amount, 0);
  const outstanding = live.filter((i) => ['sent', 'partial'].includes(i.status)).reduce((s, i) => s + balanceOf(i), 0);
  const phone = waPhone(c.phone);

  el.innerHTML = html`
    <div class="page">
      <header class="page-header">
        <div>
          <a class="back-link" href="#/clients" data-icon="back">Pelanggan</a>
          <h1>${c.name}</h1>
          <p class="muted">${[c.phone, c.email].filter(Boolean).join(' · ') || 'Tiada maklumat hubungan'}</p>
        </div>
        <div class="page-actions">
          ${phone ? html`<a class="btn btn-whatsapp" href="https://wa.me/${phone}" target="_blank" rel="noopener" data-icon="whatsapp">WhatsApp</a>` : ''}
          <a class="btn btn-secondary" href="#/quotations/new?client=${c.id}" data-icon="quote">Sebut Harga</a>
          <a class="btn btn-primary" href="#/invoices/new?client=${c.id}" data-icon="plus">Invois</a>
        </div>
      </header>

      <section class="kpis kpis-3">
        <div class="kpi"><span class="kpi-label">Jumlah Dibil</span><strong class="kpi-value">${money(billed)}</strong><span class="kpi-sub">${live.length} invois</span></div>
        <div class="kpi kpi-success"><span class="kpi-label">Diterima</span><strong class="kpi-value">${money(paid)}</strong><span class="kpi-sub">${c.payments.length} bayaran</span></div>
        <div class="kpi ${outstanding > 0 ? 'kpi-danger' : ''}"><span class="kpi-label">Belum Bayar</span><strong class="kpi-value">${money(outstanding)}</strong><span class="kpi-sub">&nbsp;</span></div>
      </section>

      <div class="grid-2 grid-2-wide">
        <div>
          <section class="card">
            <header class="card-header"><h2>Invois</h2></header>
            ${c.invoices.length ? html`<ul class="mini-list">
              ${c.invoices.map((i) => html`
                <li><a href="#/invoices/${i.id}">
                  <span class="mini-main"><span><strong>${i.invoice_number}</strong> ${i.title ? html`<span class="muted">· ${i.title}</span>` : ''}</span><small class="muted">${fmtDate(i.issue_date)}</small></span>
                  <span class="mini-side"><strong>${money(i.total)}</strong>${badge('invoice', invoiceState(i, today))}</span>
                </a></li>`)}
            </ul>` : html`<p class="empty-inline">Tiada invois.</p>`}
          </section>
          <section class="card">
            <header class="card-header"><h2>Sebut Harga</h2></header>
            ${c.quotations.length ? html`<ul class="mini-list">
              ${c.quotations.map((q) => html`
                <li><a href="#/quotations/${q.id}">
                  <span class="mini-main"><span><strong>${q.quote_number}</strong> ${q.title ? html`<span class="muted">· ${q.title}</span>` : ''}</span><small class="muted">${fmtDate(q.issue_date)}</small></span>
                  <span class="mini-side"><strong>${money(q.total)}</strong>${badge('quotation', quoteState(q, today))}</span>
                </a></li>`)}
            </ul>` : html`<p class="empty-inline">Tiada sebut harga.</p>`}
          </section>
        </div>

        <section class="card form-card">
          <h2 class="card-title">Maklumat Pelanggan</h2>
          <form id="c-form" novalidate>${raw(clientForm(c))}
            <div class="form-actions">
              <button type="button" class="btn btn-ghost text-danger" id="c-del" data-icon="trash">Padam</button>
              <button type="submit" class="btn btn-primary">Simpan</button>
            </div>
          </form>
          <p class="muted small">Perubahan di sini digunakan untuk dokumen baru. Invois lama kekal dengan butiran asal.</p>
        </section>
      </div>
    </div>`;

  const f = $('#c-form', el);
  f.querySelector('[name=name]').removeAttribute('autofocus');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!f.reportValidity()) return;
    try {
      await api.put(`clients/${id}`, readForm(f));
      invalidate('clients');
      toast('Maklumat pelanggan disimpan.');
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  $('#c-del', el).addEventListener('click', async () => {
    const ok = await confirmDialog(`Padam pelanggan "${c.name}"? Invois dan sebut harga sedia ada tidak akan dipadam.`, { danger: true, okLabel: 'Padam' });
    if (!ok) return;
    await api.del(`clients/${id}`);
    invalidate('clients');
    toast('Pelanggan dipadam.');
    location.hash = '#/clients';
  });

  hydrateIcons(el);
}
