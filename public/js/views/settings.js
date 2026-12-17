// public/js/views/settings.js — business profiles (main + per category), numbering, defaults, backup

import { api, getSettings, invalidate } from '../api.js';
import { $, $$, html, toast, imageFileToDataURL, downloadBlob, todayISO, confirmDialog } from '../util.js';
import { NICHES } from '../catalog.js';
import { hydrateIcons } from '../main.js';

const PROFILE_FIELDS = [
  ['name', 'Nama Perniagaan', 'input'],
  ['ssm_no', 'No. Pendaftaran SSM', 'input'],
  ['phone', 'Telefon', 'input'],
  ['email', 'Emel', 'input'],
  ['address', 'Alamat', 'textarea', 3],
  ['bank_name', 'Bank', 'input'],
  ['bank_account_no', 'No. Akaun', 'input'],
  ['bank_account_name', 'Nama Akaun', 'input'],
  ['default_notes', 'Nota / Terma Invois', 'textarea', 4],
  ['quote_notes', 'Nota / Terma Sebut Harga', 'textarea', 4],
  ['signer_name', 'Nama Penandatangan', 'input'],
];

export async function render(el, { query }) {
  let settings = await getSettings(true);
  const tab = query.tab || 'profile';
  let niche = query.niche || 'default';
  const status = await api.get('auth/status').catch(() => ({}));

  function paint() {
    const profiles = settings.profiles || {};
    const main = profiles.default || {};
    const p = profiles[niche] || {};
    const isMain = niche === 'default';
    const appS = settings.app || {};

    el.innerHTML = html`
      <div class="page">
        <header class="page-header"><div><h1>Tetapan</h1><p class="muted">Profil perniagaan, penomboran dan data.</p></div></header>

        <div class="chips tabs" role="tablist">
          <a class="chip ${tab === 'profile' ? 'active' : ''}" href="#/settings?tab=profile">Profil Perniagaan</a>
          <a class="chip ${tab === 'numbers' ? 'active' : ''}" href="#/settings?tab=numbers">Penomboran &amp; Lalai</a>
          <a class="chip ${tab === 'data' ? 'active' : ''}" href="#/settings?tab=data">Data &amp; Keselamatan</a>
        </div>

        ${tab === 'profile' ? html`
          <div class="card form-card">
            <label class="field">
              <span>Profil untuk</span>
              <select id="s-niche">
                <option value="default" ${isMain ? 'selected' : ''}>Profil Utama (semua kategori)</option>
                ${Object.entries(NICHES).map(([id, n]) => html`<option value="${id}" ${niche === id ? 'selected' : ''}>Kategori: ${n.label}</option>`)}
              </select>
            </label>
            ${isMain
              ? html`<p class="notice">Maklumat ini dicetak pada <strong>semua</strong> invois, sebut harga dan resit.</p>`
              : html`<p class="notice">Isi hanya medan yang <strong>berbeza</strong> untuk kategori ini. Medan kosong akan guna Profil Utama (ditunjukkan dalam kelabu).</p>`}

            <form id="profile-form" novalidate>
              <div class="profile-images">
                <div class="field">
                  <span>Logo <small class="muted">(PNG/JPG, dicetak di atas kiri)</small></span>
                  <div class="logo-box" id="logo-box">${p.logo_data || (isMain ? '' : main.logo_data) ? html`<img src="${p.logo_data || main.logo_data}" alt="Logo">` : html`<span class="muted small">Tiada logo</span>`}</div>
                  <div class="row-gap">
                    <label class="btn btn-ghost btn-sm file-btn">Muat naik<input type="file" id="logo-file" accept="image/*" hidden></label>
                    <button type="button" class="btn btn-ghost btn-sm" id="logo-clear">Buang</button>
                  </div>
                </div>
                <div class="field">
                  <span>Tandatangan <small class="muted">(lukis dengan jari / tetikus)</small></span>
                  <canvas id="sig-pad" class="sig-pad" width="480" height="150"></canvas>
                  <div class="row-gap">
                    <button type="button" class="btn btn-ghost btn-sm" id="sig-clear">Padam tandatangan</button>
                  </div>
                </div>
              </div>

              <div class="form-grid cols-2">
                ${PROFILE_FIELDS.map(([key, label, type, rows]) => {
                  const ph = isMain ? '' : main[key] || '';
                  const wide = type === 'textarea' ? 'span-2' : '';
                  return type === 'textarea'
                    ? html`<label class="field ${wide}"><span>${label}</span><textarea name="${key}" rows="${rows}" placeholder="${ph}">${p[key] || ''}</textarea></label>`
                    : html`<label class="field"><span>${label}</span><input name="${key}" value="${p[key] || ''}" placeholder="${ph}"></label>`;
                })}
              </div>
              <div class="form-actions">
                ${!isMain && profiles[niche] ? html`<button type="button" class="btn btn-ghost" id="profile-reset">Guna Profil Utama sepenuhnya</button>` : ''}
                <button type="submit" class="btn btn-primary">Simpan Profil</button>
              </div>
            </form>
          </div>` : ''}

        ${tab === 'numbers' ? html`
          <form class="card form-card" id="app-form" novalidate>
            <h2 class="card-title">Penomboran</h2>
            <p class="muted small">Nombor seterusnya dikira automatik daripada nombor terbesar yang wujud bagi awalan tersebut. "Mula dari" berguna jika anda mahu lompat ke nombor tertentu.</p>
            <div class="form-grid cols-3">
              <label class="field"><span>Awalan Invois</span><input name="invoice_prefix" value="${appS.invoice_prefix}"></label>
              <label class="field"><span>Awalan Sebut Harga</span><input name="quote_prefix" value="${appS.quote_prefix}"></label>
              <label class="field"><span>Awalan Resit</span><input name="receipt_prefix" value="${appS.receipt_prefix}"></label>
              <label class="field"><span>Invois mula dari</span><input type="number" min="1" name="invoice_start" value="${appS.invoice_start}"></label>
              <label class="field"><span>Sebut harga mula dari</span><input type="number" min="1" name="quote_start" value="${appS.quote_start}"></label>
              <label class="field"><span>Resit mula dari</span><input type="number" min="1" name="receipt_start" value="${appS.receipt_start}"></label>
              <label class="field"><span>Bilangan digit</span><input type="number" min="1" max="8" name="number_padding" value="${appS.number_padding}"></label>
            </div>
            <p class="muted small" id="num-preview"></p>

            <h2 class="card-title">Nilai Lalai</h2>
            <div class="form-grid cols-2">
              <label class="field"><span>Kategori lalai untuk dokumen baru</span>
                <select name="default_niche">${Object.entries(NICHES).map(([id, n]) => html`<option value="${id}" ${appS.default_niche === id ? 'selected' : ''}>${n.label}</option>`)}</select>
              </label>
              <label class="field"><span>SST / Cukai lalai (%)</span><input type="number" min="0" step="0.01" name="default_tax_rate" value="${appS.default_tax_rate}"></label>
              <label class="field"><span>Tempoh bayaran invois (hari)</span><input type="number" min="0" name="default_due_days" value="${appS.default_due_days}"></label>
              <label class="field"><span>Tempoh sah sebut harga (hari)</span><input type="number" min="0" name="default_valid_days" value="${appS.default_valid_days}"></label>
            </div>
            <div class="form-actions"><button type="submit" class="btn btn-primary">Simpan Tetapan</button></div>
          </form>` : ''}

        ${tab === 'data' ? html`
          <div class="card form-card">
            <h2 class="card-title">Sandaran Data</h2>
            <p class="muted">Muat turun semua invois, sebut harga, pelanggan, bayaran dan tetapan dalam satu fail JSON. Simpan di Google Drive / iCloud sebagai sandaran berkala.</p>
            <div class="form-actions start"><button type="button" class="btn btn-secondary" id="backup" data-icon="download">Muat Turun Sandaran</button></div>
          </div>
          <div class="card form-card">
            <h2 class="card-title">Keselamatan</h2>
            ${status.required
              ? html`<p class="notice notice-success">Sistem ini dilindungi kata laluan. Sesi log masuk tamat selepas 30 hari.</p>
                     <div class="form-actions start"><button type="button" class="btn btn-ghost" id="logout" data-icon="logout">Log Keluar</button></div>`
              : html`<div class="notice notice-warn">
                  <strong>Sistem belum dikunci.</strong> Sesiapa yang tahu URL ini boleh melihat data pelanggan anda.
                  Untuk aktifkan kata laluan, jalankan sekali di terminal projek:
                  <pre>wrangler secret put APP_PASSWORD</pre>
                  dan masukkan kata laluan pilihan anda. Tiada perubahan kod diperlukan.
                </div>`}
          </div>` : ''}
      </div>`;

    hydrateIcons(el);
    if (tab === 'profile') bindProfile(p);
    if (tab === 'numbers') bindApp();
    if (tab === 'data') bindData();
  }

  /* ---------- Profile ---------- */
  let logoData = '';
  let sig;

  function bindProfile(p) {
    logoData = p.logo_data || '';
    sig = signaturePad($('#sig-pad', el), p.signature_data || '');

    $('#s-niche', el).addEventListener('change', (e) => {
      niche = e.target.value;
      history.replaceState(null, '', `#/settings?tab=profile&niche=${niche}`);
      paint();
    });

    $('#logo-file', el).addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        logoData = await imageFileToDataURL(file, 600, 240);
        $('#logo-box', el).innerHTML = html`<img src="${logoData}" alt="Logo">`.toString();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    $('#logo-clear', el).addEventListener('click', () => {
      logoData = '';
      $('#logo-box', el).innerHTML = '<span class="muted small">Tiada logo</span>';
    });
    $('#sig-clear', el).addEventListener('click', () => sig.clear());

    $('#profile-reset', el)?.addEventListener('click', async () => {
      const ok = await confirmDialog('Kosongkan semua tetapan khas kategori ini? Kategori ini akan guna Profil Utama sepenuhnya.');
      if (!ok) return;
      const empty = Object.fromEntries([...PROFILE_FIELDS.map(([k]) => k), 'logo_data', 'signature_data'].map((k) => [k, '']));
      await api.put(`settings/profiles/${niche}`, empty);
      settings = await getSettings(true);
      toast('Kategori kini guna Profil Utama.');
      paint();
    });

    $('#profile-form', el).addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = e.target;
      const body = Object.fromEntries(PROFILE_FIELDS.map(([k]) => [k, f[k].value.trim()]));
      body.logo_data = logoData;
      body.signature_data = sig.toDataURL();
      try {
        await api.put(`settings/profiles/${niche}`, body);
        invalidate('settings');
        settings = await getSettings(true);
        if (niche === 'default' && body.name) $('#brand-name').textContent = body.name;
        toast('Profil disimpan.');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  /* ---------- Numbering & defaults ---------- */
  function bindApp() {
    const f = $('#app-form', el);
    const preview = () => {
      const pad = Math.max(1, Math.min(8, Number(f.number_padding.value) || 4));
      const ex = (prefix, start) => `${prefix}${String(Math.max(1, Number(start) || 1)).padStart(pad, '0')}`;
      $('#num-preview', el).textContent = `Contoh format: ${ex(f.invoice_prefix.value, f.invoice_start.value)} · ${ex(f.quote_prefix.value, f.quote_start.value)} · ${ex(f.receipt_prefix.value, f.receipt_start.value)}`;
    };
    f.addEventListener('input', preview);
    preview();
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const body = Object.fromEntries($$('input, select', f).map((i) => [i.name, i.value]));
      try {
        settings.app = await api.put('settings/app', body);
        invalidate('settings');
        toast('Tetapan disimpan.');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  /* ---------- Data ---------- */
  function bindData() {
    $('#backup', el)?.addEventListener('click', async () => {
      try {
        const data = await api.get('export');
        downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `invoice-backup-${todayISO()}.json`);
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    $('#logout', el)?.addEventListener('click', async () => {
      await api.post('auth/logout').catch(() => {});
      location.reload();
    });
  }

  paint();
}

/* ---------- Signature pad (pointer events, keeps strokes crisp) ---------- */
function signaturePad(canvas, initial) {
  const ctx = canvas.getContext('2d');
  let drawing = false;
  let last = null;
  let dirty = !!initial;

  const setup = () => {
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0f172a';
  };
  setup();

  if (initial) {
    const img = new Image();
    img.onload = () => ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.src = initial;
  }

  const pos = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * canvas.width, y: ((e.clientY - r.top) / r.height) * canvas.height };
  };

  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    drawing = true;
    last = pos(e);
    ctx.beginPath();
    ctx.arc(last.x, last.y, 1, 0, Math.PI * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    dirty = true;
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    e.preventDefault();
    const p = pos(e);
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last = p;
  });
  const end = () => { drawing = false; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  return {
    clear() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      dirty = false;
    },
    toDataURL() {
      if (!dirty) return '';
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      for (let i = 3; i < data.length; i += 4) if (data[i]) return canvas.toDataURL('image/png');
      return '';
    },
  };
}
