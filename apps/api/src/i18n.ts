/**
 * Übersetzung der (deutschen) Fehlermeldungen des Servers für Clients, die Englisch anfordern.
 * Die Pakete werfen ihre Meldungen auf Deutsch; die API übersetzt sie erst beim Antworten,
 * damit Fehlercodes und Tests unverändert bleiben. Unbekannte Meldungen bleiben deutsch.
 */

export type Language = 'de' | 'en';

/** Wählt die Sprache aus dem Accept-Language-Header (erste unterstützte Sprache gewinnt). */
export function pickLanguage(header: string | undefined | null): Language {
  if (!header) return 'de';
  const tags = header
    .split(',')
    .map((part) => {
      const [tag, ...params] = part.trim().split(';');
      const q = params.map((p) => p.trim()).find((p) => p.startsWith('q='));
      return { tag: tag!.toLowerCase(), q: q ? Number(q.slice(2)) || 0 : 1 };
    })
    .filter((t) => t.tag)
    .sort((a, b) => b.q - a.q);
  for (const { tag } of tags) {
    if (tag.startsWith('de')) return 'de';
    if (tag.startsWith('en')) return 'en';
  }
  return 'de';
}

const EN: Record<string, string> = {
  'Bitte melde dich an': 'Please sign in',
  'Ungültige Eingabe': 'Invalid input',
  'Interner Fehler': 'Internal error',
  'Nicht gefunden': 'Not found',
  'Diese Partie ist nicht möglich': 'This game is not possible',
  'Der Code ist abgelaufen': 'The code has expired',
  'Diese Einladung ist abgelaufen': 'This invitation has expired',
  'Dieser Link ist abgelaufen': 'This link has expired',
  'Du gehörst nicht zu dieser Partie': 'You are not part of this game',
  'Eigene Beiträge darfst du nicht selbst freigeben': 'You cannot approve your own contributions',
  'Konto nicht gefunden': 'Account not found',
  'Nur der Einladende kann die Einladung zurückziehen': 'Only the inviting player can withdraw the invitation',
  'Der Code ist ungültig': 'The code is invalid',
  'Zu viele falsche Versuche. Fordere einen neuen Code an.': 'Too many wrong attempts. Request a new code.',
  'Bitte gib eine gültige E-Mail-Adresse ein': 'Please enter a valid email address',
  'Die Antworten müssen verschieden sein': 'The answers must be different',
  'Die Frage muss 10 bis 300 Zeichen lang sein': 'The question must be 10 to 300 characters long',
  'Die Frage sollte mit einem Fragezeichen enden': 'The question should end with a question mark',
  'Die Korrektur ändert nichts': 'The correction does not change anything',
  'Die richtige Antwort muss einer der vier Antworten sein': 'The correct answer must be one of the four answers',
  'Es werden genau 3 falsche Antworten benötigt': 'Exactly 3 wrong answers are required',
  'Es werden genau 4 Antworten benötigt': 'Exactly 4 answers are required',
  'Gäste können keine Admins sein': 'Guests cannot be admins',
  'Jede Antwort muss 1 bis 100 Zeichen lang sein': 'Each answer must be 1 to 100 characters long',
  'Schlüssel für Web-Push fehlen': 'Web push keys are missing',
  'Unbekannte Kategorie': 'Unknown category',
  'Unbekannter Kanal': 'Unknown channel',
  'Unbekannte Sprache': 'Unknown language',
  'Unbekannter Status': 'Unknown status',
  'Ungültige Schwierigkeit': 'Invalid difficulty',
  'Ungültiger Meldegrund': 'Invalid report reason',
  'Ungültiges Token': 'Invalid token',
  'Der Spitzname braucht mindestens einen Buchstaben': 'The nickname needs at least one letter',
  'Der Spitzname muss 3 bis 24 Zeichen lang sein': 'The nickname must be 3 to 24 characters long',
  'Dieser Spitzname ist nicht erlaubt': 'This nickname is not allowed',
  'Dieser Spitzname ist reserviert': 'This nickname is reserved',
  'Erlaubt sind Buchstaben, Ziffern, Leerzeichen, Punkt, Bindestrich und Unterstrich':
    'Allowed are letters, digits, spaces, period, hyphen and underscore',
  'Die Frage hat keine offenen Meldungen': 'The question has no open reports',
  'Die Frage wurde noch nicht gestartet': 'The question has not been started yet',
  'Die Partie hat noch nicht begonnen': 'The game has not started yet',
  'Die Partie ist bereits beendet': 'The game is already over',
  'Die Partie läuft bereits': 'The game is already running',
  'Dieser Beitrag wurde schon entschieden': 'This contribution has already been decided',
  'Du hast für diese Frage schon eine Korrektur eingereicht': 'You have already submitted a correction for this question',
  'Du kannst Fragen erst nach deiner abgeschlossenen Runde prüfen': 'You can only review questions after finishing your round',
  'Es muss mindestens ein Admin bleiben': 'At least one admin must remain',
  'Gerade ist keine Frage für dich offen': 'There is no open question for you right now',
  '„In Prüfung“ ist nur für eingereichte Fragen mit offenem Beitrag möglich':
    '“In review” is only possible for submitted questions with an open contribution',
  'Dieser Link ist ungültig oder wurde schon benutzt': 'This link is invalid or has already been used',
  'Dieser Spitzname ist schon vergeben': 'This nickname is already taken',
  'Es sind noch nicht genug Fragen für eine Partie vorhanden': 'There are not enough questions for a game yet',
  'In dieser Kategorie sind nicht genug Fragen vorhanden': 'There are not enough questions in this category',
  'Beitrag nicht gefunden': 'Contribution not found',
  'Diese Einladung gibt es nicht mehr': 'This invitation no longer exists',
  'Diese Frage kann nicht gemeldet werden': 'This question cannot be reported',
  'Diese Frage kann nicht korrigiert werden': 'This question cannot be corrected',
  'Frage nicht gefunden': 'Question not found',
  'Partie nicht gefunden': 'Game not found',
  'Runde nicht gefunden': 'Round not found',
  'Version nicht gefunden': 'Version not found',
  'Du kannst nur Fragen melden, die du im Spiel gesehen hast': 'You can only report questions you have seen in a game',
  'Zu viele Versuche. Bitte warte etwas und versuche es erneut.': 'Too many attempts. Please wait a moment and try again.',
  'Diese Kategorie steht in dieser Runde nicht zur Wahl': 'This category is not available in this round',
  'Du kannst dich nicht selbst blockieren': 'You cannot block yourself',
  'Du musst gerade keine Kategorie wählen': 'You do not need to choose a category right now',
  'Ungültige Antwort': 'Invalid answer',
  'Du kannst nicht gegen dich selbst spielen': 'You cannot play against yourself',
};

