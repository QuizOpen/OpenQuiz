import type { GameRuleMessage } from '@openquiz/core';

/**
 * Meldungskatalog: jeder Text, den ein Spieler vom Server sieht, auf Deutsch und Englisch.
 *
 * Schlüssel ist der deutsche Text (wie bei gettext), Werte werden als `{name}` eingesetzt.
 * Fehlerklassen und Benachrichtigungen nehmen nur Schlüssel dieses Katalogs an: Eine neue oder
 * umformulierte Meldung ohne englische Fassung kompiliert nicht.
 */
const CATALOG = {
  // --- Allgemein (HTTP) ---------------------------------------------------------
  'Bitte melde dich an': 'Please sign in',
  'Ungültige Eingabe': 'Invalid input',
  'Interner Fehler': 'Internal error',
  'Die Anfrage ist zu groß': 'The request is too large',
  'Nicht gefunden': 'Not found',
  'Anfrage von einer fremden Seite abgelehnt': 'Request from a foreign site rejected',

  // --- Konten und Anmeldung -----------------------------------------------------
  'Bitte gib eine gültige E-Mail-Adresse ein': 'Please enter a valid email address',
  'Der Code ist abgelaufen': 'The code has expired',
  'Der Code ist ungültig': 'The code is invalid',
  'Dieser Link ist abgelaufen': 'This link has expired',
  'Dieser Link ist ungültig oder wurde schon benutzt': 'This link is invalid or has already been used',
  'Ungültiges Token': 'Invalid token',
  'Zu viele falsche Versuche. Fordere einen neuen Code an.': 'Too many wrong attempts. Request a new code.',
  'Zu viele Versuche. Bitte warte etwas und versuche es erneut.': 'Too many attempts. Please wait a moment and try again.',
  'Der Spitzname braucht mindestens einen Buchstaben': 'The nickname needs at least one letter',
  'Der Spitzname muss 3 bis 24 Zeichen lang sein': 'The nickname must be 3 to 24 characters long',
  'Diesen Avatar gibt es nicht': 'This avatar does not exist',
  'Dafür brauchst du Level {level}': 'You need level {level} for this',
  'Dieser Spitzname ist nicht erlaubt': 'This nickname is not allowed',
  'Dieser Spitzname ist reserviert': 'This nickname is reserved',
  'Dieser Spitzname ist schon vergeben': 'This nickname is already taken',
  'Erlaubt sind Buchstaben, Ziffern, Leerzeichen, Punkt, Bindestrich und Unterstrich':
    'Allowed are letters, digits, spaces, period, hyphen and underscore',
  'Konto nicht gefunden': 'Account not found',

  // --- Clubs --------------------------------------------------------------------
  'Club nicht gefunden': 'Club not found',
  'Das darf nur, wer den Club verwaltet': 'Only the club manager can do this',
  'Dieser Spieler ist nicht in diesem Club': 'This player is not in this club',
  'Dieser Clublink gilt nicht mehr': 'This club link is no longer valid',
  'Dieser Club ist voll.': 'This club is full.',
  'Dieser Spieler ist schon in diesem Club': 'This player is already in this club',
  'Diese Einladung gilt nicht mehr': 'This invitation is no longer valid',
  'Einladung in einen Club': 'Club invitation',
  '{name} lädt dich in „{club}“ ein.': '{name} invites you to “{club}”.',
  'Du kannst in höchstens {limit} Clubs sein.': 'You can be in at most {limit} clubs.',
  'Zum Gründen eines Clubs brauchst du ein gesichertes Konto': 'You need a secured account to found a club',
  'Diese Sprache gibt es nicht': 'This language does not exist',
  'Der Clubname muss 3 bis 24 Zeichen lang sein': 'The club name must be 3 to 24 characters long',
  'Der Clubname braucht mindestens einen Buchstaben': 'The club name needs at least one letter',
  'Dieser Clubname ist nicht erlaubt': 'This club name is not allowed',
  'Dieser Clubname ist reserviert': 'This club name is reserved',

  // --- Partien ------------------------------------------------------------------
  'Partie nicht gefunden': 'Game not found',
  'Du gehörst nicht zu dieser Partie': 'You are not part of this game',
  'Die Partie hat noch nicht begonnen': 'The game has not started yet',
  'Die Partie läuft bereits': 'The game is already running',
  'Diese Partie ist nicht möglich': 'This game is not possible',
  'Die Partie wurde abgebrochen': 'The game has been cancelled',
  'Das ist keine offene Revanche': 'This is not an open rematch',
  'Nur der Eingeladene kann die Revanche ablehnen': 'Only the invited player can decline the rematch',
  'Du hast die Revanche schon angenommen': 'You have already accepted the rematch',
  'Du hast die Herausforderung schon angenommen': 'You have already accepted the challenge',
  'Diese Einladung gibt es nicht mehr': 'This invitation no longer exists',
  'Diese Einladung ist abgelaufen': 'This invitation has expired',
  'Nur der Einladende kann die Einladung zurückziehen': 'Only the inviting player can withdraw the invitation',
  'Du kannst nicht gegen dich selbst spielen': 'You cannot play against yourself',
  'Du kannst dich nicht selbst blockieren': 'You cannot block yourself',
  'Du kannst dich nicht selbst als Freund hinzufügen': 'You cannot add yourself as a friend',
  'Als Freund hinzufügen kannst du nur Spieler, gegen die du schon gespielt hast': 'You can only add players you have already played against as friends',
  'Diesen Spieler kannst du nicht als Freund hinzufügen': 'You cannot add this player as a friend',
  'Dieser Spieler ist nicht in deiner Freundesliste': 'This player is not on your friends list',
  'Dein Gegner hat kein Konto mehr': 'Your opponent no longer has an account',
  'Als Gast kannst du höchstens {limit} Partien gleichzeitig spielen. Verknüpfe dein Konto mit deiner E-Mail-Adresse, dann sind es {more}.':
    'As a guest you can play at most {limit} games at once. Link your account to your email address to get {more}.',
  'Du kannst höchstens {limit} Partien gleichzeitig spielen.': 'You can play at most {limit} games at once.',
  '{name} spielt gerade zu viele Partien gleichzeitig. Versuche es später noch einmal.':
    '{name} is playing too many games at once right now. Please try again later.',
  'Es sind noch nicht genug Fragen für eine Partie vorhanden': 'There are not enough questions for a game yet',
  'In dieser Kategorie sind nicht genug Fragen vorhanden': 'There are not enough questions in this category',
  'Runde nicht gefunden': 'Round not found',
  'Du kannst Fragen erst nach deiner abgeschlossenen Runde prüfen': 'You can only review questions after finishing your round',

  // Spielregeln (aus @openquiz/core, siehe GameRuleMessage)
  'Ein Spieler kann nicht gegen sich selbst spielen': 'A player cannot play against themselves',
  'Falsche Zahl an Kategorie-Angeboten': 'Wrong number of category offers',
  'Bitte aktualisiere die App, um diese Kategorie zu spielen. Im Browser genügt es, die Seite neu zu laden.':
    'Please update the app to play this category. In a browser, reloading the page is enough.',
  'Jede Runde braucht verschiedene Kategorien in richtiger Zahl': 'Each round needs the right number of different categories',
  'Spieler gehört nicht zu dieser Partie': 'Player is not part of this game',
  'Die Partie ist bereits beendet': 'The game is already over',
  'Es ist kein Zug mehr offen': 'There is no open move left',
  'Du bist nicht am Zug': 'It is not your turn',
  'Du musst gerade keine Kategorie wählen': 'You do not need to choose a category right now',
  'Zuerst muss eine Kategorie gewählt werden': 'A category must be chosen first',
  'Diese Kategorie steht in dieser Runde nicht zur Wahl': 'This category is not available in this round',
  'Falsche Zahl an Fragen': 'Wrong number of questions',
  'Frage passt nicht zur Kategorie': 'Question does not match the category',
  'Frage wurde in dieser Partie bereits verwendet': 'Question has already been used in this game',
  'Ungültiger Index der richtigen Antwort': 'Invalid index of the correct answer',
  'Fragen innerhalb einer Runde müssen verschieden sein': 'Questions within a round must be different',
  'Gerade ist keine Frage für dich offen': 'There is no open question for you right now',
  'Die Frage wurde noch nicht gestartet': 'The question has not been started yet',
  'Ungültige Antwort': 'Invalid answer',

  // --- Fragen, Meldungen, Beiträge ------------------------------------------------
  'Frage nicht gefunden': 'Question not found',
  'Version nicht gefunden': 'Version not found',
  'Beitrag nicht gefunden': 'Contribution not found',
  'Unbekannte Kategorie': 'Unknown category',
  'In dieser Kategorie kannst du keine Fragen einreichen': 'You cannot submit questions in this category',
  'Die Frage passt nicht zum Fragetyp der Kategorie': 'The question does not fit the question type of the category',
  'Der Alternativtext muss {min} bis {max} Zeichen lang sein': 'The alternative text must be {min} to {max} characters long',
  'Der Alternativtext darf die richtige Antwort nicht nennen': 'The alternative text must not name the correct answer',
  'Ungültiger Name der Bilddatei': 'Invalid name of the image file',
  'Ungültige Bildmaße': 'Invalid image dimensions',
  'Ungültiger Startpunkt im Bild': 'Invalid starting point in the image',
  'Unbekannte Bildlizenz "{license}"': 'Unknown image licence "{license}"',
  'Für diese Bildlizenz fehlt der Urheber': 'This image licence requires an author',
  'Die Bildquelle muss eine http(s)-Adresse sein': 'The image source must be an http(s) address',
  'Unbekannte Kategorie "{category}"': 'Unknown category "{category}"',
  'Unbekannte Sprache': 'Unknown language',
  'Unbekannter Status': 'Unknown status',
  'Ungültiger Meldegrund': 'Invalid report reason',
  'Die Frage muss 10 bis 300 Zeichen lang sein': 'The question must be 10 to 300 characters long',
  'Die Frage sollte mit einem Fragezeichen enden': 'The question should end with a question mark',
  'Es werden genau 4 Antworten benötigt': 'Exactly 4 answers are required',
  'Es werden genau 3 falsche Antworten benötigt': 'Exactly 3 wrong answers are required',
  'Jede Antwort muss 1 bis 100 Zeichen lang sein': 'Each answer must be 1 to 100 characters long',
  'Die Antworten müssen verschieden sein': 'The answers must be different',
  'Der richtige Wert muss zwischen den Grenzen liegen, und der Regler braucht 10 bis 1000 ganze Schritte':
    'The correct value must lie between the limits, and the slider needs 10 to 1000 whole steps',
  'Jeder Eintrag braucht einen Wert von 1 bis 30 Zeichen': 'Each entry needs a value of 1 to 30 characters',
  'Die richtige Antwort muss einer der vier Antworten sein': 'The correct answer must be one of the four answers',
  'Diese Frage kann nicht gemeldet werden': 'This question cannot be reported',
  'Du kannst nur Fragen melden, die du im Spiel gesehen hast': 'You can only report questions you have seen in a game',
  'Diese Frage kann nicht korrigiert werden': 'This question cannot be corrected',
  'Du hast für diese Frage schon eine Korrektur eingereicht': 'You have already submitted a correction for this question',
  'Die Korrektur ändert nichts': 'The correction does not change anything',
  'Du kannst höchstens {limit} Fragen am Tag melden. Bitte versuch es später wieder.':
    'You can report at most {limit} questions per day. Please try again later.',
  'Du hast schon {limit} Beiträge in Prüfung. Bitte warte, bis einige bearbeitet sind.':
    'You already have {limit} contributions in review. Please wait until some have been processed.',
  'Dieser Beitrag wurde schon entschieden': 'This contribution has already been decided',
  'Eigene Beiträge darfst du nicht selbst freigeben': 'You cannot approve your own contributions',
  'Fremde Korrekturen entscheidest du im Review': 'You decide other people’s corrections in the review',
  'Die Frage hat keine offenen Meldungen': 'The question has no open reports',
  '„In Prüfung“ ist nur für eingereichte Fragen mit offenem Beitrag möglich':
    '“In review” is only possible for submitted questions with an open contribution',
  'Gäste können keine Admins sein': 'Guests cannot be admins',
  'Gäste können keine Reviewer sein': 'Guests cannot be reviewers',
  'Es muss mindestens ein Admin bleiben': 'At least one admin must remain',
  'Dein eigenes Konto kannst du hier nicht löschen. Nimm dafür „Konto löschen“ im Menü.':
    'You cannot delete your own account here. Use “Delete account” in the menu.',
  'Du bist der letzte Admin. Gib die Admin-Rechte an jemanden weiter, bevor du dein Konto löschst':
    'You are the last admin. Pass on the admin rights before you delete your account',

  // Berechtigungen (Schwellen kommen aus den Einstellungen)
  'Fragen einreichen darfst du ab {games} Partien mit einem gesicherten Konto, das mindestens {days} Tage alt ist.':
    'You can submit questions after {games} games with a secured account that is at least {days} days old.',
  'Korrekturen darfst du ab {games} Partien mit einem gesicherten Konto, das mindestens {days} Tage alt ist.':
    'You can propose corrections after {games} games with a secured account that is at least {days} days old.',
  'Beiträge prüfen dürfen Reviewer.': 'Only reviewers can review contributions.',
  'Das dürfen nur Admins.': 'Only admins can do that.',
  'Dazu fehlt dir die Berechtigung': 'You do not have permission to do that',

  // --- Benachrichtigungen -----------------------------------------------------------
  'Höchstens {limit} Geräte pro Konto': 'At most {limit} devices per account',
  'Unbekannter Kanal': 'Unknown channel',
  'Diese Adresse ist für Benachrichtigungen nicht erlaubt': 'This address is not allowed for notifications',
  'Schlüssel für Web-Push fehlen': 'Web push keys are missing',
  'Es geht los!': "Let's go!",
  'Du spielst gegen {name}. Wähle die erste Kategorie.': 'You are playing {name}. Choose the first category.',
  'Du bist dran': 'Your turn',
  '{name} hat gespielt.': '{name} has played.',
  'Erinnerung': 'Reminder',
  '{name} wartet auf deinen Zug.': '{name} is waiting for your move.',
  'Partie beendet': 'Game over',
  'Letzte Chance': 'Last chance',
  'Dir bleiben weniger als {hours} Stunden für deinen Zug gegen {name}.':
    'You have less than {hours} hours left for your move against {name}.',
  'Lange nicht gesehen': 'Long time no see',
  'Deine Serie wartet': 'Your streak is waiting',
  '{days} Tage in Folge. Du bist gegen {name} am Zug.': '{days} days in a row. It is your turn against {name}.',
  'Du bist in deiner Partie gegen {name} am Zug.': 'It is your turn in your game against {name}.',
  'Gewonnen oder verloren? Sieh dir das Ergebnis gegen {name} an.': 'Won or lost? See your result against {name}.',
  'Deine Partie gegen {name} ist verfallen.': 'Your game against {name} has expired.',
  // Prüfnotizen, die der Server selbst an einen Beitrag schreibt.
  'Durch eine neuere Fassung ersetzt': 'Replaced by a newer version',
  'Vom Autor (Admin) direkt übernommen': 'Applied directly by the author (admin)',
  'Vom Autor (Admin) direkt aktiviert': 'Activated directly by the author (admin)',
  'Vom Autor (Admin) zurückgezogen': 'Withdrawn by the author (admin)',
  'Vom Admin direkt entschieden': 'Decided directly by an admin',
} as const satisfies Record<string, string>;

export type Language = 'de' | 'en';
export const LANGUAGES: readonly Language[] = ['de', 'en'];

export type Message = keyof typeof CATALOG;
export type MessageParams = Readonly<Record<string, string | number>>;

// Jede Regelmeldung aus core muss im Katalog stehen (sonst Typfehler hier).
type Covered<T extends Message> = T;
export type CoreRuleMessage = Covered<GameRuleMessage>;

/** Setzt die Meldung in der gewünschten Sprache zusammen. Fehlende Werte bleiben als `{name}` stehen. */
export function renderMessage(message: Message, language: Language, params: MessageParams = {}): string {
  const template: string = language === 'en' ? CATALOG[message] : message;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => (name in params ? String(params[name]) : whole));
}

/** Übersetzt gespeicherten Text, wenn er vom Server stammt; freier Text eines Prüfers bleibt, wie er ist. */
export function translateStored(text: string, language: Language): string {
  return Object.hasOwn(CATALOG, text) ? renderMessage(text as Message, language) : text;
}

/** Alle Einträge, für die Vollständigkeitsprüfung in den Tests. */
export function catalogEntries(): { de: Message; en: string }[] {
  return (Object.keys(CATALOG) as Message[]).map((de) => ({ de, en: CATALOG[de] }));
}
