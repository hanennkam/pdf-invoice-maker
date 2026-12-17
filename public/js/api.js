// public/js/api.js — thin client for the Worker JSON API, plus a small shared cache.

import { NICHE_IDS } from './catalog.js';

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

let onUnauthorized = () => {};
export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

export async function request(method, path, body) {
  let res;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      headers: body !== undefined ? { 'Content-Type': 'application/json' } : {},
      body: body !== undefined ? JSON.stringify(body) : undefined,
      credentials: 'same-origin',
    });
  } catch {
    throw new ApiError(0, 'Tiada sambungan internet. Cuba lagi.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith('auth/')) onUnauthorized();
  if (!res.ok) throw new ApiError(res.status, data.error || `Ralat ${res.status}`);
  return data;
}

export const api = {
  get: (p) => request('GET', p),
  post: (p, b = {}) => request('POST', p, b),
  put: (p, b = {}) => request('PUT', p, b),
  del: (p) => request('DELETE', p),
};

/* ---------- Cached reference data ---------- */

const cache = {
  settings: null,
  clients: null,
  items: null,
};

export function invalidate(...keys) {
  for (const k of keys.length ? keys : Object.keys(cache)) cache[k] = null;
}

export async function getSettings(force = false) {
  if (!cache.settings || force) cache.settings = await api.get('settings');
  return cache.settings;
}

export async function getClients(force = false) {
  if (!cache.clients || force) cache.clients = await api.get('clients');
  return cache.clients;
}

export async function getItemHistory(force = false) {
  if (!cache.items || force) cache.items = await api.get('items').catch(() => []);
  return cache.items;
}

/**
 * Effective business profile for a category: the category's own values,
 * falling back field-by-field to the main ("default") profile.
 */
export function resolveProfile(settings, niche) {
  const base = settings?.profiles?.default || {};
  const own = settings?.profiles?.[niche] || {};
  const out = { ...base };
  for (const [k, v] of Object.entries(own)) {
    if (typeof v === 'string' ? v.trim() : v) out[k] = v;
  }
  return out;
}

/**
 * The old app kept business profiles in this browser's localStorage only.
 * Push them to the server once so every device sees the same profile.
 */
export async function migrateLocalProfiles() {
  const KEY = 'invoice-maker-businesses';
  const DONE = 'invoice-maker-profiles-migrated';
  if (localStorage.getItem(DONE)) return false;
  let stored;
  try {
    stored = JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    stored = null;
  }
  if (!stored || typeof stored !== 'object') {
    localStorage.setItem(DONE, '1');
    return false;
  }
  const settings = await getSettings(true);
  const map = {
    name: 'name', email: 'email', phone: 'phone', address: 'address', ssmNo: 'ssm_no',
    bankAccountName: 'bank_account_name', bankName: 'bank_name', bankAccountNo: 'bank_account_no',
    defaultNotes: 'default_notes', signerName: 'signer_name', signatureData: 'signature_data',
  };
  let pushed = 0;
  for (const niche of NICHE_IDS) {
    const local = stored[niche];
    if (!local || settings.profiles?.[niche]) continue;
    const base = settings.profiles?.default || {};
    const body = {};
    let differs = false;
    for (const [from, to] of Object.entries(map)) {
      const v = String(local[from] || '').trim();
      // Only keep values that differ from the main profile, so the category inherits the rest
      body[to] = v && v !== String(base[to] || '').trim() ? v : '';
      if (body[to]) differs = true;
    }
    if (!differs) continue;
    await api.put(`settings/profiles/${niche}`, body);
    pushed++;
  }
  localStorage.setItem(DONE, '1');
  if (pushed) invalidate('settings');
  return pushed > 0;
}
