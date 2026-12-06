-- OpenQuiz: Grundschema (PostgreSQL 15+)
-- Spiegelt das Modell aus packages/core. Der Spielzustand lebt im Core als JSON;
-- die Tabellen unten sind für Abfragen (Ranglisten, Review) normalisiert.

CREATE EXTENSION IF NOT EXISTS citext;

-- ---------------------------------------------------------------------------
-- Konten
-- ---------------------------------------------------------------------------

CREATE TABLE accounts (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nickname                text NOT NULL CHECK (char_length(nickname) BETWEEN 3 AND 24),
  avatar                  text,
  email                   citext UNIQUE,                 -- NULL = Gast
  is_guest                boolean GENERATED ALWAYS AS (email IS NULL) STORED,
  is_admin                boolean NOT NULL DEFAULT false, -- nur manuell vergeben
  guest_token_hash        text UNIQUE,                   -- Hash des Geräte-Tokens (Gast)
  elo                     integer NOT NULL DEFAULT 1000,
  xp                      integer NOT NULL DEFAULT 0,
  games_played            integer NOT NULL DEFAULT 0,
  accepted_contributions  integer NOT NULL DEFAULT 0,
  rejected_contributions  integer NOT NULL DEFAULT 0,
  streak_days             integer NOT NULL DEFAULT 0,
  last_played_on          date,
  created_at              timestamptz NOT NULL DEFAULT now(),
  last_seen_at            timestamptz NOT NULL DEFAULT now(),
  deleted_at              timestamptz                     -- Gäste: nach 30 Tagen Inaktivität
);

CREATE UNIQUE INDEX accounts_nickname_lower_idx ON accounts (lower(nickname)) WHERE deleted_at IS NULL;
CREATE INDEX accounts_elo_idx ON accounts (elo DESC) WHERE deleted_at IS NULL AND games_played >= 10;

-- Magic Link und 6-stelliger Code stehen in derselben Zeile (Link für PWA, Code für APK).
CREATE TABLE login_tokens (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email         citext NOT NULL,
  link_hash     text NOT NULL UNIQUE,
  code_hash     text NOT NULL,
  attempts      integer NOT NULL DEFAULT 0,
  -- Gast, der beim Einlösen mit diesem Konto zusammengeführt werden soll.
  merge_guest_id uuid REFERENCES accounts (id) ON DELETE SET NULL,
  expires_at    timestamptz NOT NULL,
  used_at       timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_tokens_email_idx ON login_tokens (email, created_at DESC);

CREATE TABLE sessions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id  uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  token_hash  text NOT NULL UNIQUE,
  user_agent  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  expires_at  timestamptz NOT NULL
);

CREATE TABLE blocks (
  blocker_id  uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  blocked_id  uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);

-- ---------------------------------------------------------------------------
-- Kategorien und Fragen
-- ---------------------------------------------------------------------------

CREATE TABLE categories (
  id         text PRIMARY KEY,
  name       text NOT NULL,
  language   text NOT NULL DEFAULT 'de',
  position   integer NOT NULL DEFAULT 0
);

CREATE TYPE question_status AS ENUM (
  'unverified',  -- importiert oder KI-Entwurf, noch nicht freigegeben
  'pending',     -- eingereicht, wartet auf Review
  'approved',    -- im Spiel
  'locked',      -- durch Meldungen vorläufig gesperrt
  'removed'      -- von Admin entfernt
);

CREATE TYPE difficulty AS ENUM ('easy', 'medium', 'hard');

