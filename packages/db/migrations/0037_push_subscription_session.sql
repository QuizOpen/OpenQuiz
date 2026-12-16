-- Sitzung (Hash wie in sessions.token_hash), über die das Gerät sein Abo zuletzt gemeldet hat: Beim Abmelden
-- enden die Abos dieser Sitzung. Kein Fremdschlüssel: Eine abgelaufene oder beim Zusammenführen gelöschte
-- Sitzung soll das Abo nicht mitnehmen. Ältere Abos bekommen den Wert bei der nächsten Meldung des Geräts.
ALTER TABLE push_subscriptions ADD COLUMN session_hash text;
CREATE INDEX push_subscriptions_session ON push_subscriptions (session_hash);
