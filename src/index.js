// src/index.js — Cloudflare Worker entry point
// Serves static assets from public/ and handles /api/invoices CRUD against D1

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      return handleApi(request, env, url);
    }

    // Block the one-time migration page — it's been removed
    if (url.pathname === '/migrate-once.html') {
      return new Response('Gone. This one-time migration tool has been removed after use.', { status: 410 });
    }

    // Not an API route — serve the static frontend from /public via ASSETS binding
    return env.ASSETS.fetch(request);
  }
};

async function handleApi(request, env, url) {
  const method = request.method;
  const parts = url.pathname.split('/').filter(Boolean); // ['api', 'invoices', maybe ':id']

  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };

  // Handle CORS preflight
  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers });
  }

  // All params used in INSERT/UPDATE
  const ALL_COLS = [
    'invoice_number', 'client_name', 'client_email', 'client_phone',
    'client_address', 'items', 'subtotal', 'tax', 'total', 'tax_rate',
    'status', 'issue_date', 'due_date', 'notes', 'niche'
  ];

  try {
    // GET /api/invoices -> list all
    if (parts[1] === 'invoices' && method === 'GET' && !parts[2]) {
      const { results } = await env.DB.prepare(
        'SELECT * FROM invoices ORDER BY created_at DESC'
      ).all();
      return new Response(JSON.stringify(results), { headers });
    }

    // GET /api/invoices/:id -> single invoice
    if (parts[1] === 'invoices' && method === 'GET' && parts[2]) {
      const row = await env.DB.prepare('SELECT * FROM invoices WHERE id = ?')
        .bind(parts[2]).first();
      if (!row) return new Response(JSON.stringify({ error: 'not found' }), { status: 404, headers });
      return new Response(JSON.stringify(row), { headers });
    }

    // POST /api/invoices -> create
    if (parts[1] === 'invoices' && method === 'POST') {
      const body = await request.json();
      const id = body.id || crypto.randomUUID();
      const createCols = ['id', ...ALL_COLS];

      await env.DB.prepare(`
        INSERT INTO invoices (${createCols.join(', ')})
        VALUES (${createCols.map(() => '?').join(', ')})
      `).bind(
        id,
        body.invoice_number || '',
        body.client_name || '',
        body.client_email || '',
        body.client_phone || '',
        body.client_address || '',
        body.items || '[]',
        body.subtotal || 0,
        body.tax || 0,
        body.total || 0,
        body.tax_rate ?? 0,
        body.status || 'draft',
        body.issue_date || '',
        body.due_date || '',
        body.notes || '',
        body.niche || 'jersey'
      ).run();

      const created = await env.DB.prepare('SELECT * FROM invoices WHERE id = ?').bind(id).first();
      return new Response(JSON.stringify(created), { status: 201, headers });
    }

    // PUT /api/invoices/:id -> update
    if (parts[1] === 'invoices' && method === 'PUT' && parts[2]) {
      const body = await request.json();
      const setClauses = ALL_COLS.map(c => `${c} = ?`).join(', ');

      await env.DB.prepare(`
        UPDATE invoices SET ${setClauses}, updated_at = datetime('now')
        WHERE id = ?
      `).bind(
        body.invoice_number || '',
        body.client_name || '',
        body.client_email || '',
        body.client_phone || '',
        body.client_address || '',
        body.items || '[]',
        body.subtotal || 0,
        body.tax || 0,
        body.total || 0,
        body.tax_rate ?? 0,
        body.status || 'draft',
        body.issue_date || '',
        body.due_date || '',
        body.notes || '',
        body.niche || 'jersey',
        parts[2]
      ).run();

      const updated = await env.DB.prepare('SELECT * FROM invoices WHERE id = ?').bind(parts[2]).first();
      return new Response(JSON.stringify(updated), { headers });
    }

    // DELETE /api/invoices/:id
    if (parts[1] === 'invoices' && method === 'DELETE' && parts[2]) {
      await env.DB.prepare('DELETE FROM invoices WHERE id = ?').bind(parts[2]).run();
      return new Response(JSON.stringify({ deleted: parts[2] }), { headers });
    }

    // /api/settings/* → business settings CRUD
    if (parts[1] === 'settings') return handleSettingsApi(request, env, parts, headers);

    // /api/quotations/* → quotations CRUD + convert
    if (parts[1] === 'quotations') return handleQuotationsApi(request, env, url, parts, headers);

    return new Response(JSON.stringify({ error: 'route not found' }), { status: 404, headers });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers });
  }
}

