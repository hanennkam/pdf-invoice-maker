// public/js/views/documents.js — invoice & quotation lists with search, filters and CSV export

import { api } from '../api.js';
import { $, html, money, fmtDate, todayISO, normalizeSearch, debounce, toCSV, downloadBlob, modal, toast } from '../util.js';
import { invoiceState, quoteState, balanceOf, badge, dueHint, INVOICE_STATUS, QUOTE_STATUS, PAYMENT_METHODS } from '../status.js';
import { NICHES, nicheLabel } from '../catalog.js';
import { hydrateIcons } from '../main.js';

const FILTERS = {
  invoice: [
    ['all', 'Semua'],
    ['unpaid', 'Belum Bayar'],
    ['overdue', 'Tertunggak'],
    ['partial', 'Separa'],
    ['paid', 'Dibayar'],
    ['draft', 'Draf'],
    ['cancelled', 'Dibatalkan'],
  ],
  quotation: [
    ['all', 'Semua'],
    ['open', 'Terbuka'],
    ['accepted', 'Diterima'],
    ['converted', 'Jadi Invois'],
    ['rejected', 'Ditolak'],
    ['expired', 'Luput'],
    ['draft', 'Draf'],
  ],
};

function matchesStatus(kind, d, f, today) {
  if (f === 'all') return true;
  if (kind === 'invoice') {
    const s = invoiceState(d, today);
    if (f === 'unpaid') return ['sent', 'partial', 'overdue'].includes(s);
    return s === f;
  }
  const s = quoteState(d, today);
  if (f === 'open') return s === 'sent' || s === 'draft';
  return s === f;
}

