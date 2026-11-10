-- Migration 002: add quotations table
-- Run with: wrangler d1 execute invoice-db --remote --file=./migrations/002_add_quotations.sql

CREATE TABLE IF NOT EXISTS quotations (
  id TEXT PRIMARY KEY,
  quote_number TEXT NOT NULL,
  client_name TEXT NOT NULL,
  client_email TEXT,
  client_address TEXT,
  items TEXT NOT NULL,                    -- JSON array string: [{description, qty, price}]
  subtotal REAL NOT NULL DEFAULT 0,
  tax REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'draft',   -- draft | sent | accepted | rejected | expired
  valid_until TEXT,
  notes TEXT,
  converted_invoice_id TEXT,              -- set once this quote becomes an invoice
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_quotations_status ON quotations(status);

-- Lets an invoice trace back to the quote it came from (nullable, most invoices won't have one)
ALTER TABLE invoices ADD COLUMN quotation_id TEXT;
