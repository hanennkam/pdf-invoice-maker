-- 003_phone_and_settings.sql
-- Creates quotations table and business_settings table
-- (client_phone already exists on invoices per current schema.sql)

-- 1. Quotations table (same shape as invoices, for quote-to-invoice workflows)
CREATE TABLE IF NOT EXISTS quotations (
  id TEXT PRIMARY KEY,
  quote_number TEXT NOT NULL,
  client_name TEXT NOT NULL,
  client_email TEXT DEFAULT '',
  client_phone TEXT DEFAULT '',
  client_address TEXT DEFAULT '',
  items TEXT NOT NULL DEFAULT '[]',
  subtotal REAL NOT NULL DEFAULT 0,
  tax REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL DEFAULT 0,
  tax_rate REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  issue_date TEXT DEFAULT '',
  valid_until TEXT DEFAULT '',
  notes TEXT DEFAULT '',
  niche TEXT NOT NULL DEFAULT 'jersey',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. Business settings table (one row per niche)
CREATE TABLE IF NOT EXISTS business_settings (
  niche TEXT PRIMARY KEY,
  name TEXT DEFAULT '',
  email TEXT DEFAULT '',
  phone TEXT DEFAULT '',
  address TEXT DEFAULT '',
  ssm_no TEXT DEFAULT '',
  bank_account_name TEXT DEFAULT '',
  bank_name TEXT DEFAULT '',
  bank_account_no TEXT DEFAULT '',
  default_notes TEXT DEFAULT '',
  signer_name TEXT DEFAULT '',
  signature_data TEXT DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);