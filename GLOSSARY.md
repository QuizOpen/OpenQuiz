# OpenQuiz

Rundenbasiertes Wissensduell zwischen zwei Spielern, dessen Fragen die Spieler selbst beisteuern, prüfen und pflegen.

## Spiel

**Partie**:
Ein Duell zweier **Spieler** über mehrere **Runden**; gewonnen hat, wer am Ende mehr **Punkte** hat.
_Avoid_: Spiel, Match, Duell (als Datenbegriff)

**Runde**:
Ein Abschnitt der **Partie** mit einer **Kategorie** und drei Fragen, die beide **Spieler** nacheinander beantworten.
_Avoid_: Level, Satz

**Fragetyp**:
Die Art, wie eine Frage gestellt und beantwortet wird, etwa nur Text oder Text mit Bild. Ein neuer Fragetyp ist keine neue Art von **Partie**.
_Avoid_: Spielmodus, Modus, Fragenformat

**Punkt**:
Was in einer **Partie** über den Sieg entscheidet: einer je richtig beantworteter Frage, bei **Duellfragen** höchstens einer je Frage.
_Avoid_: Score

**Bildfrage**:
Eine Frage mit Bild. Das Bild liefert OpenQuiz selbst unter einem Namen aus, der nichts verrät; Bildfragen legt nur das Projekt an.
_Avoid_: Fotofrage, Medienfrage

**Bildnachweis**:
Urheber, Lizenz, Titel und Quelle eines Bilds. Während der Frage steht davon nur, was die Lizenz verlangt; der Rest folgt mit der Antwort.
_Avoid_: Credit, Attribution, Copyright-Zeile

**Alternativtext**:
Die Beschreibung des Bilds einer **Bildfrage** für Screenreader. Er nennt die Lösung nicht.
_Avoid_: Alt-Text, Bildunterschrift

**Reihenfolge-Frage**:
Eine Frage mit vier **Einträgen**, die der **Spieler** nacheinander antippend sortiert; den **Punkt** gibt es nur, wenn alle vier am richtigen Platz stehen. Jeder Eintrag hat einen **Wert** (etwa das Jahr), den erst die Auflösung zeigt.
_Avoid_: Sortierfrage, Ranking-Frage

**Duellfrage**:
Eine Frage, deren **Punkt** vom Vergleich beider **Spieler** abhängt und deshalb erst feststeht, wenn beide geantwortet haben. Bei Gleichstand bekommen ihn beide; endet die **Partie** vorher, bekommt ihn, wer geantwortet hat (beim Zoom nur richtig).
_Avoid_: Vergleichsfrage, Battle-Frage

**Schätzfrage**:
Eine **Duellfrage**, bei der beide **Spieler** auf einem Regler eine Zahl wählen; den **Punkt** bekommt, wer näher am richtigen Wert liegt.
_Avoid_: Schätzspiel, Schätzmodus

**Zoomfrage**:
Eine **Duellfrage** zu einem Bild, dessen Ausschnitt sich weitet; den **Punkt** bekommt, wer schneller richtig antwortet.
_Avoid_: Zoom-Modus, Bilderraten

**Auflösung**:
Was ein **Spieler** über eine beantwortete Frage erfährt: die richtige Lösung, die Antworten beider und wer den **Punkt** hat, gleich nach der Antwort und später im Rückblick.
_Avoid_: Feedback, Ergebnis (meint den Ausgang der **Partie**)

**Zug**:
Die Handlung, die gerade ein **Spieler** schuldet: eine **Kategorie** wählen oder die Fragen der **Runde** beantworten.
_Avoid_: Turn, Spielzug (für die ganze Runde)

**Kategorie**:
Ein Themengebiet, aus dem der wählende **Spieler** einer **Runde** eine von drei angebotenen nimmt. Eine gespielte Kategorie wird in derselben **Partie** nicht noch einmal angeboten.
_Avoid_: Thema, Rubrik

**Spielbare Kategorie**:
Eine **Kategorie** mit genug freigegebenen, nicht **abgelaufenen** Fragen in der Sprache einer **Partie**; nur sie wird in neuen **Partien** angeboten, und nur, wenn beide **Spieler** ihren **Fragetyp** darstellen können. „Aktuelles“ braucht deutlich mehr als die anderen.
_Avoid_: aktive Kategorie, verfügbare Kategorie

**Freundespartie**:
Eine **Partie** gegen einen selbst gewählten Gegner (**Einladungslink**, Herausforderung eines **Freundes**, **Clubherausforderung** oder **Revanche**).
_Avoid_: Privatspiel

