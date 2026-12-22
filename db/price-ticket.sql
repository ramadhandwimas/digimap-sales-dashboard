CREATE TABLE IF NOT EXISTS price_ticket_entries (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    filename TEXT NOT NULL DEFAULT '',
    docx BLOB,
    pdf BLOB,
    archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
    updated_at TEXT NOT NULL
);
