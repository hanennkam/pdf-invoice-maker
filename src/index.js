// src/index.js — Cloudflare Worker for Invoice Maker
// Serves the SPA from public/ and the JSON API under /api/*, backed by D1.
//
// The database schema is created/upgraded automatically on the first request
// (see ensureSchema), so a plain `wrangler deploy` is enough — no manual
// migration step is required.
//
// Optional login: set a secret APP_PASSWORD (`wrangler secret put APP_PASSWORD`)
// and every /api/* call will require a signed session cookie.

/* ------------------------------------------------------------------ */
/* Defaults                                                            */
/* ------------------------------------------------------------------ */

const DEFAULT_PROFILE = {
  name: 'HANENNKAM RISE VENTURES',
  address: 'A-G-13, Tower 1,\nDhuam University Village,\nPekan, 26600, Pahang, MY',
  phone: '+60 16-823 4659',
  email: 'bvrcodeapparel@gmail.com',
  ssm_no: '003629343-U',
  bank_account_name: 'HANENNKAM RISE VENTURES ENT.',
  bank_name: 'MAYBANK',
  bank_account_no: '506230638578',
  default_notes:
    '1. Semua cek hendaklah dicross dan dibayar kepada akaun di atas atau direct bank-in.\n' +
    '2. Barangan yang dijual tidak boleh dipulangkan atau dibayar balik.\n' +
    '3. Bayaran deposit 50% diperlukan untuk semua pesanan sebelum pemprosesan.',
  quote_notes:
    '1. Sebut harga ini sah sehingga tarikh yang dinyatakan.\n' +
    '2. Harga tertakluk kepada perubahan selepas tempoh sah.\n' +
    '3. Bayaran deposit 50% diperlukan untuk mengesahkan tempahan.',
  signer_name: '',
  signature_data: '',
  logo_data: '',
};

const DEFAULT_APP_SETTINGS = {
  invoice_prefix: 'I-',
  quote_prefix: 'Q-',
  receipt_prefix: 'RS-',
  number_padding: '4',
  invoice_start: '1',
  quote_start: '1',
  receipt_start: '1',
  default_due_days: '14',
  default_valid_days: '30',
  default_tax_rate: '0',
  default_niche: 'jersey',
};

const PROFILE_COLS = [
  'name', 'email', 'phone', 'address', 'ssm_no',
  'bank_account_name', 'bank_name', 'bank_account_no',
  'default_notes', 'quote_notes', 'signer_name', 'signature_data', 'logo_data',
];

const DOC_TYPES = {
  invoices: {
    table: 'invoices',
    numberCol: 'invoice_number',
    endCol: 'due_date',
    numberType: 'invoice',
    allowedStatus: ['draft', 'sent', 'cancelled', 'partial', 'paid'],
    label: 'invois',
  },
  quotations: {
    table: 'quotations',
    numberCol: 'quote_number',
    endCol: 'valid_until',
    numberType: 'quotation',
    allowedStatus: ['draft', 'sent', 'accepted', 'rejected'],
    label: 'sebut harga',
  },
};

const NUMBER_SOURCES = {
  invoice: { table: 'invoices', col: 'invoice_number', prefixKey: 'invoice_prefix', startKey: 'invoice_start' },
  quotation: { table: 'quotations', col: 'quote_number', prefixKey: 'quote_prefix', startKey: 'quote_start' },
  receipt: { table: 'payments', col: 'receipt_number', prefixKey: 'receipt_prefix', startKey: 'receipt_start' },
};

const PAYMENT_METHODS = ['bank', 'cash', 'card', 'cheque', 'ewallet', 'other'];

/* ------------------------------------------------------------------ */
/* Entry                                                               */
/* ------------------------------------------------------------------ */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      try {
        await ensureSchema(env);
        return await handleApi(request, env, url);
      } catch (err) {
        const status = err.status || 500;
        if (status >= 500) console.error(err);
        return json({ error: err.message || 'Ralat pelayan' }, status);
      }
    }

    // Legacy one-time page — no longer served
    if (url.pathname === '/migrate-once.html') {
      return new Response('Gone.', { status: 410 });
    }

    return env.ASSETS.fetch(request);
  },
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
  });
}

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const num = (v, fallback = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};
const str = (v) => (v == null ? '' : String(v)).trim();
const nowStamp = () => new Date().toISOString().replace('T', ' ').slice(0, 19);
const todayISO = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10); // Malaysia time
const addDays = (iso, days) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Number(days || 0));
  return d.toISOString().slice(0, 10);
};

async function readBody(request) {
  try {
    return await request.json();
  } catch {
    throw new HttpError(400, 'Data JSON tidak sah');
  }
}

