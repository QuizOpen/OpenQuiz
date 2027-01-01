# OpenQuiz

[English](README.md) | **Deutsch**

**Das freie Wissensduell: Zwei Spieler, sechs Runden, 18 Fragen – und ein Fragenkatalog, den alle gemeinsam pflegen.**

Du spielst gegen Freunde oder gegen Zufallsgegner, wann und wo es dir passt: Jeder zieht, wenn er Zeit hat, und
niemand muss vor dem Bildschirm auf den anderen warten. Der Quellcode ist offen, und wer will, betreibt seinen
eigenen Server.

Diese Art rundenbasiertes Spiel kennst du vielleicht von Quizduell. OpenQuiz ist ein eigenständiges Projekt und steht in
keiner Verbindung zu Quizduell oder dessen Anbieter MAG Interactive.

### Jetzt mitspielen: [www.openquiz.de](https://www.openquiz.de)

Das ist die offene Instanz des Projekts. Du brauchst kein Konto: Seite öffnen, losspielen. Eine E-Mail-Adresse
verknüpfst du erst, wenn du deinen Fortschritt sichern oder auf einem zweiten Gerät weiterspielen willst.

<a href="https://play.google.com/store/apps/details?id=de.openquiz.app.play">
  <img src="apps/web/static/icon-192.png" width="48" align="middle" alt="">
  <b>Android-App bei Google Play</b>
</a>

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/01-start.png" width="210" alt="Startseite mit laufenden Partien"><br><sub>Startseite</sub></td>
    <td align="center"><img src="docs/screenshots/34-zoom.png" width="210" alt="Zoomfrage: ein kleiner Ausschnitt eines Fotos und vier Antworten"><br><sub>Zoom-Duell</sub></td>
    <td align="center"><img src="docs/screenshots/07-sieg.png" width="210" alt="Sieg-Bildschirm mit Elo-Gewinn"><br><sub>Sieg</sub></td>
    <td align="center"><img src="docs/screenshots/14-rangliste-woche.png" width="210" alt="Wochenrangliste"><br><sub>Rangliste</sub></td>
  </tr>
</table>

> Alle Screenshots in dieser Anleitung stammen von einer Testinstanz mit erfundenen Spielern.

## Inhalt

