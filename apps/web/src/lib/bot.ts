// „cubot“ ist ein Handyhersteller, kein Bot.
const BOT_RE = /(?<!cu)bot\b|crawler|spider|slurp|google-inspectiontool|chrome-lighthouse/i;

/**
 * Ruft eine Suchmaschine oder ein Prüfwerkzeug die Seite auf? Sie führen JavaScript aus; was echte Spieler
 * betrifft (etwa die Gegnersuche), darf bei ihnen nicht von selbst starten.
 */
export const isBot = (userAgent: string): boolean => BOT_RE.test(userAgent);