**Einladungslink**:
Der persönliche Link eines **Spielers**. Er läuft nie ab; jeder, der ihn öffnet, startet eine neue **Freundespartie** gegen ihn und ist darin zuerst am **Zug** (läuft zwischen beiden schon eine, geht es dorthin).
_Avoid_: Einladungscode (das ist nur der Teil im Link)

**Freund**:
Ein **Spieler**, den ein anderer während oder nach einer gemeinsamen **Partie** in seine Freundesliste aufgenommen hat, um ihn direkt zu einer **Freundespartie** herauszufordern; wer herausfordert, ist zuerst am **Zug**. Die Liste gehört dem, der sie anlegt; Blockieren beendet die Freundschaft in beide Richtungen.
_Avoid_: Kontakt, Follower

**Neues Ergebnis**:
Das Ende einer **Partie** (auch durch **Aufgabe**, nicht durch **Abbruch**), das ein **Spieler** noch nicht gesehen hat. Bis er es öffnet, höchstens sieben Tage, steht die Partie auf seiner Startseite ohne Stand und Ausgang oben.
_Avoid_: ungelesen, ausstehendes Ergebnis

**Revanche**:
Eine **Freundespartie**, die ein **Spieler** nach einer beendeten **Partie** gegen denselben Gegner startet; er ist zuerst am **Zug**. Der Eingeladene kann sie ablehnen, solange er selbst keine Frage beantwortet hat (damit hat er sie angenommen); das ist ein **Abbruch**.
_Avoid_: Rückspiel, Rematch (im Text für Nutzer)

**Zufallspartie**:
Eine **Partie** gegen einen über die Gegnersuche gefundenen **Spieler** gleicher Sprache und ähnlichen **Elos**. Gegen denselben Gegner läuft höchstens eine; eine laufende **Freundespartie** steht ihr nicht im Weg.
_Avoid_: Matchmaking-Spiel, öffentliches Spiel

**Aufgabe**:
Das vorzeitige Ende einer **Partie**, weil ein **Spieler** aufgibt oder zu lange keinen **Zug** macht (Verfall); er verliert sie. Ein Verfall, bevor beide die erste **Runde** gespielt haben, ist ein **Abbruch**.
_Avoid_: Forfeit

**Abbruch**:
Das Ende einer **Partie** ohne Ausgang: durch eine abgelehnte **Revanche** oder **Clubherausforderung** oder weil sie verfällt, bevor beide die erste **Runde** gespielt haben. Eine abgebrochene Partie zählt in keiner Statistik und nicht zum Partie-Limit, bringt weder **Elo** noch XP. Gegebene Antworten bleiben in der Auswertung der Fragen und zählen für die **Serie**, deren Bonus zum Tag gehört und nicht zur Partie.
_Avoid_: Annullierung, Stornierung

## Clubs

**Club**:
Ein Kreis von **Spielern**, die untereinander um **Ligapunkte** spielen; ein **Spieler** kann in mehreren sein. Gründen kann ihn nur ein registrierter **Spieler**, beitreten auch ein **Gast**. Er hat eine Fragensprache für die aus ihm gestarteten **Partien**. Clubs treten nicht gegeneinander an.
_Avoid_: Team, Arena, Gruppe, Liga

**Mitglied**:
Ein **Spieler**, der zu einem **Club** gehört.
_Avoid_: Teilnehmer

**Gründer**:
Das **Mitglied**, das den **Club** verwaltet: Es kann **Mitglieder** entfernen, den **Clublink** erneuern und den Club auflösen. Geht es, folgt das dienstälteste **Mitglied**, bevorzugt ein registriertes.
_Avoid_: Admin (das ist eine **Rolle**), Owner, Kapitän

**Clublink**:
Der Link eines **Clubs**, den jedes **Mitglied** weitergeben darf; wer ihn öffnet, kann dem Club ohne Freigabe beitreten.
_Avoid_: Einladungslink (das ist der persönliche Link eines Spielers), Clubcode

**Clubeinladung**:
Das Angebot eines **Mitglieds** an einen **Freund**, seinem **Club** beizutreten. Mitglied wird er erst, wenn er sie annimmt; lehnt er ab, kann er aus diesem Club nicht erneut eingeladen werden, über den **Clublink** aber beitreten.
_Avoid_: Einladung (allein), Beitrittsanfrage, Einladungslink