function parseItems(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function normalizeItems(items) {
  return parseItems(items)
    .map((it) => ({
      description: str(it.description),
      notes: str(it.notes),
      qty: num(it.qty),
      unit: str(it.unit),
      rate: round2(it.rate),
    }))
    .filter((it) => it.description || it.qty || it.rate);
}

/** Server-side source of truth for document totals. */
function computeTotals(items, discountType, discountValue, taxRate) {
  const subtotal = round2(items.reduce((s, it) => s + round2(it.qty * it.rate), 0));
  const dv = Math.max(0, num(discountValue));
  let discount = discountType === 'percent' ? round2((subtotal * Math.min(dv, 100)) / 100) : round2(dv);
  discount = Math.min(discount, subtotal);
  const taxable = round2(subtotal - discount);
  const tax = round2((taxable * Math.max(0, num(taxRate))) / 100);
  return { subtotal, discount, tax, total: round2(taxable + tax) };
}

function deriveInvoiceStatus(current, total, paid) {
  if (current === 'cancelled') return 'cancelled';
  if (paid > 0 && paid + 0.005 >= total) return 'paid';
  if (paid > 0) return 'partial';
  if (current === 'paid' || current === 'partial' || current === 'overdue') return 'sent';
  return current || 'draft';
}

function rowOut(row) {
  if (!row) return row;
  const out = { ...row };
  if ('items' in out) out.items = parseItems(out.items);
  return out;
}

/* ------------------------------------------------------------------ */
/* Schema / migrations (idempotent, runs once per isolate)             */
/* ------------------------------------------------------------------ */

// Only a plain flag is shared between requests. Workers drops a promise whose
// creating request has ended, so caching the migration promise globally made
// every later request fail if the first one was cancelled mid-migration.
// migrate() is idempotent, so concurrent first requests may each run it.
let schemaDone = false;

async function ensureSchema(env) {
  if (schemaDone) return;
  await migrate(env);
  schemaDone = true;
}

const TABLES = {
  invoices: {
    id: 'TEXT PRIMARY KEY',
    invoice_number: "TEXT NOT NULL DEFAULT ''",
    title: "TEXT NOT NULL DEFAULT ''",
    client_id: 'TEXT',
    client_name: "TEXT NOT NULL DEFAULT ''",
    client_email: "TEXT NOT NULL DEFAULT ''",
    client_phone: "TEXT NOT NULL DEFAULT ''",
    client_address: "TEXT NOT NULL DEFAULT ''",
    items: "TEXT NOT NULL DEFAULT '[]'",
    subtotal: 'REAL NOT NULL DEFAULT 0',
    discount_type: "TEXT NOT NULL DEFAULT 'amount'",
    discount_value: 'REAL NOT NULL DEFAULT 0',
    discount: 'REAL NOT NULL DEFAULT 0',
    tax_rate: 'REAL NOT NULL DEFAULT 0',
    tax: 'REAL NOT NULL DEFAULT 0',
    total: 'REAL NOT NULL DEFAULT 0',
    amount_paid: 'REAL NOT NULL DEFAULT 0',
    status: "TEXT NOT NULL DEFAULT 'draft'",
    issue_date: "TEXT NOT NULL DEFAULT ''",
    due_date: "TEXT NOT NULL DEFAULT ''",
    notes: "TEXT NOT NULL DEFAULT ''",
    niche: "TEXT NOT NULL DEFAULT 'jersey'",
    quotation_id: 'TEXT',
    created_at: "TEXT NOT NULL DEFAULT ''",
    updated_at: "TEXT NOT NULL DEFAULT ''",
  },
  quotations: {
    id: 'TEXT PRIMARY KEY',
    quote_number: "TEXT NOT NULL DEFAULT ''",
    title: "TEXT NOT NULL DEFAULT ''",
    client_id: 'TEXT',
    client_name: "TEXT NOT NULL DEFAULT ''",
    client_email: "TEXT NOT NULL DEFAULT ''",
    client_phone: "TEXT NOT NULL DEFAULT ''",
    client_address: "TEXT NOT NULL DEFAULT ''",
    items: "TEXT NOT NULL DEFAULT '[]'",
    subtotal: 'REAL NOT NULL DEFAULT 0',
    discount_type: "TEXT NOT NULL DEFAULT 'amount'",
    discount_value: 'REAL NOT NULL DEFAULT 0',
    discount: 'REAL NOT NULL DEFAULT 0',
    tax_rate: 'REAL NOT NULL DEFAULT 0',
    tax: 'REAL NOT NULL DEFAULT 0',
    total: 'REAL NOT NULL DEFAULT 0',
    status: "TEXT NOT NULL DEFAULT 'draft'",
    issue_date: "TEXT NOT NULL DEFAULT ''",
    valid_until: "TEXT NOT NULL DEFAULT ''",
    notes: "TEXT NOT NULL DEFAULT ''",
    niche: "TEXT NOT NULL DEFAULT 'jersey'",
    converted_invoice_id: 'TEXT',
    created_at: "TEXT NOT NULL DEFAULT ''",
    updated_at: "TEXT NOT NULL DEFAULT ''",
  },
  clients: {
    id: 'TEXT PRIMARY KEY',
    name: "TEXT NOT NULL DEFAULT ''",
    email: "TEXT NOT NULL DEFAULT ''",
    phone: "TEXT NOT NULL DEFAULT ''",
    address: "TEXT NOT NULL DEFAULT ''",
    notes: "TEXT NOT NULL DEFAULT ''",
    created_at: "TEXT NOT NULL DEFAULT ''",
    updated_at: "TEXT NOT NULL DEFAULT ''",
  },
  payments: {
    id: 'TEXT PRIMARY KEY',
    invoice_id: "TEXT NOT NULL DEFAULT ''",
    receipt_number: "TEXT NOT NULL DEFAULT ''",
    amount: 'REAL NOT NULL DEFAULT 0',
    method: "TEXT NOT NULL DEFAULT 'bank'",
    reference: "TEXT NOT NULL DEFAULT ''",
    paid_at: "TEXT NOT NULL DEFAULT ''",
    notes: "TEXT NOT NULL DEFAULT ''",
    created_at: "TEXT NOT NULL DEFAULT ''",
  },
  business_settings: {
    niche: 'TEXT PRIMARY KEY',
    ...Object.fromEntries(PROFILE_COLS.map((c) => [c, "TEXT NOT NULL DEFAULT ''"])),
    created_at: "TEXT NOT NULL DEFAULT ''",
    updated_at: "TEXT NOT NULL DEFAULT ''",
  },
  app_settings: {
    key: 'TEXT PRIMARY KEY',
    value: "TEXT NOT NULL DEFAULT ''",
  },
};

const DATA_VERSION = '2';

async function migrate(env) {
  const db = env.DB;

  // 1. Tables + missing columns
  for (const [table, cols] of Object.entries(TABLES)) {
    const defs = Object.entries(cols).map(([c, d]) => `${c} ${d}`).join(', ');
    await db.prepare(`CREATE TABLE IF NOT EXISTS ${table} (${defs})`).run();

    const { results } = await db.prepare(`PRAGMA table_info(${table})`).all();
    const existing = new Set(results.map((r) => r.name));
    for (const [c, d] of Object.entries(cols)) {
      if (existing.has(c) || d.includes('PRIMARY KEY')) continue;
      try {
        await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${c} ${d}`).run();
      } catch (err) {
        // Another isolate may have added it a moment ago
        if (!/duplicate column/i.test(err.message)) throw err;
      }
    }
  }

  await db.batch([
    db.prepare('CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_invoices_client ON invoices(client_id)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_quotations_status ON quotations(status)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments(invoice_id)'),
    db.prepare('CREATE INDEX IF NOT EXISTS idx_clients_name ON clients(name)'),
  ]);

  // 2. One-off data upgrades, guarded by data_version
  const ver = await db.prepare("SELECT value FROM app_settings WHERE key = 'data_version'").first();
  if (ver && ver.value === DATA_VERSION) return;

  // 2a. Default app settings
  for (const [k, v] of Object.entries(DEFAULT_APP_SETTINGS)) {
    await db.prepare('INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)').bind(k, v).run();
  }

  // 2b. Main business profile (used by every category unless overridden)
  const hasDefault = await db.prepare("SELECT niche FROM business_settings WHERE niche = 'default'").first();
  if (!hasDefault) {
    const cols = ['niche', ...PROFILE_COLS, 'created_at', 'updated_at'];
    const now = nowStamp();
    await db.prepare(
      `INSERT INTO business_settings (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`
    ).bind('default', ...PROFILE_COLS.map((c) => DEFAULT_PROFILE[c] ?? ''), now, now).run();
  }

  // 2c. Old invoices stored "I-0115 SBM OFFSHORE" in the number field — split into number + title
  for (const t of Object.values(DOC_TYPES)) {
    const { results } = await db.prepare(
      `SELECT id, ${t.numberCol} AS n FROM ${t.table} WHERE title = ''`
    ).all();
    for (const r of results) {
      const m = /^([A-Za-z]{1,5}-?\d+)\s+[-–:]?\s*(.+)$/.exec(r.n || '');
      if (m) {
        await db.prepare(`UPDATE ${t.table} SET ${t.numberCol} = ?, title = ? WHERE id = ?`)
          .bind(m[1], m[2].trim(), r.id).run();
      }
    }
  }

  // 2d. Fill blank timestamps
  for (const t of ['invoices', 'quotations', 'clients']) {
    await db.prepare(`UPDATE ${t} SET created_at = ? WHERE created_at = ''`).bind(nowStamp()).run();
    await db.prepare(`UPDATE ${t} SET updated_at = created_at WHERE updated_at = ''`).run();
  }

  // 2e. Legacy "paid" invoices without payment rows → record one payment so balances stay right
  {
    const { results } = await db.prepare(
      `SELECT i.id, i.total, i.issue_date, i.updated_at FROM invoices i
       WHERE i.status = 'paid' AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.invoice_id = i.id)`
    ).all();
    for (const inv of results) {
      if (!(inv.total > 0)) continue;
      await db.prepare(
        `INSERT INTO payments (id, invoice_id, receipt_number, amount, method, reference, paid_at, notes, created_at)
         VALUES (?, ?, '', ?, 'other', '', ?, 'Dipindahkan dari status lama', ?)`
      ).bind(crypto.randomUUID(), inv.id, inv.total, (inv.updated_at || inv.issue_date || todayISO()).slice(0, 10), nowStamp()).run();
    }
    await db.prepare("UPDATE invoices SET status = 'sent' WHERE status = 'overdue'").run();
    await db.prepare(
      `UPDATE invoices SET amount_paid = COALESCE((SELECT SUM(amount) FROM payments p WHERE p.invoice_id = invoices.id), 0)`
    ).run();
  }

  // 2f. Build the client list from existing documents
  for (const t of Object.values(DOC_TYPES)) {
    const { results } = await db.prepare(
      `SELECT id, client_name, client_email, client_phone, client_address FROM ${t.table}
       WHERE (client_id IS NULL OR client_id = '') AND client_name <> '' ORDER BY created_at DESC`
    ).all();
    for (const doc of results) {
      const clientId = await upsertClient(db, {
        name: doc.client_name,
        email: doc.client_email,
        phone: doc.client_phone,
        address: doc.client_address,
      });
      await db.prepare(`UPDATE ${t.table} SET client_id = ? WHERE id = ?`).bind(clientId, doc.id).run();
    }
  }

  await db.prepare("INSERT OR REPLACE INTO app_settings (key, value) VALUES ('data_version', ?)").bind(DATA_VERSION).run();
}

/** Find a client by name (case-insensitive) or create one. Fills blank fields on an existing match. */
async function upsertClient(db, c) {
  const name = str(c.name);
  if (!name) return null;
  const existing = await db.prepare('SELECT * FROM clients WHERE lower(name) = lower(?) LIMIT 1').bind(name).first();
  if (existing) {
    const patch = {};
    for (const f of ['email', 'phone', 'address']) {
      if (!existing[f] && str(c[f])) patch[f] = str(c[f]);
    }
    if (Object.keys(patch).length) {
      const sets = Object.keys(patch).map((k) => `${k} = ?`).join(', ');
      await db.prepare(`UPDATE clients SET ${sets}, updated_at = ? WHERE id = ?`)
        .bind(...Object.values(patch), nowStamp(), existing.id).run();
    }
    return existing.id;
  }
  const id = crypto.randomUUID();
  const now = nowStamp();
  await db.prepare(
    'INSERT INTO clients (id, name, email, phone, address, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).bind(id, name, str(c.email), str(c.phone), str(c.address), str(c.notes), now, now).run();
  return id;
}

/* ------------------------------------------------------------------ */
/* Auth (optional — enabled when APP_PASSWORD secret is set)           */
/* ------------------------------------------------------------------ */

const SESSION_COOKIE = 'im_session';
const SESSION_DAYS = 30;

async function hmac(secret, message) {
  const key = await crypto.subtle.importKey(
    'raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function getCookie(request, name) {
  const header = request.headers.get('Cookie') || '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}

async function isAuthed(request, env) {
  if (!env.APP_PASSWORD) return true;
  const token = getCookie(request, SESSION_COOKIE);
  const [exp, sig] = token.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  const expected = await hmac(`session:${env.APP_PASSWORD}`, exp);
  return timingSafeEqual(sig, expected);
}

async function handleAuth(request, env, parts) {
  const action = parts[2];
  if (action === 'status' && request.method === 'GET') {
    return json({ required: !!env.APP_PASSWORD, authed: await isAuthed(request, env) });
  }
  if (action === 'login' && request.method === 'POST') {
    if (!env.APP_PASSWORD) return json({ ok: true });
    const body = await readBody(request);
    const given = await hmac('pw', str(body.password));
    const expected = await hmac('pw', env.APP_PASSWORD);
    if (!timingSafeEqual(given, expected)) {
      await new Promise((r) => setTimeout(r, 600));
      throw new HttpError(401, 'Kata laluan salah');
    }
    const exp = String(Date.now() + SESSION_DAYS * 86400000);
    const sig = await hmac(`session:${env.APP_PASSWORD}`, exp);
    return json({ ok: true }, 200, {
      'Set-Cookie': `${SESSION_COOKIE}=${exp}.${sig}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 86400}`,
    });
  }
  if (action === 'logout' && request.method === 'POST') {
    return json({ ok: true }, 200, {
      'Set-Cookie': `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
    });
  }
  throw new HttpError(404, 'Laluan tidak dijumpai');
}

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

