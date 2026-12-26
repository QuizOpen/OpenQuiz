<script lang="ts">
  import { onMount } from 'svelte';
  import { i18n, t } from '#lib/i18n.svelte.ts';
  import { operator } from '#lib/operator.svelte.ts';
  import { PRIVACY_UPDATED, SUPERVISORY_AUTHORITY } from '#lib/legal.ts';

  onMount(() => operator.load());
</script>

{#if operator.data}
{@const op = operator.data}
<div class="card legal">
  {#if i18n.lang === 'de'}
    <h1>Datenschutzerklärung</h1>
    <p class="muted">Stand: {PRIVACY_UPDATED.de}. Diese Erklärung gilt für www.openquiz.de und die zugehörige Android-App.</p>

    <h2>1. Verantwortlicher</h2>
    <p>
      {op.name}, {op.street}, {op.city}{#if op.country}, {op.country}{/if}<br />
      E-Mail: <a href="mailto:{op.email}">{op.email}</a>
    </p>
    <p>
      Betreibt jemand anderes einen eigenen OpenQuiz-Server (die Android-App lässt die Wahl der Instanz zu), ist diese Person
      verantwortlich, und es gilt ihre Datenschutzerklärung.
    </p>

    <h2>2. Das Wichtigste in Kürze</h2>
    <ul>
      <li>Du kannst ohne Konto und ohne Angabe persönlicher Daten spielen.</li>
      <li>Deine E-Mail-Adresse brauchen wir nur, wenn du dein Konto sichern oder auf einem zweiten Gerät weiterspielen willst.</li>
      <li>Es gibt kein Tracking, keine Nutzungsanalyse, keine Werbung und keine Profilbildung.</li>
      <li>
        Beim Aufruf werden keine Inhalte von Dritten nachgeladen: keine Schriftarten, Skripte, Bilder oder Videos von fremden Servern,
        keine Social-Media-Plugins, keine Karten. Alles, was die Seite anzeigt, liefert unser eigener Server aus.
      </li>
      <li>Nur wenn du Benachrichtigungen einschaltest, kommt ein Dienst des Browser- bzw. Handy-Herstellers ins Spiel (siehe Abschnitt 6).</li>
    </ul>

    <h2>3. Aufruf der Seite und Server</h2>
    <p>
      Wenn du OpenQuiz aufrufst, überträgt dein Gerät technisch notwendige Verbindungsdaten an unseren Server: IP-Adresse, Zeitpunkt,
      aufgerufene Adresse und Browser-Kennung (User-Agent). Die Anwendung selbst führt kein Zugriffsprotokoll und wertet diese
      Daten nicht aus. Der vorgeschaltete Webserver kann sie technisch bedingt kurzzeitig in Protokolldateien erfassen; sie dienen allein
      dem sicheren und stabilen Betrieb und der Abwehr von Angriffen. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (berechtigtes
      Interesse am sicheren Betrieb).
    </p>
    <p>
      Der Server wird bei einem Hosting-Anbieter betrieben, der die Daten nur in unserem Auftrag und nach unseren Weisungen verarbeitet
      (Auftragsverarbeitung nach Art. 28 DSGVO).
    </p>

    <h2>4. Spielen als Gast und mit Konto</h2>
    <p>
      Sobald du spielst, legt der Server ein Konto für dich an. Als Gast brauchst du dafür keine persönlichen Angaben. Gespeichert werden:
    </p>
    <ul>
      <li>ein zufällig vergebener Spitzname (du kannst ihn ändern) und dein Avatar,</li>
      <li>
        dein Spielstand: Partien, deine Antworten samt Antwortzeit, Elo-Zahl, Erfahrungspunkte (XP), Level, Tagesserie (mit längster Serie und
        Schutztagen), Freunde und blockierte Spieler, Einladungslinks, Clubmitgliedschaften mit Beitrittszeit und die Ligapunkte, die deine
        Partien dort gebracht haben, Clubeinladungen (wer dich wann in welchen Club eingeladen hat, wen du eingeladen hast und ob eine
        Einladung abgelehnt wurde), gemeldete und gesehene Fragen,
      </li>
      <li>der Zeitpunkt deiner letzten Aktivität und die Tage, an denen du zuletzt erinnert wurdest,</li>
      <li>
        eine Sitzungskennung (als Hash) mit der Browser-Kennung (User-Agent) des Geräts, damit dich der Server bei den nächsten Aufrufen
        wiedererkennt,
      </li>
      <li>welche Arten von Fragen die zuletzt benutzte App oder Seite darstellen kann, damit du nur solche bekommst.</li>
    </ul>
    <p>
      <strong>Sichtbarkeit:</strong> Spitzname, Avatar und Spielstatistik (zum Beispiel Level, Elo, Siege) sind für Mitspieler und in den
      Ranglisten sichtbar. Ab sieben Tagen in Folge zeigt eine Flamme an deinem Avatar ihnen auch die Länge deiner Serie. Wähle deshalb keinen Spitznamen, der dich erkennbar macht, wenn du das nicht willst. Deine E-Mail-Adresse
      sehen andere Spieler nie. In einem Club sehen die Mitglieder außerdem, dass du dazugehörst, und deine Ligapunkte dort. Wer den
      Clublink hat oder in den Club eingeladen ist, sieht vor dem Beitritt nur Clubname, Fragensprache und Zahl der Mitglieder, bei einer
      Einladung auch, wer sie geschickt hat.
    </p>
    <p>
      <strong>Cookie und lokaler Speicher:</strong> Im Browser setzt OpenQuiz ein einziges Cookie, <code>oq_session</code> (Sitzung,
      „HttpOnly“, nur für unsere Seite). Es hält dich angemeldet und ist technisch erforderlich. Im lokalen Speicher deines Browsers
      (bzw. der App) liegen außerdem deine Spracheinstellung, die gewählte Server-Adresse (nur App), die Einstellung zu Benachrichtigungen
      und kleine Merker zur Bedienung. Diese Daten dienen nur der Funktion der Seite und verlassen dein Gerät nicht, abgesehen vom
      Sitzungscookie bzw. -token, das bei jeder Anfrage an unseren Server mitgeschickt wird. Dafür ist nach § 25 Abs. 2 Nr. 2 TDDDG keine
      Einwilligung nötig, deshalb gibt es kein Cookie-Banner.
    </p>
    <p>
      <strong>Rechtsgrundlage:</strong> Art. 6 Abs. 1 lit. b DSGVO (Durchführung des Nutzungsverhältnisses: das Spiel mit Konto, Partien,
      Ranglisten und Sitzung).
    </p>

    <h2>5. Anmeldung per E-Mail</h2>
    <p>
      Wenn du dein Konto sicherst oder dich anmeldest, gibst du deine E-Mail-Adresse ein. Wir verwenden sie, um dir einen Anmeldelink und einen
      Code zu schicken, und um dich bei der nächsten Anmeldung wiederzuerkennen. Es gibt kein Passwort. Dein bisheriges Gastkonto wird dabei
      mit der Adresse verbunden. Zusätzlich speichern wir kurzzeitig:
    </p>
    <ul>
      <li>Hashwerte von Link und Code (nicht im Klartext); sie gelten 15 Minuten und nur einmal. Abgelaufene Einträge löschen wir spätestens nach einem Tag.</li>
    </ul>
    <p>
      Die E-Mail geht über einen E-Mail-Dienstleister, der sie in unserem Auftrag versendet (Auftragsverarbeitung nach Art. 28 DSGVO). Wir
      schicken dir ausschließlich Anmelde-E-Mails, keinen Newsletter und keine Werbung. Die Betreiber des Spiels sehen die
      E-Mail-Adresse in der Administration; andere Spieler sehen sie nie.
    </p>
    <p><strong>Rechtsgrundlage:</strong> Art. 6 Abs. 1 lit. b DSGVO.</p>

    <h2>6. Benachrichtigungen (freiwillig)</h2>
    <p>
      Benachrichtigungen, etwa „Du bist dran“, bekommst du nur, wenn du sie im Benutzermenü einschaltest. Das ist deine Einwilligung
      (Art. 6 Abs. 1 lit. a DSGVO); du kannst sie jederzeit im selben Menü zurücknehmen.
    </p>
    <ul>
      <li>
        <strong>Web-Push (Browser):</strong> Wir speichern die Adresse, die dein Browser für dich bereitstellt, und die zugehörigen
        Schlüssel. Zugestellt wird über den Push-Dienst deines Browser-Herstellers (zum Beispiel Google, Mozilla oder Apple). Dieser erfährt
        technisch, dass dein Gerät eine Nachricht bekommt; der Inhalt ist verschlüsselt.
      </li>
      <li>
        <strong>Android-App, Variante „play“:</strong> Wir speichern ein Gerätetoken von Firebase Cloud Messaging, einem Dienst der Google
        Ireland Limited bzw. Google LLC (USA). Gesendet werden nur die Art der Nachricht, die Partie und der Spitzname deines
        Gegners, damit er in der Benachrichtigung stehen kann; Google kann ihn lesen. Benutzt dein Gegner diese Variante, geht
        ebenso dein Spitzname an Firebase. Die Daten können
        in die USA übermittelt werden; Google ist nach dem EU-US Data Privacy Framework zertifiziert (Angemessenheitsbeschluss, Art. 45 DSGVO).
      </li>
      <li>
        <strong>Android-App, Variante „fdroid“:</strong> Sie benutzt keine Google-Dienste und fragt in regelmäßigen Abständen (etwa alle 15
        Minuten) bei unserem Server nach. Dritte sind nicht beteiligt.
      </li>
    </ul>
    <p>
      Lädt dich ein Freund in einen Club ein, bekommst du ebenfalls eine Benachrichtigung, von derselben Person höchstens eine am Tag. Beim
      Web-Push stehen darin der Spitzname des Freundes und der Clubname (verschlüsselt); an Firebase gehen nur die Art der Nachricht und der Spitzname.
    </p>
    <p>
      Droht deine Serie zu reißen und bist du in einer Partie am Zug, erinnern wir dich am Abend höchstens einmal am Tag. Diese
      Serien-Warnung kannst du im Benutzermenü abschalten.
    </p>
    <p>
      Anstehende Benachrichtigungen liegen höchstens 14 Tage in einem Postfach auf unserem Server. Wenn du Benachrichtigungen ausschaltest,
      löschen wir die gespeicherte Adresse bzw. das Token.
    </p>

    <h2>7. Fragen melden und einreichen</h2>
    <p>
      Wenn du Fragen meldest, einreichst oder korrigierst, speichern wir den Inhalt und die Verbindung zu deinem Konto. Wer eine Frage
      gemeldet hat (Spitzname, Grund, Zeitpunkt), sehen nur die Betreiber des Spiels in der Prüfansicht. Einen freiwilligen Kommentar zur Meldung lesen
      alle, die die Frage prüfen, ohne deinen Namen; schreibe deshalb nichts Persönliches hinein. Autoren erscheinen
      mit ihrem Spitznamen in der Autoren-Rangliste. Eingereichte Fragen werden Teil des gemeinsamen Fragenkatalogs, der unter CC BY-SA 4.0
      steht; sie bleiben deshalb bestehen, wenn dein Konto gelöscht wird, aber ohne Bezug zu dir. Rechtsgrundlage ist Art. 6 Abs. 1 lit. b
      DSGVO.
    </p>

    <h2>8. Schutz vor Missbrauch</h2>
    <p>
      Damit niemand massenhaft Konten anlegt oder E-Mails auslöst, zählen wir Anmeldeversuche und neue Gastkonten pro IP-Adresse und pro
      E-Mail-Adresse; die Adresse steht dafür im Zähler. Diese Zähler speichern wir höchstens zwei Tage. Rechtsgrundlage ist Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse
      an einem missbrauchsfreien Betrieb).
    </p>

    <h2>9. Speicherdauer</h2>
    <ul>
      <li><strong>Gastkonten</strong> löschen wir automatisch nach 30 Tagen ohne Aktivität.</li>
      <li><strong>Konten mit E-Mail-Adresse</strong> bleiben bestehen, bis du sie löschst (siehe Abschnitt 11).</li>
      <li>
        <strong>Partien</strong> bleiben für deinen Gegner sichtbar, wenn dein Konto gelöscht wird; dein Name erscheint dann als „Gelöschter
        Spieler“.
      </li>
      <li><strong>Sitzungen</strong> laufen nach 90 Tagen (Gäste: 365 Tage) ab und werden dann gelöscht; beim Abmelden löschen wir sie sofort.</li>
      <li><strong>Missbrauchszähler</strong> (IP- und E-Mail-Adresse): höchstens zwei Tage. <strong>Postfach für Benachrichtigungen</strong>: 14 Tage.</li>
    </ul>

    <h2>10. Empfänger und Drittländer</h2>
    <p>
      Deine Daten erhalten nur der Hosting-Anbieter und der E-Mail-Dienstleister als Auftragsverarbeiter sowie, wenn du Benachrichtigungen
      einschaltest, der jeweilige Push-Dienst (Abschnitt 6). Wir verkaufen keine Daten und geben sie nicht zu Werbezwecken weiter. Eine
      automatisierte Entscheidungsfindung einschließlich Profiling im Sinne des Art. 22 DSGVO findet nicht statt; die Zuordnung von
      Gegnern nach Spielstärke hat keine rechtliche oder ähnlich erhebliche Wirkung für dich.
    </p>

    <h2>11. Deine Rechte</h2>
    <p>Du hast gegenüber uns das Recht auf:</p>
    <ul>
      <li>Auskunft über deine gespeicherten Daten (Art. 15 DSGVO),</li>
      <li>Berichtigung unrichtiger Daten (Art. 16 DSGVO),</li>
      <li>Löschung (Art. 17 DSGVO),</li>
      <li>Einschränkung der Verarbeitung (Art. 18 DSGVO),</li>
      <li>Datenübertragbarkeit (Art. 20 DSGVO),</li>
      <li>
        Widerspruch gegen Verarbeitungen, die auf berechtigten Interessen beruhen (Art. 21 DSGVO), und Widerruf einer erteilten
        Einwilligung mit Wirkung für die Zukunft (Art. 7 Abs. 3 DSGVO).
      </li>
    </ul>
    <p>
      <strong>Dein Konto löschst du selbst in der App:</strong> Benutzermenü → „Konto löschen“. Dabei werden dein Konto mit Spitzname,
      Avatar, Fortschritt, E-Mail-Adresse, Sitzungen und Benachrichtigungs-Geräten, deine Freunde und Blockierungen, deine Clubmitgliedschaften und Ligapunkte sowie offene
      Login-Links sofort gelöscht. Laufende Partien gibst du damit auf. Beendete Partien bleiben für deine Gegner sichtbar („Gelöschter
      Spieler“), angenommene Fragen bleiben ohne Bezug zu dir im Katalog, noch offene Beiträge werden zurückgezogen. Für alle anderen Rechte
      schreibe einfach an <a href="mailto:{op.email}">{op.email}</a>, am besten von der Adresse, mit der du dich anmeldest; so können wir
      sicher sein, dass das Konto dir gehört.
    </p>
    <p>
      Du hast außerdem das Recht, dich bei einer Datenschutz-Aufsichtsbehörde zu beschweren (Art. 77 DSGVO). Für uns zuständig ist die
      {SUPERVISORY_AUTHORITY.name}, {SUPERVISORY_AUTHORITY.street}, {SUPERVISORY_AUTHORITY.city},
      <a href={SUPERVISORY_AUTHORITY.web} rel="noopener">{SUPERVISORY_AUTHORITY.web.replace('https://', '')}</a>. Du kannst dich auch an
      die Behörde an deinem Wohnort wenden.
    </p>

    <h2>12. Sicherheit</h2>
    <p>
      Die Verbindung zu OpenQuiz ist per TLS verschlüsselt. Anmeldelinks und Codes speichern wir nur als Hashwerte, Sitzungen ebenfalls.
      Es gibt kein Passwort, das gestohlen werden könnte.
    </p>

    <h2>13. Änderungen</h2>
    <p>
      Wir passen diese Erklärung an, wenn sich OpenQuiz oder die Rechtslage ändert. Es gilt die jeweils hier veröffentlichte Fassung.
    </p>

    <p><a href="/impressum">Impressum</a></p>
  {:else}
    <h1>Privacy policy</h1>
    <p class="muted">
      Last updated: {PRIVACY_UPDATED.en}. This policy covers www.openquiz.de and the matching Android app. The German version is the
      legally binding one.
    </p>

    <h2>1. Controller</h2>
    <p>
      {op.name}, {op.street}, {op.city}{#if op.country}, {op.country}{/if}<br />
      Email: <a href="mailto:{op.email}">{op.email}</a>
    </p>
    <p>
      If someone else runs their own OpenQuiz server (the Android app lets you choose the instance), that person is the controller and their
      privacy policy applies.
    </p>

    <h2>2. In short</h2>
    <ul>
      <li>You can play without an account and without giving any personal data.</li>
      <li>We only need your email address if you want to secure your account or keep playing on a second device.</li>
      <li>There is no tracking, no usage analytics, no advertising and no profiling.</li>
      <li>
        Nothing is loaded from third parties when you open the site: no fonts, scripts, images or videos from foreign servers, no social
        media plugins, no maps. Everything the site shows is delivered by our own server.
      </li>
      <li>A service of your browser or phone vendor only gets involved if you turn on notifications (see section 6).</li>
    </ul>

    <h2>3. Visiting the site and server</h2>
    <p>
      When you open OpenQuiz, your device sends technically necessary connection data to our server: IP address, time, requested address and
      browser identifier (user agent). The application itself keeps no access log and does not analyse this data. The web server in front of it
      may briefly record it in log files for technical reasons; it serves only secure and stable operation and defence against attacks. Legal
      basis: Art. 6(1)(f) GDPR (legitimate interest in secure operation).
    </p>
    <p>
      The server is run by a hosting provider that processes data only on our behalf and on our instructions (processing under Art. 28 GDPR).
    </p>

    <h2>4. Playing as a guest and with an account</h2>
    <p>As soon as you play, the server creates an account for you. As a guest you do not need to give personal details. We store:</p>
    <ul>
      <li>a randomly assigned nickname (you can change it) and your avatar,</li>
      <li>
        your progress: games, your answers with response times, Elo rating, experience points (XP), level, daily streak (with longest streak and protection days),
        friends and blocked players, invite links, club memberships with the time you joined and the league points your games earned there, club invitations (who invited you to which club and when, whom you invited, and whether an invitation was declined),
        reported and seen questions,
      </li>
      <li>the time of your last activity and the days you were last reminded,</li>
      <li>a session identifier (as a hash) with the browser identifier (user agent) of the device, so the server recognises you on your next visit,</li>
      <li>which kinds of questions the app or page you used last can display, so you only get those.</li>
    </ul>
    <p>
      <strong>Visibility:</strong> Nickname, avatar and game statistics (such as level, Elo, wins) are visible to other players and in the
      leaderboards. From seven days in a row, a flame on your avatar also shows them how long your streak is. Do not pick a nickname that identifies you if you do not want that. Other players never see your email address. In a club, the members also see that you belong to it and your league points there. Whoever
      has the club link or is invited to the club sees only the club name, question language and number of members before joining, and with an invitation also who sent it.
    </p>
    <p>
      <strong>Cookie and local storage:</strong> In the browser OpenQuiz sets a single cookie, <code>oq_session</code> (session, HttpOnly,
      for our site only). It keeps you signed in and is technically necessary. Your browser's (or the app's) local storage also holds your
      language setting, the chosen server address (app only), your notification setting and small interface markers. This data only serves
      the functioning of the site and does not leave your device, except for the session cookie or token, which is sent to our server with
      each request. Under § 25(2) no. 2 TDDDG this needs no consent, so there is no cookie banner.
    </p>
    <p>
      <strong>Legal basis:</strong> Art. 6(1)(b) GDPR (performance of the user relationship: the game with account, matches, leaderboards and session).
    </p>

    <h2>5. Signing in by email</h2>
    <p>
      When you secure your account or sign in, you enter your email address. We use it to send you a sign-in link and a code and to recognise
      you the next time you sign in. There is no password. Your existing guest account is linked to the address. We also store briefly:
    </p>
    <ul>
      <li>hashes of the link and the code (not in plain text); they are valid for 15 minutes and only once. Expired entries are deleted after one day at the latest.</li>
    </ul>
    <p>
      The email is sent by an email service provider on our behalf (processing under Art. 28 GDPR). We send you sign-in emails only, no newsletter
      and no advertising. The operators of the game see the email address in the administration area; other players never do.
    </p>
    <p><strong>Legal basis:</strong> Art. 6(1)(b) GDPR.</p>

    <h2>6. Notifications (optional)</h2>
    <p>
      You only get notifications, such as “It’s your turn”, if you turn them on in the user menu. That is your consent (Art. 6(1)(a) GDPR); you can
      withdraw it at any time in the same menu.
    </p>
    <ul>
      <li>
        <strong>Web push (browser):</strong> We store the address your browser provides for you and the matching keys. Delivery goes through the
        push service of your browser vendor (for example Google, Mozilla or Apple). It learns technically that your device receives a message; the
        content is encrypted.
      </li>
      <li>
        <strong>Android app, “play” variant:</strong> We store a device token from Firebase Cloud Messaging, a service of Google Ireland Limited
        and Google LLC (USA). Only the type of message, the game and your opponent’s nickname are sent, so that the notification can name
        them; Google can read it. If your opponent uses this variant, your nickname is sent to Firebase in the same way. The data may
        be transferred to the USA; Google is certified under the EU-US Data Privacy Framework (adequacy decision, Art. 45 GDPR).
      </li>
      <li>
        <strong>Android app, “fdroid” variant:</strong> It uses no Google services and asks our server at regular intervals (about every 15
        minutes). No third parties are involved.
      </li>
    </ul>
    <p>
      If a friend invites you to a club, you also get a notification, at most one a day from the same person. With web push it contains the
      friend’s nickname and the club name (encrypted); Firebase only receives the type of message and the nickname.
    </p>
    <p>
      If your streak is about to break and it is your turn in a game, we remind you in the evening, at most once a day. You can turn this
      streak warning off in the user menu.
    </p>
    <p>
      Pending notifications stay in a mailbox on our server for at most 14 days. If you turn notifications off, we delete the stored address or token.
    </p>

    <h2>7. Reporting and submitting questions</h2>
    <p>
      If you report, submit or correct questions, we store the content and its link to your account. Only the operators of the game can
      see who reported a question (nickname, reason, time), in the review view. An optional comment on the report is read by everyone
      who reviews the question, without your name, so do not put anything personal in it. Authors appear with their nickname in the
      authors leaderboard. Submitted questions become part of the shared question catalogue, which is licensed under CC BY-SA 4.0; they therefore
      remain if your account is deleted, but without any link to you. Legal basis: Art. 6(1)(b) GDPR.
    </p>

    <h2>8. Protection against abuse</h2>
    <p>
      So that nobody creates accounts or triggers emails in bulk, we count sign-in attempts and new guest accounts per IP address and per email
      address; the address is part of the counter. We keep these counters for two days at most. Legal basis: Art. 6(1)(f) GDPR (legitimate interest in abuse-free operation).
    </p>

    <h2>9. Retention</h2>
    <ul>
      <li><strong>Guest accounts</strong> are deleted automatically after 30 days without activity.</li>
      <li><strong>Accounts with an email address</strong> remain until you delete them (see section 11).</li>
      <li><strong>Games</strong> stay visible to your opponent if your account is deleted; your name then shows as “Deleted player”.</li>
      <li><strong>Sessions</strong> expire after 90 days (guests: 365 days) and are then deleted; we delete them immediately when you sign out.</li>
      <li><strong>Abuse counters</strong> (IP and email address): two days at most. <strong>Notification mailbox</strong>: 14 days.</li>
    </ul>

    <h2>10. Recipients and third countries</h2>
    <p>
      Your data goes only to the hosting provider and the email service provider as processors and, if you turn on notifications, to the respective
      push service (section 6). We do not sell data and do not pass it on for advertising. There is no automated decision-making including
      profiling under Art. 22 GDPR; pairing opponents by skill has no legal or similarly significant effect on you.
    </p>

    <h2>11. Your rights</h2>
    <p>You have the right, against us, to:</p>
    <ul>
      <li>access to your stored data (Art. 15 GDPR),</li>
      <li>rectification of inaccurate data (Art. 16 GDPR),</li>
      <li>erasure (Art. 17 GDPR),</li>
      <li>restriction of processing (Art. 18 GDPR),</li>
      <li>data portability (Art. 20 GDPR),</li>
      <li>
        object to processing based on legitimate interests (Art. 21 GDPR) and to withdraw a given consent with effect for the future
        (Art. 7(3) GDPR).
      </li>
    </ul>
    <p>
      <strong>You delete your account yourself in the app:</strong> user menu → “Delete account”. This immediately deletes your account with
      nickname, avatar, progress, email address, sessions and notification devices, your friends and blocks, your club memberships and league points, and open sign-in links. You forfeit
      running games. Finished games stay visible to your opponents (“Deleted player”), accepted questions stay in the catalogue with no link
      to you, and contributions still in review are withdrawn. For all other rights simply write to
      <a href="mailto:{op.email}">{op.email}</a>, ideally from the address you sign in with, so we can be sure the account is yours.
    </p>
    <p>
      You also have the right to lodge a complaint with a data protection supervisory authority (Art. 77 GDPR). The authority responsible for us is
      the {SUPERVISORY_AUTHORITY.name}, {SUPERVISORY_AUTHORITY.street}, {SUPERVISORY_AUTHORITY.city},
      <a href={SUPERVISORY_AUTHORITY.web} rel="noopener">{SUPERVISORY_AUTHORITY.web.replace('https://', '')}</a>. You may also contact the
      authority where you live.
    </p>

    <h2>12. Security</h2>
    <p>
      The connection to OpenQuiz is encrypted with TLS. We store sign-in links and codes only as hashes, and sessions too. There is no password that could
      be stolen.
    </p>

    <h2>13. Changes</h2>
    <p>We update this policy when OpenQuiz or the law changes. The version published here applies.</p>

    <p><a href="/impressum">Legal notice</a></p>
  {/if}
</div>
{:else}
  <div class="card">
    <p class="muted">
      {#if operator.status === 'ready'}{t('legal.notConfigured')}{:else if operator.status === 'error'}{operator.error}{:else}{t('common.loading')}{/if}
    </p>
  </div>
{/if}

<style>
  .legal h2 { margin-top: 1.25rem; }
  .legal ul { margin: 0 0 .75rem; padding-left: 1.25rem; }
  .legal li { margin-bottom: .35rem; }
  code { font-size: .9em; }
</style>
