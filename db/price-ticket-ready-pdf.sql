CREATE TABLE IF NOT EXISTS price_ticket_ready_pdfs (
  id TEXT PRIMARY KEY NOT NULL,
  version TEXT NOT NULL,
  pdf BLOB NOT NULL,
  updated_at TEXT NOT NULL
);
