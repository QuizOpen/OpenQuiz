# Datenbank

Das Schema entsteht aus den Migrationen in [`packages/db/migrations/`](../packages/db/migrations/); sie sind maßgeblich. Wer Tabellen, Spalten oder Fremdschlüssel ändert, zieht dieses Dokument nach. Zugang zur lokalen Datenbank: [dev.md](dev.md#datenbank). Fachbegriffe: [GLOSSARY.md](../GLOSSARY.md).

Der Spielzustand einer Partie liegt vollständig als JSON in `games.state`. Die übrigen Tabellen rund um Partien sind für Abfragen und Auswertung da.

## Überblick

Die wichtigsten Tabellen und ihre Beziehungen. Alle Spalten und die übrigen Tabellen stehen in den Abschnitten darunter.

```mermaid
erDiagram
    accounts   |o--o{ games             : "spielt (Slot 0 oder 1)"
    accounts   |o--o{ questions         : "legt an"
    accounts   ||--o{ contributions     : "reicht ein"
    accounts   ||--o{ question_reports  : "meldet"
    categories ||--o{ questions         : "enthält"
    questions  ||--o{ question_versions : "hat Fassungen"
    images     |o--o{ question_versions : "zeigt"
    questions  ||--o{ contributions     : "betrifft"
    questions  ||--o{ question_reports  : "betrifft"
    games      ||--o{ answer_log        : "protokolliert"
    games      ||--o{ category_picks    : "protokolliert"
    question_versions ||--o{ answer_log : "beantwortet als"
    clubs      ||--o{ club_members      : "hat"
    accounts   ||--o{ club_members      : "ist in"
    clubs      ||--o{ club_results      : "wertet"
    games      ||--o{ club_results      : "bringt"
```

Lesart der Linienenden: `||` genau eins, `|o` null oder eins, `o{` beliebig viele. `PK` Primärschlüssel, `FK` Fremdschlüssel, `UK` eindeutig. Spalten mit dem Vermerk „optional“ dürfen `NULL` sein.

## Konten und Anmeldung

```mermaid
erDiagram
    accounts ||--o{ sessions           : "ist angemeldet"
    accounts |o--o{ login_tokens       : "wird zusammengeführt"
    accounts ||--o{ invite_links       : "besitzt"
    accounts ||--o{ friends            : "führt Liste"
    accounts ||--o{ friends            : "steht auf Liste"
    accounts ||--o{ blocks             : "blockiert"
    accounts ||--o{ blocks             : "wird blockiert"
    accounts ||--o{ push_subscriptions : "registriert"

    accounts {
        uuid id PK
        text nickname "eindeutig ohne Groß/Klein, solange nicht gelöscht"
        text avatar "optional"
        citext email UK "optional, NULL = Gast"
        boolean is_guest "berechnet aus email"
        boolean is_admin
        boolean is_reviewer "von einem Admin ernannt"
        integer elo
        integer xp
        integer games_played
        integer accepted_contributions
        integer rejected_contributions
        integer streak_days
        integer streak_shields "Schutztage, 0 bis 2"
        date last_played_on "optional"
        integer longest_streak "längste Serie"
        date_array streak_bridged "per Schutztag überbrückte Tage"
        boolean streak_warning "Serien-Warnung am Abend"
        text_array question_types "Fragetypen der zuletzt benutzten Oberfläche"
        date streak_warned_on "optional, letzte Warnung"
        date reminded_on "optional, Tag der letzten Erinnerung"
        integer level_seen "Level der zuletzt gezeigten Medaille"
        timestamptz created_at
        timestamptz last_seen_at "auch Hintergrund-Abruf"
        timestamptz last_active_at "letzte eigene Anfrage"
        timestamptz idle_notified_at "optional, letzte Erinnerung"
        timestamptz deleted_at "optional"
    }
    sessions {
        uuid id PK
        uuid account_id FK
        text token_hash UK
        text user_agent "optional"
        timestamptz created_at
        timestamptz expires_at
    }
    login_tokens {
        uuid id PK
        citext email
        text link_hash UK "Magic Link"
        text code_hash "6-stelliger Code"
        integer attempts
        uuid merge_guest_id FK "optional"
        timestamptz expires_at
        timestamptz used_at "optional"
        timestamptz created_at
    }
    invite_links {
        text code PK
        uuid account_id FK
        text language
        timestamptz created_at
    }
    friends {
        uuid account_id PK, FK
        uuid friend_id PK, FK
        timestamptz created_at
    }
    blocks {
        uuid blocker_id PK, FK
        uuid blocked_id PK, FK
        timestamptz created_at
    }
    push_subscriptions {
        uuid id PK
        uuid account_id FK
        push_channel channel "UK zusammen mit endpoint"
        text endpoint "URL oder FCM-Token"
        jsonb keys "optional, nur Web-Push"
        smallint client_version "bekannte Arten von Benachrichtigungen"
        text session_hash "Sitzung der letzten Meldung, Abmelden löscht das Abo"
        timestamptz created_at
    }
```

## Fragen und Pflege

```mermaid
erDiagram
    categories        ||--o{ questions         : "enthält"
    accounts          |o--o{ questions         : "legt an"
    questions         ||--o{ question_versions : "hat Fassungen"
    accounts          |o--o{ question_versions : "verfasst"
    images            |o--o{ question_versions : "zeigt"
    question_versions ||--o{ contributions     : "wird vorgeschlagen"
    questions         ||--o{ contributions     : "betrifft"
    accounts          ||--o{ contributions     : "reicht ein"
    accounts          |o--o{ contributions     : "entscheidet"
    questions         ||--o{ question_reports  : "wird gemeldet"
    accounts          ||--o{ question_reports  : "meldet"
    questions         ||--o{ seen_questions    : "wurde gesehen"
    accounts          ||--o{ seen_questions    : "hat gesehen"

    categories {
        text id PK
        text name
        text language
        integer position
        text question_type "Fragetyp aller ihrer Fragen"
    }
    questions {
        uuid id PK
        text category_id FK
        text language
        question_status status
        integer current_version "zeigt auf question_versions.version"
        timestamptz protected_until "optional, Schutzfrist"
        timestamptz expires_at "optional, ab dann abgelaufen (aktuelle Fragen)"
        timestamptz reports_reset_at "optional, ältere Meldungen zählen nicht"
        text origin "user, import, ai"
        uuid created_by FK "optional"
        timestamptz created_at
    }
    question_versions {
        uuid question_id PK, FK
        integer version PK
        text text
        text[] answers "genau 4; bei Reihenfolge-Fragen in der richtigen Folge, bei Schätzfragen leer"
        smallint correct_index "0 bis 3; bei Reihenfolge-Fragen 0"
        text source "optional"
        text license_note "optional"
        uuid authored_by FK "optional"
        timestamptz created_at
        text image FK "optional, nur bei Bildfragen"
        text image_alt "optional, genau dann mit image"
        float estimate_target "optional, richtiger Wert einer Schätzfrage"
        float estimate_min "optional, linke Grenze des Reglers"
        float estimate_max "optional, rechte Grenze"
        float estimate_step "optional, Schrittweite"
        text estimate_unit "optional, Einheit"
        text[] answer_values "optional, genau 4: nur bei Reihenfolge-Fragen"
    }
    images {
        text file PK "Name in data/images, folgt aus dem Inhalt"
        integer width
        integer height
        text license
        text author "optional"
        text title "optional, erst nach der Antwort sichtbar"
        text source_url "optional, erst nach der Antwort sichtbar"
        boolean modified
        real focus_x "optional, Startpunkt einer Zoomfrage, Anteil der Breite"
        real focus_y "optional, ebenso der Höhe"
    }
    contributions {
        uuid id PK
        contribution_kind kind
        uuid question_id FK
        integer version FK "mit question_id: die Fassung"
        uuid author_id FK
        contribution_status status
        uuid reviewer_id FK "optional, nie der Autor"
        text review_note "optional"
        timestamptz created_at
        timestamptz decided_at "optional"
    }
    question_reports {
        uuid id PK
        uuid question_id FK "UK zusammen mit reporter_id"
        uuid reporter_id FK
        report_reason reason
        text comment "optional"
        timestamptz created_at
    }
    seen_questions {
        uuid account_id PK, FK
        uuid question_id PK, FK
        timestamptz seen_at
    }
```

## Partien, Auswertung und Fortschritt

```mermaid
erDiagram
    accounts          |o--o{ games             : "player0"
    accounts          |o--o{ games             : "player1"
    games             |o--o{ games             : "Revanche von"
    accounts          ||--o| matchmaking_queue : "wartet"
    games             |o--o{ matchmaking_queue : "gefundene Partie"
    games             ||--o{ category_picks    : "protokolliert"
    games             ||--o{ answer_log        : "protokolliert"
    accounts          |o--o{ answer_log        : "antwortet"
    question_versions ||--o{ answer_log        : "beantwortet als"
    question_versions ||--o| answer_tallies    : "Zählerstand"
    accounts          ||--o{ xp_events         : "erhält"
    games             |o--o{ xp_events         : "bringt"
    accounts          ||--o{ mastery_awards    : "erreicht"
    games             |o--o{ mastery_awards    : "bringt"
    accounts          ||--o{ notifications     : "empfängt"
    games             |o--o{ notifications     : "betrifft"
    club_invitations  |o--o{ notifications     : "meldet"

    games {
        uuid id PK
        game_mode mode
        game_status status
        uuid player0_id FK "optional"
        uuid player1_id FK "optional"
        text language
        text invite_code UK "optional"
        jsonb state "optional, enthält richtige Antworten"
        text winner "optional: 0, 1, draw"
        integer[] elo_before "optional"
        integer[] elo_after "optional"
        boolean rematch
        uuid rematch_of FK "optional"
        boolean club_challenge "aus einem Club gestartet, ablehnbar"
        uuid club_id FK "optional, NULL nach Auflösen des Clubs"
        boolean lapsed "vor der ersten Runde verfallen"
        text shuffle_salt "optional, Geheimnis der Antwort-Mischung"
        boolean result_seen0
        boolean result_seen1
        timestamptz created_at
        timestamptz last_activity_at
        timestamptz finished_at "optional"
    }
    matchmaking_queue {
        uuid account_id PK, FK
        integer elo
        text language
        uuid game_id FK "optional, gesetzt bei Treffer"
        timestamptz joined_at
    }
    category_picks {
        uuid game_id PK, FK
        smallint round_index PK
        game_mode mode
        text[] offered "Kategorie-IDs"
        text chosen "Kategorie-ID"
        timestamptz picked_at
    }
    answer_log {
        uuid game_id PK, FK
        smallint round_index PK
        smallint question_index PK
        smallint slot PK "0 oder 1"
        uuid question_id FK
        integer version FK "mit question_id: die Fassung"
        text category_id
        uuid account_id FK "optional, NULL nach Löschung"
        game_mode mode
        integer elo "optional, beim Antworten"
        smallint choice "optional, NULL = Zeitablauf; bei Reihenfolge-Fragen Rang der Folge (0 = richtig, bis 23)"
        boolean correct
        integer elapsed_ms
        timestamptz answered_at
        text duel "optional, zoom oder estimate"
        float estimate "optional, gewählter Wert"
        boolean point "nur Duellfragen, NULL = offen"
    }
    answer_tallies {
        uuid question_id PK, FK
        integer version PK, FK
        integer answers
        integer correct
    }
    xp_events {
        bigint id PK
        uuid account_id FK
        integer amount
        text reason "game, streak, contribution, correction, mastery"
        uuid game_id FK "optional"
        timestamptz created_at
    }
    mastery_awards {
        uuid account_id PK, FK
        text category_id PK
        smallint tier PK "1 Bronze, 2 Silber, 3 Gold"
        uuid game_id FK "optional"
        timestamptz awarded_at
    }
    notifications {
        bigint id PK
        uuid account_id FK
        text kind
        uuid game_id FK "optional"
        uuid club_invitation_id FK "optional"
        timestamptz created_at
    }
```

`question_versions` ist unter [Fragen und Pflege](#fragen-und-pflege) beschrieben, `accounts` unter [Konten und Anmeldung](#konten-und-anmeldung).

## Clubs

```mermaid
erDiagram
    accounts ||--o{ clubs        : "verwaltet"
    clubs    ||--o{ club_members : "hat"
    accounts ||--o{ club_members : "ist in"
    clubs    ||--o{ club_results : "wertet"
    games    ||--o{ club_results : "bringt"
    accounts ||--o{ club_results : "punktet"
    accounts |o--o{ club_results : "Gegner"
    clubs    |o--o{ games        : "gestartet aus"
    clubs    ||--o{ club_invitations : "lädt ein"
    accounts ||--o{ club_invitations : "lädt ein"
    accounts ||--o{ club_invitations : "ist eingeladen"

    clubs {
        uuid id PK
        text name "darf mehrfach vorkommen"
        text language "Fragensprache der Clubpartien"
        text invite_code UK "Code des Clublinks"
        uuid founder_id FK
        timestamptz created_at
    }
    club_members {
        uuid club_id PK, FK
        uuid account_id PK, FK
        timestamptz joined_at
    }
    club_results {
        uuid club_id PK, FK
        uuid game_id PK, FK
        uuid account_id PK, FK
        uuid opponent_id FK "optional, NULL nach Löschung"
        smallint points "optional, NULL = über der Wochengrenze"
        timestamptz finished_at
    }
    club_invitations {
        uuid id PK
        uuid club_id FK "UK zusammen mit invitee_id"
        uuid inviter_id FK
        uuid invitee_id FK
        timestamptz created_at
        timestamptz declined_at "optional, gesetzt bei Absage"
    }
```

Geschrieben wird `club_results` beim Ende der Partie, je gemeinsamem Club eine Zeile je Spieler ([Konzept](clubs.md), [ADR 0004](adr/0004-clubwertung-zaehlt-jede-partie.md)). Die Ranglisten sind Summen darüber.

## Betrieb

Tabellen ohne Fremdschlüssel.

```mermaid
erDiagram
    settings {
        text key PK
        jsonb value "Schwellen u. a., ohne Code-Änderung anpassbar"
        timestamptz updated_at
    }
    rate_limit_events {
        bigint id PK
        text key
        timestamptz created_at
    }
    initial_question_import {
        boolean id PK "nur eine Zeile"
        timestamptz started_at
        timestamptz finished_at "optional"
    }
    news_editions {
        text file PK "z. B. 2026-12-14.json"
        date edition
        timestamptz started_at
        timestamptz finished_at "optional, NULL = begonnen, nicht abgeschlossen"
        integer imported
    }
    schema_migrations {
        text name PK
        timestamptz applied_at
    }
```

## Aufzählungstypen

| Typ | Werte |
| --- | --- |
| `game_mode` | `friend`, `random` |
| `game_status` | `waiting`, `active`, `finished`, `forfeited`, `cancelled` |
| `question_status` | `pending`, `approved`, `locked`, `removed` |
| `contribution_kind` | `new_question`, `correction` |
| `contribution_status` | `pending`, `accepted`, `rejected`, `withdrawn` |
| `report_reason` | `wrong_answer`, `outdated`, `unclear`, `offensive` |
| `push_channel` | `webpush`, `unifiedpush`, `fcm` |

## Verweise ohne Fremdschlüssel

Diese Spalten zeigen auf andere Tabellen, ohne dass die Datenbank das prüft; im Diagramm fehlt deshalb die Linie.

| Spalte | zeigt auf |
| --- | --- |
| `questions.current_version` | `question_versions.version` derselben Frage |
| `category_picks.offered`, `category_picks.chosen` | `categories.id` |
| `answer_log.category_id` | `categories.id` |
| `login_tokens.email` | `accounts.email` (das Konto muss noch nicht existieren) |
