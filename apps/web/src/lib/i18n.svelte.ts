/**
 * Mehrsprachigkeit der Oberfläche (Deutsch/Englisch).
 * Die Sprache wird beim ersten Besuch aus der Browser- bzw. Systemsprache abgeleitet;
 * eine Wahl über den Umschalter in der Kopfzeile wird gespeichert und hat Vorrang.
 */

export type Lang = 'de' | 'en';
export const LANGS: { code: Lang; label: string }[] = [
  { code: 'de', label: 'Deutsch' },
  { code: 'en', label: 'English' },
];

const LANG_KEY = 'oq_lang';

type Params = Record<string, string | number>;
type Msg = string | ((p: Params) => string);

const plural = (n: unknown, one: string, many: string) => (Number(n) === 1 ? one : many);

const de = {
  // Allgemein
  'common.error': 'Fehler',
  'common.loading': 'Lade …',
  'common.back': 'Zurück',
  'common.save': 'Speichern',
  'common.cancel': 'Abbrechen',
  'common.home': 'Zur Startseite',
  'common.guest': 'Gast',
  'common.search': 'Suchen',
  'common.you': 'du',
  'common.deletedPlayer': 'Gelöschter Spieler',
  'common.randomOpponent': 'Zufallsgegner',
  'common.games': (p: Params) => `${p.n} ${plural(p.n, 'Partie', 'Partien')}`,
  'api.network': 'Keine Verbindung zum Server',
  'api.unknown': 'Etwas ist schiefgelaufen',
  'lang.switch': 'Sprache wählen',
  'lang.de': 'Deutsch',
  'lang.en': 'Englisch',

  // Benutzermenü
  'menu.nickname': 'Spitzname',
  'menu.saveFailed': 'Speichern fehlgeschlagen',
  'menu.changeNickname': 'Spitzname ändern',
  'menu.changeAvatar': 'Avatar ändern',

  // Avatar
  'avatar.title': 'Dein Avatar',
  'avatar.animal': 'Tier',
  'avatar.color': 'Farbe',
  'avatar.colorN': 'Farbe {n}',
  'avatar.extra': 'Zubehör',
  'avatar.random': 'Zufällig',
  'avatar.reset': 'Standard',
  'avatar.resetHint': 'Standard ist der Avatar, den dein Konto von Anfang an hatte.',
  'menu.admin': 'Administration',
  'menu.login': 'Anmelden',
  'menu.logout': 'Abmelden',

  // Startseite
  'home.noConnection': 'Keine Verbindung',
  'home.serverAddress': 'Server-Adresse',
  'home.playFriend': 'Gegen Freund spielen',
  'home.cancelSearch': 'Suche abbrechen …',
  'home.searching': 'Wir suchen einen Gegner, der auf {language} spielt. Du kannst die Seite offen lassen oder später zurückkommen.',
  'home.secureTitle': 'Konto sichern',
  'home.secureText': 'Du spielst als Gast. Sichere dein Konto per E-Mail, damit du deinen Fortschritt nicht verlierst.',
  'home.secureButton': 'Per E-Mail sichern',
  'home.yourTurn': 'Du bist dran',
  'home.waitingForOpponent': 'Warten auf Gegner',
  'home.openInvites': 'Offene Einladungen',
  'home.finished': 'Beendet',
  'home.noGames': 'Noch keine Partien. Starte eine gegen einen Freund oder einen Zufallsgegner.',
  'home.profile': 'Profil',
  'home.level': 'Level {n}',
  'home.levelProgress': 'Fortschritt zum nächsten Level',
  'home.streak': (p: Params) => `🔥 ${p.n} ${plural(p.n, 'Tag', 'Tage')} in Folge`,
  'home.streakKeep': ' – spiel heute, um sie zu halten',
  'home.change': 'Ändern',
  'home.contribute': 'Fragen beisteuern',
  'home.draw': 'Unentschieden',
  'home.won': 'Gewonnen',
  'home.lost': 'Verloren',
  'home.waitingForPlayer': 'Wartet auf Mitspieler',
  'home.inviteOpen': 'Einladung offen',
  'home.friend': 'Freund',
  'home.turnBadge': 'Dran',

  'role.player': 'Spieler',
  'role.author': 'Autor',
  'role.reviewer': 'Reviewer',
  'role.admin': 'Admin',

  // Ranglisten-Karte
  'rank.weekly': 'Wochenrang',
  'rank.elo': 'Gesamtrang',
  'rank.yourRank': 'Deine Platzierung',
  'rank.openAll': 'Alle Ranglisten öffnen',
  'rank.gamesLeft': (p: Params) => `Noch ${p.n} ${plural(p.n, 'Partie', 'Partien')}, dann erscheinst du in der Rangliste.`,
  'rank.noXpThisWeek': 'Diese Woche noch keine XP – spiel eine Partie, um einzusteigen.',
  'rank.soon': 'Du erscheinst bald in der Rangliste.',
  'rank.empty': 'Noch niemand in dieser Liste.',
  'rank.all': 'Alle Ranglisten ›',

  // Benachrichtigungen
  'notify.denied': 'Benachrichtigungen wurden nicht erlaubt.',
  'notify.enableFailed': 'Aktivieren fehlgeschlagen',
  'notify.disableFailed': 'Deaktivieren fehlgeschlagen',
  'notify.disable': 'Benachrichtigungen ausschalten',
  'notify.enable': 'Benachrichtigungen aktivieren',
  'notify.tabOnly': 'Benachrichtigungen kommen, solange OpenQuiz in einem Tab geöffnet ist.',
  'notify.askTitle': 'Bescheid geben, wenn du dran bist?',
  'notify.askText': 'OpenQuiz schickt dir eine Benachrichtigung, sobald du wieder spielen kannst.',
  'notify.askYes': 'Ja, benachrichtigen',
  'notify.askNo': 'Nicht jetzt',
  'notify.turnTitle': 'Du bist dran',
  'notify.turnBody': '{name} hat gespielt.',

  // Fragenformular
  'qf.category': 'Kategorie',
  'qf.question': 'Frage',
  'qf.questionPlaceholder': 'Wie heißt die Hauptstadt von Frankreich?',
  'qf.answers': 'Antworten (die richtige markieren)',
  'qf.answerCorrect': 'Antwort {n} ist richtig',
  'qf.answer': 'Antwort {n}',
  'qf.source': 'Quelle (optional)',
  'qf.sourcePlaceholder': 'z. B. Link oder Buch',

  // Meldegründe
  'report.wrong_answer': 'Antwort ist falsch',
  'report.outdated': 'Veraltet',
  'report.unclear': 'Unklar formuliert',
  'report.offensive': 'Anstößig',

  // Partie
  'game.confirmForfeit': 'Partie wirklich aufgeben? Sie zählt als verloren.',
  'game.shareText': 'Ich fordere dich bei OpenQuiz heraus!',
  'game.yourTurnTitle': '● Du bist dran – OpenQuiz',
  'game.draw': 'Unentschieden',
  'game.won': 'Gewonnen! 🎉',
  'game.lost': 'Verloren',
  'game.yourAnswers': 'Deine Antworten',
  'game.opponentAnswers': 'Antworten des Gegners',
  'game.shareInvite': 'Einladung teilen',
  'game.shareInviteText': 'Schicke diesen Link an deinen Freund. Sobald er ihn öffnet, startet die Partie – ganz ohne Konto.',
  'game.inviteLink': 'Einladungslink',
  'game.linkCopied': 'Link kopiert ✓',
  'game.copyLink': 'Link kopieren',
  'game.share': 'Teilen',
  'game.withdrawInvite': 'Einladung zurückziehen',
  'game.you': 'Du',
  'game.friendGame': 'Freundespartie',
  'game.forfeited': 'Die Partie wurde aufgegeben oder ist verfallen.',
  'game.rematch': 'Revanche',
  'game.chooseCategory': 'Runde {n}: Wähle eine Kategorie',
  'game.questionOf': 'Frage {n}/{total}',
  'game.correct': 'Richtig!',
  'game.timeUp': 'Zeit abgelaufen',
  'game.opponentChose': '{name} hat das gewählt',
  'game.opponentTimedOut': '{name} hat keine Antwort gegeben',
  'game.duel': '{me} gegen {opponent}',
  'game.wrong': 'Leider falsch',
  'game.round': 'Runde {n}',
  'game.yourTurnAgain': 'Du bist wieder dran!',
  'game.continueRound': 'Du hast diese Runde schon begonnen. Weiter geht es mit Frage {n} von 3.',
  'game.opponentPlayed': '{name} hat gespielt. Runde {n}: {category}.',
  'game.timeInfo': 'Pro Frage hast du 20 Sekunden; die Zeit läuft erst, wenn du startest.',
  'game.startTurn': 'Zug starten',
  'game.loadingQuestion': 'Lade Frage …',
  'game.opponentsTurn': '{name} ist dran',
  'game.notifyLater': 'Wir sagen dir Bescheid, sobald du wieder spielen kannst. Du kannst die App schließen.',
  'game.rounds': 'Runden',
  'game.roundReview': 'Runde {n}, {category}: Fragen ansehen, melden oder korrigieren',
  'game.yourChoice': '· du',
  'game.thanksReport': 'Danke für den Hinweis!',
  'game.underReview': ' Die Frage wird geprüft.',
  'game.reportReason': 'Grund der Meldung',
  'game.report': 'Melden',
  'game.correct.suggest': 'Korrigieren',
  'game.forfeit': 'Aufgeben',

  // Beitragen
  'contrib.status.pending': 'In Prüfung',
  'contrib.status.accepted': 'Angenommen',
  'contrib.status.rejected': 'Abgelehnt',
  'contrib.status.withdrawn': 'Zurückgezogen',
  'contrib.thanksCorrection': 'Danke! Deine Korrektur wird geprüft.',
  'contrib.thanksQuestion': 'Danke! Deine Frage wird geprüft.',
  'contrib.title': 'Fragen beisteuern',
  'contrib.requirements': 'Fragen einreichen und korrigieren dürfen Spieler mit etwas Erfahrung. So stellen wir die Qualität sicher.',
  'contrib.reqGames': 'Mindestens 15 Partien gespielt ({n}/15)',
  'contrib.reqAge': 'Konto mindestens 7 Tage alt ({n}/7)',
  'contrib.reqSecured': 'Konto per E-Mail gesichert',
  'contrib.secure': 'Konto sichern',
  'contrib.meanwhile': 'Bis dahin kannst du Fragen im Spiel als falsch melden.',
  'contrib.suggestCorrection': 'Korrektur vorschlagen',
  'contrib.correctionHint': 'Ändere, was falsch oder missverständlich ist. Ein Reviewer prüft deinen Vorschlag.',
  'contrib.newInstead': 'Stattdessen eine neue Frage einreichen',
  'contrib.submitNew': 'Neue Frage einreichen',
  'contrib.submitCorrection': 'Korrektur einreichen',
  'contrib.submitQuestion': 'Frage einreichen',
  'contrib.mine': 'Meine Beiträge',
  'contrib.language': 'Deine Frage wird in Partien auf {language} gestellt. Die Sprache stellst du oben über die Flagge um.',
  'contrib.kind.correction': 'Korrektur',
  'contrib.kind.new': 'Neue Frage',

  // Ranglisten
  'lb.title': 'Ranglisten',
  'lb.weekly': 'Diese Woche',
  'lb.elo': 'Gesamt (Elo)',
  'lb.authors': 'Autoren',
  'lb.contributions': 'Beiträge',
  'lb.securedOnly': 'Nur gesicherte Konten',
  'lb.resetWeekly': 'Wird jeden Montag um 0 Uhr zurückgesetzt.',
  'lb.resetElo': 'Nur Zufallsgegner-Partien verändern die Wertung.',
  'lb.resetAuthors': 'Zählt angenommene Fragen und Korrekturen.',
  'lb.minGames': 'Du erscheinst nach {n} gespielten Partien.',
  'lb.empty': 'Noch niemand in dieser Liste. Spiel ein paar Partien!',

  // Review
  'review.source': 'Quelle: {source}',
  'review.contributions': 'Beiträge ({n})',
  'review.by': '{kind} von {name}',
  'review.before': 'Bisher',
  'review.proposal': 'Vorschlag',
  'review.notePlaceholder': 'Notiz für den Autor (optional)',
  'review.accept': 'Freigeben',
  'review.reject': 'Ablehnen',
  'review.noContributions': 'Keine offenen Beiträge. 🎉',
  'review.reported': 'Gemeldete Fragen ({n})',
  'review.locked': 'Gesperrt',
  'review.stillInGame': 'Noch im Spiel',
  'review.reports': (p: Params) => `${p.n} ${plural(p.n, 'Meldung', 'Meldungen')}`,
  'review.weight': 'Gewicht {n}',
  'review.lockedHint': 'Ist die Frage in Ordnung, hebst du die Sperre auf (danach 30 Tage Schutz vor erneuter Sperre).',
  'review.openHint': 'Die Frage wird ab Gewicht 4 automatisch gesperrt. Ist sie in Ordnung, verwirfst du die Meldungen.',
  'review.otherwise': 'Sonst reiche über „Fragen beisteuern“ eine Korrektur ein oder bitte einen Admin, sie zu entfernen.',
  'review.unlock': 'Sperre aufheben',
  'review.dismiss': 'Meldungen verwerfen',
  'review.noReported': 'Keine gemeldeten Fragen.',

  // Administration
  'admin.status.unverified': 'Ungeprüft',
  'admin.status.pending': 'In Prüfung',
  'admin.status.approved': 'Im Spiel',
  'admin.status.locked': 'Gesperrt',
  'admin.status.removed': 'Entfernt',
  'admin.confirmRemove': 'Frage aus dem Spiel entfernen? Sie bleibt mit Verlauf gespeichert.',
  'admin.questions': 'Fragen',
  'admin.accounts': 'Konten',
  'admin.status': 'Status',
  'admin.allStatus': 'Alle Status',
  'admin.allCategories': 'Alle Kategorien',
  'admin.searchText': 'Suche im Fragetext',
  'admin.questionCount': (p: Params) => `${p.n} ${plural(p.n, 'Frage', 'Fragen')}`,
  'admin.reports': (p: Params) => `${p.n} ${plural(p.n, 'Meldung', 'Meldungen')}`,
  'admin.edit': 'Bearbeiten',
  'admin.questionStatus': 'Status der Frage',
  'admin.next': 'Weiter',
  'admin.accountSearch': 'Spitzname oder E-Mail',
  'admin.noEmail': 'ohne E-Mail',
  'admin.revokeAdmin': 'Admin entziehen',
  'admin.makeAdmin': 'Zum Admin machen',
  'stats.tab': 'Statistik',
  'stats.noAnswers': 'Noch nicht gespielt',
  'stats.rate': 'Trefferquote {rate}',
  'stats.answers': (p: Params) => `${p.n} ${plural(p.n, 'Antwort', 'Antworten')}`,
  'stats.timeouts': (p: Params) => `${p.n} ${plural(p.n, 'Zeitablauf', 'Zeitabläufe')}`,
  'stats.discrimination': 'Trennschärfe {d}',
  'stats.allVersions': 'alle Fassungen {rate} bei {n}',
  'stats.suspicious': 'Eine falsche Antwort wird öfter gewählt als die richtige. Stimmt die richtige Antwort?',
  'stats.few': 'Noch zu wenige Antworten für eine Bewertung.',
  'stats.language': 'Sprache',
  'stats.allLanguages': 'Alle Sprachen',
  'stats.days': 'Zeitraum',
  'stats.daysN': (p: Params) => `Letzte ${p.n} Tage`,
  'stats.kpi': 'Mittlere Trefferquote der Spieler',
  'stats.kpiEmpty': 'Noch kein Spieler mit mindestens {min} Zufallspartien in diesem Zeitraum.',
  'stats.kpiHint': 'Median über {counted} Spieler mit mindestens {min} Zufallspartien im Zeitraum. Ziel: {low} bis {high}.',
  'stats.quartiles': 'Die mittlere Hälfte der Spieler liegt zwischen {p25} und {p75}.',
  'stats.verdict.above': 'zu leicht',
  'stats.verdict.within': 'im Ziel',
  'stats.verdict.below': 'zu schwer',
  'stats.mode.friend': 'Freundespartien',
  'stats.mode.random': 'Zufallspartien',
  'stats.categories': 'Kategorien',
  'stats.pickHint': 'Gewählt: wie oft die Kategorie genommen wurde, wenn sie zur Wahl stand.',
  'stats.players': 'Aktivste Spieler',
  'stats.noPlayers': 'Keine Antworten in diesem Zeitraum.',
  'stats.col.category': 'Kategorie',
  'stats.col.rate': 'Trefferquote',
  'stats.col.answers': 'Antworten',
  'stats.col.picked': 'Gewählt',
  'stats.col.player': 'Spieler',
  'stats.col.games': 'Partien',
  'stats.questions': 'Fragen nach Trefferquote',
  'stats.sort': 'Sortierung',
  'stats.sort.rate_desc': 'Leichteste zuerst',
  'stats.sort.rate_asc': 'Schwerste zuerst',
  'stats.sort.answers': 'Meiste Antworten',
  'stats.sort.discrimination': 'Geringste Trennschärfe',
  'stats.sort.timeouts': 'Meiste Zeitabläufe',
  'stats.flag': 'Auffälligkeit',
  'stats.flag.all': 'Alle Fragen',
  'stats.flag.suspicious': 'Falsche Antwort beliebter',
  'stats.flag.negative_discrimination': 'Schwächere Spieler treffen öfter',
  'stats.includeFew': 'Auch Fragen mit weniger als {n} Antworten',
  'stats.none': 'Keine Fragen mit genug Antworten für diese Auswahl.',

  // Anmeldung
  'login.title': 'Anmelden',
  'login.intro': 'Wir schicken dir einen Link und einen Code per E-Mail. Ein Passwort brauchst du nicht.',
  'login.email': 'E-Mail-Adresse',
  'login.send': 'Link und Code senden',
  'login.sent': 'Wir haben eine E-Mail an {email} geschickt. Klicke auf den Link darin, oder gib hier den 6-stelligen Code ein.',
  'login.code': 'Code',
  'login.otherAddress': 'Andere Adresse',
  'login.incomplete': 'Der Link ist unvollständig.',
  'login.failed': 'Anmeldung fehlgeschlagen',
  'login.newLink': 'Neuen Link anfordern',
  'login.signingIn': 'Du wirst angemeldet …',

  // Einladung
  'join.loading': 'Lade Einladung …',
  'join.challenge': '{name} fordert dich heraus!',
  'join.rules': '6 Runden, 3 Fragen pro Runde. Du brauchst kein Konto, ein Tipp reicht.',
  'join.wait': 'Einen Moment …',
  'join.accept': 'Herausforderung annehmen',
  'join.expired': 'Einladung abgelaufen',
  'join.askNew': 'Bitte {name} um einen neuen Link.',
  'join.notFound': 'Einladung nicht gefunden',
  'join.notFoundText': 'Der Link wurde schon benutzt oder zurückgezogen.',
  'join.otherLanguage': 'Die Fragen dieser Partie sind auf {language}.',
  'invite.text': 'Das ist dein persönlicher Link. Er läuft nicht ab: Jeder, der ihn öffnet, startet eine neue Partie gegen dich – ganz ohne Konto.',
} satisfies Record<string, Msg>;

