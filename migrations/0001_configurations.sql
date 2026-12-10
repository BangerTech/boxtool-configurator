-- Migration 0001: saved configurations (short link /k/<id>) and reported custom vehicle sizes.

CREATE TABLE configurations (
  id TEXT PRIMARY KEY,
  edit_key_hash TEXT NOT NULL,
  data TEXT NOT NULL,
  vehicle_id TEXT NOT NULL,
  total_cents INTEGER,
  currency TEXT,
  ordered INTEGER NOT NULL DEFAULT 0,
  preview BLOB,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE custom_vehicles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  length_mm INTEGER NOT NULL,
  width_mm INTEGER NOT NULL,
  height_mm INTEGER NOT NULL,
  wheel_width_mm INTEGER,
  created_at TEXT NOT NULL
);
