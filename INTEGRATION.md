# Adding quotations to the invoice app

## Status flow
draft -> sent -> accepted / rejected / expired
"accepted" quotes get a "Convert to invoice" action, which creates a real
invoice from the quote's data and links the two records together
(`quotations.converted_invoice_id` and `invoices.quotation_id`).

## 1. Apply the migration (adds quotations table + link column)
```bash
wrangler d1 execute invoice-db --remote --file=./migrations/002_add_quotations.sql
```
Run this from your project root — copy `migrations/002_add_quotations.sql` into
your existing project first.

## 2. Merge the API code
Copy `quotations-api-additions.js` into your project (not as a separate
deployed file — it's a reference). Then in your existing `src/index.js`:

- Add the `handleQuotationsApi` function (copy it in as-is).
- Inside your existing `handleApi()` function, right after `parts` and
  `headers` are defined, add:
  ```js
  if (parts[1] === 'quotations') {
    return handleQuotationsApi(request, env, url, parts, headers);
  }
  ```

## 3. Add the frontend storage wrapper
Copy `public/quotations-storage.js` into your `public/` folder, alongside
your existing `storage.js`.

## 4. Frontend UI work (give this to Cline — see prompt below)
Needs: a Quotations list/create/edit screen mirroring your existing Invoice
screens, status badges, and a "Convert to invoice" button on accepted quotes
that calls `convertQuotation(id)` then shows/links to the resulting invoice.

## 5. Redeploy
```bash
wrangler deploy
```
