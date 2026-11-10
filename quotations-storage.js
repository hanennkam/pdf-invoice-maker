// public/quotations-storage.js — async functions for the quotations API
// Mirrors storage.js so the pattern is familiar.

const API = '/api/quotations';

export async function getQuotations() {
  const res = await fetch(API);
  const rows = await res.json();
  return rows.map(r => ({ ...r, items: JSON.parse(r.items || '[]') }));
}

export async function getQuotation(id) {
  const res = await fetch(`${API}/${id}`);
  if (!res.ok) return null;
  const row = await res.json();
  return { ...row, items: JSON.parse(row.items || '[]') };
}

export async function saveQuotation(quote) {
  const isUpdate = !!quote.id;
  const res = await fetch(isUpdate ? `${API}/${quote.id}` : API, {
    method: isUpdate ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(quote)
  });
  return res.json();
}

export async function deleteQuotation(id) {
  const res = await fetch(`${API}/${id}`, { method: 'DELETE' });
  return res.json();
}

// Converts an accepted quote into a real invoice. Returns the new invoice object.
export async function convertQuotation(id) {
  const res = await fetch(`${API}/${id}/convert`, { method: 'POST' });
  return res.json();
}
