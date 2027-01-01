// „cubot“ ist ein Handyhersteller, kein Bot.
const BOT_RE = /(?<!cu)bot\b|crawler|spider|slurp|google-inspectiontool|chrome-lighthouse/i;

/**
 * Ruft eine Suchmaschine oder ein Prüfwerkzeug die Seite auf? Sie führen JavaScript aus und können sich dabei als
 * Android-Gerät ausgeben; was sich an Menschen richtet (etwa der Hinweis auf die App), bekommen sie nicht.
 */
export const isBot = (userAgent: string): boolean => BOT_RE.test(userAgent);
