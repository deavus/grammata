-- v0.7.2: global daily request counter (one row per UTC day) for the daily cap.
CREATE TABLE IF NOT EXISTS request_counts (
  day TEXT PRIMARY KEY,  -- UTC date, YYYY-MM-DD
  n   INTEGER NOT NULL
);
