-- Gäste werden über normale Sessions erkannt; das separate Geräte-Token entfällt.
ALTER TABLE accounts DROP COLUMN guest_token_hash;

-- Allgemeine Ereignistabelle für Rate-Limits (pro E-Mail, IP, ...). Alte Zeilen werden regelmäßig gelöscht.
CREATE TABLE rate_limit_events (
  id          bigserial PRIMARY KEY,
  key         text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX rate_limit_events_key_idx ON rate_limit_events (key, created_at DESC);

-- Nachvollziehbarkeit der Migrationen.
CREATE TABLE IF NOT EXISTS schema_migrations (
  name        text PRIMARY KEY,
  applied_at  timestamptz NOT NULL DEFAULT now()
);