async function handleApi(request, env, url) {
  const parts = url.pathname.split('/').filter(Boolean); // ['api', resource, id, sub]
  const resource = parts[1];

  if (resource === 'auth') return handleAuth(request, env, parts);

  if (!(await isAuthed(request, env))) throw new HttpError(401, 'Sila log masuk');

  // Same-origin only for writes (basic CSRF protection)
  if (request.method !== 'GET') {
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) throw new HttpError(403, 'Origin tidak dibenarkan');
  }

  switch (resource) {
    case 'invoices':
    case 'quotations':
      return handleDocs(request, env, parts, DOC_TYPES[resource]);
    case 'payments':
      return handlePayments(request, env, parts);
    case 'clients':
      return handleClients(request, env, parts);
    case 'settings':
      return handleSettings(request, env, parts);
    case 'next-number':
      return json({ number: await nextNumber(env.DB, parts[2]) });
    case 'items':
      return handleItemHistory(env);
    case 'export':
      return handleExport(env);
    default:
      throw new HttpError(404, 'Laluan tidak dijumpai');
  }
}

/* ------------------------------------------------------------------ */
/* Numbering                                                           */
/* ------------------------------------------------------------------ */

async function getAppSettings(db) {
  const { results } = await db.prepare('SELECT key, value FROM app_settings').all();
  const out = { ...DEFAULT_APP_SETTINGS };
  for (const r of results) out[r.key] = r.value;
  return out;
}

