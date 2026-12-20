// public/js/util.js — small shared helpers (formatting, DOM, dialogs, toasts)

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* ---------- Money & numbers ---------- */

export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function money(amount, { symbol = true } = {}) {
  const v = round2(amount);
  const s = Math.abs(v).toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${v < 0 ? '-' : ''}${symbol ? 'RM' : ''}${s}`;
}

export function moneyShort(amount) {
  const v = Number(amount) || 0;
  if (Math.abs(v) >= 1e6) return `RM${(v / 1e6).toFixed(1)}j`;
  if (Math.abs(v) >= 1e4) return `RM${(v / 1e3).toFixed(1)}k`;
  return money(v);
}

/** Same rules as the server: subtotal → discount → tax. */
export function computeTotals(items, discountType, discountValue, taxRate) {
  const subtotal = round2(items.reduce((s, it) => s + round2((Number(it.qty) || 0) * (Number(it.rate) || 0)), 0));
  const dv = Math.max(0, Number(discountValue) || 0);
  let discount = discountType === 'percent' ? round2((subtotal * Math.min(dv, 100)) / 100) : round2(dv);
  discount = Math.min(discount, subtotal);
  const taxable = round2(subtotal - discount);
  const tax = round2((taxable * Math.max(0, Number(taxRate) || 0)) / 100);
  return { subtotal, discount, tax, total: round2(taxable + tax) };
}

/* ---------- Dates (Malaysia time) ---------- */

export function todayISO() {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function addDays(iso, days) {
  const d = new Date(`${iso || todayISO()}T00:00:00`);
  d.setDate(d.getDate() + Number(days || 0));
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function daysBetween(fromIso, toIso) {
  const a = new Date(`${fromIso}T00:00:00`);
  const b = new Date(`${toIso}T00:00:00`);
  return Math.round((b - a) / 86400000);
}

const MONTHS = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];
export const MONTHS_FULL = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];

export function fmtDate(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  if (!d) return iso;
  return `${Number(d)} ${MONTHS[Number(m) - 1]} ${y}`;
}

export function fmtDateDots(iso) {
  if (!iso) return '—';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return d ? `${d}.${m}.${y}` : iso;
}

export function monthKey(iso) {
  return (iso || '').slice(0, 7);
}

export function monthLabel(key) {
  const [y, m] = key.split('-');
  return `${MONTHS[Number(m) - 1]} ${y.slice(2)}`;
}

/* ---------- Strings & HTML ---------- */

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

class SafeHTML {
  constructor(value) {
    this.value = value;
    this.__raw = true;
  }
  toString() {
    return this.value;
  }
}

function renderValue(v) {
  if (v == null || v === false) return '';
  if (Array.isArray(v)) return v.map(renderValue).join('');
  if (v.__raw) return v.value;
  return esc(v);
}

/** Tagged template: escapes interpolations; nested html`` results and raw() pass through. */
export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i++) out += renderValue(values[i]) + strings[i + 1];
  return new SafeHTML(out);
}

export const raw = (value) => new SafeHTML(String(value ?? ''));

export function normalizeSearch(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
}

/** Malaysian phone → international digits for wa.me (e.g. 012-345 6789 → 60123456789). */
export function waPhone(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('0')) d = `6${d}`;
  else if (!d.startsWith('6') && d.length <= 10) d = `60${d}`;
  return d;
}

export function debounce(fn, ms = 250) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

export function safeFilename(s) {
  return String(s || 'dokumen').replace(/[^a-zA-Z0-9-_]+/g, '_').replace(/^_+|_+$/g, '') || 'dokumen';
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function toCSV(rows) {
  return rows
    .map((r) => r.map((c) => {
      const s = String(c ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(','))
    .join('\r\n');
}

/* ---------- Toasts ---------- */

export function toast(message, type = 'success') {
  const root = $('#toasts');
  const el = document.createElement('div');
  el.className = `toast toast-${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.textContent = message;
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 300);
  }, type === 'error' ? 5000 : 2600);
}

/* ---------- Modal dialogs ---------- */

/**
 * Open a modal. `body` is an HTML string. `onSubmit(form)` may return false to keep it open
 * (or throw to show an error). Resolves with the onSubmit result, or null when cancelled.
 */
export function modal({ title, body, submitLabel = 'Simpan', cancelLabel = 'Batal', danger = false, wide = false, onOpen, onSubmit, hideSubmit = false }) {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = `modal${wide ? ' modal-wide' : ''}`;
    dlg.innerHTML = html`
      <form method="dialog" class="modal-form" novalidate>
        <header class="modal-header">
          <h2>${title}</h2>
          <button type="button" class="icon-btn" data-close aria-label="Tutup">&times;</button>
        </header>
        <div class="modal-body">${raw(body)}</div>
        <p class="modal-error" hidden></p>
        <footer class="modal-footer">
          ${cancelLabel ? raw(html`<button type="button" class="btn btn-ghost" data-close>${cancelLabel}</button>`) : ''}
          ${hideSubmit ? '' : raw(html`<button type="submit" class="btn ${danger ? 'btn-danger' : 'btn-primary'}">${submitLabel}</button>`)}
        </footer>
      </form>`;
    document.body.appendChild(dlg);
    const form = dlg.querySelector('form');
    const errEl = dlg.querySelector('.modal-error');
    let result = null;

    const close = () => {
      dlg.close();
      dlg.remove();
      resolve(result);
    };
    dlg.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    dlg.addEventListener('cancel', (e) => {
      e.preventDefault();
      close();
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      errEl.hidden = true;
      if (!form.reportValidity()) return;
      const btn = form.querySelector('button[type=submit]');
      if (btn) btn.disabled = true;
      try {
        const r = onSubmit ? await onSubmit(form, dlg) : true;
        if (r === false) return;
        result = r === undefined ? true : r;
        close();
      } catch (err) {
        errEl.textContent = err.message || String(err);
        errEl.hidden = false;
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    dlg.showModal();
    onOpen?.(dlg, close);
  });
}

export function confirmDialog(message, { title = 'Pengesahan', okLabel = 'Ya, teruskan', danger = false } = {}) {
  return modal({
    title,
    body: html`<p class="confirm-text">${message}</p>`,
    submitLabel: okLabel,
    danger,
  }).then(Boolean);
}

/* ---------- Image helpers ---------- */

/** Read an image file and downscale it to a PNG/JPEG data URL (keeps PDFs and DB rows small). */
export function imageFileToDataURL(file, maxW = 600, maxH = 300) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca fail'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Fail bukan imej yang sah'));
      img.onload = () => {
        const scale = Math.min(1, maxW / img.width, maxH / img.height);
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/png'));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
