// public/js/main.js — app bootstrap: login, hash router, navigation chrome.

import { $, $$, html, toast } from './util.js';
import { api, getSettings, migrateLocalProfiles, setUnauthorizedHandler } from './api.js';
import { icon } from './icons.js';

import * as dashboard from './views/dashboard.js';
import * as documents from './views/documents.js';
import * as editor from './views/editor.js';
import * as payments from './views/payments.js';
import * as clients from './views/clients.js';
import * as settings from './views/settings.js';

const view = $('#view');
let current = null; // { leave?: () => boolean | Promise<boolean> }
let lastHash = location.hash;
let suppressNext = false;

/* ---------------- Routing ---------------- */

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [path, qs] = h.split('?');
  const parts = path.split('/').filter(Boolean);
  const query = Object.fromEntries(new URLSearchParams(qs || ''));
  return { parts, query };
}

function resolve({ parts, query }) {
  const [a, b] = parts;
  if (!a) return { mod: dashboard, params: {}, nav: '' };
  if (a === 'invoices' || a === 'quotations') {
    const kind = a === 'invoices' ? 'invoice' : 'quotation';
    if (!b) return { mod: documents, params: { kind, query }, nav: a };
    return { mod: editor, params: { kind, id: b === 'new' ? null : b, query }, nav: a };
  }
  if (a === 'payments') return { mod: payments, params: { query }, nav: 'payments' };
  if (a === 'clients') return { mod: clients, params: { id: b || null, query }, nav: 'clients' };
  if (a === 'settings') return { mod: settings, params: { query }, nav: 'settings' };
  if (a === 'more') return { mod: { render: renderMore }, params: {}, nav: 'more' };
  return { mod: { render: (el) => { el.innerHTML = html`<div class="page"><div class="empty">Halaman tidak dijumpai. <a href="#/">Kembali</a></div></div>`; } }, params: {}, nav: '' };
}

async function route() {
  if (suppressNext) {
    suppressNext = false;
    return;
  }
  if (current?.leave) {
    const ok = await current.leave();
    if (!ok) {
      suppressNext = true;
      location.hash = lastHash;
      return;
    }
  }
  lastHash = location.hash;

  const { mod, params, nav } = resolve(parseHash());
  setActiveNav(nav);
  document.body.classList.remove('nav-open');

  view.innerHTML = '<div class="page page-loading"><div class="spinner"></div></div>';
  try {
    current = (await mod.render(view, params)) || null;
  } catch (err) {
    console.error(err);
    current = null;
    view.innerHTML = html`<div class="page"><div class="empty error">
      <p><strong>Gagal memuatkan halaman.</strong></p><p>${err.message}</p>
      <button class="btn btn-secondary" onclick="location.reload()">Cuba lagi</button></div></div>`;
  }
  view.focus({ preventScroll: true });
  window.scrollTo(0, 0);
  hydrateIcons(view);
}

/** Navigate programmatically without triggering the leave-guard twice. */
export function go(hash, { replace = false } = {}) {
  if (replace) {
    history.replaceState(null, '', hash);
    route();
  } else {
    location.hash = hash;
  }
}

/** Used by views after a save turns "new" into a real id: update URL without re-rendering. */
export function setHashSilently(hash) {
  history.replaceState(null, '', hash);
  lastHash = hash;
}

function setActiveNav(nav) {
  $$('[data-route]').forEach((a) => a.classList.toggle('active', a.dataset.route === nav));
}

export function hydrateIcons(root = document) {
  $$('[data-icon]', root).forEach((el) => {
    if (el.querySelector(':scope > svg.icon')) return;
    el.insertAdjacentHTML('afterbegin', String(icon(el.dataset.icon)));
  });
}

/* ---------------- "More" page (mobile) ---------------- */

async function renderMore(el) {
  const status = await api.get('auth/status').catch(() => ({}));
  el.innerHTML = html`
    <div class="page">
      <header class="page-header"><h1>Lagi</h1></header>
      <div class="menu-list card">
        <a href="#/payments" data-icon="wallet">Bayaran &amp; Resit</a>
        <a href="#/clients" data-icon="users">Pelanggan</a>
        <a href="#/settings" data-icon="settings">Tetapan &amp; Profil Perniagaan</a>
        ${status.required ? html`<button type="button" id="more-logout" data-icon="logout">Log Keluar</button>` : ''}
      </div>
    </div>`;
  $('#more-logout', el)?.addEventListener('click', logout);
}

/* ---------------- Auth ---------------- */

async function logout() {
  await api.post('auth/logout').catch(() => {});
  location.reload();
}

function showLogin() {
  $('#app').hidden = true;
  $('#boot').hidden = true;
  $('#login').hidden = false;
  $('#login-password').focus();
}

async function startApp(status) {
  $('#login').hidden = true;
  $('#app').hidden = false;
  $('#boot').hidden = true;
  $('#logout-btn').hidden = !status.required;
  hydrateIcons(document);

  // Brand from main profile; one-off move of old browser-only profiles to the server
  try {
    await migrateLocalProfiles();
    const s = await getSettings();
    const name = s.profiles?.default?.name;
    if (name) {
      $('#brand-name').textContent = name;
      $('#brand-mark').textContent = name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
    }
  } catch (err) {
    console.warn('Settings load failed', err);
  }

  window.addEventListener('hashchange', route);
  window.addEventListener('beforeunload', (e) => {
    if (current?.isDirty?.()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  await route();
}

async function boot() {
  setUnauthorizedHandler(() => showLogin());
  $('#logout-btn').addEventListener('click', logout);

  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#login-error');
    err.hidden = true;
    try {
      await api.post('auth/login', { password: $('#login-password').value });
      $('#login-password').value = '';
      if ($('#app').hidden && !$('#view').childElementCount) await startApp({ required: true });
      else {
        $('#login').hidden = true;
        $('#app').hidden = false;
        route();
      }
    } catch (ex) {
      err.textContent = ex.message;
      err.hidden = false;
    }
  });

  let status;
  try {
    status = await api.get('auth/status');
  } catch (err) {
    $('#boot').innerHTML = html`<div class="empty error"><p>${err.message}</p><button class="btn btn-secondary" onclick="location.reload()">Cuba lagi</button></div>`;
    return;
  }
  if (status.required && !status.authed) {
    showLogin();
    return;
  }
  await startApp(status);
}

window.addEventListener('unhandledrejection', (e) => {
  console.error(e.reason);
  if (e.reason?.message) toast(e.reason.message, 'error');
});

boot();