**Clubherausforderung**:
Eine **Freundespartie**, die ein **Mitglied** von der Seite eines **Clubs** gegen ein anderes startet; wer herausfordert, ist zuerst am **Zug**. Der Herausgeforderte kann sie ablehnen wie eine **Revanche**.
_Avoid_: Clubpartie (für die Wertung zählt jede **Partie** zwischen **Mitgliedern**)

**Ligapunkte**:
Die Wertung in einem **Club**: Sieg 3, Unentschieden 1, Niederlage 0. Es zählt jede **Partie** zwischen zwei **Mitgliedern**, egal wie sie gestartet wurde, in jedem Club, den beide beim Ende der Partie teilen; ein **Abbruch** zählt nicht. Zwischen zwei Mitgliedern zählen je Woche nur die ersten drei beendeten Partien. Verliert ein Club ein Mitglied, behalten die anderen ihre Punkte.
_Avoid_: Punkte (allein), Score, XP, Elo

## Konten und Fortschritt

**Spieler**:
Jede Person mit einem Konto, ob **Gast** oder registriert.
_Avoid_: User, Nutzer, Account

**Gast**:
Ein **Spieler** ohne E-Mail-Adresse, an ein Gerät gebunden; er bleibt immer in der **Rolle** Spieler.
_Avoid_: anonymer Nutzer

**Rolle**:
Die Stufe, die bestimmt, was ein **Spieler** an Fragen tun darf: Spieler, Autor, Reviewer oder Admin. Alle außer Admin ergeben sich automatisch aus Erfahrung und **Annahmequote**. Admins vergeben Admin von Hand und können außerdem zum Reviewer ernennen.
_Avoid_: Level (das ist der XP-Fortschritt), Rang

**Elo**:
Die Spielstärke eines **Spielers**, verändert durch jede beendete **Partie** mit Ergebnis ([ADR 0006](docs/adr/0006-jede-partie-zaehlt-fuer-elo.md)).
_Avoid_: Rating, Punkte

**Serie**:
Die Zahl der Tage in Folge, an denen ein **Spieler** selbst mindestens eine Antwort gewählt hat, ob richtig oder falsch; ein Zeitablauf zählt nicht, und ob dabei eine **Partie** endet, spielt keine Rolle. Ein Tag, den ein **Schutztag** überbrückt, unterbricht die Serie nicht und verlängert sie nicht.
_Avoid_: Streak (im Text für Nutzer)

**Schutztag**:
Ein verdienter Vorrat, der einen verpassten Tag der **Serie** von selbst überbrückt.
_Avoid_: Joker, Streak-Freeze, Schutzfrist (die gehört zu **Meldungen**)

**Flamme**:
Das Zeichen am Avatar für eine lange **Serie**; es erscheint von selbst, ist für andere sichtbar und verschwindet, wenn die Serie reißt.
_Avoid_: Emblem, Abzeichen

**Rahmen**:
Ein Schmuck um den Avatar, den ein **Spieler** ab einem bestimmten Level selbst wählen kann.
_Avoid_: Emblem, Rang

**Freischaltung**:
Ein Teil des Avatars (Zubehör oder **Rahmen**), das erst ab einem bestimmten Level wählbar ist. Rein schmückend.
_Avoid_: Belohnung, Abzeichen

**Medaille**:
Die bildschirmfüllende Anzeige eines neu erreichten Levels, je Level und Konto einmal. Die Stufen der **Meisterschaft** heißen nicht Medaillen.

**Meisterschaft**:
Bronze, Silber oder Gold eines **Spielers** in einer **Kategorie**, nach der Zahl seiner richtigen Antworten und gewonnenen **Schätzfragen** dort; falsche Antworten nehmen nichts davon weg. Jede Stufe bringt einmal XP.
_Avoid_: Level, Rang

## Fragen pflegen

**Aktuelle Frage**:
Eine von KI aus Nachrichtenquellen erzeugte Frage zu einem Ereignis der letzten Wochen, gespielt in der **Kategorie** „Aktuelles“. Nach sechs Wochen ist sie **abgelaufen**; sie geht nicht in eine andere Kategorie über.
_Avoid_: News-Frage, Newsfrage, aktuelles Thema

**Wochenausgabe**:
Die Fragen der **Kategorie** „Aktuelles“ für eine Woche, in einer Datei, die nach dem Datum ihrer Woche heißt. Die Datenbank übernimmt jede Wochenausgabe genau einmal; danach pflegt man ihre Fragen wie alle anderen.
_Avoid_: Paket, Charge, Import