export type Key = keyof typeof de;

const en: Record<Key, Msg> = {
  'common.error': 'Error',
  'common.loading': 'Loading …',
  'common.back': 'Back',
  'common.save': 'Save',
  'common.cancel': 'Cancel',
  'common.home': 'Back to home',
  'common.guest': 'Guest',
  'common.search': 'Search',
  'common.you': 'you',
  'common.deletedPlayer': 'Deleted player',
  'common.randomOpponent': 'Random opponent',
  'common.games': (p) => `${p.n} ${plural(p.n, 'game', 'games')}`,
  'api.network': 'No connection to the server',
  'api.unknown': 'Something went wrong',
  'lang.switch': 'Choose language',
  'lang.de': 'German',
  'lang.en': 'English',

  'menu.nickname': 'Nickname',
  'menu.saveFailed': 'Saving failed',
  'menu.changeNickname': 'Change nickname',
  'menu.changeAvatar': 'Change avatar',

  // Avatar
  'avatar.title': 'Your avatar',
  'avatar.animal': 'Animal',
  'avatar.color': 'Colour',
  'avatar.colorN': 'Colour {n}',
  'avatar.extra': 'Accessory',
  'avatar.random': 'Random',
  'avatar.reset': 'Default',
  'avatar.resetHint': 'Default is the avatar your account had from the start.',
  'menu.admin': 'Administration',
  'menu.login': 'Sign in',
  'menu.logout': 'Sign out',

  'home.noConnection': 'No connection',
  'home.serverAddress': 'Server address',
  'home.playFriend': 'Play a friend',
  'home.cancelSearch': 'Cancel search …',
  'home.searching': "We're looking for an opponent who plays in {language}. You can keep this page open or come back later.",
  'home.secureTitle': 'Secure your account',
  'home.secureText': "You're playing as a guest. Secure your account by email so you don't lose your progress.",
  'home.secureButton': 'Secure by email',
  'home.yourTurn': 'Your turn',
  'home.waitingForOpponent': 'Waiting for opponent',
  'home.openInvites': 'Open invitations',
  'home.finished': 'Finished',
  'home.noGames': 'No games yet. Start one against a friend or a random opponent.',
  'home.profile': 'Profile',
  'home.level': 'Level {n}',
  'home.levelProgress': 'Progress to the next level',
  'home.streak': (p) => `🔥 ${p.n}-day streak`,
  'home.streakKeep': ' – play today to keep it',
  'home.change': 'Change',
  'home.contribute': 'Contribute questions',
  'home.draw': 'Draw',
  'home.won': 'Won',
  'home.lost': 'Lost',
  'home.waitingForPlayer': 'Waiting for player',
  'home.inviteOpen': 'Invitation open',
  'home.friend': 'Friend',
  'home.turnBadge': 'Your turn',

  'role.player': 'Player',
  'role.author': 'Author',
  'role.reviewer': 'Reviewer',
  'role.admin': 'Admin',

  'rank.weekly': 'Weekly rank',
  'rank.elo': 'Overall rank',
  'rank.yourRank': 'Your ranking',
  'rank.openAll': 'Open all leaderboards',
  'rank.gamesLeft': (p) => `${p.n} more ${plural(p.n, 'game', 'games')} and you'll appear on the leaderboard.`,
  'rank.noXpThisWeek': 'No XP this week yet – play a game to get in.',
  'rank.soon': "You'll appear on the leaderboard soon.",
  'rank.empty': 'Nobody on this list yet.',
  'rank.all': 'All leaderboards ›',

  'notify.denied': 'Notifications were not allowed.',
  'notify.enableFailed': 'Enabling failed',
  'notify.disableFailed': 'Disabling failed',
  'notify.disable': 'Turn off notifications',
  'notify.enable': 'Turn on notifications',
  'notify.tabOnly': 'Notifications arrive while OpenQuiz is open in a tab.',
  'notify.askTitle': "Let you know when it's your turn?",
  'notify.askText': 'OpenQuiz sends you a notification as soon as you can play again.',
  'notify.askYes': 'Yes, notify me',
  'notify.askNo': 'Not now',
  'notify.turnTitle': 'Your turn',
  'notify.turnBody': '{name} has played.',

  'qf.category': 'Category',
  'qf.question': 'Question',
  'qf.questionPlaceholder': 'What is the capital of France?',
  'qf.answers': 'Answers (mark the correct one)',
  'qf.answerCorrect': 'Answer {n} is correct',
  'qf.answer': 'Answer {n}',
  'qf.source': 'Source (optional)',
  'qf.sourcePlaceholder': 'e.g. link or book',

  'report.wrong_answer': 'Answer is wrong',
  'report.outdated': 'Outdated',
  'report.unclear': 'Unclear wording',
  'report.offensive': 'Offensive',

  'game.confirmForfeit': 'Really forfeit the game? It counts as a loss.',
  'game.shareText': 'I challenge you on OpenQuiz!',
  'game.yourTurnTitle': '● Your turn – OpenQuiz',
  'game.draw': 'Draw',
  'game.won': 'You won! 🎉',
  'game.lost': 'You lost',
  'game.yourAnswers': 'Your answers',
  'game.opponentAnswers': "Opponent's answers",
  'game.shareInvite': 'Share invitation',
  'game.shareInviteText': 'Send this link to your friend. As soon as they open it, the game starts – no account needed.',
  'game.inviteLink': 'Invitation link',
  'game.linkCopied': 'Link copied ✓',
  'game.copyLink': 'Copy link',
  'game.share': 'Share',
  'game.withdrawInvite': 'Withdraw invitation',
  'game.you': 'You',
  'game.friendGame': 'Friend game',
  'game.forfeited': 'The game was forfeited or expired.',
  'game.rematch': 'Rematch',
  'game.chooseCategory': 'Round {n}: Choose a category',
  'game.questionOf': 'Question {n}/{total}',
  'game.correct': 'Correct!',
  'game.timeUp': "Time's up",
  'game.opponentChose': '{name} picked this',
  'game.opponentTimedOut': '{name} ran out of time',
  'game.duel': '{me} vs {opponent}',
  'game.wrong': 'Wrong',
  'game.round': 'Round {n}',
  'game.yourTurnAgain': "It's your turn again!",
  'game.continueRound': "You've already started this round. Continue with question {n} of 3.",
  'game.opponentPlayed': '{name} has played. Round {n}: {category}.',
  'game.timeInfo': 'You have 20 seconds per question; the clock only starts when you begin.',
  'game.startTurn': 'Start turn',
  'game.loadingQuestion': 'Loading question …',
  'game.opponentsTurn': "It's {name}'s turn",
  'game.notifyLater': "We'll let you know as soon as you can play again. You can close the app.",
  'game.rounds': 'Rounds',
  'game.roundReview': 'Round {n}, {category}: view, report or correct questions',
  'game.yourChoice': '· you',
  'game.thanksReport': 'Thanks for the report!',
  'game.underReview': ' The question will be reviewed.',
  'game.reportReason': 'Reason for the report',
  'game.report': 'Report',
  'game.correct.suggest': 'Correct',
  'game.forfeit': 'Forfeit',

  'contrib.status.pending': 'In review',
  'contrib.status.accepted': 'Accepted',
  'contrib.status.rejected': 'Rejected',
  'contrib.status.withdrawn': 'Withdrawn',
  'contrib.thanksCorrection': 'Thanks! Your correction will be reviewed.',
  'contrib.thanksQuestion': 'Thanks! Your question will be reviewed.',
  'contrib.title': 'Contribute questions',
  'contrib.requirements': 'Players with some experience can submit and correct questions. This is how we ensure quality.',
  'contrib.reqGames': 'Played at least 15 games ({n}/15)',
  'contrib.reqAge': 'Account at least 7 days old ({n}/7)',
  'contrib.reqSecured': 'Account secured by email',
  'contrib.secure': 'Secure account',
  'contrib.meanwhile': 'Until then, you can report wrong questions in the game.',
  'contrib.suggestCorrection': 'Suggest a correction',
  'contrib.correctionHint': 'Change whatever is wrong or misleading. A reviewer will check your suggestion.',
  'contrib.newInstead': 'Submit a new question instead',
  'contrib.submitNew': 'Submit a new question',
  'contrib.submitCorrection': 'Submit correction',
  'contrib.submitQuestion': 'Submit question',
  'contrib.mine': 'My contributions',
  'contrib.language': 'Your question will be asked in {language} games. Change the language with the flag at the top.',
  'contrib.kind.correction': 'Correction',
  'contrib.kind.new': 'New question',

  'lb.title': 'Leaderboards',
  'lb.weekly': 'This week',
  'lb.elo': 'Overall (Elo)',
  'lb.authors': 'Authors',
  'lb.contributions': 'contributions',
  'lb.securedOnly': 'Secured accounts only',
  'lb.resetWeekly': 'Resets every Monday at midnight.',
  'lb.resetElo': 'Only games against random opponents change the rating.',
  'lb.resetAuthors': 'Counts accepted questions and corrections.',
  'lb.minGames': "You'll appear after {n} games played.",
  'lb.empty': 'Nobody on this list yet. Play a few games!',

  'review.source': 'Source: {source}',
  'review.contributions': 'Contributions ({n})',
  'review.by': '{kind} by {name}',
  'review.before': 'Current',
  'review.proposal': 'Proposal',
  'review.notePlaceholder': 'Note for the author (optional)',
  'review.accept': 'Approve',
  'review.reject': 'Reject',
  'review.noContributions': 'No open contributions. 🎉',
  'review.reported': 'Reported questions ({n})',
  'review.locked': 'Locked',
  'review.stillInGame': 'Still in play',
  'review.reports': (p) => `${p.n} ${plural(p.n, 'report', 'reports')}`,
  'review.weight': 'weight {n}',
  'review.lockedHint': 'If the question is fine, lift the lock (it is then protected from being locked again for 30 days).',
  'review.openHint': 'The question is locked automatically from weight 4. If it is fine, dismiss the reports.',
  'review.otherwise': 'Otherwise, submit a correction via “Contribute questions” or ask an admin to remove it.',
  'review.unlock': 'Lift lock',
  'review.dismiss': 'Dismiss reports',
  'review.noReported': 'No reported questions.',

  'admin.status.unverified': 'Unverified',
  'admin.status.pending': 'In review',
  'admin.status.approved': 'In play',
  'admin.status.locked': 'Locked',
  'admin.status.removed': 'Removed',
  'admin.confirmRemove': 'Remove the question from the game? It stays stored with its history.',
  'admin.questions': 'Questions',
  'admin.accounts': 'Accounts',
  'admin.status': 'Status',
  'admin.allStatus': 'All statuses',
  'admin.allCategories': 'All categories',
  'admin.searchText': 'Search question text',
  'admin.questionCount': (p) => `${p.n} ${plural(p.n, 'question', 'questions')}`,
  'admin.reports': (p) => `${p.n} ${plural(p.n, 'report', 'reports')}`,
  'admin.edit': 'Edit',
  'admin.questionStatus': 'Question status',
  'admin.next': 'Next',
  'admin.accountSearch': 'Nickname or email',
  'admin.noEmail': 'no email',
  'admin.revokeAdmin': 'Revoke admin',
  'admin.makeAdmin': 'Make admin',
  'stats.tab': 'Statistics',
  'stats.noAnswers': 'Not played yet',
  'stats.rate': 'Hit rate {rate}',
  'stats.answers': (p) => `${p.n} ${plural(p.n, 'answer', 'answers')}`,
  'stats.timeouts': (p) => `${p.n} ${plural(p.n, 'timeout', 'timeouts')}`,
  'stats.discrimination': 'Discrimination {d}',
  'stats.allVersions': 'all versions {rate} over {n}',
  'stats.suspicious': 'A wrong answer is chosen more often than the correct one. Is the correct answer right?',
  'stats.few': 'Too few answers to judge yet.',
  'stats.language': 'Language',
  'stats.allLanguages': 'All languages',
  'stats.days': 'Period',
  'stats.daysN': (p) => `Last ${p.n} days`,
  'stats.kpi': 'Median player hit rate',
  'stats.kpiEmpty': 'No player with at least {min} random games in this period yet.',
  'stats.kpiHint': 'Median over {counted} players with at least {min} random games in the period. Target: {low} to {high}.',
  'stats.quartiles': 'The middle half of players lies between {p25} and {p75}.',
  'stats.verdict.above': 'too easy',
  'stats.verdict.within': 'on target',
  'stats.verdict.below': 'too hard',
  'stats.mode.friend': 'Friend games',
  'stats.mode.random': 'Random games',
  'stats.categories': 'Categories',
  'stats.pickHint': 'Picked: how often the category was taken when it was offered.',
  'stats.players': 'Most active players',
  'stats.noPlayers': 'No answers in this period.',
  'stats.col.category': 'Category',
  'stats.col.rate': 'Hit rate',
  'stats.col.answers': 'Answers',
  'stats.col.picked': 'Picked',
  'stats.col.player': 'Player',
  'stats.col.games': 'Games',
  'stats.questions': 'Questions by hit rate',
  'stats.sort': 'Sort',
  'stats.sort.rate_desc': 'Easiest first',
  'stats.sort.rate_asc': 'Hardest first',
  'stats.sort.answers': 'Most answers',
  'stats.sort.discrimination': 'Lowest discrimination',
  'stats.sort.timeouts': 'Most timeouts',
  'stats.flag': 'Flag',
  'stats.flag.all': 'All questions',
  'stats.flag.suspicious': 'Wrong answer more popular',
  'stats.flag.negative_discrimination': 'Weaker players score more often',
  'stats.includeFew': 'Include questions with fewer than {n} answers',
  'stats.none': 'No questions with enough answers for this selection.',

  'login.title': 'Sign in',
  'login.intro': "We'll email you a link and a code. You don't need a password.",
  'login.email': 'Email address',
  'login.send': 'Send link and code',
  'login.sent': 'We sent an email to {email}. Click the link in it, or enter the 6-digit code here.',
  'login.code': 'Code',
  'login.otherAddress': 'Different address',
  'login.incomplete': 'The link is incomplete.',
  'login.failed': 'Sign-in failed',
  'login.newLink': 'Request a new link',
  'login.signingIn': 'Signing you in …',

  'join.loading': 'Loading invitation …',
  'join.challenge': '{name} challenges you!',
  'join.rules': "6 rounds, 3 questions per round. You don't need an account – one tap is enough.",
  'join.wait': 'One moment …',
  'join.accept': 'Accept challenge',
  'join.expired': 'Invitation expired',
  'join.askNew': 'Ask {name} for a new link.',
  'join.notFound': 'Invitation not found',
  'join.notFoundText': 'The link has already been used or was withdrawn.',
  'join.otherLanguage': 'The questions in this game are in {language}.',
  'invite.text': 'This is your personal link. It never expires: anyone who opens it starts a new game against you – no account needed.',
};