export async function render(el, { kind, query }) {
  const isInv = kind === 'invoice';
  const path = isInv ? 'invoices' : 'quotations';
  const numCol = isInv ? 'invoice_number' : 'quote_number';
  const endCol = isInv ? 'due_date' : 'valid_until';
  const storeKey = `im-filter-${kind}`;
  const saved = JSON.parse(sessionStorage.getItem(storeKey) || '{}');

  const state = {
    q: saved.q || '',
    status: query.status || saved.status || 'all',
    niche: saved.niche || '',
    period: saved.period || '',
    sort: saved.sort || 'date-desc',
  };
  let selecting = false;
  const selected = new Set();

  const docs = await api.get(path);
  const today = todayISO();
  const years = [...new Set(docs.map((d) => (d.issue_date || '').slice(0, 4)).filter(Boolean))].sort().reverse();

  el.innerHTML = html`
    <div class="page">
      <header class="page-header">
        <div>
          <h1>${isInv ? 'Invois' : 'Sebut Harga'}</h1>
          <p class="muted" id="list-summary"></p>
        </div>
        <div class="page-actions">
          ${isInv ? html`<button type="button" class="btn btn-ghost" id="select-mode" data-icon="check">Pilih</button>` : ''}
          <button type="button" class="btn btn-ghost" id="export-csv" data-icon="export">CSV</button>
          <a class="btn btn-primary" href="#/${path}/new" data-icon="plus">${isInv ? 'Invois Baru' : 'Sebut Harga Baru'}</a>
        </div>
      </header>

      <div class="toolbar card">
        <label class="search">
          <span class="sr-only">Cari</span>
          <input type="search" id="f-q" placeholder="Cari no., perkara atau pelanggan…" value="${state.q}">
        </label>
        <select id="f-niche" aria-label="Kategori">
          <option value="">Semua kategori</option>
          ${Object.entries(NICHES).map(([id, n]) => html`<option value="${id}" ${state.niche === id ? 'selected' : ''}>${n.label}</option>`)}
        </select>
        <select id="f-period" aria-label="Tempoh">
          <option value="">Semua tarikh</option>
          <option value="this-month" ${state.period === 'this-month' ? 'selected' : ''}>Bulan ini</option>
          <option value="last-month" ${state.period === 'last-month' ? 'selected' : ''}>Bulan lepas</option>
          ${years.map((y) => html`<option value="${y}" ${state.period === y ? 'selected' : ''}>Tahun ${y}</option>`)}
        </select>
        <select id="f-sort" aria-label="Susunan">
          <option value="date-desc">Terbaru dahulu</option>
          <option value="date-asc">Terlama dahulu</option>
          <option value="number-desc">No. (menurun)</option>
          <option value="total-desc">Jumlah tertinggi</option>
          ${isInv ? html`<option value="due-asc">Tarikh akhir terdekat</option>` : ''}
        </select>
      </div>

      <div class="chips" id="f-status" role="tablist">
        ${FILTERS[kind].map(([v, label]) => html`<button type="button" role="tab" class="chip ${state.status === v ? 'active' : ''}" data-v="${v}">${label} <span class="chip-count" data-count="${v}"></span></button>`)}
      </div>

      <div class="card table-card">
        <table class="table doc-table" id="doc-table">
          <thead>
            <tr>
              <th class="sel" hidden><input type="checkbox" id="sel-all" aria-label="Pilih semua"></th>
              <th>No.</th>
              <th>Perkara / Pelanggan</th>
              <th>Tarikh</th>
              <th>${isInv ? 'Tarikh Akhir' : 'Sah Hingga'}</th>
              <th class="num">Jumlah</th>
              ${isInv ? html`<th class="num">Baki</th>` : ''}
              <th>Status</th>
            </tr>
          </thead>
          <tbody id="rows"></tbody>
        </table>
        <div class="empty" id="empty" hidden></div>
      </div>

      <div class="bulk-bar" id="bulk-bar" hidden>
        <span id="bulk-count"></span>
        <button type="button" class="btn btn-ghost btn-sm" id="bulk-cancel">Batal</button>
        <button type="button" class="btn btn-primary btn-sm" id="bulk-paid" data-icon="check">Tanda Dibayar</button>
      </div>
    </div>`;
  $('#f-sort', el).value = state.sort;

  function periodMatch(d) {
    if (!state.period) return true;
    const date = d.issue_date || '';
    if (/^\d{4}$/.test(state.period)) return date.startsWith(state.period);
    const now = new Date(`${today}T00:00:00`);
    if (state.period === 'last-month') now.setMonth(now.getMonth() - 1);
    const key = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return date.startsWith(key);
  }

  function filtered(ignoreStatus = false) {
    const q = normalizeSearch(state.q);
    return docs.filter((d) =>
      (!state.niche || d.niche === state.niche) &&
      periodMatch(d) &&
      (ignoreStatus || matchesStatus(kind, d, state.status, today)) &&
      (!q || normalizeSearch(`${d[numCol]} ${d.title} ${d.client_name} ${d.client_phone} ${d.client_email}`).includes(q)));
  }

  function sorted(list) {
    const by = {
      'date-desc': (a, b) => (b.issue_date || '').localeCompare(a.issue_date || '') || (b.created_at || '').localeCompare(a.created_at || ''),
      'date-asc': (a, b) => (a.issue_date || '').localeCompare(b.issue_date || ''),
      'number-desc': (a, b) => String(b[numCol]).localeCompare(String(a[numCol]), undefined, { numeric: true }),
      'total-desc': (a, b) => b.total - a.total,
      'due-asc': (a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'),
    };
    return [...list].sort(by[state.sort] || by['date-desc']);
  }

  function draw() {
    sessionStorage.setItem(storeKey, JSON.stringify({ ...state }));
    const base = filtered(true);
    FILTERS[kind].forEach(([v]) => {
      const n = base.filter((d) => matchesStatus(kind, d, v, today)).length;
      const span = el.querySelector(`[data-count="${v}"]`);
      if (span) span.textContent = n ? n : '';
    });
    el.querySelectorAll('#f-status .chip').forEach((c) => c.classList.toggle('active', c.dataset.v === state.status));

    const list = sorted(filtered());
    const total = list.reduce((s, d) => s + d.total, 0);
    const bal = isInv ? list.filter((d) => !['draft', 'cancelled'].includes(d.status)).reduce((s, d) => s + balanceOf(d), 0) : 0;
    $('#list-summary', el).textContent = `${list.length} dokumen · Jumlah ${money(total)}${isInv ? ` · Baki ${money(bal)}` : ''}`;

    const rows = $('#rows', el);
    const empty = $('#empty', el);
    updateBulk();
    if (!list.length) {
      rows.innerHTML = '';
      empty.hidden = false;
      empty.innerHTML = docs.length
        ? html`Tiada ${isInv ? 'invois' : 'sebut harga'} sepadan dengan carian ini.`.toString()
        : html`Belum ada ${isInv ? 'invois' : 'sebut harga'}. <a href="#/${path}/new">Cipta yang pertama</a>.`.toString();
      return;
    }
    empty.hidden = true;
    rows.innerHTML = list.map((d) => {
      const st = isInv ? invoiceState(d, today) : quoteState(d, today);
      const hint = isInv ? dueHint(d, today) : '';
      return html`
        <tr data-id="${d.id}" tabindex="0" class="${selected.has(d.id) ? 'is-selected' : ''}">
          ${selecting ? html`<td class="sel"><input type="checkbox" ${selected.has(d.id) ? 'checked' : ''} ${canPay(d) ? '' : 'disabled'} aria-label="Pilih ${d[numCol]}"></td>` : ''}
          <td data-label="No."><strong class="doc-no">${d[numCol]}</strong><small class="muted cell-sub">${nicheLabel(d.niche)}</small></td>
          <td data-label="Perkara" class="cell-main">
            <span class="cell-title">${d.title || d.client_name}</span>
            ${d.title ? html`<small class="muted cell-sub">${d.client_name}</small>` : ''}
          </td>
          <td data-label="Tarikh">${fmtDate(d.issue_date)}</td>
          <td data-label="${isInv ? 'Tarikh Akhir' : 'Sah Hingga'}">${fmtDate(d[endCol])}${hint ? html`<small class="cell-sub ${st === 'overdue' ? 'text-danger' : 'muted'}">${hint}</small>` : ''}</td>
          <td data-label="Jumlah" class="num"><strong>${money(d.total)}</strong></td>
          ${isInv ? html`<td data-label="Baki" class="num">${['draft', 'cancelled'].includes(d.status) ? '—' : money(balanceOf(d))}</td>` : ''}
          <td data-label="Status">${badge(kind, st)}</td>
        </tr>`.toString();
    }).join('');
  }

  function canPay(d) {
    return isInv && ['sent', 'partial'].includes(d.status) && balanceOf(d) > 0;
  }

  function updateBulk() {
    $('#doc-table', el).classList.toggle('selecting', selecting);
    el.querySelector('th.sel').hidden = !selecting;
    $('#bulk-bar', el).hidden = !selecting;
    const docsSel = docs.filter((d) => selected.has(d.id));
    const sum = docsSel.reduce((s, d) => s + balanceOf(d), 0);
    $('#bulk-count', el).textContent = selected.size ? `${selected.size} dipilih · ${money(sum)}` : 'Pilih invois belum bayar';
    $('#bulk-paid', el).disabled = !selected.size;
  }

  const open = (tr) => tr && (location.hash = `#/${path}/${tr.dataset.id}`);
  $('#rows', el).addEventListener('click', (e) => {
    const tr = e.target.closest('tr');
    if (!tr) return;
    if (selecting) {
      const d = docs.find((x) => x.id === tr.dataset.id);
      if (!canPay(d)) return;
      if (selected.has(d.id)) selected.delete(d.id);
      else selected.add(d.id);
      draw();
      return;
    }
    open(tr);
  });
  $('#rows', el).addEventListener('keydown', (e) => {
    if (e.key === 'Enter') open(e.target.closest('tr'));
  });
  $('#f-q', el).addEventListener('input', debounce((e) => { state.q = e.target.value; draw(); }, 150));
  $('#f-niche', el).addEventListener('change', (e) => { state.niche = e.target.value; draw(); });
  $('#f-period', el).addEventListener('change', (e) => { state.period = e.target.value; draw(); });
  $('#f-sort', el).addEventListener('change', (e) => { state.sort = e.target.value; draw(); });
  $('#f-status', el).addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.status = chip.dataset.v;
    draw();
  });

  $('#select-mode', el)?.addEventListener('click', () => {
    selecting = !selecting;
    selected.clear();
    if (selecting && state.status === 'all') state.status = 'unpaid';
    draw();
  });
  $('#bulk-cancel', el).addEventListener('click', () => {
    selecting = false;
    selected.clear();
    draw();
  });
  $('#sel-all', el).addEventListener('change', (e) => {
    sorted(filtered()).filter(canPay).forEach((d) => (e.target.checked ? selected.add(d.id) : selected.delete(d.id)));
    draw();
  });
  $('#bulk-paid', el).addEventListener('click', async () => {
    const list = docs.filter((d) => selected.has(d.id));
    const done = await modal({
      title: `Tanda ${list.length} invois sebagai dibayar`,
      body: html`
        <p class="muted" style="margin-bottom:0.8rem">Satu rekod bayaran untuk baki penuh setiap invois (jumlah ${money(list.reduce((s, d) => s + balanceOf(d), 0))}) akan dicipta, bersama no. resit.</p>
        <div class="field"><span>Tarikh bayaran</span>
          <label class="check"><input type="radio" name="when" value="due" checked> Ikut tarikh akhir bayar setiap invois</label>
          <label class="check"><input type="radio" name="when" value="issue"> Ikut tarikh invois</label>
          <label class="check"><input type="radio" name="when" value="fixed"> Tarikh ini: <input type="date" name="date" value="${today}" style="width:auto;min-height:34px"></label>
        </div>
        <label class="field"><span>Kaedah</span>
          <select name="method">${Object.entries(PAYMENT_METHODS).map(([v, l]) => html`<option value="${v}">${l}</option>`)}</select>
        </label>`.toString(),
      submitLabel: 'Tanda Dibayar',
      onSubmit: async (f) => {
        const when = f.querySelector('[name=when]:checked').value;
        let n = 0;
        for (const d of list) {
          const paidAt = when === 'fixed' ? f.date.value : when === 'issue' ? d.issue_date : (d.due_date && d.due_date < today ? d.due_date : today);
          await api.post(`invoices/${d.id}/payments`, { amount: balanceOf(d), paid_at: paidAt || today, method: f.method.value, notes: 'Ditanda dibayar (pukal)' });
          n++;
        }
        return n;
      },
    });
    if (!done) return;
    toast(`${done} invois ditanda dibayar.`);
    const fresh = await api.get(path);
    docs.splice(0, docs.length, ...fresh);
    selecting = false;
    selected.clear();
    draw();
  });

  $('#export-csv', el).addEventListener('click', () => {
    const list = sorted(filtered());
    const header = isInv
      ? ['No. Invois', 'Perkara', 'Pelanggan', 'Kategori', 'Tarikh', 'Tarikh Akhir', 'Jumlah Kecil', 'Diskaun', 'Cukai', 'Jumlah', 'Dibayar', 'Baki', 'Status']
      : ['No. Sebut Harga', 'Perkara', 'Pelanggan', 'Kategori', 'Tarikh', 'Sah Hingga', 'Jumlah Kecil', 'Diskaun', 'Cukai', 'Jumlah', 'Status'];
    const map = isInv ? INVOICE_STATUS : QUOTE_STATUS;
    const rows = list.map((d) => {
      const st = isInv ? invoiceState(d, today) : quoteState(d, today);
      const base = [d[numCol], d.title, d.client_name, nicheLabel(d.niche), d.issue_date, d[endCol], d.subtotal.toFixed(2), (d.discount || 0).toFixed(2), (d.tax || 0).toFixed(2), d.total.toFixed(2)];
      return isInv
        ? [...base, (d.amount_paid || 0).toFixed(2), balanceOf(d).toFixed(2), map[st]?.label || st]
        : [...base, map[st]?.label || st];
    });
    const blob = new Blob([`﻿${toCSV([header, ...rows])}`], { type: 'text/csv;charset=utf-8' });
    downloadBlob(blob, `${path}-${today}.csv`);
  });

  hydrateIcons(el);
  draw();
}
