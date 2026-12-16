-- Clubeinladungen: Ein Mitglied lädt einen Freund in seinen Club ein, beitreten muss der Freund selbst (docs/clubs.md).
-- Je Club und Eingeladenem gibt es eine Zeile. Eine abgelehnte bleibt stehen, damit niemand erneut fragt;
-- beim Beitritt, gleich auf welchem Weg, verschwindet sie.

CREATE TABLE club_invitations (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  club_id      uuid NOT NULL REFERENCES clubs (id) ON DELETE CASCADE,
  inviter_id   uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  invitee_id   uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  created_at   timestamptz NOT NULL,
  declined_at  timestamptz,
  UNIQUE (club_id, invitee_id),
  CHECK (inviter_id <> invitee_id)
);
CREATE INDEX club_invitations_inviter_idx ON club_invitations (inviter_id);
CREATE INDEX club_invitations_invitee_idx ON club_invitations (invitee_id);