/** Englische Namen der fest eingebauten Kategorien (siehe Migration 0004). */
const CATEGORIES_EN: Record<string, string> = {
  geografie: 'Geography',
  geschichte: 'History',
  wissenschaft: 'Science',
  natur: 'Nature & Animals',
  sport: 'Sports',
  kunst: 'Art & Culture',
  musik: 'Music',
  film: 'Film & TV',
  literatur: 'Literature',
  essen: 'Food & Drink',
  technik: 'Technology & Computers',
  politik: 'Politics & Society',
};

const DICTS: Record<Lang, Record<Key, Msg>> = { de, en };

function storedLang(): Lang | null {
  try {
    const v = localStorage.getItem(LANG_KEY);
    return v === 'de' || v === 'en' ? v : null;
  } catch {
    return null;
  }
}

/** Erste unterstützte Sprache aus den Browser-/Systemeinstellungen; sonst Englisch. */
export function detectLang(): Lang {
  if (typeof navigator === 'undefined') return 'de';
  const prefs = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of prefs) {
    const base = tag?.toLowerCase().split('-')[0];
    if (base === 'de' || base === 'en') return base;
  }
  return 'en';
}

class I18n {
  lang = $state<Lang>(storedLang() ?? detectLang());

  constructor() {
    this.apply();
  }