async function nextNumber(db, type) {
  const src = NUMBER_SOURCES[type];
  if (!src) throw new HttpError(400, 'Jenis nombor tidak sah');
  const app = await getAppSettings(db);
  const prefix = app[src.prefixKey] ?? '';
  const pad = Math.max(1, Math.min(8, parseInt(app.number_padding, 10) || 4));
  const start = Math.max(1, parseInt(app[src.startKey], 10) || 1);

  const { results } = await db.prepare(
    `SELECT ${src.col} AS n FROM ${src.table} WHERE ${src.col} LIKE ?`
  ).bind(`${prefix}%`).all();

  let max = start - 1;
  for (const r of results) {
    const m = /^(\d+)/.exec(String(r.n).slice(prefix.length));
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return `${prefix}${String(max + 1).padStart(pad, '0')}`;
}

/* ------------------------------------------------------------------ */
/* Invoices & quotations                                               */
/* ------------------------------------------------------------------ */

async function handleDocs(request, env, parts, t) {
  const db = env.DB;
  const id = parts[2];
  const sub = parts[3];
  const method = request.method;

  if (method === 'GET' && !id) {
    const { results } = await db.prepare(
      `SELECT * FROM ${t.table} ORDER BY issue_date DESC, created_at DESC`
    ).all();
    return json(results.map(rowOut));
  }

  if (method === 'GET' && id && !sub) {
    const row = await db.prepare(`SELECT * FROM ${t.table} WHERE id = ?`).bind(id).first();
    if (!row) throw new HttpError(404, `${t.label} tidak dijumpai`);
    const out = rowOut(row);
    if (t.table === 'invoices') {
      const { results } = await db.prepare(
        'SELECT * FROM payments WHERE invoice_id = ? ORDER BY paid_at, created_at'
      ).bind(id).all();
      out.payments = results;
    }
    return json(out);
  }

  if (method === 'POST' && !id) {
    const body = await readBody(request);
    const saved = await saveDoc(db, t, null, body);
    return json(saved, 201);
  }

  if (method === 'PUT' && id && !sub) {
    const body = await readBody(request);
    const saved = await saveDoc(db, t, id, body);
    return json(saved);
  }

  if (method === 'DELETE' && id && !sub) {
    const stmts = [db.prepare(`DELETE FROM ${t.table} WHERE id = ?`).bind(id)];
    if (t.table === 'invoices') {
      stmts.push(db.prepare('DELETE FROM payments WHERE invoice_id = ?').bind(id));
      stmts.push(db.prepare('UPDATE quotations SET converted_invoice_id = NULL WHERE converted_invoice_id = ?').bind(id));
    } else {
      stmts.push(db.prepare('UPDATE invoices SET quotation_id = NULL WHERE quotation_id = ?').bind(id));
    }
    await db.batch(stmts);
    return json({ deleted: id });
  }

  // POST /api/invoices/:id/payments
  if (t.table === 'invoices' && id && sub === 'payments' && method === 'POST') {
    const body = await readBody(request);
    return json(await addPayment(db, id, body), 201);
  }

  // POST /api/quotations/:id/convert
  if (t.table === 'quotations' && id && sub === 'convert' && method === 'POST') {
    return convertQuotation(db, id);
  }

  throw new HttpError(404, 'Laluan tidak dijumpai');
}

async function saveDoc(db, t, id, body) {
  const isInvoice = t.table === 'invoices';
  const existing = id ? await db.prepare(`SELECT * FROM ${t.table} WHERE id = ?`).bind(id).first() : null;
  if (id && !existing) throw new HttpError(404, `${t.label} tidak dijumpai`);

  const number = str(body[t.numberCol]) || (await nextNumber(db, t.numberType));
  const clash = await db.prepare(
    `SELECT id FROM ${t.table} WHERE ${t.numberCol} = ? AND id <> ? LIMIT 1`
  ).bind(number, id || '').first();
  if (clash) throw new HttpError(409, `No. ${number} sudah digunakan oleh ${t.label} lain`);

  const clientName = str(body.client_name);
  if (!clientName) throw new HttpError(400, 'Nama pelanggan diperlukan');

  const items = normalizeItems(body.items);
  if (!items.length) throw new HttpError(400, 'Tambah sekurang-kurangnya satu item');

  const discountType = body.discount_type === 'percent' ? 'percent' : 'amount';
  const discountValue = Math.max(0, num(body.discount_value));
  const taxRate = Math.max(0, num(body.tax_rate));
  const totals = computeTotals(items, discountType, discountValue, taxRate);

  // Link to (or create) a client record
  let clientId = str(body.client_id) || null;
  if (clientId) {
    const c = await db.prepare('SELECT id FROM clients WHERE id = ?').bind(clientId).first();
    if (!c) clientId = null;
  }
  if (!clientId) {
    clientId = await upsertClient(db, {
      name: clientName,
      email: body.client_email,
      phone: body.client_phone,
      address: body.client_address,
    });
  }

  let status = str(body.status) || (existing ? existing.status : 'draft');
  if (!t.allowedStatus.includes(status)) status = 'draft';

  const record = {
    [t.numberCol]: number,
    title: str(body.title),
    client_id: clientId,
    client_name: clientName,
    client_email: str(body.client_email),
    client_phone: str(body.client_phone),
    client_address: str(body.client_address),
    items: JSON.stringify(items),
    subtotal: totals.subtotal,
    discount_type: discountType,
    discount_value: discountValue,
    discount: totals.discount,
    tax_rate: taxRate,
    tax: totals.tax,
    total: totals.total,
    status,
    issue_date: str(body.issue_date) || todayISO(),
    [t.endCol]: str(body[t.endCol]),
    notes: String(body.notes ?? '').trim(),
    niche: str(body.niche) || 'jersey',
    updated_at: nowStamp(),
  };

  if (isInvoice) {
    const paidRow = id
      ? await db.prepare('SELECT COALESCE(SUM(amount), 0) AS s FROM payments WHERE invoice_id = ?').bind(id).first()
      : { s: 0 };
    record.amount_paid = round2(paidRow.s);
    record.status = deriveInvoiceStatus(status, record.total, record.amount_paid);
  }

  if (existing) {
    const cols = Object.keys(record);
    await db.prepare(`UPDATE ${t.table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`)
      .bind(...cols.map((c) => record[c]), id).run();
  } else {
    id = crypto.randomUUID();
    record.id = id;
    record.created_at = record.updated_at;
    if (isInvoice && body.quotation_id) record.quotation_id = str(body.quotation_id);
    const cols = Object.keys(record);
    await db.prepare(`INSERT INTO ${t.table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`)
      .bind(...cols.map((c) => record[c])).run();
  }

  const saved = rowOut(await db.prepare(`SELECT * FROM ${t.table} WHERE id = ?`).bind(id).first());
  if (isInvoice) {
    const { results } = await db.prepare(
      'SELECT * FROM payments WHERE invoice_id = ? ORDER BY paid_at, created_at'
    ).bind(id).all();
    saved.payments = results;
  }
  return saved;
}

async function convertQuotation(db, id) {
  const quote = await db.prepare('SELECT * FROM quotations WHERE id = ?').bind(id).first();
  if (!quote) throw new HttpError(404, 'Sebut harga tidak dijumpai');

  if (quote.converted_invoice_id) {
    const inv = await db.prepare('SELECT * FROM invoices WHERE id = ?').bind(quote.converted_invoice_id).first();
    if (inv) return json({ ...rowOut(inv), already: true });
  }

  const app = await getAppSettings(db);
  const invoiceId = crypto.randomUUID();
  const today = todayISO();
  const now = nowStamp();
  const number = await nextNumber(db, 'invoice');

  // Use the invoice terms of the profile rather than the quotation terms
  const profile = await db.prepare(
    "SELECT default_notes FROM business_settings WHERE niche IN (?, 'default') AND default_notes <> '' ORDER BY niche = 'default' LIMIT 1"
  ).bind(quote.niche).first();

  await db.batch([
    db.prepare(
      `INSERT INTO invoices (id, invoice_number, title, client_id, client_name, client_email, client_phone, client_address,
        items, subtotal, discount_type, discount_value, discount, tax_rate, tax, total, amount_paid, status,
        issue_date, due_date, notes, niche, quotation_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'draft', ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      invoiceId, number, quote.title || '', quote.client_id, quote.client_name, quote.client_email || '',
      quote.client_phone || '', quote.client_address || '', quote.items, quote.subtotal,
      quote.discount_type || 'amount', quote.discount_value || 0, quote.discount || 0,
      quote.tax_rate || 0, quote.tax || 0, quote.total, today,
      addDays(today, app.default_due_days || 14), profile?.default_notes || quote.notes || '',
      quote.niche || 'jersey', quote.id, now, now
    ),
    db.prepare(
      "UPDATE quotations SET status = 'accepted', converted_invoice_id = ?, updated_at = ? WHERE id = ?"
    ).bind(invoiceId, now, quote.id),
  ]);

  const invoice = await db.prepare('SELECT * FROM invoices WHERE id = ?').bind(invoiceId).first();
  return json(rowOut(invoice), 201);
}

/* ------------------------------------------------------------------ */
/* Payments                                                            */
/* ------------------------------------------------------------------ */

async function refreshInvoicePaid(db, invoiceId) {
  const inv = await db.prepare('SELECT id, total, status FROM invoices WHERE id = ?').bind(invoiceId).first();
  if (!inv) return null;
  const { s } = await db.prepare('SELECT COALESCE(SUM(amount), 0) AS s FROM payments WHERE invoice_id = ?')
    .bind(invoiceId).first();
  const paid = round2(s);
  const status = deriveInvoiceStatus(inv.status, inv.total, paid);
  await db.prepare('UPDATE invoices SET amount_paid = ?, status = ?, updated_at = ? WHERE id = ?')
    .bind(paid, status, nowStamp(), invoiceId).run();
  return { amount_paid: paid, status };
}

async function addPayment(db, invoiceId, body) {
  const inv = await db.prepare('SELECT id, status FROM invoices WHERE id = ?').bind(invoiceId).first();
  if (!inv) throw new HttpError(404, 'Invois tidak dijumpai');
  if (inv.status === 'cancelled') throw new HttpError(400, 'Invois ini telah dibatalkan');

  const amount = round2(body.amount);
  if (!(amount > 0)) throw new HttpError(400, 'Jumlah bayaran mesti lebih dari 0');

  const method = PAYMENT_METHODS.includes(body.method) ? body.method : 'bank';
  const receipt = str(body.receipt_number) || (await nextNumber(db, 'receipt'));
  const clash = await db.prepare('SELECT id FROM payments WHERE receipt_number = ? LIMIT 1').bind(receipt).first();
  if (clash) throw new HttpError(409, `No. resit ${receipt} sudah digunakan`);

  const id = crypto.randomUUID();
  await db.prepare(
    `INSERT INTO payments (id, invoice_id, receipt_number, amount, method, reference, paid_at, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).bind(id, invoiceId, receipt, amount, method, str(body.reference), str(body.paid_at) || todayISO(),
    str(body.notes), nowStamp()).run();

  const invoice = await refreshInvoicePaid(db, invoiceId);
  const payment = await db.prepare('SELECT * FROM payments WHERE id = ?').bind(id).first();
  return { payment, invoice };
}

async function handlePayments(request, env, parts) {
  const db = env.DB;
  const id = parts[2];

  if (request.method === 'GET' && !id) {
    const { results } = await db.prepare(
      `SELECT p.*, i.invoice_number, i.title AS invoice_title, i.client_name, i.niche, i.client_id
       FROM payments p LEFT JOIN invoices i ON i.id = p.invoice_id
       ORDER BY p.paid_at DESC, p.created_at DESC`
    ).all();
    return json(results);
  }

  if (request.method === 'PUT' && id) {
    const body = await readBody(request);
    const p = await db.prepare('SELECT * FROM payments WHERE id = ?').bind(id).first();
    if (!p) throw new HttpError(404, 'Bayaran tidak dijumpai');
    const amount = round2(body.amount ?? p.amount);
    if (!(amount > 0)) throw new HttpError(400, 'Jumlah bayaran mesti lebih dari 0');
    await db.prepare(
      'UPDATE payments SET amount = ?, method = ?, reference = ?, paid_at = ?, notes = ? WHERE id = ?'
    ).bind(
      amount,
      PAYMENT_METHODS.includes(body.method) ? body.method : p.method,
      str(body.reference ?? p.reference),
      str(body.paid_at) || p.paid_at,
      str(body.notes ?? p.notes),
      id
    ).run();
    const invoice = await refreshInvoicePaid(db, p.invoice_id);
    return json({ payment: await db.prepare('SELECT * FROM payments WHERE id = ?').bind(id).first(), invoice });
  }

  if (request.method === 'DELETE' && id) {
    const p = await db.prepare('SELECT invoice_id FROM payments WHERE id = ?').bind(id).first();
    if (!p) throw new HttpError(404, 'Bayaran tidak dijumpai');
    await db.prepare('DELETE FROM payments WHERE id = ?').bind(id).run();
    const invoice = await refreshInvoicePaid(db, p.invoice_id);
    return json({ deleted: id, invoice });
  }

  throw new HttpError(404, 'Laluan tidak dijumpai');
}

/* ------------------------------------------------------------------ */
/* Clients                                                             */
/* ------------------------------------------------------------------ */

async function handleClients(request, env, parts) {
  const db = env.DB;
  const id = parts[2];
  const method = request.method;

  if (method === 'GET' && !id) {
    const { results } = await db.prepare(
      `SELECT c.*,
         (SELECT COUNT(*) FROM invoices i WHERE i.client_id = c.id) AS invoice_count,
         (SELECT COALESCE(SUM(total), 0) FROM invoices i WHERE i.client_id = c.id AND i.status NOT IN ('draft', 'cancelled')) AS total_billed,
         (SELECT COALESCE(SUM(total - amount_paid), 0) FROM invoices i WHERE i.client_id = c.id AND i.status IN ('sent', 'partial')) AS outstanding,
         (SELECT MAX(issue_date) FROM invoices i WHERE i.client_id = c.id) AS last_invoice
       FROM clients c ORDER BY c.name COLLATE NOCASE`
    ).all();
    return json(results);
  }

  if (method === 'GET' && id) {
    const client = await db.prepare('SELECT * FROM clients WHERE id = ?').bind(id).first();
    if (!client) throw new HttpError(404, 'Pelanggan tidak dijumpai');
    const [inv, quo, pay] = await db.batch([
      db.prepare('SELECT * FROM invoices WHERE client_id = ? ORDER BY issue_date DESC').bind(id),
      db.prepare('SELECT * FROM quotations WHERE client_id = ? ORDER BY issue_date DESC').bind(id),
      db.prepare(
        `SELECT p.*, i.invoice_number FROM payments p JOIN invoices i ON i.id = p.invoice_id
         WHERE i.client_id = ? ORDER BY p.paid_at DESC`
      ).bind(id),
    ]);
    return json({
      ...client,
      invoices: inv.results.map(rowOut),
      quotations: quo.results.map(rowOut),
      payments: pay.results,
    });
  }

  if (method === 'POST' && !id) {
    const body = await readBody(request);
    const name = str(body.name);
    if (!name) throw new HttpError(400, 'Nama pelanggan diperlukan');
    const dup = await db.prepare('SELECT id FROM clients WHERE lower(name) = lower(?)').bind(name).first();
    if (dup) throw new HttpError(409, 'Pelanggan dengan nama ini sudah wujud');
    const newId = crypto.randomUUID();
    const now = nowStamp();
    await db.prepare(
      'INSERT INTO clients (id, name, email, phone, address, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(newId, name, str(body.email), str(body.phone), str(body.address), str(body.notes), now, now).run();
    return json(await db.prepare('SELECT * FROM clients WHERE id = ?').bind(newId).first(), 201);
  }

  if (method === 'PUT' && id) {
    const body = await readBody(request);
    const name = str(body.name);
    if (!name) throw new HttpError(400, 'Nama pelanggan diperlukan');
    const dup = await db.prepare('SELECT id FROM clients WHERE lower(name) = lower(?) AND id <> ?').bind(name, id).first();
    if (dup) throw new HttpError(409, 'Pelanggan dengan nama ini sudah wujud');
    await db.prepare(
      'UPDATE clients SET name = ?, email = ?, phone = ?, address = ?, notes = ?, updated_at = ? WHERE id = ?'
    ).bind(name, str(body.email), str(body.phone), str(body.address), str(body.notes), nowStamp(), id).run();
    return json(await db.prepare('SELECT * FROM clients WHERE id = ?').bind(id).first());
  }

  if (method === 'DELETE' && id) {
    // Documents keep their own copy of the client details, so just unlink them.
    await db.batch([
      db.prepare('UPDATE invoices SET client_id = NULL WHERE client_id = ?').bind(id),
      db.prepare('UPDATE quotations SET client_id = NULL WHERE client_id = ?').bind(id),
      db.prepare('DELETE FROM clients WHERE id = ?').bind(id),
    ]);
    return json({ deleted: id });
  }

  throw new HttpError(404, 'Laluan tidak dijumpai');
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

async function handleSettings(request, env, parts) {
  const db = env.DB;
  const method = request.method;

  if (method === 'GET' && !parts[2]) {
    const { results } = await db.prepare('SELECT * FROM business_settings').all();
    const profiles = {};
    for (const r of results) profiles[r.niche] = r;
    return json({ profiles, app: await getAppSettings(db) });
  }

  // PUT /api/settings/profiles/:niche
  if (method === 'PUT' && parts[2] === 'profiles' && parts[3]) {
    const niche = parts[3];
    if (!/^[a-z0-9_-]{1,32}$/.test(niche)) throw new HttpError(400, 'Kategori tidak sah');
    const body = await readBody(request);
    const values = PROFILE_COLS.map((c) => String(body[c] ?? '').trim());
    if ((body.logo_data || '').length > 600000 || (body.signature_data || '').length > 600000) {
      throw new HttpError(413, 'Imej terlalu besar');
    }
    const now = nowStamp();
    const cols = ['niche', ...PROFILE_COLS, 'created_at', 'updated_at'];
    await db.prepare(
      `INSERT INTO business_settings (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})
       ON CONFLICT(niche) DO UPDATE SET ${PROFILE_COLS.map((c) => `${c} = excluded.${c}`).join(', ')}, updated_at = excluded.updated_at`
    ).bind(niche, ...values, now, now).run();
    return json(await db.prepare('SELECT * FROM business_settings WHERE niche = ?').bind(niche).first());
  }

  // PUT /api/settings/app
  if (method === 'PUT' && parts[2] === 'app') {
    const body = await readBody(request);
    const stmts = [];
    for (const k of Object.keys(DEFAULT_APP_SETTINGS)) {
      if (k in body) {
        stmts.push(db.prepare('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)').bind(k, String(body[k] ?? '').trim()));
      }
    }
    if (stmts.length) await db.batch(stmts);
    return json(await getAppSettings(db));
  }

  throw new HttpError(404, 'Laluan tidak dijumpai');
}

/* ------------------------------------------------------------------ */
/* Item history (price memory) & export                                */
/* ------------------------------------------------------------------ */

async function handleItemHistory(env) {
  const { results } = await env.DB.prepare(
    `SELECT json_extract(j.value, '$.description') AS description,
            json_extract(j.value, '$.rate') AS rate,
            d.niche, d.issue_date
     FROM (SELECT items, niche, issue_date, created_at FROM invoices
           UNION ALL SELECT items, niche, issue_date, created_at FROM quotations) d,
          json_each(d.items) j
     ORDER BY d.issue_date DESC, d.created_at DESC`
  ).all();

  const seen = new Map();
  for (const r of results) {
    const desc = str(r.description);
    if (!desc) continue;
    const key = desc.toLowerCase();
    if (!seen.has(key)) seen.set(key, { description: desc, rate: num(r.rate), niche: r.niche, count: 0, last_used: r.issue_date });
    seen.get(key).count++;
  }
  return json([...seen.values()].sort((a, b) => b.count - a.count));
}

async function handleExport(env) {
  const db = env.DB;
  const [inv, quo, cli, pay, prof, app] = await db.batch([
    db.prepare('SELECT * FROM invoices'),
    db.prepare('SELECT * FROM quotations'),
    db.prepare('SELECT * FROM clients'),
    db.prepare('SELECT * FROM payments'),
    db.prepare('SELECT * FROM business_settings'),
    db.prepare('SELECT * FROM app_settings'),
  ]);
  return json({
    exported_at: new Date().toISOString(),
    invoices: inv.results.map(rowOut),
    quotations: quo.results.map(rowOut),
    clients: cli.results,
    payments: pay.results,
    business_settings: prof.results,
    app_settings: app.results,
  }, 200, {
    'Content-Disposition': `attachment; filename="invoice-backup-${todayISO()}.json"`,
  });
}
