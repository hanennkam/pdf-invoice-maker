// public/js/views/editor.js — create / edit an invoice or quotation

import { api, getSettings, getClients, getItemHistory, resolveProfile, invalidate } from '../api.js';
import {
  $, $$, html, raw, money, round2, computeTotals, todayISO, addDays, fmtDate, toast, modal,
  confirmDialog, normalizeSearch, waPhone,
} from '../util.js';
import { NICHES, nicheLabel, servicesFor } from '../catalog.js';
import { invoiceState, quoteState, balanceOf, badge, dueHint, PAYMENT_METHODS } from '../status.js';
import { buildDocumentPDF, buildReceiptPDF, downloadPDF, sharePDF, canSharePDF, pdfURL, offerPDF } from '../pdf.js';
import { hydrateIcons, setHashSilently } from '../main.js';

const EMPTY_ITEM = { description: '', notes: '', qty: 1, rate: 0 };

export async function render(el, { kind, id, query }) {
  const isInv = kind === 'invoice';
  const path = isInv ? 'invoices' : 'quotations';
  const numCol = isInv ? 'invoice_number' : 'quote_number';
  const endCol = isInv ? 'due_date' : 'valid_until';

  const [settings, clients, history] = await Promise.all([getSettings(), getClients(), getItemHistory()]);
  const app = settings.app || {};

  /* ---------- Load or build the document ---------- */
  let doc;
  if (id) {
    doc = await api.get(`${path}/${id}`);
  } else {
    doc = await newDoc();
  }

  async function newDoc() {
    const today = todayISO();
    const niche = app.default_niche && NICHES[app.default_niche] ? app.default_niche : 'jersey';
    const base = {
      id: null,
      [numCol]: (await api.get(`next-number/${kind}`)).number,
      title: '',
      niche,
      client_id: null, client_name: '', client_email: '', client_phone: '', client_address: '',
      items: [{ ...EMPTY_ITEM }],
      discount_type: 'amount', discount_value: 0,
      tax_rate: Number(app.default_tax_rate) || 0,
      status: 'draft',
      issue_date: today,
      [endCol]: addDays(today, isInv ? app.default_due_days || 14 : app.default_valid_days || 30),
      notes: '',
      amount_paid: 0,
      payments: [],
    };

    if (query.dup) {
      const src = await api.get(`${path}/${query.dup}`).catch(() => null);
      if (src) {
        Object.assign(base, {
          title: src.title, niche: src.niche,
          client_id: src.client_id, client_name: src.client_name, client_email: src.client_email,
          client_phone: src.client_phone, client_address: src.client_address,
          items: src.items, discount_type: src.discount_type, discount_value: src.discount_value,
          tax_rate: src.tax_rate, notes: src.notes,
        });
      }
    }
    if (query.client) {
      const c = clients.find((x) => x.id === query.client);
      if (c) Object.assign(base, { client_id: c.id, client_name: c.name, client_email: c.email, client_phone: c.phone, client_address: c.address });
    }
    if (!base.notes) base.notes = defaultNotesFor(base.niche);
    return base;
  }

  function defaultNotesFor(niche) {
    const p = resolveProfile(settings, niche);
    return (isInv ? p.default_notes : p.quote_notes || p.default_notes) || '';
  }

  /* ---------- Render ---------- */
  let snapshot = '';

  function paint() {
    const isNew = !doc.id;
    const state = isInv ? invoiceState(doc) : quoteState(doc);
    const statusOptions = isInv
      ? [['draft', 'Draf'], ['sent', 'Dihantar / Belum Bayar'], ['cancelled', 'Dibatalkan']]
      : [['draft', 'Draf'], ['sent', 'Dihantar'], ['accepted', 'Diterima'], ['rejected', 'Ditolak']];
    const selStatus = isInv && ['paid', 'partial'].includes(doc.status) ? 'sent' : doc.status;
    const share = canSharePDF();

    el.innerHTML = html`
      <div class="page page-editor">
        <header class="page-header editor-head">
          <div class="editor-title">
            <a class="back-link" href="#/${path}" data-icon="back">${isInv ? 'Invois' : 'Sebut Harga'}</a>
            <h1>${isNew ? (isInv ? 'Invois Baru' : 'Sebut Harga Baru') : doc[numCol]} ${isNew ? '' : badge(kind, state)}</h1>
            ${!isNew ? html`<p class="muted">${doc.title || doc.client_name}${isInv && dueHint(doc) ? html` · <span class="${state === 'overdue' ? 'text-danger' : ''}">${dueHint(doc)}</span>` : ''}</p>` : ''}
          </div>
          <div class="page-actions">
            <button type="button" class="btn btn-ghost" id="act-preview" data-icon="eye">Pratonton</button>
            ${share ? html`<button type="button" class="btn btn-ghost" id="act-share" data-icon="share">Kongsi</button>` : ''}
            <button type="button" class="btn btn-secondary" id="act-pdf" data-icon="download">PDF</button>
            <button type="button" class="btn btn-primary" id="act-save" data-icon="check">Simpan</button>
          </div>
        </header>

        ${!isNew && !isInv && doc.converted_invoice_id ? html`
          <div class="notice notice-success">Sebut harga ini telah ditukar kepada invois. <a href="#/invoices/${doc.converted_invoice_id}">Buka invois →</a></div>` : ''}
        ${!isNew && isInv && doc.quotation_id ? html`
          <div class="notice">Invois ini dijana daripada sebut harga. <a href="#/quotations/${doc.quotation_id}">Lihat sebut harga →</a></div>` : ''}

        <div class="editor-grid">
          <form class="editor-form" id="doc-form" novalidate autocomplete="off">
            <section class="card form-card">
              <h2 class="card-title">Butiran ${isInv ? 'Invois' : 'Sebut Harga'}</h2>
              <div class="form-grid cols-3">
                <label class="field">
                  <span>Kategori Perniagaan</span>
                  <select name="niche">
                    ${Object.entries(NICHES).map(([nid, n]) => html`<option value="${nid}" ${doc.niche === nid ? 'selected' : ''}>${n.label}</option>`)}
                  </select>
                </label>
                <label class="field">
                  <span>No. ${isInv ? 'Invois' : 'Sebut Harga'}</span>
                  <input name="number" value="${doc[numCol]}" required>
                </label>
                <label class="field">
                  <span>Status</span>
                  <select name="status">
                    ${statusOptions.map(([v, l]) => html`<option value="${v}" ${selStatus === v ? 'selected' : ''}>${l}</option>`)}
                  </select>
                </label>
              </div>
              <label class="field">
                <span>Perkara / Nama Projek <small class="muted">(pilihan — dipaparkan sebagai "Subject" pada PDF)</small></span>
                <input name="title" value="${doc.title}" placeholder="cth: Jersey Kelab Bola Sepak 2026">
              </label>
              <div class="form-grid cols-2">
                <label class="field">
                  <span>Tarikh</span>
                  <input type="date" name="issue_date" value="${doc.issue_date}" required>
                </label>
                <label class="field">
                  <span>${isInv ? 'Tarikh Akhir Bayar' : 'Sah Sehingga'}</span>
                  <input type="date" name="end_date" value="${doc[endCol]}">
                  <span class="quick-days">
                    ${[7, 14, 30].map((d) => html`<button type="button" class="chip chip-sm" data-days="${d}">+${d} hari</button>`)}
                  </span>
                </label>
              </div>
            </section>

            <section class="card form-card">
              <div class="card-title-row">
                <h2 class="card-title">${isInv ? 'Bill To' : 'Untuk'}</h2>
                <span class="muted small" id="client-link">${doc.client_id ? html`<a href="#/clients/${doc.client_id}">Lihat profil pelanggan →</a>` : ''}</span>
              </div>
              <div class="field combo">
                <label for="client-name">Nama Pelanggan / Organisasi</label>
                <input id="client-name" name="client_name" value="${doc.client_name}" required placeholder="Taip untuk cari pelanggan sedia ada…" autocomplete="off" role="combobox" aria-expanded="false" aria-controls="client-suggest">
                <ul class="combo-list" id="client-suggest" role="listbox" hidden></ul>
              </div>
              <div class="form-grid cols-2">
                <label class="field">
                  <span>Telefon</span>
                  <input type="tel" name="client_phone" value="${doc.client_phone}" placeholder="012-345 6789">
                </label>
                <label class="field">
                  <span>Emel</span>
                  <input type="email" name="client_email" value="${doc.client_email}" placeholder="nama@contoh.com">
                </label>
              </div>
              <label class="field">
                <span>Alamat</span>
                <textarea name="client_address" rows="3" placeholder="No., Jalan&#10;Poskod, Bandar&#10;Negeri">${doc.client_address}</textarea>
              </label>
            </section>

            <section class="card form-card">
              <div class="card-title-row">
                <h2 class="card-title">Item / Perkhidmatan</h2>
                <span class="muted small">Taip bebas atau pilih cadangan. Harga terakhir diisi automatik.</span>
              </div>
              <div class="items-head" aria-hidden="true">
                <span>#</span><span>Perkara</span><span class="num">Kuantiti</span><span class="num">Harga (RM)</span><span class="num">Jumlah</span><span></span>
              </div>
              <div id="items"></div>
              <datalist id="item-suggest"></datalist>
              <button type="button" class="btn btn-ghost btn-add-item" id="add-item" data-icon="plus">Tambah Item</button>
            </section>

            <section class="card form-card">
              <h2 class="card-title">Diskaun &amp; Cukai</h2>
              <div class="form-grid cols-2">
                <div class="field">
                  <span>Diskaun</span>
                  <div class="input-group">
                    <select name="discount_type" aria-label="Jenis diskaun">
                      <option value="amount" ${doc.discount_type !== 'percent' ? 'selected' : ''}>RM</option>
                      <option value="percent" ${doc.discount_type === 'percent' ? 'selected' : ''}>%</option>
                    </select>
                    <input type="number" name="discount_value" min="0" step="0.01" inputmode="decimal" value="${doc.discount_value || ''}" placeholder="0">
                  </div>
                </div>
                <label class="field">
                  <span>SST / Cukai (%)</span>
                  <input type="number" name="tax_rate" min="0" max="100" step="0.01" inputmode="decimal" value="${doc.tax_rate || ''}" placeholder="0">
                </label>
              </div>
            </section>

            <section class="card form-card">
              <div class="card-title-row">
                <h2 class="card-title">Nota &amp; Terma</h2>
                <button type="button" class="btn btn-ghost btn-sm" id="reset-notes">Guna nota lalai</button>
              </div>
              <textarea name="notes" rows="5" placeholder="Terma bayaran, deposit, polisi…">${doc.notes}</textarea>
            </section>

            ${!isNew ? html`
              <div class="danger-zone">
                <button type="button" class="btn btn-ghost" id="act-dup" data-icon="copy">Duplikat</button>
                <button type="button" class="btn btn-ghost text-danger" id="act-delete" data-icon="trash">Padam</button>
              </div>` : ''}
          </form>

          <aside class="editor-side">
            <section class="card summary-card">
              <h2 class="card-title">Ringkasan</h2>
              <dl class="totals" id="totals"></dl>
              ${!isNew ? html`
                <div class="side-actions">
                  <button type="button" class="btn btn-whatsapp btn-block" id="act-wa" data-icon="whatsapp">Hantar via WhatsApp</button>
                  ${!isInv && !doc.converted_invoice_id ? html`<button type="button" class="btn btn-primary btn-block" id="act-convert" data-icon="arrowRight">Tukar kepada Invois</button>` : ''}
                  ${doc.status === 'draft' ? html`<button type="button" class="btn btn-secondary btn-block" id="act-mark-sent" data-icon="check">Tanda sebagai Dihantar</button>` : ''}
                </div>` : html`<p class="muted small">Simpan dahulu untuk rekod bayaran dan hantar ke pelanggan.</p>`}
            </section>

            ${isInv && !isNew ? html`
              <section class="card payments-card">
                <div class="card-title-row">
                  <h2 class="card-title">Bayaran</h2>
                  ${doc.status !== 'cancelled' && balanceOf(doc) > 0 ? html`<button type="button" class="btn btn-primary btn-sm" id="act-pay" data-icon="plus">Rekod</button>` : ''}
                </div>
                ${doc.payments?.length ? html`
                  <ul class="pay-list">
                    ${doc.payments.map((p) => html`
                      <li>
                        <div>
                          <strong>${money(p.amount)}</strong>
                          <small class="muted">${fmtDate(p.paid_at)} · ${PAYMENT_METHODS[p.method] || p.method}${p.reference ? ` · ${p.reference}` : ''}</small>
                          ${p.receipt_number ? html`<small class="muted">Resit ${p.receipt_number}</small>` : ''}
                        </div>
                        <div class="pay-actions">
                          ${p.receipt_number ? html`<button type="button" class="icon-btn" data-receipt="${p.id}" title="Muat turun resit" aria-label="Muat turun resit">${raw(iconSvg('receipt'))}</button>` : ''}
                          <button type="button" class="icon-btn" data-del-pay="${p.id}" title="Padam bayaran" aria-label="Padam bayaran">${raw(iconSvg('trash'))}</button>
                        </div>
                      </li>`)}
                  </ul>` : html`<p class="muted small">Belum ada bayaran. Rekod deposit atau bayaran penuh di sini — status invois dikemas kini automatik dan resit boleh dijana.</p>`}
                ${doc.status !== 'cancelled' && balanceOf(doc) > 0 && doc.payments?.length === 0 ? html`
                  <button type="button" class="btn btn-ghost btn-sm btn-block" id="act-paid-full">Tanda dibayar penuh (${money(balanceOf(doc))})</button>` : ''}
              </section>` : ''}
          </aside>
        </div>

        <div class="mobile-savebar">
          <div><small class="muted">Jumlah</small><strong id="mobile-total"></strong></div>
          ${share ? html`<button type="button" class="btn btn-secondary" id="m-share" data-icon="share">Kongsi</button>` : ''}
          <button type="button" class="btn btn-secondary" id="m-pdf" data-icon="download">PDF</button>
          <button type="button" class="btn btn-primary" id="m-save">Simpan</button>
        </div>
      </div>`;

    const items = doc.items?.length ? doc.items : [{ ...EMPTY_ITEM }];
    $('#items', el).innerHTML = '';
    items.forEach((it) => addItemRow(it));
    refreshSuggestions();
    updateTotals();
    bind();
    hydrateIcons(el);
    snapshot = JSON.stringify(collect());
  }

  function iconSvg(name) {
    const paths = {
      receipt: '<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
      trash: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M6 6l1 15h10l1-15"/>',
      up: '<path d="m6 15 6-6 6 6"/>',
      down: '<path d="m6 9 6 6 6-6"/>',
      close: '<path d="M6 6l12 12M18 6 6 18"/>',
    };
    return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]}</svg>`;
  }

  /* ---------- Items ---------- */

  function addItemRow(it = EMPTY_ITEM, after = null) {
    const row = document.createElement('div');
    row.className = 'item-row';
    row.innerHTML = html`
      <span class="item-no"></span>
      <div class="item-desc">
        <input class="i-desc" list="item-suggest" value="${it.description}" placeholder="Perkara / perkhidmatan" aria-label="Perkara">
      </div>
      <label class="item-qty"><span class="m-label">Kuantiti</span><input class="i-qty num" type="number" min="0" step="any" inputmode="decimal" value="${it.qty ?? 1}" aria-label="Kuantiti"></label>
      <label class="item-rate"><span class="m-label">Harga (RM)</span><input class="i-rate num" type="number" min="0" step="0.01" inputmode="decimal" value="${it.rate || ''}" placeholder="0.00" aria-label="Harga seunit"></label>
      <div class="item-amount num"><span class="m-label">Jumlah</span><strong class="i-amount"></strong></div>
      <div class="item-tools">
        <button type="button" class="icon-btn i-up" title="Naik" aria-label="Alih ke atas">${raw(iconSvg('up'))}</button>
        <button type="button" class="icon-btn i-down" title="Turun" aria-label="Alih ke bawah">${raw(iconSvg('down'))}</button>
        <button type="button" class="icon-btn i-del" title="Buang" aria-label="Buang item">${raw(iconSvg('close'))}</button>
      </div>
      <textarea class="i-notes" rows="1" placeholder="Butiran tambahan (pilihan): saiz, warna, spesifikasi…" aria-label="Butiran">${it.notes || ''}</textarea>`;
    const container = $('#items', el);
    if (after) after.after(row);
    else container.appendChild(row);
    autoGrow(row.querySelector('.i-notes'));
    renumber();
    return row;
  }

  function autoGrow(ta) {
    ta.style.height = 'auto';
    ta.style.height = `${Math.max(ta.scrollHeight, 34)}px`;
  }

  function renumber() {
    $$('.item-row', el).forEach((r, i) => { r.querySelector('.item-no').textContent = i + 1; });
  }

  function readItems() {
    return $$('.item-row', el).map((r) => ({
      description: r.querySelector('.i-desc').value.trim(),
      notes: r.querySelector('.i-notes').value.trim(),
      qty: Number(r.querySelector('.i-qty').value) || 0,
      rate: Number(r.querySelector('.i-rate').value) || 0,
    }));
  }

  function refreshSuggestions() {
    const niche = $('[name=niche]', el).value;
    const seen = new Set();
    const opts = [];
    history.filter((h) => h.niche === niche).concat(history.filter((h) => h.niche !== niche)).forEach((h) => {
      const k = h.description.toLowerCase();
      if (seen.has(k)) return;
      seen.add(k);
      opts.push(html`<option value="${h.description}">${h.rate ? `RM${round2(h.rate).toFixed(2)} · ` : ''}digunakan ${h.count}x</option>`);
    });
    servicesFor(niche).forEach((s) => {
      if (seen.has(s.toLowerCase())) return;
      seen.add(s.toLowerCase());
      opts.push(html`<option value="${s}">${nicheLabel(niche)}</option>`);
    });
    $('#item-suggest', el).innerHTML = opts.slice(0, 400).join('');
  }

  /* ---------- Totals ---------- */

  function updateTotals() {
    const items = readItems();
    $$('.item-row', el).forEach((r, i) => {
      r.querySelector('.i-amount').textContent = money(items[i].qty * items[i].rate);
    });
    const f = $('#doc-form', el);
    const t = computeTotals(items, f.discount_type.value, f.discount_value.value, f.tax_rate.value);
    const paid = isInv ? Number(doc.amount_paid) || 0 : 0;
    const bal = Math.max(0, round2(t.total - paid));
    $('#totals', el).innerHTML = html`
      <div><dt>Jumlah kecil</dt><dd>${money(t.subtotal)}</dd></div>
      ${t.discount > 0 ? html`<div><dt>Diskaun${f.discount_type.value === 'percent' ? ` (${round2(f.discount_value.value)}%)` : ''}</dt><dd>-${money(t.discount)}</dd></div>` : ''}
      ${t.tax > 0 ? html`<div><dt>SST (${round2(f.tax_rate.value)}%)</dt><dd>${money(t.tax)}</dd></div>` : ''}
      <div class="totals-grand"><dt>Jumlah</dt><dd>${money(t.total)}</dd></div>
      ${isInv && doc.id ? html`
        <div><dt>Dibayar</dt><dd class="amount-in">${money(paid)}</dd></div>
        <div class="totals-balance ${bal > 0 ? 'due' : 'clear'}"><dt>Baki</dt><dd>${money(bal)}</dd></div>` : ''}`.toString();
    $('#mobile-total', el).textContent = money(t.total);
  }

  /* ---------- Collect / validate / save ---------- */

  function collect() {
    const f = $('#doc-form', el);
    return {
      [numCol]: f.number.value.trim(),
      title: f.title.value.trim(),
      niche: f.niche.value,
      status: f.status.value,
      issue_date: f.issue_date.value,
      [endCol]: f.end_date.value,
      client_id: doc.client_id || null,
      client_name: f.client_name.value.trim(),
      client_email: f.client_email.value.trim(),
      client_phone: f.client_phone.value.trim(),
      client_address: f.client_address.value.trim(),
      items: readItems().filter((i) => i.description || i.rate),
      discount_type: f.discount_type.value,
      discount_value: Number(f.discount_value.value) || 0,
      tax_rate: Number(f.tax_rate.value) || 0,
      notes: f.notes.value.trim(),
    };
  }

  function validate(data) {
    const f = $('#doc-form', el);
    if (!data[numCol]) return fail(f.number, 'Nombor dokumen diperlukan.');
    if (!data.client_name) return fail(f.client_name, 'Nama pelanggan diperlukan.');
    if (!data.items.length) return fail($('.i-desc', el), 'Tambah sekurang-kurangnya satu item.');
    const noDesc = data.items.findIndex((i) => !i.description);
    if (noDesc >= 0) return fail($$('.i-desc', el)[noDesc], `Item #${noDesc + 1} tiada perkara.`);
    if (data[endCol] && data.issue_date && data[endCol] < data.issue_date) {
      return fail(f.end_date, `${isInv ? 'Tarikh akhir bayar' : 'Tarikh sah'} tidak boleh sebelum tarikh dokumen.`);
    }
    return true;
  }

  function fail(input, msg) {
    toast(msg, 'error');
    input?.focus();
    input?.classList.add('invalid');
    setTimeout(() => input?.classList.remove('invalid'), 2500);
    return false;
  }

  const isDirty = () => JSON.stringify(collect()) !== snapshot;

  let saving = false;
  async function save({ quiet = false } = {}) {
    if (saving) return false;
    const data = collect();
    if (!validate(data)) return false;
    saving = true;
    $$('#act-save, #m-save', el).forEach((b) => { b.disabled = true; });
    try {
      const saved = doc.id ? await api.put(`${path}/${doc.id}`, data) : await api.post(path, data);
      const wasNew = !doc.id;
      doc = saved;
      invalidate('clients', 'items');
      if (wasNew) setHashSilently(`#/${path}/${doc.id}`);
      const [, h] = await Promise.all([getClients(true), getItemHistory(true)]);
      history.splice(0, history.length, ...h);
      if (!quiet) toast(wasNew ? 'Disimpan.' : 'Perubahan disimpan.');
      paint();
      return true;
    } catch (err) {
      toast(err.message, 'error');
      return false;
    } finally {
      saving = false;
      $$('#act-save, #m-save', el).forEach((b) => { b.disabled = false; });
    }
  }

  async function saveIfNeeded() {
    if (!doc.id || isDirty()) return save({ quiet: true });
    return true;
  }

  /* ---------- PDF ---------- */

  function currentPDF() {
    const data = { ...doc, ...collect() };
    Object.assign(data, computeTotals(data.items, data.discount_type, data.discount_value, data.tax_rate));
    data.amount_paid = isInv ? doc.amount_paid || 0 : 0;
    data.payments = doc.payments || [];
    if (isInv) data.status = doc.status;
    return buildDocumentPDF(kind, data, resolveProfile(settings, data.niche));
  }

  async function onPDF() {
    if (!(await saveIfNeeded())) return;
    try {
      const built = currentPDF();
      if (!downloadPDF(built)) offerPDF(built);
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  function onPreview() {
    const data = collect();
    if (!validate(data)) return;
    let built;
    try {
      built = currentPDF();
    } catch (err) {
      toast(err.message, 'error');
      return;
    }
    const url = pdfURL(built);
    if (window.matchMedia('(max-width: 760px)').matches) {
      window.open(url, '_blank');
      return;
    }
    modal({
      title: `Pratonton ${built.filename}`,
      body: html`<iframe class="pdf-frame" src="${url}" title="Pratonton PDF"></iframe>`.toString(),
      wide: true,
      hideSubmit: true,
      cancelLabel: 'Tutup',
    }).then(() => URL.revokeObjectURL(url));
  }

  async function onShare() {
    if (!(await saveIfNeeded())) return;
    let built;
    try {
      built = currentPDF();
      await sharePDF(built, shareText());
    } catch (err) {
      if (built && err.name === 'NotAllowedError') offerPDF(built, shareText());
      else toast(`Gagal berkongsi: ${err.message}`, 'error');
    }
  }

  function shareText() {
    const p = resolveProfile(settings, doc.niche);
    const number = doc[numCol];
    const lines = [`Salam ${doc.client_name},`, ''];
    if (isInv) {
      const bal = balanceOf(doc);
      lines.push(`Berikut adalah invois *${number}*${doc.title ? ` (${doc.title})` : ''} berjumlah *${money(doc.total)}*.`);
      if (doc.amount_paid > 0) lines.push(`Bayaran diterima: ${money(doc.amount_paid)}. Baki: *${money(bal)}*.`);
      if (doc.due_date && bal > 0) lines.push(`Mohon jelaskan bayaran sebelum ${fmtDate(doc.due_date)}.`);
      if (p.bank_account_no && bal > 0) {
        lines.push('', 'Butiran bayaran:', `${p.bank_name || ''} ${p.bank_account_no}`.trim(), p.bank_account_name || '');
      }
    } else {
      lines.push(`Berikut adalah sebut harga *${number}*${doc.title ? ` (${doc.title})` : ''} berjumlah *${money(doc.total)}*.`);
      if (doc.valid_until) lines.push(`Sebut harga ini sah sehingga ${fmtDate(doc.valid_until)}.`);
      lines.push('Sila maklumkan jika ingin teruskan tempahan.');
    }
    lines.push('', 'Terima kasih!', p.name || '');
    return lines.filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n').trim();
  }

  async function onWhatsApp() {
    if (!(await saveIfNeeded())) return;
    const phone = waPhone(doc.client_phone);
    const text = encodeURIComponent(shareText());
    window.open(phone ? `https://wa.me/${phone}?text=${text}` : `https://wa.me/?text=${text}`, '_blank', 'noopener');
    if (canSharePDF()) toast('Tip: guna butang "Kongsi" untuk hantar fail PDF terus ke WhatsApp.', 'info');
    else toast('Mesej dibuka di WhatsApp. Lampirkan PDF yang dimuat turun.', 'info');
  }

  /* ---------- Payments ---------- */

  async function recordPayment(prefill = {}) {
    if (!(await saveIfNeeded())) return;
    const bal = balanceOf(doc);
    const rec = await modal({
      title: `Rekod Bayaran — ${doc.invoice_number}`,
      body: html`
        <div class="form-grid cols-2">
          <label class="field"><span>Jumlah (RM)</span>
            <input type="number" name="amount" min="0.01" step="0.01" inputmode="decimal" value="${(prefill.amount ?? bal).toFixed(2)}" required>
          </label>
          <label class="field"><span>Tarikh Bayaran</span>
            <input type="date" name="paid_at" value="${todayISO()}" required>
          </label>
        </div>
        <div class="quick-days">
          <button type="button" class="chip chip-sm" data-amt="${bal}">Baki penuh ${money(bal)}</button>
          <button type="button" class="chip chip-sm" data-amt="${round2(doc.total / 2)}">Deposit 50% ${money(doc.total / 2)}</button>
        </div>
        <div class="form-grid cols-2">
          <label class="field"><span>Kaedah</span>
            <select name="method">${Object.entries(PAYMENT_METHODS).map(([v, l]) => html`<option value="${v}">${l}</option>`)}</select>
          </label>
          <label class="field"><span>Rujukan <small class="muted">(pilihan)</small></span>
            <input name="reference" placeholder="No. transaksi / cek">
          </label>
        </div>
        <label class="field"><span>Catatan <small class="muted">(pilihan)</small></span>
          <input name="notes" placeholder="cth: Deposit 50%">
        </label>
        <label class="check"><input type="checkbox" name="receipt" checked> Muat turun resit rasmi selepas simpan</label>`.toString(),
      submitLabel: 'Simpan Bayaran',
      onOpen: (dlg) => {
        dlg.querySelectorAll('[data-amt]').forEach((b) => b.addEventListener('click', () => {
          dlg.querySelector('[name=amount]').value = Number(b.dataset.amt).toFixed(2);
        }));
      },
      onSubmit: async (form) => {
        const amount = Number(form.amount.value);
        if (amount > bal + 0.005) {
          const ok = await confirmDialog(`Jumlah ${money(amount)} melebihi baki ${money(bal)}. Teruskan?`);
          if (!ok) return false;
        }
        const res = await api.post(`invoices/${doc.id}/payments`, {
          amount,
          paid_at: form.paid_at.value,
          method: form.method.value,
          reference: form.reference.value,
          notes: form.notes.value,
        });
        return { ...res, wantReceipt: form.receipt.checked };
      },
    });
    if (!rec) return;
    doc = await api.get(`invoices/${doc.id}`);
    toast(`Bayaran ${money(rec.payment.amount)} direkodkan. Status: ${badgeText(invoiceState(doc))}.`);
    paint();
    if (rec.wantReceipt) downloadReceipt(rec.payment.id);
  }

  function badgeText(s) {
    return { paid: 'Dibayar', partial: 'Bayaran separa', sent: 'Belum bayar', overdue: 'Tertunggak' }[s] || s;
  }

  function downloadReceipt(paymentId) {
    const p = doc.payments.find((x) => x.id === paymentId);
    if (!p) return;
    try {
      const built = buildReceiptPDF(p, doc, resolveProfile(settings, doc.niche));
      if (!downloadPDF(built)) offerPDF(built);
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function deletePayment(paymentId) {
    const p = doc.payments.find((x) => x.id === paymentId);
    if (!p) return;
    const ok = await confirmDialog(`Padam bayaran ${money(p.amount)} (${fmtDate(p.paid_at)})? Baki invois akan dikira semula.`, { danger: true, okLabel: 'Padam' });
    if (!ok) return;
    try {
      await api.del(`payments/${paymentId}`);
      doc = await api.get(`invoices/${doc.id}`);
      toast('Bayaran dipadam.');
      paint();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  /* ---------- Client autocomplete ---------- */

  function bindClientCombo() {
    const input = $('#client-name', el);
    const list = $('#client-suggest', el);
    let active = -1;
    let matches = [];

    const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; };
    const show = () => {
      const q = normalizeSearch(input.value);
      matches = clients
        .filter((c) => !q || normalizeSearch(`${c.name} ${c.phone} ${c.email}`).includes(q))
        .slice(0, 8);
      if (!matches.length || (matches.length === 1 && matches[0].name === input.value && doc.client_id === matches[0].id)) return close();
      list.innerHTML = matches.map((c, i) => html`
        <li role="option" data-i="${i}" class="${i === active ? 'active' : ''}">
          <strong>${c.name}</strong>
          <small class="muted">${[c.phone, (c.address || '').split('\n')[0]].filter(Boolean).join(' · ') || 'Tiada butiran'}</small>
        </li>`.toString()).join('');
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    };
    const pick = (c) => {
      const f = $('#doc-form', el);
      doc.client_id = c.id;
      f.client_name.value = c.name;
      f.client_phone.value = c.phone || '';
      f.client_email.value = c.email || '';
      f.client_address.value = c.address || '';
      $('#client-link', el).innerHTML = html`<a href="#/clients/${c.id}">Lihat profil pelanggan →</a>`.toString();
      close();
    };

    input.addEventListener('input', () => {
      if (doc.client_id) {
        doc.client_id = null; // typed a different name → new/other client
        $('#client-link', el).innerHTML = '';
      }
      active = -1;
      show();
    });
    input.addEventListener('focus', show);
    input.addEventListener('blur', () => setTimeout(close, 150));
    // Typed an existing client's exact name → link it and fill any empty contact fields
    input.addEventListener('change', () => {
      if (doc.client_id) return;
      const name = input.value.trim().toLowerCase();
      const c = clients.find((x) => x.name.trim().toLowerCase() === name);
      if (!c) return;
      const f = $('#doc-form', el);
      doc.client_id = c.id;
      if (!f.client_phone.value.trim()) f.client_phone.value = c.phone || '';
      if (!f.client_email.value.trim()) f.client_email.value = c.email || '';
      if (!f.client_address.value.trim()) f.client_address.value = c.address || '';
      $('#client-link', el).innerHTML = html`<a href="#/clients/${c.id}">Lihat profil pelanggan →</a>`.toString();
    });
    input.addEventListener('keydown', (e) => {
      if (list.hidden) return;
      if (e.key === 'ArrowDown') { active = Math.min(active + 1, matches.length - 1); show(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { active = Math.max(active - 1, 0); show(); e.preventDefault(); }
      else if (e.key === 'Enter' && active >= 0) { pick(matches[active]); e.preventDefault(); }
      else if (e.key === 'Escape') close();
    });
    list.addEventListener('mousedown', (e) => {
      const li = e.target.closest('li');
      if (li) {
        e.preventDefault();
        pick(matches[Number(li.dataset.i)]);
      }
    });
  }

  /* ---------- Events ---------- */

  function bind() {
    const f = $('#doc-form', el);
    f.addEventListener('submit', (e) => e.preventDefault());
    f.addEventListener('input', (e) => {
      if (e.target.matches('.i-notes')) autoGrow(e.target);
      if (e.target.matches('.i-qty, .i-rate, [name=discount_value], [name=tax_rate]')) updateTotals();
    });
    f.addEventListener('change', (e) => {
      if (e.target.matches('[name=discount_type]')) updateTotals();
      if (e.target.matches('.i-desc')) {
        const row = e.target.closest('.item-row');
        const rateEl = row.querySelector('.i-rate');
        const h = history.find((x) => x.description.toLowerCase() === e.target.value.trim().toLowerCase());
        if (h && h.rate && !Number(rateEl.value)) {
          rateEl.value = round2(h.rate);
          updateTotals();
        }
      }
    });

    // niche → suggestions + default notes (only if notes untouched)
    let prevNiche = f.niche.value;
    f.niche.addEventListener('change', () => {
      refreshSuggestions();
      if (!f.notes.value.trim() || f.notes.value.trim() === defaultNotesFor(prevNiche).trim()) {
        f.notes.value = defaultNotesFor(f.niche.value);
      }
      prevNiche = f.niche.value;
    });

    $$('[data-days]', el).forEach((b) => b.addEventListener('click', () => {
      f.end_date.value = addDays(f.issue_date.value || todayISO(), b.dataset.days);
    }));

    $('#reset-notes', el).addEventListener('click', () => { f.notes.value = defaultNotesFor(f.niche.value); });

    $('#items', el).addEventListener('click', (e) => {
      const row = e.target.closest('.item-row');
      if (!row) return;
      if (e.target.closest('.i-del')) {
        if ($$('.item-row', el).length === 1) {
          row.querySelectorAll('input, textarea').forEach((i) => { i.value = i.classList.contains('i-qty') ? 1 : ''; });
        } else row.remove();
      } else if (e.target.closest('.i-up') && row.previousElementSibling) {
        row.previousElementSibling.before(row);
      } else if (e.target.closest('.i-down') && row.nextElementSibling) {
        row.nextElementSibling.after(row);
      } else return;
      renumber();
      updateTotals();
    });
    $('#items', el).addEventListener('keydown', (e) => {
      // Enter in the price field adds a new row
      if (e.key === 'Enter' && e.target.matches('.i-rate, .i-qty')) {
        e.preventDefault();
        const row = addItemRow({ ...EMPTY_ITEM }, e.target.closest('.item-row'));
        row.querySelector('.i-desc').focus();
      }
    });
    $('#add-item', el).addEventListener('click', () => {
      const row = addItemRow({ ...EMPTY_ITEM });
      row.querySelector('.i-desc').focus();
      updateTotals();
    });

    bindClientCombo();

    $('#act-save', el).addEventListener('click', () => save());
    $('#m-save', el).addEventListener('click', () => save());
    $('#act-pdf', el).addEventListener('click', onPDF);
    $('#m-pdf', el).addEventListener('click', onPDF);
    $('#act-preview', el).addEventListener('click', onPreview);
    $('#act-share', el)?.addEventListener('click', onShare);
    $('#m-share', el)?.addEventListener('click', onShare);
    $('#act-wa', el)?.addEventListener('click', onWhatsApp);
    $('#act-pay', el)?.addEventListener('click', () => recordPayment());
    $('#act-paid-full', el)?.addEventListener('click', () => recordPayment({ amount: balanceOf(doc) }));
    $('#act-mark-sent', el)?.addEventListener('click', async () => {
      f.status.value = 'sent';
      await save();
    });
    $('#act-dup', el)?.addEventListener('click', () => { location.hash = `#/${path}/new?dup=${doc.id}`; });

    $('#act-convert', el)?.addEventListener('click', async () => {
      if (!(await saveIfNeeded())) return;
      const ok = await confirmDialog(`Tukar sebut harga ${doc.quote_number} kepada invois baru? Status sebut harga akan ditanda "Diterima".`, { okLabel: 'Tukar kepada Invois' });
      if (!ok) return;
      try {
        const inv = await api.post(`quotations/${doc.id}/convert`);
        snapshot = JSON.stringify(collect());
        toast(inv.already ? 'Invois sudah wujud untuk sebut harga ini.' : `Invois ${inv.invoice_number} dicipta.`);
        location.hash = `#/invoices/${inv.id}`;
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    $('#act-delete', el)?.addEventListener('click', async () => {
      const extra = isInv && doc.payments?.length ? ` ${doc.payments.length} rekod bayaran juga akan dipadam.` : '';
      const ok = await confirmDialog(`Padam ${isInv ? 'invois' : 'sebut harga'} ${doc[numCol]} secara kekal?${extra} Tindakan ini tidak boleh dibatalkan.`, { danger: true, okLabel: 'Padam' });
      if (!ok) return;
      try {
        await api.del(`${path}/${doc.id}`);
        snapshot = JSON.stringify(collect());
        invalidate('clients', 'items');
        toast('Dipadam.');
        location.hash = `#/${path}`;
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    el.querySelectorAll('[data-receipt]').forEach((b) => b.addEventListener('click', () => downloadReceipt(b.dataset.receipt)));
    el.querySelectorAll('[data-del-pay]').forEach((b) => b.addEventListener('click', () => deletePayment(b.dataset.delPay)));

    // Ctrl/Cmd+S to save
    el.firstElementChild.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        save();
      }
    });
  }

  paint();

  return {
    isDirty,
    leave: async () => (isDirty() ? confirmDialog('Ada perubahan yang belum disimpan. Tinggalkan halaman ini?', { okLabel: 'Tinggalkan', danger: true }) : true),
  };
}
