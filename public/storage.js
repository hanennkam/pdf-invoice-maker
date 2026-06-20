// public/storage.js — async replacement for localStorage invoice functions
// Translates between frontend camelCase and API/DB snake_case automatically.

const API = '/api/invoices';

function calcTotals(items, taxRate) {
  const subtotal = (items || []).reduce((sum, item) => sum + (item.qty || 0) * (item.rate || 0), 0);
  const tax = subtotal * ((taxRate || 0) / 100);
  return { subtotal, tax, total: subtotal + tax };
}

function fromApiRow(row) {
  return {
    id: row.id,
    invoiceNumber: row.invoice_number,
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
    dueDate: row.due_date || '',
    notes: row.notes || '',
    niche: row.niche || 'jersey',
    createdAt: row.created_at || '',
    updatedAt: row.updated_at || '',
  };
}

function toApiBody(invoice) {
  const { subtotal, tax, total } = calcTotals(invoice.lineItems || [], invoice.taxRate ?? 0);
  return {
    invoice_number: invoice.invoiceNumber || '',
    client_name: invoice.clientName || '',
    client_email: invoice.clientEmail || '',
    client_phone: invoice.clientPhone || '',
    client_address: invoice.clientAddress || '',
    items: JSON.stringify(invoice.lineItems || []),
    subtotal,
    tax,
    total,
    tax_rate: invoice.taxRate ?? 0,
    status: invoice.status || 'draft',
    issue_date: invoice.issueDate || '',
    due_date: invoice.dueDate || '',
    notes: invoice.notes || '',
    niche: invoice.niche || 'jersey',
  };
}

export async function getInvoices() {
  const res = await fetch(API);
  if (!res.ok) throw new Error(`GET /api/invoices failed: ${res.status}`);
  const rows = await res.json();
  return rows.map(fromApiRow);
}

export async function getInvoice(id) {
  const res = await fetch(`${API}/${id}`);
  if (!res.ok) return null;
  const row = await res.json();
  return fromApiRow(row);
}

export async function saveInvoice(invoice) {
  const isUpdate = !!invoice.id;
  const body = toApiBody(invoice);
  const res = await fetch(isUpdate ? `${API}/${invoice.id}` : API, {
    method: isUpdate ? 'PUT' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(isUpdate ? { ...body, id: invoice.id } : body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Save failed: ${res.status}`);
  }
  const saved = await res.json();
  return fromApiRow(saved);
}

export async function deleteInvoice(id) {
  const res = await fetch(`${API}/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`Delete failed: ${res.status}`);
  return res.json();
}