// public/quotations-storage.js — async replacement for localStorage quotation functions
// Translates between frontend camelCase and API/DB snake_case automatically.
// Mirrors storage.js pattern exactly.

const API = '/api/quotations';

function calcTotals(items, taxRate) {
  const subtotal = (items || []).reduce((sum, item) => sum + (item.qty || 0) * (item.rate || 0), 0);
  const tax = subtotal * ((taxRate || 0) / 100);
  return { subtotal, tax, total: subtotal + tax };
}

function fromApiRow(row) {
  return {
    id: row.id,
    quoteNumber: row.quote_number,
    clientName: row.client_name,
    clientEmail: row.client_email || '',
    clientPhone: row.client_phone || '',
    clientAddress: row.client_address || '',
    lineItems: JSON.parse(row.items || '[]'),
    subtotal: row.subtotal ?? 0,
    tax: row.tax ?? 0,
    total: row.total ?? 0,
    taxRate: row.tax_rate ?? 0,
    status: row.status || 'draft',
    issueDate: row.issue_date || '',
    validUntil: row.valid_until || '',
    notes: row.notes || '',
    niche: row.niche || 'jersey',
    convertedInvoiceId: row.converted_invoice_id || null,
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

function toApiBody(quotation) {
  const { subtotal, tax, total } = calcTotals(quotation.lineItems || [], quotation.taxRate ?? 0);
  return {
    quote_number: quotation.quoteNumber || '',
    client_name: quotation.clientName || '',
    client_email: quotation.clientEmail || '',
    client_phone: quotation.clientPhone || '',
    client_address: quotation.clientAddress || '',
    items: JSON.stringify(quotation.lineItems || []),
    subtotal,
    tax,
    total,
    tax_rate: quotation.taxRate ?? 0,
    status: quotation.status || 'draft',
    issue_date: quotation.issueDate || '',
    valid_until: quotation.validUntil || '',
    notes: quotation.notes || '',
    niche: quotation.niche || 'jersey',
  };
}

export async function getQuotations() {
  const res = await fetch(API);
  if (!res.ok) throw new Error(`GET /api/quotations failed: ${res.status}`);
  const rows = await res.json();
  return rows.map(fromApiRow);
}

export async function getQuotation(id) {
  const res = await fetch(`${API}/${id}`);
  if (!res.ok) return null;
  const row = await res.json();
  return fromApiRow(row);
}

export async function saveQuotation(quotation) {
  const isUpdate = !!quotation.id;
  const body = toApiBody(quotation);
  const res = await fetch(isUpdate ? `${API}/${quotation.id}` : API, {
    method: isUpdate ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(isUpdate ? { ...body, id: quotation.id } : body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Save failed: ${res.status}`);
  }
  const saved = await res.json();
  return fromApiRow(saved);
}

export async function deleteQuotation(id) {
  const res = await fetch(`${API}/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`Delete failed: ${res.status}`);
  return res.json();
}

export async function convertQuotation(id) {
  const res = await fetch(`${API}/${id}/convert`, { method: 'POST' });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Convert failed: ${res.status}`);
  }
  return res.json();
}