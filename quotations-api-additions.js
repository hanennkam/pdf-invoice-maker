// quotations-api-additions.js
//
// This is NOT a standalone file you deploy — it's code to merge into your
// existing src/index.js. See INTEGRATION.md for exactly where each piece goes.

// 1. Add this function alongside your existing handleApi function in src/index.js
async function handleQuotationsApi(request, env, url, parts, headers) {
  const method = request.method;

  try {
    // GET /api/quotations -> list all
    if (method === 'GET' && !parts[2]) {
      const { results } = await env.DB.prepare(
        'SELECT * FROM quotations ORDER BY created_at DESC'
      ).all();
      return new Response(JSON.stringify(results), { headers });
    }

    // GET /api/quotations/:id -> single
    if (method === 'GET' && parts[2] && !parts[3]) {
      const row = await env.DB.prepare('SELECT * FROM quotations WHERE id = ?')
        .bind(parts[2]).first();
      if (!row) return new Response(JSON.stringify({ error: 'not found' }), { status: 404, headers });
      return new Response(JSON.stringify(row), { headers });
    }

    // POST /api/quotations -> create
    if (method === 'POST' && !parts[2]) {
      const body = await request.json();
      const id = body.id || crypto.randomUUID();
      await env.DB.prepare(`
        INSERT INTO quotations
          (id, quote_number, client_name, client_email, client_address, items, subtotal, tax, total, status, valid_until, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).bind(
        id, body.quote_number, body.client_name, body.client_email || '', body.client_address || '',
        JSON.stringify(body.items || []), body.subtotal || 0, body.tax || 0, body.total || 0,
        body.status || 'draft', body.valid_until || '', body.notes || ''
      ).run();
      return new Response(JSON.stringify({ id, ...body }), { status: 201, headers });
    }

    // PUT /api/quotations/:id -> update
    if (method === 'PUT' && parts[2] && !parts[3]) {
      const body = await request.json();
      await env.DB.prepare(`
        UPDATE quotations SET
          quote_number=?, client_name=?, client_email=?, client_address=?, items=?,
          subtotal=?, tax=?, total=?, status=?, valid_until=?, notes=?,
          updated_at=datetime('now')
        WHERE id=?
      `).bind(
        body.quote_number, body.client_name, body.client_email || '', body.client_address || '',
        JSON.stringify(body.items || []), body.subtotal || 0, body.tax || 0, body.total || 0,
        body.status || 'draft', body.valid_until || '', body.notes || '', parts[2]
      ).run();
      return new Response(JSON.stringify({ id: parts[2], ...body }), { headers });
    }

    // DELETE /api/quotations/:id
    if (method === 'DELETE' && parts[2] && !parts[3]) {
      await env.DB.prepare('DELETE FROM quotations WHERE id = ?').bind(parts[2]).run();
      return new Response(JSON.stringify({ deleted: parts[2] }), { headers });
    }

    // POST /api/quotations/:id/convert -> turn an accepted quote into a real invoice
    if (method === 'POST' && parts[2] && parts[3] === 'convert') {
      const quote = await env.DB.prepare('SELECT * FROM quotations WHERE id = ?')
        .bind(parts[2]).first();
      if (!quote) return new Response(JSON.stringify({ error: 'quotation not found' }), { status: 404, headers });

      const invoiceId = crypto.randomUUID();
      const today = new Date().toISOString().slice(0, 10);
      const dueDate = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

      await env.DB.prepare(`
        INSERT INTO invoices
          (id, invoice_number, client_name, client_email, client_address, items, subtotal, tax, total, status, issue_date, due_date, notes, quotation_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?)
      `).bind(
        invoiceId, `INV-${Date.now()}`, quote.client_name, quote.client_email, quote.client_address,
        quote.items, quote.subtotal, quote.tax, quote.total, today, dueDate, quote.notes || '', quote.id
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

// 2. Add this dispatch check inside your existing handleApi(), near the top,
//    right after `const parts = ...` and `const headers = ...` are defined:
//
//    if (parts[1] === 'quotations') {
//      return handleQuotationsApi(request, env, url, parts, headers);
//    }
