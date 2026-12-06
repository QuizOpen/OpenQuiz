-- Postfach für Benachrichtigungen: Grundlage für Polling (F-Droid-App ohne Push-Dienst)
-- und Nachvollziehbarkeit, was an wen gesendet wurde.
CREATE TABLE notifications (
  id          bigserial PRIMARY KEY,
  account_id  uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  kind        text NOT NULL CHECK (kind IN ('game_started', 'your_turn', 'reminder', 'game_finished')),
  game_id     uuid REFERENCES games (id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL
);
CREATE INDEX notifications_account_idx ON notifications (account_id, id DESC);
CREATE INDEX notifications_created_idx ON notifications (created_at);

-- Pro Konto und Kanal sind mehrere Geräte möglich; das Limit prüft die Anwendung.
CREATE INDEX push_subscriptions_account_idx ON push_subscriptions (account_id);