/** Meldungen mit eingesetzten Werten. */
const EN_PATTERNS: [RegExp, (...m: string[]) => string][] = [
  [/^Unbekannte Kategorie "(.*)"$/, (c) => `Unknown category "${c}"`],
  [
    /^Du hast schon (\d+) Beiträge in Prüfung\. Bitte warte, bis einige bearbeitet sind\.$/,
    (n) => `You already have ${n} contributions in review. Please wait until some have been processed.`,
  ],
  [/^Höchstens (\d+) Geräte pro Konto$/, (n) => `At most ${n} devices per account`],
  [
    /^Als Gast kannst du höchstens (\d+) Partien gleichzeitig spielen\. Sichere dein Konto per E-Mail für mehr\.$/,
    (n) => `As a guest you can play at most ${n} games at once. Secure your account by email for more.`,
  ],
  [/^Du kannst höchstens (\d+) Partien gleichzeitig spielen\.$/, (n) => `You can play at most ${n} games at once.`],
];

export function translateMessage(message: string, language: Language): string {
  if (language === 'de') return message;
  const direct = EN[message];
  if (direct) return direct;
  for (const [re, fn] of EN_PATTERNS) {
    const m = re.exec(message);
    if (m) return fn(...m.slice(1));
  }
  return message;
}