async function handleQuotationsApi(request, env, url, parts, headers) {
  const method = request.method;

  try {
    if (method === 'GET' && !parts[2]) {
      const { results } = await env.DB.prepare(
        'SELECT * FROM quotations ORDER BY created_at DESC'
      ).all();
      return new Response(JSON.stringify(results), { headers });
    }

    if (method === 'GET' && parts[2] && !parts[3]) {
      const row = await env.DB.prepare('SELECT * FROM quotations WHERE id = ?')
        .bind(parts[2]).first();
      if (!row) return new Response(JSON.stringify({ error: 'not found' }), { status: 404, headers });
      return new Response(JSON.stringify(row), { headers });
    }

    if (method === 'POST' && !parts[2]) {
      const body = await request.json();
      const id = body.id || crypto.randomUUID();
      await env.DB.prepare(`
        INSERT INTO quotations
          (id, quote_number, client_name, client_email, client_phone, client_address, items, subtotal, tax, total, tax_rate, status, issue_date, valid_until, notes, niche)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        id, body.quote_number, body.client_name, body.client_email || '', body.client_phone || '',
        body.client_address || '', JSON.stringify(body.items || []), body.subtotal || 0, body.tax || 0,
        body.total || 0, body.tax_rate ?? 0, body.status || 'draft', body.issue_date || '',
        body.valid_until || '', body.notes || '', body.niche || 'jersey'
      ).run();
      return new Response(JSON.stringify({ id, ...body }), { status: 201, headers });
    }

    if (method === 'PUT' && parts[2] && !parts[3]) {
      const body = await request.json();
      await env.DB.prepare(`
        UPDATE quotations SET
          quote_number=?, client_name=?, client_email=?, client_phone=?, client_address=?, items=?,
          subtotal=?, tax=?, total=?, tax_rate=?, status=?, issue_date=?, valid_until=?, notes=?, niche=?,
          updated_at=datetime('now')
        WHERE id=?
      `).bind(
        body.quote_number, body.client_name, body.client_email || '', body.client_phone || '',
        body.client_address || '', JSON.stringify(body.items || []), body.subtotal || 0, body.tax || 0,
        body.total || 0, body.tax_rate ?? 0, body.status || 'draft', body.issue_date || '',
        body.valid_until || '', body.notes || '', body.niche || 'jersey', parts[2]
      ).run();
      return new Response(JSON.stringify({ id: parts[2], ...body }), { headers });
    }

    if (method === 'DELETE' && parts[2] && !parts[3]) {
      await env.DB.prepare('DELETE FROM quotations WHERE id = ?').bind(parts[2]).run();
      return new Response(JSON.stringify({ deleted: parts[2] }), { headers });
    }

    if (method === 'POST' && parts[2] && parts[3] === 'convert') {
      const quote = await env.DB.prepare('SELECT * FROM quotations WHERE id = ?')
        .bind(parts[2]).first();
      if (!quote) return new Response(JSON.stringify({ error: 'quotation not found' }), { status: 404, headers });

      const invoiceId = crypto.randomUUID();
      const today = new Date().toISOString().slice(0, 10);
      const dueDate = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

      await env.DB.prepare(`
        INSERT INTO invoices
          (id, invoice_number, client_name, client_email, client_phone, client_address, items, subtotal, tax, total, tax_rate, status, issue_date, due_date, notes, niche, quotation_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?)
      `).bind(
        invoiceId, `INV-${Date.now()}`, quote.client_name, quote.client_email, quote.client_phone || '',
        quote.client_address, quote.items, quote.subtotal, quote.tax, quote.total,
        quote.tax_rate ?? 0, today, dueDate, quote.notes || '', quote.niche || 'jersey', quote.id
      ).run();

      await env.DB.prepare(`
        UPDATE quotations SET status='accepted', converted_invoice_id=?, updated_at=datetime('now') WHERE id=?
      `).bind(invoiceId, quote.id).run();

      const invoice = await env.DB.prepare('SELECT * FROM invoices WHERE id = ?').bind(invoiceId).first();
      return new Response(JSON.stringify(invoice), { status: 201, headers });
    }

    return new Response(JSON.stringify({ error: 'route not found' }), { status: 404, headers });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers });
  }
}

async function handleSettingsApi(request, env, parts, headers) {
  const method = request.method;

  // GET /api/settings/:niche — read one
  if (method === 'GET' && parts[2]) {
    const row = await env.DB.prepare(
      'SELECT * FROM business_settings WHERE niche = ?'
    ).bind(parts[2]).first();

    if (!row) {
      return new Response(JSON.stringify({ error: 'not found' }), { status: 404, headers });
    }
    return new Response(JSON.stringify(row), { headers });
  }

  // GET /api/settings — list all
  if (method === 'GET' && !parts[2]) {
    const { results } = await env.DB.prepare(
      'SELECT * FROM business_settings ORDER BY niche'
    ).all();
    return new Response(JSON.stringify(results), { headers });
  }

  // PUT /api/settings/:niche — upsert
  if (method === 'PUT' && parts[2]) {
    const body = await request.json();
    const niche = parts[2];

    const cols = [
      'name', 'email', 'phone', 'address', 'ssm_no',
      'bank_account_name', 'bank_name', 'bank_account_no',
      'default_notes', 'signer_name', 'signature_data'
    ];

    const existing = await env.DB.prepare(
      'SELECT niche FROM business_settings WHERE niche = ?'
    ).bind(niche).first();

    if (existing) {
      const setClauses = cols.map(c => `${c} = ?`).join(', ');
      const values = cols.map(c => body[c] ?? '');
      await env.DB.prepare(`
        UPDATE business_settings SET ${setClauses}, updated_at = datetime('now')
        WHERE niche = ?
      `).bind(...values, niche).run();
    } else {
      const allCols = ['niche', ...cols];
      const placeholders = allCols.map(() => '?').join(', ');
      const values = [niche, ...cols.map(c => body[c] ?? '')];
      await env.DB.prepare(`
        INSERT INTO business_settings (${allCols.join(', ')})
        VALUES (${placeholders})
      `).bind(...values).run();
    }

    const updated = await env.DB.prepare(
      'SELECT * FROM business_settings WHERE niche = ?'
    ).bind(niche).first();
    return new Response(JSON.stringify(updated), { headers });
  }

  return new Response(JSON.stringify({ error: 'route not found' }), { status: 404, headers });
}
