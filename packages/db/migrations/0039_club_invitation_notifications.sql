-- Benachrichtigung über eine Clubeinladung. Sie gehört zur Einladung statt zu einer Partie und verschwindet mit ihr.

ALTER TABLE notifications DROP CONSTRAINT notifications_kind_check;
ALTER TABLE notifications ADD CONSTRAINT notifications_kind_check
  CHECK (kind IN ('game_started', 'your_turn', 'reminder', 'game_finished', 'idle', 'last_call', 'streak', 'club_invitation'));

ALTER TABLE notifications ADD COLUMN club_invitation_id uuid REFERENCES club_invitations (id) ON DELETE CASCADE;
CREATE INDEX notifications_club_invitation_idx ON notifications (club_invitation_id) WHERE club_invitation_id IS NOT NULL;

-- Welche Arten von Benachrichtigungen die App auf dem Gerät kennt. Ältere Apps bauen den Text selbst und zeigten eine
-- unbekannte Art als leere Meldung; sie bekommen nur, was es bei Version 1 schon gab.
ALTER TABLE push_subscriptions ADD COLUMN client_version smallint NOT NULL DEFAULT 1;