- [So läuft eine Partie](#so-läuft-eine-partie)
- [Gegen wen du spielst](#gegen-wen-du-spielst)
- [Fortschritt, Ranglisten und Avatar](#fortschritt-ranglisten-und-avatar)
- [Der Fragenkatalog: Fehler melden, Fragen beisteuern](#der-fragenkatalog-fehler-melden-fragen-beisteuern)
- [Auf dem Handy und mit Benachrichtigungen](#auf-dem-handy-und-mit-benachrichtigungen)
- [Eigene Instanz, Entwicklung und Betrieb](#eigene-instanz-entwicklung-und-betrieb)

## So läuft eine Partie

Eine Partie hat **6 Runden** mit je **3 Fragen**. Jede Frage hat **vier Antwortmöglichkeiten** und **20 Sekunden**
Zeit; läuft sie ab, zählt die Frage als falsch. In der Kategorie Reihenfolge tippst du stattdessen vier Einträge in
der richtigen Folge an; es zählt nur, wenn alles stimmt. Am Ende gewinnt, wer mehr der 18 Fragen richtig beantwortet hat.

Die Partie ist **asynchron**: Du und dein Gegner müsst nicht gleichzeitig online sein. Wer eine Runde gespielt hat,
wartet nicht, sondern macht mit der nächsten Partie weiter. Die Zeit läuft erst, wenn du auf „Zug starten“ tippst.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/02-kategorie.png" width="210" alt="Auswahl aus drei Kategorien"><br><sub><b>1.</b> Wer eine Runde eröffnet, wählt eine von drei Kategorien.</sub></td>
    <td align="center"><img src="docs/screenshots/03-duell-intro.png" width="210" alt="Animierte Ankündigung der gewählten Kategorie"><br><sub><b>2.</b> Die Kategorie wird angekündigt …</sub></td>
    <td align="center"><img src="docs/screenshots/04-zug-starten.png" width="210" alt="Du bist wieder dran, Zug starten"><br><sub><b>3.</b> … oder, wenn dein Gegner schon gewählt hat, siehst du die Kategorie und startest deinen Zug.</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/05-frage.png" width="210" alt="Frage mit vier Antworten, die Zeit läuft als Linie um die Frage ab"><br><sub><b>4.</b> Drei Fragen pro Runde, jede mit 20 Sekunden.</sub></td>
    <td align="center"><img src="docs/screenshots/06-antwort.png" width="210" alt="Richtige Antwort grün markiert, Tipp des Gegners als Avatar"><br><sub><b>5.</b> Sofort die Auflösung – und was dein Gegner getippt hat.</sub></td>
    <td align="center"><img src="docs/screenshots/07-sieg.png" width="210" alt="Gewonnen mit Elo-Anzeige und Rundenübersicht"><br><sub><b>6.</b> Nach der sechsten Runde steht das Ergebnis fest.</sub></td>
  </tr>
</table>

**Gut zu wissen**

- Jede Runde mischt leichte, mittlere und schwere Fragen. Wie schwer eine Frage ist, ergibt sich aus der Trefferquote
  aller Spieler, nicht aus einer Schätzung.
- Eine Kategorie wird in derselben Partie nur einmal gespielt. Zur Auswahl stehen Geografie, Geschichte,
  Wissenschaft, Natur & Tiere, Sport, Kunst & Kultur, Musik, Film & TV, Literatur, Essen & Trinken,
  Technik & Computer, Politik & Gesellschaft, Bilderrätsel (Flaggen, Länderumrisse, Wappen, Markenlogos, Kunstwerke
  und Stadtpläne ohne Beschriftung), Zoom, Reihenfolge: vier Filme, Berge oder Ereignisse sortieren, Schätzen: Wie viele
  Knochen hat ein Mensch, was kostete das erste iPhone?, sowie Aktuelles: Fragen zu den letzten Wochen, die eine KI aus
  Nachrichtenquellen schreibt und die nach sechs Wochen aus dem Spiel fallen (siehe
  [docs/aktuelles.md](docs/aktuelles.md)).
- **Zoom** ist ein Wettrennen: Du siehst einen kleinen Ausschnitt eines Fotos, der sich in 15 Sekunden weitet, bis das
  ganze Bild zu sehen ist. Eine richtige Antwort zählt erst im Vergleich: Den Punkt bekommt, wer schneller war, und
  liegen weniger als eine halbe Sekunde dazwischen, bekommen ihn beide. Bis dein Gegner geantwortet hat, ist der Punkt
  offen.
- Nach jeder Runde kannst du dir die Fragen noch einmal in Ruhe ansehen und falsche oder unklare Fragen melden
  (siehe [Fragenkatalog](#der-fragenkatalog-fehler-melden-fragen-beisteuern)).
- Nach 24 Stunden ohne Zug gibt es eine Erinnerung und 4 Stunden vor Ablauf eine letzte; nach 72 Stunden gilt die
  Partie als aufgegeben. Haben bis
  dahin noch nicht beide die erste Runde gespielt, wird sie stattdessen abgebrochen: kein Sieger, keine Wertung,
  keine XP für die Partie. Bei Zufallspartien passiert das schon nach 24 Stunden.
  Du kannst auch selbst aufgeben; das zählt immer als Niederlage.
- Bist du seit 12 Stunden am Zug und warst in der Zeit nicht da, bekommst du einmal eine Benachrichtigung.
- Droht eine Serie ab 3 Tagen zu reißen und bist du irgendwo am Zug, wirst du abends (ab 19 Uhr) einmal gewarnt,
  außer du wurdest an dem Tag schon erinnert. Abschalten kannst du das im Benutzermenü.
- Beendet dein Gegner die Partie, steht sie bei dir oben unter „Du bist dran“, ohne den Ausgang zu verraten, bis du
  ihn dir angesehen hast (längstens sieben Tage).
- Gäste können 5 Partien gleichzeitig spielen, Spieler mit verknüpfter E-Mail-Adresse 30, Admins beliebig viele.
- Gespielt wird auf **Deutsch oder Englisch**; die Sprache stellst du oben über die Flagge um. Fragen kommen nur
  in Partien derselben Sprache vor.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/08-rueckblick.png" width="210" alt="Rückblick auf eine Runde mit Melden-Funktion"><br><sub>Rückblick auf eine Runde: Antworten beider Spieler, Fragen melden</sub></td>
    <td align="center"><img src="docs/screenshots/25-englisch.png" width="210" alt="Startseite auf Englisch"><br><sub>Die Oberfläche gibt es auch auf Englisch</sub></td>
  </tr>
</table>

### Die besonderen Kategorien

Neben Fragen mit vier Textantworten gibt es Kategorien, die anders gespielt werden. Zoom und Schätzen sind Duelle: Den Punkt entscheidet der Vergleich mit deinem Gegner.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/34-zoom.png" width="210" alt="Zoomfrage: kleiner Ausschnitt eines Fotos, darunter vier Antworten"><br><sub><b>Zoom:</b> Der Ausschnitt weitet sich …</sub></td>
    <td align="center"><img src="docs/screenshots/35-zoom-aufloesung.png" width="210" alt="Ganzes Foto eines Chamäleons, beide Antwortzeiten an der richtigen Antwort"><br><sub>… und wer schneller richtig liegt, bekommt den Punkt.</sub></td>
    <td align="center"><img src="docs/screenshots/40-bilderraetsel.png" width="210" alt="Gemälde Sternennacht mit vier Titeln zur Wahl"><br><sub><b>Bilderrätsel:</b> Flaggen, Wappen, Logos, Kunstwerke und mehr</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/36-reihenfolge.png" width="210" alt="Vier Filme, zwei davon sind schon nummeriert"><br><sub><b>Reihenfolge:</b> Einträge nacheinander antippen</sub></td>
    <td align="center"><img src="docs/screenshots/37-reihenfolge-aufloesung.png" width="210" alt="Richtige Folge der Filme mit Erscheinungsjahren"><br><sub>Die Auflösung nennt die Werte.</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/38-schaetzen.png" width="210" alt="Schätzfrage mit Regler für den Preis"><br><sub><b>Schätzen:</b> Wert am Regler einstellen</sub></td>
    <td align="center"><img src="docs/screenshots/39-schaetzen-aufloesung.png" width="210" alt="Richtiger Wert, eigener Tipp und Tipp des Gegners"><br><sub>Wer näher dran ist, bekommt den Punkt.</sub></td>
  </tr>
</table>

## Gegen wen du spielst

### Freunde per Einladungslink

Unter „Gegen Freund spielen“ bekommst du deinen **persönlichen Einladungslink**. Schick ihn per Messenger oder E-Mail
weiter (auf dem Handy öffnet „Teilen“ direkt das Teilen-Menü): Wer ihn öffnet, kann die Herausforderung sofort annehmen – **ganz ohne Konto**. Der Link läuft nie
ab und lässt sich beliebig oft benutzen, jeder neue Besucher startet eine neue Partie gegen dich.

Den Gegner kannst du schon während der Partie oder danach als **Freund speichern**. Deine Freundesliste zeigt laufende
Partien und lässt dich mit einem Tipp neu herausfordern; nach jeder Partie geht auch eine **Revanche** direkt,
auch gegen einen Zufallsgegner. Die Revanche ist immer eine Freundespartie.
Wer zur Revanche eingeladen wird, kann sie **ablehnen**, solange er selbst noch keine Frage beantwortet hat: Die Partie ist
dann abgebrochen und geht in keine Statistik ein. Der Einladende darf trotzdem schon spielen.
Auch Freundespartien zählen für deine Elo-Zahl.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/09-einladung.png" width="190" alt="Einladung teilen mit Link"><br><sub>Link teilen</sub></td>
    <td align="center"><img src="docs/screenshots/10-herausforderung.png" width="190" alt="Lena fordert dich heraus"><br><sub>Der Freund nimmt an – ohne Konto</sub></td>
    <td align="center"><img src="docs/screenshots/12-warten.png" width="190" alt="Felix ist dran"><br><sub>Warten, bis der Gegner zieht</sub></td>
    <td align="center"><img src="docs/screenshots/11-freunde.png" width="190" alt="Freundesliste und Einladungslink"><br><sub>Freunde und dein Link</sub></td>
  </tr>
</table>

### Clubs: gegen deine Leute antreten

Ein **Club** ist ein Kreis mit eigener Rangliste – Familie, Büro, Kneipenrunde. Gründen kannst du ihn mit gesichertem
Konto; wer den **Clublink** öffnet, ist sofort dabei, auch als Gast. Oder du lädst aus deiner Freundesliste ein (das „⋯“
neben dem Namen): Dein Freund wird benachrichtigt, findet die Einladung auf seiner Startseite und nimmt sie an oder lehnt ab. **Jede Partie zwischen zwei Mitgliedern** bringt
Ligapunkte (3 für den Sieg, 1 für das Unentschieden), egal wie sie gestartet wurde; je Gegner zählen nur 3 Partien pro
Woche. Es gibt eine Rangliste für **diese Woche** und eine **gesamte**, und auf der Clubseite forderst du jedes Mitglied
mit einem Tipp heraus – ablehnen geht wie bei der Revanche. Du kannst in bis zu 10 Clubs mit je höchstens 30 Mitgliedern
sein. Wer in keinem Club ist, sieht davon nur einen Knopf unter „Gegen Freund spielen“. Elo, XP und Serie ändern Clubs
nicht.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/32-club.png" width="190" alt="Clubseite mit Wochenrangliste und Knöpfen zum Spielen"><br><sub>Die Rangliste des Clubs</sub></td>
    <td align="center"><img src="docs/screenshots/33-clubbeitritt.png" width="190" alt="Beitritt zu einem Club über seinen Link"><br><sub>Beitreten mit einem Tipp</sub></td>
  </tr>
</table>

### Zufallsgegner

Hast du gerade keinen Freund zur Hand, sucht OpenQuiz dir einen Gegner **gleicher Sprache und ähnlicher
Spielstärke**. Du musst nicht warten: Lass die Seite einfach offen oder komm später zurück, die Partie beginnt, sobald
jemand gefunden ist. Gesucht wird bis zu 24 Stunden. Wer gerade sucht, wählt die erste Kategorie.

Jede Partie verändert deine **Elo-Zahl**, die Spielstärke, auch gegen Freunde. Gewinnst du gegen einen stärkeren Gegner, steigt sie
stärker als bei einem Sieg gegen einen schwächeren.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/13-suche.png" width="210" alt="Suche nach einem Zufallsgegner"><br><sub>Gegnersuche</sub></td>
    <td align="center"><img src="docs/screenshots/01-start.png" width="210" alt="Startseite: Du bist dran, Dein Stand, Deine Clubs, Läuft, Beendet"><br><sub>Alle Partien auf einen Blick</sub></td>
  </tr>
</table>

## Fortschritt, Ranglisten und Avatar

- **XP und Level:** Jede Partie bringt Erfahrungspunkte, Siege mehr als Niederlagen. Wer an aufeinanderfolgenden Tagen
  mindestens eine Frage beantwortet, baut eine **Serie** auf und bekommt Bonus-XP; je 7 Tage gibt es einen Schutztag
  (höchstens 2), der einen verpassten Tag überbrückt. Auch angenommene Fragen und Korrekturen geben XP. Die
  Startseite zeigt die laufende Woche, die Statistik die längste Serie; ab 7 Tagen sehen andere die Serie als Flamme
  an deinem Avatar (neue Farbe bei 30, 100 und 365 Tagen). Jedes neue Level zeigt eine Medaille, und Level schalten
  Teile für den Avatar frei: Zubehör bei 2, 3, 5, 8 und 12, Rahmen bei 10, 15 und 20.
- **Ranglisten:** Die **Wochenrangliste** (XP, wird jeden Montag um 0 Uhr zurückgesetzt), die **Gesamtrangliste**
  nach Elo und die **Autoren-Rangliste** (angenommene Fragen). Du erscheinst nach 3 gespielten Partien.
- **Statistik:** „Statistik“ auf der Startseite öffnet die Seite mit deinen Partien,
  Siegen, Niederlagen und Unentschieden, deiner **Trefferquote gesamt** und allen Kategorien von gut nach schlecht (die
  besten und schwächsten drei farbig hervorgehoben), deiner am häufigsten und am seltensten gewählten Kategorie und den
  Gegnern, gegen die du am häufigsten gewonnen oder verloren hast. Je Kategorie gibt es außerdem eine
  **Meisterschaft** (Bronze, Silber, Gold bei 25, 100 und 300 richtigen Antworten, jeweils mit XP-Bonus). Die Bilanz gegen einen Gegner
  steht beim Ergebnis einer Partie und in der Freundesliste.
- **Avatar:** Wähle aus über 30 gezeichneten Tieren, 10 Hintergrundfarben und etwas Zubehör wie Brille, Krone oder Partyhut – oder würfle.
- **Spitzname:** Gäste bekommen einen zufälligen Namen, den du jederzeit im Benutzermenü änderst.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/14-rangliste-woche.png" width="190" alt="Wochenrangliste"><br><sub>Diese Woche</sub></td>
    <td align="center"><img src="docs/screenshots/15-rangliste-elo.png" width="190" alt="Gesamtrangliste nach Elo"><br><sub>Gesamt (Elo)</sub></td>
    <td align="center"><img src="docs/screenshots/16-rangliste-autoren.png" width="190" alt="Autoren-Rangliste"><br><sub>Autoren</sub></td>
    <td align="center"><img src="docs/screenshots/17-statistik.png" width="190" alt="Persönliche Statistik mit Trefferquote und Kategorien"><br><sub>Deine Statistik</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/31-statistik-flop.png" width="190" alt="Kategorien mit den schwächsten drei in Rot"><br><sub>Stärken und Schwächen</sub></td>
    <td align="center"><img src="docs/screenshots/26-statistik-wahl.png" width="190" alt="Am häufigsten und am seltensten gewählte Kategorie"><br><sub>Kategoriewahl</sub></td>
    <td align="center"><img src="docs/screenshots/27-start-statistik.png" width="190" alt="Serie, Level, Ränge und Clubs auf der Startseite"><br><sub>Startseite</sub></td>
    <td align="center"><img src="docs/screenshots/30-sieg-pokal.png" width="190" alt="Sieg mit Pokal vor dem Avatar"><br><sub>Sieg mit Pokal</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/28-revanche-einladung.png" width="190" alt="Einladung zur Revanche mit Ablehnen-Knopf"><br><sub>Revanche-Einladung</sub></td>
    <td align="center"><img src="docs/screenshots/29-revanche-abgelehnt.png" width="190" alt="Abgebrochene Partie nach abgelehnter Revanche"><br><sub>Revanche abgelehnt</sub></td>
    <td></td>
    <td></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/18-avatar.png" width="190" alt="Avatar-Editor"><br><sub>Avatar gestalten</sub></td>
    <td align="center"><img src="docs/screenshots/19-menue.png" width="190" alt="Benutzermenü"><br><sub>Benutzermenü</sub></td>
    <td align="center"><img src="docs/screenshots/24-anmelden.png" width="190" alt="Anmeldung per E-Mail-Link"><br><sub>Konto sichern</sub></td>
    <td></td>
  </tr>
</table>

### Konto sichern, wenn du willst

Als Gast ist dein Fortschritt an dein Gerät gebunden. Mit **„Anmelden“** schickt dir OpenQuiz einen Link und einen
Code per E-Mail – ein Passwort gibt es nicht. Beim ersten Anmelden wird dein Gastkonto mitsamt Partien, XP und Elo
übernommen; auf einem zweiten Gerät meldest du dich genauso an.

Willst du aufhören, löschst du dein Konto selbst: Benutzermenü → **„Konto löschen“**. Dein Profil, deine E-Mail-Adresse und
dein Fortschritt verschwinden sofort. Beendete Partien bleiben für deine Gegner sichtbar, dort steht „Gelöschter Spieler“.

## Der Fragenkatalog: Fehler melden, Fragen beisteuern

Die über **18.000 Fragen** auf Deutsch und Englisch stammen aus öffentlichen Sammlungen (unter anderem Open Trivia DB) und
aus Beiträgen der Spieler, und sie wachsen weiter. Damit sie gut bleiben, kann jeder mithelfen:

1. **Fragen melden.** Ist eine Frage falsch, veraltet, unklar oder anstößig, meldest du sie nach der Runde, auf Wunsch mit einem Kommentar. Melden
   können Spieler, die die Frage in einer Partie gesehen haben; Meldungen registrierter Spieler zählen mehr als die von
   Gästen. Genügend Meldungen **sperren** eine Frage, bis jemand sie geprüft hat. Damit niemand das Spiel lahmlegen
   kann, sind höchstens 10 Meldungen pro Konto in 24 Stunden möglich, und die letzten spielbaren Fragen einer Kategorie
   werden nicht automatisch gesperrt.
2. **Fragen und Korrekturen einreichen.** Wer mindestens 15 Partien gespielt hat, ein gesichertes Konto besitzt und
   seit 7 Tagen dabei ist, wird **Autor** und darf neue Fragen vorschlagen oder bestehende korrigieren.
3. **Prüfen und freigeben.** Autoren mit mindestens 20 angenommenen Beiträgen und einer Annahmequote von 80 % werden
   **Reviewer**; Admins können auch ohne diese Voraussetzungen dazu ernennen. Reviewer geben Beiträge frei oder lehnen sie mit einer Notiz ab und entscheiden über gesperrte Fragen.
   Alle offenen Beiträge und gemeldeten Fragen lassen sich zusammen samt Prüfauftrag kopieren;
   wer gemeldet hat, sehen nur Admins. Niemand prüft den eigenen Beitrag (Vier-Augen-Prinzip).
4. **Administration.** Admins verwalten Fragen, Konten und Rollen und sehen Auswertungen: Trefferquote pro Frage und
   Kategorie, damit zu leichte oder zu schwere Fragen auffallen.

Wer eine Korrektur einreicht, bekommt sie nicht sofort ins Spiel: Eine **laufende Runde bleibt unverändert**; die neue
Fassung gilt erst in Partien, deren Kategorie danach gewählt wird. Mit der Freigabe sind auch die offenen Meldungen
zur Frage erledigt.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/20-beitrag.png" width="190" alt="Neue Frage einreichen"><br><sub>Frage einreichen</sub></td>
    <td align="center"><img src="docs/screenshots/21-review.png" width="190" alt="Review-Warteschlange"><br><sub>Review: freigeben oder ablehnen</sub></td>
    <td align="center"><img src="docs/screenshots/22-admin-fragen.png" width="190" alt="Administration der Fragen"><br><sub>Administration: Fragen</sub></td>
    <td align="center"><img src="docs/screenshots/23-admin-statistik.png" width="190" alt="Administration: Statistik der Fragen"><br><sub>Administration: Statistik</sub></td>
  </tr>
</table>

Eigene Fragen stehen unter **CC BY-SA 4.0**, genau wie der Open-Trivia-DB-Bestand, aus dem viele weitere stammen.
Fragen aus fremden Quellen behalten deren Lizenz, bei mehreren Dateien ist die Rechtelage unklar ([Lizenz](#lizenz)).
Die Bilder der Bilderrätsel stammen von Wikimedia Commons (Flaggen, Wappen, Logos, Kunstwerke; die Kunstwerke
ausgewählt über Wikidata) und von [Natural Earth](https://www.naturalearthdata.com/) (Länderumrisse). Sie sind
gemeinfrei, bis auf einige Wappen unter CC BY-SA, die Urheber und Lizenz am Bild nennen. Die Stadtpläne sind aus Daten
von [© OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL) selbst gezeichnet. Logos sind Marken ihrer
Inhaber und Wappen Hoheitszeichen; die Lizenzen dieses Projekts geben an den Zeichen selbst keine Rechte
([ADR 0009](docs/adr/0009-wappen-und-markenlogos.md)).
Die Zoom-Fotos stammen von Wikimedia Commons
und stehen unter CC BY, CC BY-SA, CC0 oder sind gemeinfrei; wo die Lizenz es verlangt, stehen Urheber und Lizenz beim
Bild, nach deiner Antwort auch Titel und Link zur Vorlage.

## Auf dem Handy und mit Benachrichtigungen

- **Im Browser:** Die Oberfläche ist für das Handy gebaut und lässt sich als **Web-App (PWA)** zum Startbildschirm
  hinzufügen. Dann benachrichtigt sie dich per Web-Push, sobald du dran bist, eine Einladung angenommen wurde oder
  eine Partie zu Ende ist. Im Benutzermenü schaltest du die Benachrichtigungen ein und aus. Ist auf demselben Gerät
  die Android-App installiert, überlässt Chrome ihr die Benachrichtigungen, damit sie nicht doppelt kommen.
- **Android-App:** Es gibt sie bei
  [Google Play](https://play.google.com/store/apps/details?id=de.openquiz.app.play). Dieselbe Oberfläche als App, in zwei Varianten: `fdroid` ohne jede Google-Bibliothek (die App
  fragt im Hintergrund etwa alle 15 Minuten nach) und `play` mit Firebase-Benachrichtigungen. Beim Öffnen der App
  verschwinden ihre Benachrichtigungen. Die App verbindet sich
  ohne weitere Einstellung mit [www.openquiz.de](https://www.openquiz.de); in den Einstellungen trägst du eine andere Instanz ein.
  Bauen und Signieren beschreibt [docs/android.md](docs/android.md).

## Eigene Instanz, Entwicklung und Betrieb

Alles Weitere richtet sich an Menschen, die OpenQuiz selbst betreiben oder daran mitarbeiten.

### Eigene Instanz betreiben

OpenQuiz lässt sich mit Docker auf einem eigenen Server aufsetzen: Datenbank, App und tägliche Sicherung laufen
über `docker compose`, die Startfragen werden beim ersten Start automatisch geladen. Die Schritte stehen in
[docs/deploy.md](docs/deploy.md), Zahlen dazu, wie viele Spieler eine Instanz trägt, in
[docs/performance.md](docs/performance.md).

Eine eigene Instanz ist auch in der Android-App wählbar oder beim Bauen festlegbar
(siehe [docs/android.md](docs/android.md)).

### Aufbau

```
packages/core    Reine Spiellogik in TypeScript, ohne I/O: Partie, Elo, Rollen, Meldungen, XP
packages/db      PostgreSQL-Migrationen
packages/server  Konten, Partien, Fragen, Review, Ranglisten, Benachrichtigungen (ohne Web-Framework)
apps/api         HTTP-API (Hono) und Auslieferung der Web-Oberfläche
apps/web         Oberfläche (SvelteKit, Single-Page-App/PWA)
apps/android     Android-Hülle (Capacitor) mit den Varianten fdroid und play
data/questions   Startfragen und Importformat
```

Weiterführend: [Entwicklungsumgebung](docs/dev.md), [Datenbankschema](docs/datenbank.md), [Fachbegriffe](GLOSSARY.md), [Entscheidungen](docs/adr/),
[Betrieb](docs/deploy.md), [Last und Performance](docs/performance.md), [Android-App und Signieren](docs/android.md), [Versionen und Releases](docs/release.md).

### Entwicklung

Voraussetzung: Node.js 24 oder neuer.

```bash
npm install
npm test          # Tests laufen gegen PGlite (Postgres im Prozess), kein Docker nötig
npm run typecheck
```

Gegen ein echtes PostgreSQL testen (legt eine Wegwerf-Datenbank im Dev-Postgres an und löscht sie danach):

```bash
docker compose -f docker-compose.dev.yml up -d
npm run test:pg
```

Lokal starten (Postgres und Mailpit aus `docker-compose.dev.yml`, Einstellungen in `.env` im Projektordner):

```bash
scripts/dev.sh start   # API auf Port 3000, Weboberfläche auf Port 5173, beide laden Codeänderungen neu
```

`scripts/dev.sh stop`, `restart`, `status` und `logs` steuern die Server; ihre Ausgabe liegt in `.logs/`.
Im Vordergrund geht es auch einzeln mit `npm run dev:api` und `npm run dev:web`. Login ohne E-Mail, Datenbankzugang,
Prüfbefehle und das Arbeiten mit mehreren Worktrees: [docs/dev.md](docs/dev.md).

### Lizenz

- Code: [AGPL-3.0-or-later](LICENSE)
- Fragen unter `data/questions`: Eigene Fragen stehen unter CC BY-SA 4.0 (kompatibel zur Open Trivia DB). Fragen aus fremden Quellen behalten deren Lizenz, bei mehreren Dateien ist die Rechtelage unklar; siehe [data/questions/README.md](data/questions/README.md)
