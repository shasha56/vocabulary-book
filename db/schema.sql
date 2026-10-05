CREATE TABLE IF NOT EXISTS words (
    id INTEGER PRIMARY KEY,
    english TEXT NOT NULL UNIQUE,
    japanese TEXT NOT NULL,
    created_at TEXT NOT NULL
);