CREATE TABLE questions (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id       text NOT NULL REFERENCES categories (id),
  language          text NOT NULL DEFAULT 'de',
  status            question_status NOT NULL DEFAULT 'unverified',
  current_version   integer NOT NULL DEFAULT 1,
  protected_until   timestamptz,       -- Schutzfrist nach Freigabe einer gesperrten Frage
  origin            text NOT NULL DEFAULT 'user' CHECK (origin IN ('user', 'import', 'ai')),
  created_by        uuid REFERENCES accounts (id) ON DELETE SET NULL,
  created_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX questions_pool_idx ON questions (category_id, language) WHERE status = 'approved';

-- Jede Änderung erzeugt eine neue Version; die alte bleibt im Verlauf.
CREATE TABLE question_versions (
  question_id    uuid NOT NULL REFERENCES questions (id) ON DELETE CASCADE,
  version        integer NOT NULL,
  text           text NOT NULL CHECK (char_length(text) BETWEEN 5 AND 400),
  answers        text[] NOT NULL CHECK (array_length(answers, 1) = 4),
  correct_index  smallint NOT NULL CHECK (correct_index BETWEEN 0 AND 3),
  difficulty     difficulty NOT NULL DEFAULT 'medium',
  source         text,
  license_note   text,                 -- z. B. "Open Trivia DB, CC BY-SA 4.0"
  authored_by    uuid REFERENCES accounts (id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (question_id, version)
);

-- Einreichungen und Korrekturvorschläge, die ein Reviewer entscheidet.
CREATE TYPE contribution_kind AS ENUM ('new_question', 'correction');
CREATE TYPE contribution_status AS ENUM ('pending', 'accepted', 'rejected');

CREATE TABLE contributions (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind           contribution_kind NOT NULL,
  question_id    uuid NOT NULL REFERENCES questions (id) ON DELETE CASCADE,
  version        integer NOT NULL,
  author_id      uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  status         contribution_status NOT NULL DEFAULT 'pending',
  reviewer_id    uuid REFERENCES accounts (id) ON DELETE SET NULL,
  review_note    text,
  created_at     timestamptz NOT NULL DEFAULT now(),
  decided_at     timestamptz,
  FOREIGN KEY (question_id, version) REFERENCES question_versions (question_id, version),
  -- Vier-Augen-Prinzip: niemand entscheidet über den eigenen Beitrag.
  CHECK (reviewer_id IS NULL OR reviewer_id <> author_id)
);
CREATE INDEX contributions_queue_idx ON contributions (created_at) WHERE status = 'pending';

CREATE TYPE report_reason AS ENUM ('wrong_answer', 'outdated', 'unclear', 'offensive');

CREATE TABLE question_reports (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id  uuid NOT NULL REFERENCES questions (id) ON DELETE CASCADE,
  reporter_id  uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  reason       report_reason NOT NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  -- Pro Melder und Frage zählt nur eine Meldung.
  UNIQUE (question_id, reporter_id)
);

-- ---------------------------------------------------------------------------
-- Partien
-- ---------------------------------------------------------------------------

CREATE TYPE game_mode AS ENUM ('friend', 'random');
CREATE TYPE game_status AS ENUM ('waiting', 'active', 'finished', 'forfeited');

CREATE TABLE games (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  mode             game_mode NOT NULL,
  status           game_status NOT NULL DEFAULT 'waiting',
  player0_id       uuid REFERENCES accounts (id) ON DELETE SET NULL,
  player1_id       uuid REFERENCES accounts (id) ON DELETE SET NULL,
  invite_code      text UNIQUE,         -- Einladungslink für Freundespartien
  -- Vollständiger Zustand aus packages/core (enthält die richtigen Antworten, nie an Clients senden).
  state            jsonb NOT NULL,
  winner           text CHECK (winner IN ('0', '1', 'draw')),
  elo_before       integer[],
  elo_after        integer[],
  last_activity_at timestamptz NOT NULL DEFAULT now(),
  created_at       timestamptz NOT NULL DEFAULT now(),
  finished_at      timestamptz,
  CHECK (player0_id IS NULL OR player1_id IS NULL OR player0_id <> player1_id)
);
CREATE INDEX games_player0_idx ON games (player0_id, status);
CREATE INDEX games_player1_idx ON games (player1_id, status);
CREATE INDEX games_inactivity_idx ON games (last_activity_at) WHERE status = 'active';

-- Welche Fragen ein Spieler schon gesehen hat (für die Vermeidung von Wiederholungen).
CREATE TABLE seen_questions (
  account_id   uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  question_id  uuid NOT NULL REFERENCES questions (id) ON DELETE CASCADE,
  seen_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (account_id, question_id)
);

-- ---------------------------------------------------------------------------
-- Benachrichtigungen (Web-Push, UnifiedPush, FCM, Polling)
-- ---------------------------------------------------------------------------

CREATE TYPE push_channel AS ENUM ('webpush', 'unifiedpush', 'fcm');

CREATE TABLE push_subscriptions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id  uuid NOT NULL REFERENCES accounts (id) ON DELETE CASCADE,
  channel     push_channel NOT NULL,
  endpoint    text NOT NULL,           -- URL (Web-Push/UnifiedPush) oder FCM-Token
  keys        jsonb,                   -- p256dh/auth bei Web-Push
  created_at  timestamptz NOT NULL DEFAULT now(),
  UNIQUE (channel, endpoint)
);

-- ---------------------------------------------------------------------------
-- Konfiguration, die ohne Code-Änderung anpassbar ist (Schwellen u. a.)
-- ---------------------------------------------------------------------------

CREATE TABLE settings (
  key         text PRIMARY KEY,
  value       jsonb NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);
