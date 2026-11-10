// public/settings-storage.js
// Async replacement for localStorage business profiles.
// Reads/writes business settings via /api/settings/:niche

const SETTINGS_API = '/api/settings';

export async function getSettings(niche) {
  const res = await fetch(`${SETTINGS_API}/${niche}`);
  if (!res.ok) {
    if (res.status === 404) return null;
    throw new Error(`GET /api/settings/${niche} failed: ${res.status}`);
  }
  const row = await res.json();
  return fromApiSettings(row);
}

export async function saveSettings(niche, profile) {
  const body = toApiSettings(niche, profile);
  const res = await fetch(`${SETTINGS_API}/${niche}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`PUT /api/settings/${niche} failed: ${res.status}`);
  }
  return fromApiSettings(await res.json());
}

export async function listSettings() {
  const res = await fetch(SETTINGS_API);
  if (!res.ok) throw new Error(`GET /api/settings failed: ${res.status}`);
  const rows = await res.json();
  return rows.map(fromApiSettings);
}

function fromApiSettings(row) {
  if (!row) return null;
  return {
    niche: row.niche,
    name: row.name || '',
    email: row.email || '',
    phone: row.phone || '',
    address: row.address || '',
    ssmNo: row.ssm_no || '',
    bankAccountName: row.bank_account_name || '',
    bankName: row.bank_name || '',
    bankAccountNo: row.bank_account_no || '',
    defaultNotes: row.default_notes || '',
    signerName: row.signer_name || '',
    signatureData: row.signature_data || '',
  };
}

function toApiSettings(niche, profile) {
  return {
    niche,
    name: profile.name || '',
    email: profile.email || '',
    phone: profile.phone || '',
    address: profile.address || '',
    ssm_no: profile.ssmNo || '',
    bank_account_name: profile.bankAccountName || '',
    bank_name: profile.bankName || '',
    bank_account_no: profile.bankAccountNo || '',
    default_notes: profile.defaultNotes || '',
    signer_name: profile.signerName || '',
    signature_data: profile.signatureData || '',
  };
}