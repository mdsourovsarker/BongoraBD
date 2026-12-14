INSERT OR IGNORE INTO staging_migrations (version, applied_at)
VALUES ('0027_staging_employee_management', '2026-12-14');

CREATE TABLE IF NOT EXISTS staging_employees (
  user_id INTEGER PRIMARY KEY REFERENCES staging_users(id) ON DELETE CASCADE,
  employee_code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL DEFAULT '',
  department TEXT NOT NULL DEFAULT '',
  phone TEXT NOT NULL DEFAULT '',
  staff_role TEXT NOT NULL,
  permissions TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
  must_change_password INTEGER NOT NULL DEFAULT 1 CHECK (must_change_password IN (0, 1)),
  revision INTEGER NOT NULL DEFAULT 0,
  created_by INTEGER NOT NULL REFERENCES staging_users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS staging_team_audit (
  id INTEGER PRIMARY KEY,
  actor_id INTEGER NOT NULL REFERENCES staging_users(id),
  target_id INTEGER NOT NULL REFERENCES staging_users(id),
  action TEXT NOT NULL,
  details TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS staging_team_audit_recent
  ON staging_team_audit(id DESC);
