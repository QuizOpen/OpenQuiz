# Das Bilderrätsel zeigt Wappen und Markenlogos

Aufgenommen sind die Wappen des Bundes, der 16 Länder und von 19 anderen Staaten sowie 138 Markenlogos. Beides ist auch bei gemeinfreier Bilddatei rechtlich nicht frei: Wappen sind Hoheitszeichen, Logos meist Marken. Ein Quiz benennt mit ihnen nur, wem sie gehören, und erweckt keinen amtlichen Anschein und keine Verbindung zum Markeninhaber. Ein Restrisiko bleibt und ist bewusst in Kauf genommen (Dezember 2026). Das ist eine eigene Recherche, keine Rechtsberatung; ein Gerichtsurteil zu Quizspielen wurde nicht gefunden.

## Rechtslage bei Wappen

- **Bund und Länder:** Unbefugtes Benutzen ist eine Ordnungswidrigkeit ([§ 124 OWiG](https://www.gesetze-im-internet.de/owig_1968/__124.html)), nur bei Vorsatz und mit höchstens 1.000 € Geldbuße. „Unbefugt“ heißt nach den [Wissenschaftlichen Diensten des Bundestags](https://www.bundestag.de/resource/blob/425788/68f09b09ea9c583eac2a4ae12ef5c896/WD-7-071-16-pdf-data.pdf), dass der Anschein amtlicher Benutzung entstehen kann. Daneben regeln die Länder die Verwendung selbst: Bayern, Berlin und Brandenburg erlauben die Abbildung für Unterricht und staatsbürgerliche Bildung jedermann, [Nordrhein-Westfalen](https://recht.nrw.de/system/files/pdf/state-law-and-regulations/2026/01/16/706a7a/2026-01-16-verordnung-ueber-die-fuehrung-des-lande.pdf) nennt nur künstlerische, kunstgewerbliche, heraldische und wissenschaftliche Zwecke. Ob ein Quizspiel darunter fällt, ist offen; die übrigen Länder sind nicht am Gesetzestext geprüft.
- **Österreich:** Die Abbildung des Bundeswappens ist zulässig, solange sie keine Berechtigung vortäuscht und dem Ansehen nicht schadet ([§ 7 Wappengesetz](https://www.jusline.at/gesetz/wapg/paragraf/7)).
- **Schweiz:** Wappen darf nur das Gemeinwesen selbst gebrauchen; die Ausnahme für Nachschlagewerke und wissenschaftliche Werke deckt ein Spiel kaum ([Art. 8 WSchG](https://www.droit-bilingue.ch/de-en/2/23/232.21-8-11.html)).
- **Gemeinden:** Die Stadt kann nach dem Namensrecht Unterlassung verlangen ([BGH, I ZR 235/99](https://lexetius.com/2002,1269)); in Bayern braucht jede Verwendung durch Dritte eine [Genehmigung](https://www.gesetze-bayern.de/Content/Document/BayGO-4).
- **Andere Staaten:** Die deutschen Bußgeldvorschriften erfassen sie nicht. Ihr eigenes Recht ist nicht geprüft.

## Rechtslage bei Logos

- **Marke:** Verboten ist die Benutzung für eigene Waren und Dienste ([§ 14 MarkenG](https://www.gesetze-im-internet.de/markeng/__14.html)). Die Frage „Zu welcher Marke gehört dieses Logo?“ verweist auf die Marke selbst ([§ 23 MarkenG](https://www.gesetze-im-internet.de/markeng/__23.html)).
- **Urheberrecht:** Gezeichnete Logos können geschützte Werke sein, und ein Quiz ist kein Zitat ([§ 51 UrhG](https://www.gesetze-im-internet.de/urhg/__51.html)). Schlichte Zeichen erreichen die Schöpfungshöhe meist nicht.

## Regeln für die Auswahl

- Wappen: nur Bund, deutsche Länder und Staaten; keine Schweiz, keine Gemeinden, Kantone oder Regionen anderer Staaten. Keine Wappen, die den Staatsnamen zeigen.
- Logos: nur schlichte Zeichen ohne Markennamen (Anfangsbuchstaben und Kürzel wie das G von Google oder das Ps von Photoshop sind erlaubt, nicht aber Buchstaben, unter denen die Marke selbst bekannt ist, wie VW oder BMW) mit gemeinfreier Datei auf Commons. Keine Figuren und Illustrationen, keine Vereinswappen, nicht das Rote Kreuz und nicht die Olympischen Ringe (eigene Verbote).
- Falsche Antworten zu Logos: aus derselben Branche wie die richtige (Gruppen in `scripts/questions/data/logos.txt`). Hat eine Branche zu wenige Logos, stehen dort weitere Marken, die nur als falsche Antwort vorkommen. Wo die automatische Wahl zu leicht oder strittig ist, sind die drei Antworten dort von Hand festgelegt.

## Folgen

- Weder Wappen noch Logos gehören in App-Icon, Store-Grafiken, Screenshots oder Videos: Die [Play-Richtlinie gegen Identitätsmissbrauch](https://support.google.com/googleplay/android-developer/answer/9888374) nennt ein Staatsemblem als Beispiel für einen Verstoß, und die [Richtlinie zum geistigen Eigentum](https://support.google.com/googleplay/android-developer/answer/9888072) verbietet Markenverletzungen.
- Die Lizenzen des Projekts gelten nicht für die Zeichen selbst; Marken bleiben bei ihren Inhabern, und wer selbst betreibt, liefert sie mit aus.
- Widerspricht ein Berechtigter, sperrt die App die Frage sofort; die Datei zu entfernen braucht ein Release mit Migration, und in der Git-Historie bleibt sie.
- Logos ändern sich. Ein veraltetes wird wie ein falsches Bild ersetzt ([ADR 0008](0008-bilder-im-repository.md)).