  set(lang: Lang) {
    this.lang = lang;
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      /* Speicher nicht verfügbar: Wahl gilt nur für diese Sitzung */
    }
    this.apply();
  }

  private apply() {
    if (typeof document !== 'undefined') document.documentElement.lang = this.lang;
  }
}

export const i18n = new I18n();

/** Übersetzt einen Schlüssel; `{name}`-Platzhalter werden aus `params` gefüllt. */
export function t(key: Key, params: Params = {}): string {
  const msg = DICTS[i18n.lang][key] ?? de[key];
  if (typeof msg === 'function') return msg(params);
  return msg.replace(/\{(\w+)\}/g, (_, k) => (k in params ? String(params[k]) : `{${k}}`));
}

/** Name einer Sprache in der aktuellen Oberflächensprache (z. B. „Englisch“). */
export function languageName(code: string): string {
  return code === 'de' || code === 'en' ? t(`lang.${code}`) : code.toUpperCase();
}

/** Anzeigename einer Kategorie in der aktuellen Sprache; unbekannte Kategorien behalten den Servernamen. */
export function categoryName(id: string | null | undefined, fallback = ''): string {
  if (!id) return fallback;
  if (i18n.lang === 'en' && CATEGORIES_EN[id]) return CATEGORIES_EN[id];
  return fallback || id;
}

export const REPORT_REASON_KEYS = ['wrong_answer', 'outdated', 'unclear', 'offensive'] as const;

/** Lesbarer Meldegrund in der aktuellen Sprache. */
export function reportReason(reason: string): string {
  return (REPORT_REASON_KEYS as readonly string[]).includes(reason) ? t(`report.${reason}` as Key) : reason;
}