**Abgelaufen**:
Der Zustand einer **aktuellen Frage** nach ihren sechs Wochen. Mit **gesperrt** hat er nichts zu tun: Er folgt aus dem Alter, nicht aus **Meldungen**.
_Avoid_: veraltet (das ist ein Grund einer **Meldung**), archiviert

**Beitrag**:
Eine eingereichte neue Frage oder **Korrektur**, über die ein Reviewer entscheidet.
_Avoid_: Einreichung, Contribution, Vorschlag

**Korrektur**:
Ein **Beitrag**, der eine bestehende Frage ändern will.
_Avoid_: Edit, Änderungsvorschlag

**Fassung**:
Ein Stand von Text, Antworten und richtiger Antwort einer Frage; jede angenommene **Korrektur** ergibt eine neue. In einer **Runde** gilt die Fassung vom Zeitpunkt der **Kategorie**-Wahl, auch wenn danach eine **Korrektur** angenommen wird.
_Avoid_: Revision (im Text für Nutzer)

**Zurückgezogen**:
Der Ausgang eines **Beitrags**, den sein Autor (als Admin) selbst entfernt hat; das ist keine Ablehnung und zählt nicht zur **Annahmequote**.
_Avoid_: abgelehnt (für diesen Fall)

**Annahmequote**:
Der Anteil angenommener an allen entschiedenen **Beiträgen** eines **Spielers**; zurückgezogene zählen nicht.
_Avoid_: Erfolgsquote

**Vier-Augen-Prinzip**:
Niemand entscheidet als Reviewer über den eigenen **Beitrag**.
_Avoid_: Selbstfreigabe (als erlaubter Fall)

**Meldung**:
Der Hinweis eines **Spielers**, dass eine Frage falsch, veraltet, unklar oder anstößig ist, auf Wunsch mit einem Kommentar; pro **Spieler** und Frage zählt eine; ist sie durch Freigabe oder Korrektur erledigt, kann er die Frage erneut melden. Ein **Spieler** kann höchstens 10 Fragen in 24 Stunden melden.
_Avoid_: Report, Beschwerde, Flag

**Gewicht**:
Wie stark eine **Meldung** zählt: registrierte **Spieler** mehr als **Gäste**, **Gäste** mit wenigen **Partien** gar nicht.
_Avoid_: Punkte, Score

**Gesperrt**:
Der Zustand einer Frage, deren **Meldungen** zusammen die Sperrschwelle erreicht haben; sie kommt bis zur Prüfung nicht mehr in **Partien**. **Meldungen** sperren nie so viel, dass eine **Kategorie** nicht mehr **spielbar** ist.
_Avoid_: deaktiviert, blockiert

**Schutzfrist**:
Die Zeit nach dem Aufheben einer Sperre, in der neue **Meldungen** die Frage nicht erneut **sperren**.
_Avoid_: Sperrfrist, Karenz

## Auswertung

**Trefferquote**:
Der Anteil richtiger an allen gegebenen Antworten, für eine **Fassung**, eine Frage, eine **Kategorie** oder einen **Spieler**; ein Zeitablauf zählt als falsche Antwort. **Schätzfragen** haben keine. Antworten in abgebrochenen **Partien** zählen für den **Spieler** nicht.
Wie schwer eine Frage ist, zeigt allein ihre Trefferquote; eine angegebene Schwierigkeit gibt es nicht.
_Avoid_: Erfolgsquote, Lösungsquote, Korrektquote, Schwierigkeitsgrad

**Bilanz**:
Siege, Niederlagen und Unentschieden eines **Spielers** gegen einen bestimmten Gegner über alle beendeten **Partien**.
_Avoid_: Head-to-Head, Duellstatistik

**Siegquote**:
Der Anteil gewonnener an allen beendeten **Partien** eines **Spielers**; eine **Aufgabe** zählt als Niederlage dessen, der aufgegeben hat, ein Unentschieden weder als Sieg noch als Niederlage.
_Avoid_: Gewinnrate, Winrate, Erfolgsquote

**Trennschärfe**:
Wie deutlich **Spieler** mit hohem **Elo** eine Frage öfter richtig beantworten als **Spieler** mit niedrigem; eine Frage ohne Trennschärfe prüft eher Glück als Wissen.
_Avoid_: Diskriminierung, Güte

**Band**:
Die Einordnung einer Frage nach der **Trefferquote** ihrer aktuellen **Fassung**: leicht, mittel oder schwer; Fragen mit zu wenigen Antworten sind mittel. Jede **Runde** bekommt eine Frage aus jedem Band.
_Avoid_: Schwierigkeit, Stufe, Level, Fach
