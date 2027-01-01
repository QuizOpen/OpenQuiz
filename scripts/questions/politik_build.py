"""Erzeugt de-politik.json und en-politik.json: Grundgesetz und Staatsorgane, Wahlen, EU und internationale
Organisationen, Parlamente anderer Länder, politische Begriffe und gesellschaftliche Meilensteine.

    python3 -I scripts/questions/politik_build.py data/questions
    python3 -I scripts/questions/politik_build.py verify <ablage>

Bewusst ohne Amtsinhaber, Mitgliederzahlen und andere Angaben, die sich bald ändern können.
Fragen, die es in einer anderen Datei derselben Sprache schon gibt, lässt das Skript weg und nennt sie.

`verify` lädt zu jeder Frage den angegebenen Wikipedia-Artikel in die Ablage und zeigt den Satz, der zur Lösung am
besten passt. Ein Präfix `en:` meint die englische Wikipedia, sonst die deutsche. „FEHLT“ heißt: Die Lösung steht
nicht wörtlich im Artikel und wird von Hand geprüft.
"""
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from own_common import toks, write

Q = []  # (de, en) = (frage, richtig, [3 falsch]); None: nur in der anderen Sprache
ARTICLES = []  # Beleg je Eintrag in Q


def both(article, de_q, de_right, de_wrong, en_q, en_right, en_wrong):
    ARTICLES.append(article)
    Q.append(((de_q, de_right, de_wrong), (en_q, en_right, en_wrong)))


def only_de(article, q, right, wrong):
    ARTICLES.append(article)
    Q.append(((q, right, wrong), None))


def only_en(article, q, right, wrong):
    ARTICLES.append(article)
    Q.append((None, (q, right, wrong)))


# ---------------------------------------------------------------- Grundgesetz
only_de('Grundgesetz für die Bundesrepublik Deutschland',
        'An welchem Tag wurde das Grundgesetz für die Bundesrepublik Deutschland verkündet?', '23. Mai 1949',
        ['8. Mai 1945', '7. Oktober 1949', '20. Juni 1948'])
only_de('Artikel 3 des Grundgesetzes für die Bundesrepublik Deutschland',
        'Welcher Artikel des Grundgesetzes legt fest, dass Männer und Frauen gleichberechtigt sind?', 'Artikel 3',
        ['Artikel 6', 'Artikel 12', 'Artikel 20'])
only_de('Artikel 5 des Grundgesetzes für die Bundesrepublik Deutschland',
        'Welcher Artikel des Grundgesetzes schützt die Meinungs- und Pressefreiheit?', 'Artikel 5',
        ['Artikel 4', 'Artikel 8', 'Artikel 10'])
only_de('Artikel 4 des Grundgesetzes für die Bundesrepublik Deutschland',
        'Welche Freiheit schützt Artikel 4 des Grundgesetzes?', 'Glaubens- und Gewissensfreiheit',
        ['Berufsfreiheit', 'Versammlungsfreiheit', 'Freizügigkeit'])
only_de('Artikel 8 des Grundgesetzes für die Bundesrepublik Deutschland',
        'Welches Grundrecht garantiert Artikel 8 des Grundgesetzes?', 'Versammlungsfreiheit',
        ['Pressefreiheit', 'Briefgeheimnis', 'Eigentumsgarantie'])
only_de('Ewigkeitsklausel',
        'Wie nennt man die Regel in Artikel 79 des Grundgesetzes, die bestimmte Grundsätze jeder Änderung entzieht?',
        'Ewigkeitsklausel', ['Notstandsklausel', 'Öffnungsklausel', 'Härtefallklausel'])
only_de('Volkssouveränität',
        'Von wem geht laut Artikel 20 des Grundgesetzes alle Staatsgewalt aus?', 'Vom Volke',
        ['Vom Bundestag', 'Vom Bundespräsidenten', 'Von den Ländern'])

# ---------------------------------------------------------------- Bundestag, Wahlen, Regierung
both('Konstruktives Misstrauensvotum',
     'Wie heißt das Verfahren, mit dem der Bundestag den Kanzler nur stürzen kann, indem er einen Nachfolger wählt?',
     'Konstruktives Misstrauensvotum', ['Vertrauensfrage', 'Vermittlungsverfahren', 'Organstreitverfahren'],
     'What is the German procedure called that removes a chancellor only by electing a successor at the same time?',
     'Constructive vote of no confidence', ['Motion of confidence', 'Impeachment', 'Recall election'])
only_de('Richtlinienkompetenz',
        'Wer bestimmt laut Grundgesetz die Richtlinien der Politik der Bundesregierung?', 'Der Bundeskanzler',
        ['Der Bundespräsident', 'Der Bundestagspräsident', 'Der Koalitionsausschuss'])
only_de('Bundespräsident (Deutschland)',
        'Wer vertritt den Bundespräsidenten, wenn dieser verhindert ist?', 'Der Präsident des Bundesrates',
        ['Der Bundeskanzler', 'Der Bundestagspräsident', 'Der Präsident des Bundesverfassungsgerichts'])
only_de('Bundestagswahl',
        'Wen wählt man in Deutschland bei der Bundestagswahl mit der Erststimme?', 'Eine Person im eigenen Wahlkreis',
        ['Die Landesliste einer Partei', 'Den Bundeskanzler', 'Die Mitglieder des Bundesrates'])
only_de('Hammelsprung',
        'Wie heißt das Abstimmungsverfahren im Bundestag, bei dem die Abgeordneten durch verschiedene Türen den Saal betreten?',
        'Hammelsprung', ['Bocksprung', 'Rösselsprung', 'Türöffnerverfahren'])
both('Fraktion (Bundestag)',
     'Wie nennt man den Zusammenschluss der Abgeordneten einer Partei in einem Parlament?', 'Fraktion',
     ['Sektion', 'Kabinett', 'Präsidium'],
     'In European parliaments, what is the bloc of members belonging to one party usually called?',
     'Parliamentary group', ['Cabinet', 'Electoral college', 'Praesidium'])
only_de('Abgeordnetenentschädigung',
        'Wie nennt man umgangssprachlich die Bezüge der Bundestagsabgeordneten?', 'Diäten',
        ['Tantiemen', 'Gagen', 'Apanagen'])
both('Politische Immunität',
     'Wie heißt der Schutz, durch den Abgeordnete nur mit Zustimmung des Parlaments strafrechtlich verfolgt werden dürfen?',
     'Immunität', ['Amnestie', 'Asyl', 'Begnadigung'],
     'What is the protection called that shields members of parliament from prosecution without parliament\'s consent?',
     'Immunity', ['Amnesty', 'Asylum', 'Pardon'])
only_de('Vermittlungsausschuss',
        'Welches Gremium soll bei Gesetzen einen Kompromiss zwischen Bundestag und Bundesrat finden?',
        'Vermittlungsausschuss', ['Ältestenrat', 'Koalitionsausschuss', 'Gemeinsamer Ausschuss'])
only_de('Wehrbeauftragter des Deutschen Bundestages',
        'An wen im Bundestag können sich Soldatinnen und Soldaten der Bundeswehr direkt wenden?',
        'An die Wehrbeauftragte oder den Wehrbeauftragten',
        ['An den Bundesratspräsidenten', 'An den Bundesrechnungshof', 'An die Bundesversammlung'])
both('Frauenwahlrecht',
     'In welchem Jahr konnten Frauen in Deutschland erstmals an einer reichsweiten Wahl teilnehmen?', '1919',
     ['1871', '1933', '1949'],
     'In which year could women in Germany first vote in a national election?', '1919', ['1871', '1933', '1949'])

# ---------------------------------------------------------------- Bundesrat und Länder
only_de('Bundesrat (Deutschland)',
        'Wie viele Stimmen haben die bevölkerungsreichsten Bundesländer jeweils im Bundesrat?', '6',
        ['4', '8', '16'])
only_de('Bundesrat (Deutschland)',
        'Wie viele Stimmen hat jedes Bundesland im Bundesrat mindestens?', '3', ['1', '2', '4'])
only_de('Regierender Bürgermeister von Berlin',
        'Welchen Titel trägt die Person an der Spitze der Berliner Landesregierung?', 'Regierender Bürgermeister',
        ['Oberbürgermeister', 'Ministerpräsident', 'Erster Bürgermeister'])
only_de('Hamburgische Bürgerschaft',
        'Wie heißt das Landesparlament von Hamburg?', 'Bürgerschaft',
        ['Abgeordnetenhaus', 'Senat', 'Landtag'])
only_de('Abgeordnetenhaus von Berlin',
        'Wie heißt das Landesparlament von Berlin?', 'Abgeordnetenhaus',
        ['Bürgerschaft', 'Senat', 'Stadtverordnetenversammlung'])
only_de('Kulturhoheit der Länder',
        'Welcher Politikbereich ist in Deutschland vor allem Sache der Bundesländer?', 'Schulwesen',
        ['Verteidigung', 'Auswärtige Beziehungen', 'Währung'])

# ---------------------------------------------------------------- Gerichte und Behörden
only_de('Bundesverfassungsgericht',
        'Wie viele Richterinnen und Richter hat das Bundesverfassungsgericht?', '16', ['8', '12', '9'])
only_de('Bundesverfassungsgericht',
        'Wie lange dauert die Amtszeit am Bundesverfassungsgericht?', '12 Jahre',
        ['5 Jahre', '8 Jahre', 'Auf Lebenszeit'])
only_de('Bundesverfassungsgericht',
        'Wer wählt die Richterinnen und Richter des Bundesverfassungsgerichts?', 'Je zur Hälfte Bundestag und Bundesrat',
        ['Allein der Bundestag', 'Die Bundesversammlung', 'Die Bundesregierung'])
only_de('Bundesarbeitsgericht',
        'In welcher Stadt hat das Bundesarbeitsgericht seinen Sitz?', 'Erfurt', ['Kassel', 'Leipzig', 'Karlsruhe'])
only_de('Bundesverwaltungsgericht (Deutschland)',
        'In welcher Stadt hat das Bundesverwaltungsgericht seinen Sitz?', 'Leipzig', ['Berlin', 'Kassel', 'München'])
only_de('Bundessozialgericht',
        'In welcher Stadt hat das Bundessozialgericht seinen Sitz?', 'Kassel', ['Erfurt', 'Bonn', 'Koblenz'])
only_de('Bundesfinanzhof',
        'In welcher Stadt hat der Bundesfinanzhof, das höchste deutsche Steuergericht, seinen Sitz?', 'München',
        ['Frankfurt am Main', 'Bonn', 'Karlsruhe'])
only_de('Statistisches Bundesamt',
        'In welcher Stadt hat das Statistische Bundesamt seinen Hauptsitz?', 'Wiesbaden', ['Bonn', 'Nürnberg', 'Mainz'])
only_de('Bundesagentur für Arbeit',
        'In welcher Stadt hat die Bundesagentur für Arbeit ihren Sitz?', 'Nürnberg', ['Berlin', 'Bonn', 'Fürth'])
only_de('Umweltbundesamt (Deutschland)',
        'In welcher Stadt hat das Umweltbundesamt seinen Hauptsitz?', 'Dessau-Roßlau', ['Freiburg', 'Bonn', 'Potsdam'])
only_de('Kraftfahrt-Bundesamt',
        'In welcher Stadt führt das Kraftfahrt-Bundesamt das Punkteregister für Verkehrssünder?', 'Flensburg',
        ['Wolfsburg', 'Bonn', 'Stuttgart'])
only_de('Bundesnachrichtendienst',
        'Wie heißt der Auslandsnachrichtendienst der Bundesrepublik Deutschland?', 'Bundesnachrichtendienst',
        ['Bundesamt für Verfassungsschutz', 'Militärischer Abschirmdienst', 'Bundeskriminalamt'])
only_de('Bundesrechnungshof',
        'Welche Behörde prüft, ob der Bund mit seinem Geld wirtschaftlich und ordnungsgemäß umgeht?',
        'Bundesrechnungshof', ['Bundeskartellamt', 'Bundesfinanzhof', 'Bundeszentralamt für Steuern'])
only_de('Bundeskartellamt',
        'Welche Behörde kann in Deutschland Firmenfusionen untersagen, die den Wettbewerb gefährden?',
        'Bundeskartellamt', ['Bundesrechnungshof', 'Bundesnetzagentur', 'Gewerbeaufsichtsamt'])
only_de('Deutsche Bundesbank',
        'Wie heißt die Zentralbank der Bundesrepublik Deutschland?', 'Deutsche Bundesbank',
        ['Deutsche Bank', 'KfW', 'Commerzbank'])

# ---------------------------------------------------------------- Soziales und Arbeit
both('Otto von Bismarck',
     'Unter welchem Reichskanzler wurde in Deutschland die gesetzliche Sozialversicherung eingeführt?',
     'Otto von Bismarck', ['Gustav Stresemann', 'Leo von Caprivi', 'Friedrich Ebert'],
     'Which German chancellor introduced the first national social insurance system in the 1880s?',
     'Otto von Bismarck', ['Gustav Stresemann', 'Leo von Caprivi', 'Konrad Adenauer'])
only_de('Pflegeversicherung (Deutschland)',
        'Welcher Zweig der gesetzlichen Sozialversicherung kam in Deutschland erst 1995 hinzu?', 'Pflegeversicherung',
        ['Arbeitslosenversicherung', 'Unfallversicherung', 'Rentenversicherung'])
only_de('Umlageverfahren',
        'Wie heißt das Prinzip, bei dem die Beiträge der heute Arbeitenden die heutigen Renten finanzieren?',
        'Umlageverfahren', ['Kapitaldeckungsverfahren', 'Lastschriftverfahren', 'Splittingverfahren'])
only_de('Tarifautonomie',
        'Wie nennt man das Recht von Gewerkschaften und Arbeitgebern, Löhne ohne staatliche Eingriffe auszuhandeln?',
        'Tarifautonomie', ['Mitbestimmung', 'Vertragsfreiheit', 'Koalitionszwang'])
only_de('Betriebsrat',
        'Wie heißt die gewählte Vertretung der Arbeitnehmer in einem privaten Betrieb?', 'Betriebsrat',
        ['Aufsichtsrat', 'Personalrat', 'Vorstand'])
only_de('IG Metall',
        'Welche Gewerkschaft vertritt in Deutschland die Beschäftigten der Autoindustrie?', 'IG Metall',
        ['ver.di', 'IG BCE', 'GEW'])
only_de('Gewerkschaft Erziehung und Wissenschaft',
        'Welche deutsche Gewerkschaft organisiert vor allem Lehrkräfte und Erzieherinnen?', 'GEW',
        ['NGG', 'EVG', 'IG BAU'])
only_en('en:Strike action',
        'What is it called when employees jointly stop working to enforce their demands?', 'Strike',
        ['Lockout', 'Boycott', 'Sabbatical'])
only_de('Mindestlohn',
        'In welchem Jahr wurde in Deutschland der allgemeine gesetzliche Mindestlohn eingeführt?', '2015',
        ['2005', '2010', '2018'])
only_de('Wehrpflicht in Deutschland',
        'In welchem Jahr wurde in Deutschland die allgemeine Wehrpflicht in Friedenszeiten ausgesetzt?', '2011',
        ['1999', '2005', '2015'])
only_de('Gleichgeschlechtliche Ehe',
        'In welchem Jahr wurde in Deutschland die „Ehe für alle“ eingeführt?', '2017', ['2001', '2009', '2021'])
only_de('Atomausstieg',
        'In welchem Jahr gingen in Deutschland die letzten drei Atomkraftwerke vom Netz?', '2023',
        ['2011', '2019', '2025'])

# ---------------------------------------------------------------- Deutsche Geschichte der Demokratie
only_de('Frankfurter Nationalversammlung',
        'In welchem Gebäude tagte ab 1848 das erste gesamtdeutsche Parlament?', 'Frankfurter Paulskirche',
        ['Reichstagsgebäude', 'Hambacher Schloss', 'Wartburg'])
only_de('Weimarer Verfassung',
        'Nach welcher Stadt ist die erste demokratische deutsche Republik benannt?', 'Weimar',
        ['Jena', 'Erfurt', 'Potsdam'])
both('Montagsdemonstrationen 1989/1990 in der DDR',
     'In welcher Stadt begannen 1989 die Montagsdemonstrationen der DDR?', 'Leipzig',
     ['Dresden', 'Ost-Berlin', 'Rostock'],
     'In which city did the Monday demonstrations against the East German government begin in 1989?', 'Leipzig',
     ['Dresden', 'East Berlin', 'Rostock'])
only_de('Volkskammer',
        'Wie hieß das Parlament der DDR?', 'Volkskammer', ['Volkstag', 'Staatsrat', 'Nationalrat'])
only_de('Sozialistische Einheitspartei Deutschlands',
        'Welche Partei regierte die DDR?', 'SED', ['KPD', 'NDPD', 'LDPD'])

# ---------------------------------------------------------------- Europäische Union
both('Europäische Kommission',
     'Welches EU-Organ hat in der Regel das alleinige Recht, neue Gesetze vorzuschlagen?', 'Europäische Kommission',
     ['Europäisches Parlament', 'Europäischer Rat', 'Europäischer Gerichtshof'],
     'Which EU institution usually has the sole right to propose new legislation?', 'European Commission',
     ['European Parliament', 'European Council', 'Court of Justice'])
both('Europawahl',
     'Alle wie viele Jahre wird das Europäische Parlament gewählt?', 'Alle 5 Jahre',
     ['Alle 4 Jahre', 'Alle 6 Jahre', 'Alle 7 Jahre'],
     'How often are elections to the European Parliament held?', 'Every 5 years',
     ['Every 4 years', 'Every 6 years', 'Every 7 years'])
both('Europawahl 1979',
     'In welchem Jahr wurde das Europäische Parlament erstmals direkt gewählt?', '1979', ['1957', '1992', '1999'],
     'In which year was the European Parliament first directly elected?', '1979', ['1957', '1992', '1999'])
both('Rat der Europäischen Union',
     'Wie lange hat ein Mitgliedstaat den Vorsitz im Rat der Europäischen Union?', 'Sechs Monate',
     ['Drei Monate', 'Ein Jahr', 'Zweieinhalb Jahre'],
     'How long does each member state hold the presidency of the Council of the EU?', 'Six months',
     ['Three months', 'One year', 'Two and a half years'])
both('Europahymne',
     'Welche Melodie dient als Europahymne?', 'Ode an die Freude',
     ['Die Moldau', 'Der Walzer „An der schönen blauen Donau“', 'Der Triumphmarsch aus „Aida“'],
     'Which melody serves as the anthem of Europe?', 'Ode to Joy',
     ['The Blue Danube', 'Land of Hope and Glory', 'The Triumphal March from Aida'])
both('Europatag',
     'An welchem Tag wird der Europatag der Europäischen Union gefeiert?', '9. Mai', ['1. Mai', '5. Mai', '8. Mai'],
     'On which date is Europe Day of the European Union celebrated?', '9 May', ['1 May', '5 May', '8 May'])
both('Euro',
     'In welchem Jahr kamen die Euro-Münzen und -Scheine in den Umlauf?', '2002', ['1999', '2000', '2004'],
     'In which year did euro coins and banknotes enter circulation?', '2002', ['1999', '2000', '2004'])
both('EU-Austritt des Vereinigten Königreichs',
     'In welchem Jahr stimmten die Briten in einem Referendum für den Austritt aus der EU?', '2016',
     ['2014', '2018', '2020'],
     'In which year did the British vote in a referendum to leave the EU?', '2016', ['2014', '2018', '2020'])
both('Europäische Bürgerinitiative',
     'Wie viele Unterschriften braucht eine Europäische Bürgerinitiative mindestens?', 'Eine Million',
     ['100.000', '500.000', 'Zehn Millionen'],
     'How many signatures does a European Citizens\' Initiative need at least?', 'One million',
     ['100,000', '500,000', 'Ten million'])
both('Europarat',
     'Zu welcher Organisation gehört der Europäische Gerichtshof für Menschenrechte?', 'Europarat',
     ['Europäische Union', 'OSZE', 'Vereinte Nationen'],
     'The European Court of Human Rights belongs to which organisation?', 'Council of Europe',
     ['European Union', 'OSCE', 'United Nations'])
both('Europol',
     'Wie heißt die Polizeibehörde der Europäischen Union?', 'Europol', ['Interpol', 'Frontex', 'Eurojust'],
     'What is the law enforcement agency of the European Union called?', 'Europol', ['Interpol', 'Frontex', 'Eurojust'])
both('Frontex',
     'Welche EU-Agentur ist für den Schutz der Außengrenzen zuständig?', 'Frontex', ['Europol', 'Eurostat', 'Eurojust'],
     'Which EU agency is responsible for protecting the external borders?', 'Frontex', ['Europol', 'Eurostat', 'Eurojust'])
both('Eurostat',
     'Wie heißt das Statistikamt der Europäischen Union?', 'Eurostat', ['Eurobarometer', 'Euratom', 'Eurojust'],
     'What is the statistical office of the European Union called?', 'Eurostat', ['Eurobarometer', 'Euratom', 'Eurojust'])

# ---------------------------------------------------------------- Internationale Organisationen
both('Internationaler Gerichtshof',
     'In welcher Stadt hat der Internationale Gerichtshof der Vereinten Nationen seinen Sitz?', 'Den Haag',
     ['Genf', 'New York', 'Wien'],
     'In which city is the International Court of Justice based?', 'The Hague', ['Geneva', 'New York', 'Vienna'])
both('Internationale Atomenergie-Organisation',
     'Wo hat die Internationale Atomenergie-Organisation ihren Sitz?', 'Wien', ['Genf', 'Paris', 'Den Haag'],
     'Where is the International Atomic Energy Agency headquartered?', 'Vienna', ['Geneva', 'Paris', 'The Hague'])
both('UNESCO',
     'In welcher Stadt hat die UNESCO ihren Hauptsitz?', 'Paris', ['Rom', 'Genf', 'London'],
     'In which city is the headquarters of UNESCO?', 'Paris', ['Rome', 'Geneva', 'London'])
both('Ernährungs- und Landwirtschaftsorganisation der Vereinten Nationen',
     'In welcher Stadt sitzt die Welternährungsorganisation FAO?', 'Rom', ['Nairobi', 'Genf', 'Brüssel'],
     'In which city is the UN Food and Agriculture Organization (FAO) based?', 'Rome', ['Nairobi', 'Geneva', 'Brussels'])
both('Umweltprogramm der Vereinten Nationen',
     'In welcher afrikanischen Stadt hat das UN-Umweltprogramm seinen Hauptsitz?', 'Nairobi',
     ['Addis Abeba', 'Kairo', 'Kapstadt'],
     'In which African city is the UN Environment Programme headquartered?', 'Nairobi',
     ['Addis Ababa', 'Cairo', 'Cape Town'])
both('Internationaler Währungsfonds',
     'Wofür steht die Abkürzung IWF?', 'Internationaler Währungsfonds',
     ['Internationales Wirtschaftsforum', 'Internationaler Wohlfahrtsfonds', 'Internationale Wettbewerbsförderung'],
     'What does the abbreviation IMF stand for?', 'International Monetary Fund',
     ['International Market Forum', 'International Money Federation', 'Institute for Monetary Finance'])
both('UNICEF',
     'Welches UN-Werk setzt sich vor allem für Kinder ein?', 'UNICEF', ['UNHCR', 'UNIDO', 'UNESCO'],
     'Which UN agency focuses mainly on children?', 'UNICEF', ['UNHCR', 'UNIDO', 'UNESCO'])
both('Hoher Flüchtlingskommissar der Vereinten Nationen',
     'Um wen kümmert sich das UN-Hilfswerk UNHCR vor allem?', 'Flüchtlinge', ['Kinder', 'Kranke', 'Landwirte'],
     'Whom does the UN agency UNHCR primarily protect?', 'Refugees', ['Children', 'Patients', 'Farmers'])
both('Sicherheitsrat der Vereinten Nationen',
     'Wie viele Staaten sitzen insgesamt im UN-Sicherheitsrat?', '15', ['5', '10', '20'],
     'How many states sit on the UN Security Council in total?', '15', ['5', '10', '20'])
both('Allgemeine Erklärung der Menschenrechte',
     'In welchem Jahr verkündeten die Vereinten Nationen die Allgemeine Erklärung der Menschenrechte?', '1948',
     ['1945', '1951', '1966'],
     'In which year did the UN proclaim the Universal Declaration of Human Rights?', '1948', ['1945', '1951', '1966'])
both('Charta der Vereinten Nationen',
     'In welcher Stadt wurde 1945 die Charta der Vereinten Nationen unterzeichnet?', 'San Francisco',
     ['New York', 'Genf', 'Jalta'],
     'In which city was the Charter of the United Nations signed in 1945?', 'San Francisco',
     ['New York', 'Geneva', 'Yalta'])
both('Bündnisfall',
     'Welcher Artikel des NATO-Vertrags regelt den Bündnisfall?', 'Artikel 5', ['Artikel 1', 'Artikel 10', 'Artikel 51'],
     'Which article of the North Atlantic Treaty contains the collective defence clause?', 'Article 5',
     ['Article 1', 'Article 10', 'Article 51'])
both('Montreal-Protokoll',
     'Was soll das Montrealer Protokoll von 1987 schützen?', 'Die Ozonschicht', ['Die Regenwälder', 'Die Antarktis', 'Die Meere'],
     'What is the 1987 Montreal Protocol designed to protect?', 'The ozone layer',
     ['Rainforests', 'Antarctica', 'The oceans'])
both('Übereinkommen von Paris',
     'In welchem Jahr wurde das Pariser Klimaabkommen beschlossen?', '2015', ['1997', '2009', '2019'],
     'In which year was the Paris Agreement on climate change adopted?', '2015', ['1997', '2009', '2019'])
both('BRICS-Staaten',
     'Für welches Land steht das „B“ in der Abkürzung BRICS?', 'Brasilien', ['Belgien', 'Bangladesch', 'Bolivien'],
     'Which country does the "B" in BRICS stand for?', 'Brazil', ['Belgium', 'Bangladesh', 'Bolivia'])
both('G7',
     'Welches dieser Länder gehört nicht zur G7?', 'China', ['Kanada', 'Italien', 'Japan'],
     'Which of these countries is not a member of the G7?', 'China', ['Canada', 'Italy', 'Japan'])

# ---------------------------------------------------------------- Zivilgesellschaft
both('Henry Dunant',
     'Wer gab den Anstoß zur Gründung des Roten Kreuzes?', 'Henry Dunant',
     ['Florence Nightingale', 'Albert Schweitzer', 'Alfred Nobel'],
     'Whose initiative led to the founding of the Red Cross?', 'Henry Dunant',
     ['Florence Nightingale', 'Albert Schweitzer', 'Alfred Nobel'])
both('Amnesty International',
     'Welche Organisation setzt sich seit 1961 weltweit für politische Gefangene und Menschenrechte ein?',
     'Amnesty International', ['Greenpeace', 'Transparency International', 'Oxfam'],
     'Which organisation has campaigned for political prisoners and human rights since 1961?',
     'Amnesty International', ['Greenpeace', 'Transparency International', 'Oxfam'])
both('Transparency International',
     'Gegen welches Übel kämpft die Organisation Transparency International?', 'Korruption',
     ['Hunger', 'Landminen', 'Kinderarbeit'],
     'What does the organisation Transparency International fight?', 'Corruption', ['Hunger', 'Landmines', 'Child labour'])
both('Reporter ohne Grenzen',
     'Welche Organisation veröffentlicht jährlich eine Rangliste der Pressefreiheit?', 'Reporter ohne Grenzen',
     ['Ärzte ohne Grenzen', 'Human Rights Watch', 'Transparency International'],
     'Which organisation publishes the annual World Press Freedom Index?', 'Reporters Without Borders',
     ['Doctors Without Borders', 'Human Rights Watch', 'Transparency International'])
only_de('Deutscher Presserat',
        'Welches Gremium wacht in Deutschland über den Pressekodex?', 'Deutscher Presserat',
        ['Bundesnetzagentur', 'Rundfunkrat', 'Deutscher Ethikrat'])
both('Fridays for Future',
     'Mit wessen Schulstreik begann 2018 die Bewegung „Fridays for Future“?', 'Greta Thunberg',
     ['Luisa Neubauer', 'Malala Yousafzai', 'Vanessa Nakate'],
     'Whose school strike started the Fridays for Future movement in 2018?', 'Greta Thunberg',
     ['Luisa Neubauer', 'Malala Yousafzai', 'Vanessa Nakate'])
both('Malala Yousafzai',
     'Für welches Anliegen wurde Malala Yousafzai weltbekannt?', 'Bildung für Mädchen',
     ['Klimaschutz', 'Abrüstung', 'Tierschutz'],
     'What cause made Malala Yousafzai world famous?', 'Education for girls',
     ['Climate protection', 'Disarmament', 'Animal welfare'])
both('Martin Luther King',
     'Wer hielt 1963 die Rede mit den Worten „I have a dream“?', 'Martin Luther King',
     ['Malcolm X', 'John F. Kennedy', 'Nelson Mandela'],
     'Who delivered the "I have a dream" speech in 1963?', 'Martin Luther King',
     ['Malcolm X', 'John F. Kennedy', 'Nelson Mandela'])
both('Salzmarsch',
     'Wer führte 1930 in Indien den Salzmarsch an?', 'Mahatma Gandhi', ['Jawaharlal Nehru', 'B. R. Ambedkar', 'Subhas Chandra Bose'],
     'Who led the Salt March in India in 1930?', 'Mahatma Gandhi', ['Jawaharlal Nehru', 'B. R. Ambedkar', 'Subhas Chandra Bose'])
both('Solidarność',
     'Wer führte in Polen die Gewerkschaft Solidarność an?', 'Lech Wałęsa',
     ['Wojciech Jaruzelski', 'Václav Havel', 'Tadeusz Mazowiecki'],
     'Who led the Polish trade union Solidarity?', 'Lech Wałęsa',
     ['Wojciech Jaruzelski', 'Václav Havel', 'Tadeusz Mazowiecki'])
both('Apartheid',
     'Wie hieß die staatliche Politik der Rassentrennung in Südafrika?', 'Apartheid', ['Segregation', 'Ghetto', 'Kolonat'],
     'What was the official policy of racial segregation in South Africa called?', 'Apartheid',
     ['Jim Crow', 'Partition', 'Ostracism'])
both('Frauenwahlrecht',
     'Welches Land führte 1893 als erstes das nationale Frauenwahlrecht ein?', 'Neuseeland',
     ['Finnland', 'Schweden', 'USA'],
     'Which country was the first to give women the national vote, in 1893?', 'New Zealand',
     ['Finland', 'Sweden', 'United States'])
both('Frauenstimmrecht in der Schweiz',
     'In welchem Jahr erhielten Frauen in der Schweiz das Stimmrecht auf Bundesebene?', '1971', ['1919', '1945', '1990'],
     'In which year did Swiss women gain the right to vote in federal elections?', '1971', ['1919', '1945', '1990'])

# ---------------------------------------------------------------- Österreich und Schweiz
both('Nationalrat (Österreich)',
     'Wie heißt die direkt gewählte Kammer des österreichischen Parlaments?', 'Nationalrat',
     ['Bundesrat', 'Reichsrat', 'Landtag'],
     'What is the directly elected chamber of the Austrian parliament called?', 'National Council',
     ['Federal Council', 'Imperial Council', 'Diet'])
both('Bundespräsident (Österreich)',
     'Für wie viele Jahre wird der österreichische Bundespräsident gewählt?', '6', ['4', '5', '7'],
     'For how many years is the Austrian Federal President elected?', '6', ['4', '5', '7'])
both('Bundesrat (Schweiz)',
     'Wie viele Mitglieder hat die Schweizer Regierung, der Bundesrat?', '7', ['5', '9', '26'],
     'How many members does the Swiss government, the Federal Council, have?', '7', ['5', '9', '26'])
both('Eidgenössische Volksinitiative',
     'Wie viele Unterschriften braucht in der Schweiz eine Volksinitiative zur Änderung der Bundesverfassung?', '100.000',
     ['10.000', '50.000', '500.000'],
     'How many signatures does a Swiss popular initiative to amend the federal constitution require?', '100,000',
     ['10,000', '50,000', '500,000'])
only_de('Landsgemeinde',
        'Wie heißt die Versammlung, in der in Glarus und Appenzell Innerrhoden unter freiem Himmel abgestimmt wird?',
        'Landsgemeinde', ['Tagsatzung', 'Allmende', 'Ständerat'])
only_de('Österreichischer Staatsvertrag',
        'In welchem Jahr unterzeichnete Österreich den Staatsvertrag, der das Land wieder souverän machte?', '1955',
        ['1945', '1949', '1961'])

# ---------------------------------------------------------------- Parlamente und Systeme anderer Länder
both('Knesset',
     'Wie heißt das Parlament Israels?', 'Knesset', ['Madschlis', 'Sanhedrin', 'Sejm'],
     'What is the parliament of Israel called?', 'Knesset', ['Majlis', 'Sanhedrin', 'Sejm'])
both('Storting',
     'Wie heißt das Parlament Norwegens?', 'Storting', ['Folketing', 'Riksdag', 'Althing'],
     'What is the parliament of Norway called?', 'Storting', ['Folketing', 'Riksdag', 'Althing'])
both('Folketing',
     'In welchem Land heißt das Parlament „Folketing“?', 'Dänemark', ['Schweden', 'Finnland', 'Island'],
     'In which country is the parliament called the "Folketing"?', 'Denmark', ['Sweden', 'Finland', 'Iceland'])
both('Althing',
     'Welches Land nennt sein Parlament „Althing“, dessen Wurzeln bis ins Jahr 930 reichen?', 'Island',
     ['Irland', 'Norwegen', 'Estland'],
     'Which country\'s parliament, the "Althing", traces its roots back to the year 930?', 'Iceland',
     ['Ireland', 'Norway', 'Estonia'])
both('Cortes Generales',
     'In welchem Land heißt das Parlament „Cortes Generales“?', 'Spanien', ['Portugal', 'Mexiko', 'Argentinien'],
     'In which country is the parliament called the "Cortes Generales"?', 'Spain', ['Portugal', 'Mexico', 'Argentina'])
both('Dáil Éireann',
     'In welchem Land heißt das Unterhaus „Dáil Éireann“?', 'Irland', ['Island', 'Schottland', 'Wales'],
     'In which country is the lower house called "Dáil Éireann"?', 'Ireland', ['Iceland', 'Scotland', 'Wales'])
both('Kongress der Vereinigten Staaten',
     'Aus welchen zwei Kammern besteht der US-Kongress?', 'Senat und Repräsentantenhaus',
     ['Oberhaus und Unterhaus', 'Senat und Nationalversammlung', 'Bundesrat und Repräsentantenhaus'],
     'Which two chambers make up the United States Congress?', 'Senate and House of Representatives',
     ['House of Lords and House of Commons', 'Senate and National Assembly', 'Senate and Supreme Court'])
both('Senat der Vereinigten Staaten',
     'Wie viele Senatoren entsendet jeder US-Bundesstaat in den Senat?', '2', ['1', '3', '4'],
     'How many senators does each US state send to the Senate?', '2', ['1', '3', '4'])
both('Electoral College',
     'Wie viele Stimmen im Wahlleutekollegium braucht man mindestens, um US-Präsident zu werden?', '270',
     ['218', '301', '538'],
     'How many electoral votes are needed to win the US presidency?', '270', ['218', '301', '538'])
both('Oberster Gerichtshof der Vereinigten Staaten',
     'Wie viele Richterinnen und Richter hat der Oberste Gerichtshof der USA?', '9', ['7', '11', '12'],
     'How many justices sit on the Supreme Court of the United States?', '9', ['7', '11', '12'])
both('22. Zusatzartikel zur Verfassung der Vereinigten Staaten',
     'Wie oft darf eine Person höchstens zum US-Präsidenten gewählt werden?', 'Zweimal',
     ['Einmal', 'Dreimal', 'Unbegrenzt oft'],
     'How many times can a person be elected President of the United States at most?', 'Twice',
     ['Once', 'Three times', 'There is no limit'])
both('Nationaler Volkskongress',
     'Wie heißt das Parlament der Volksrepublik China?', 'Nationaler Volkskongress',
     ['Oberster Sowjet', 'Volkskammer', 'Zentralkomitee'],
     'What is the legislature of the People\'s Republic of China called?', 'National People\'s Congress',
     ['Supreme Soviet', 'Legislative Yuan', 'Central Committee'])
both('Élysée-Palast',
     'Wie heißt der Amtssitz des französischen Staatspräsidenten?', 'Élysée-Palast',
     ['Schloss Versailles', 'Palais Bourbon', 'Hôtel Matignon'],
     'What is the official residence of the French President called?', 'Élysée Palace',
     ['Palace of Versailles', 'Palais Bourbon', 'Hôtel Matignon'])
both('Quirinalspalast',
     'Wie heißt der Palast in Rom, in dem der italienische Staatspräsident residiert?', 'Quirinalspalast',
     ['Lateranpalast', 'Palazzo Chigi', 'Palazzo Madama'],
     'What is the palace in Rome where the Italian President resides called?', 'Quirinal Palace',
     ['Lateran Palace', 'Palazzo Chigi', 'Palazzo Madama'])
only_en('en:Speaker of the House of Commons (United Kingdom)',
        'What is the presiding officer of the British House of Commons called?', 'Speaker',
        ['Lord Chancellor', 'Chief Whip', 'Black Rod'])
only_en('en:Magna Carta',
        'Which document did King John of England agree to in 1215?', 'Magna Carta',
        ['Bill of Rights', 'Domesday Book', 'Petition of Right'])
only_en('en:United States Bill of Rights',
        'What are the first ten amendments to the US Constitution called?', 'Bill of Rights',
        ['Articles of Confederation', 'Federalist Papers', 'Declaration of Independence'])
only_en('en:First Amendment to the United States Constitution',
        'Which amendment to the US Constitution protects freedom of speech?', 'First Amendment',
        ['Second Amendment', 'Fifth Amendment', 'Fourteenth Amendment'])

# ---------------------------------------------------------------- Politische Begriffe
both('Legislative',
     'Wie nennt man die gesetzgebende Gewalt im Staat?', 'Legislative', ['Exekutive', 'Judikative', 'Administrative'],
     'What is the law-making branch of government called?', 'Legislature', ['Executive', 'Judiciary', 'Bureaucracy'])
both('Judikative',
     'Welche Staatsgewalt bilden die Gerichte?', 'Judikative', ['Legislative', 'Exekutive', 'Prärogative'],
     'Which branch of government do the courts form?', 'Judiciary', ['Legislature', 'Executive', 'Civil service'])
both('Charles de Secondat, Baron de Montesquieu',
     'Welcher französische Denker prägte die Lehre von der Gewaltenteilung in drei Gewalten?', 'Montesquieu',
     ['Voltaire', 'Rousseau', 'Descartes'],
     'Which French thinker is famous for the theory of the separation of powers into three branches?', 'Montesquieu',
     ['Voltaire', 'Rousseau', 'Descartes'])
both('Leviathan (Thomas Hobbes)',
     'Wer schrieb das staatstheoretische Werk „Leviathan“?', 'Thomas Hobbes', ['John Locke', 'David Hume', 'Francis Bacon'],
     'Who wrote the political treatise "Leviathan"?', 'Thomas Hobbes', ['John Locke', 'David Hume', 'Francis Bacon'])
both('Niccolò Machiavelli',
     'Wer schrieb die politische Schrift „Der Fürst“?', 'Niccolò Machiavelli',
     ['Dante Alighieri', 'Thomas Morus', 'Erasmus von Rotterdam'],
     'Who wrote the political treatise "The Prince"?', 'Niccolò Machiavelli',
     ['Dante Alighieri', 'Thomas More', 'Erasmus of Rotterdam'])
both('Manifest der Kommunistischen Partei',
     'Wer verfasste gemeinsam mit Karl Marx das „Kommunistische Manifest“?', 'Friedrich Engels',
     ['Ferdinand Lassalle', 'August Bebel', 'Wladimir Lenin'],
     'Who co-wrote "The Communist Manifesto" with Karl Marx?', 'Friedrich Engels',
     ['Ferdinand Lassalle', 'Mikhail Bakunin', 'Vladimir Lenin'])
both('Lobbyismus',
     'Wie nennt man den Versuch von Interessenvertretern, Einfluss auf die Politik zu nehmen?', 'Lobbyismus',
     ['Populismus', 'Nepotismus', 'Protektionismus'],
     'What is the attempt by interest groups to influence politicians called?', 'Lobbying',
     ['Filibustering', 'Gerrymandering', 'Canvassing'])
both('Filibuster',
     'Wie nennt man das Verschleppen einer Abstimmung durch endlose Reden?', 'Filibuster',
     ['Veto', 'Quorum', 'Hammelsprung'],
     'What is the tactic of delaying a vote with endless speeches called?', 'Filibuster', ['Veto', 'Quorum', 'Caucus'])
both('Gerrymandering',
     'Wie nennt man das gezielte Zuschneiden von Wahlkreisen zum Vorteil einer Partei?', 'Gerrymandering',
     ['Filibustern', 'Panaschieren', 'Kumulieren'],
     'What is the redrawing of electoral districts to favour one party called?', 'Gerrymandering',
     ['Filibustering', 'Apportionment', 'Caucusing'])
both('Quorum',
     'Wie nennt man die Mindestzahl an Stimmen oder Anwesenden, die für einen gültigen Beschluss nötig ist?', 'Quorum',
     ['Proporz', 'Plenum', 'Kontingent'],
     'What is the minimum number of members or votes required for a valid decision called?', 'Quorum',
     ['Plurality', 'Plenum', 'Ballot'])
both('Koalition',
     'Wie heißt ein Bündnis von Parteien, die gemeinsam regieren?', 'Koalition', ['Fusion', 'Fraktion', 'Opposition'],
     'What is an alliance of parties that govern together called?', 'Coalition', ['Merger', 'Caucus', 'Opposition'])
both('Nepotismus',
     'Wie nennt man die Bevorzugung von Verwandten bei der Vergabe von Ämtern?', 'Nepotismus',
     ['Chauvinismus', 'Klientelismus', 'Paternalismus'],
     'What is favouring relatives when handing out jobs or offices called?', 'Nepotism',
     ['Chauvinism', 'Patronage', 'Paternalism'])
both('Theokratie',
     'Wie heißt eine Staatsform, in der die Herrschaft religiös begründet wird und Geistliche regieren?', 'Theokratie',
     ['Technokratie', 'Timokratie', 'Aristokratie'],
     'What is a system of government in which religious leaders rule in the name of a god called?', 'Theocracy',
     ['Technocracy', 'Timocracy', 'Aristocracy'])
both('Oligarchie',
     'Wie nennt man die Herrschaft einer kleinen Gruppe?', 'Oligarchie', ['Monarchie', 'Anarchie', 'Ochlokratie'],
     'What is rule by a small group called?', 'Oligarchy', ['Monarchy', 'Anarchy', 'Ochlocracy'])
both('Demokratie',
     'Was bedeutet das griechische Wort „Demokratie“ wörtlich?', 'Herrschaft des Volkes',
     ['Herrschaft der Besten', 'Herrschaft der Wenigen', 'Herrschaft des Gesetzes'],
     'What does the Greek word "democracy" literally mean?', 'Rule by the people',
     ['Rule by the best', 'Rule by the few', 'Rule of law'])
both('Subsidiarität',
     'Nach welchem Prinzip soll eine höhere Ebene nur regeln, was die untere nicht selbst leisten kann?',
     'Subsidiaritätsprinzip', ['Solidaritätsprinzip', 'Verursacherprinzip', 'Mehrheitsprinzip'],
     'Which principle says that matters should be handled at the lowest level able to deal with them?', 'Subsidiarity',
     ['Solidarity', 'Precaution', 'Proportionality'])
both('Embargo',
     'Wie nennt man ein staatliches Verbot, mit einem bestimmten Land Handel zu treiben?', 'Embargo',
     ['Moratorium', 'Ultimatum', 'Protektorat'],
     'What is an official ban on trade with a particular country called?', 'Embargo',
     ['Moratorium', 'Ultimatum', 'Tariff'])
both('Amnestie',
     'Wie nennt man einen gesetzlichen Straferlass für eine ganze Gruppe von Tätern?', 'Amnestie',
     ['Begnadigung', 'Revision', 'Bewährung'],
     'What is a general pardon granted by law to a whole group of offenders called?', 'Amnesty',
     ['Probation', 'Appeal', 'Parole'])
both('Bruttoinlandsprodukt',
     'Wofür steht die Abkürzung BIP?', 'Bruttoinlandsprodukt',
     ['Bundesinvestitionsprogramm', 'Bruttoindustrieproduktion', 'Binnenmarkt-Index der Preise'],
     'What does the abbreviation GDP stand for?', 'Gross domestic product',
     ['General development plan', 'Government debt percentage', 'Global distribution of prices'])
both('Inflation',
     'Wie nennt man einen anhaltenden Anstieg des allgemeinen Preisniveaus?', 'Inflation',
     ['Deflation', 'Rezession', 'Devisenbewirtschaftung'],
     'What is a sustained rise in the general price level called?', 'Inflation', ['Deflation', 'Recession', 'Devaluation'])
both('Referendum',
     'Wie nennt man eine Abstimmung, in der die Bürger direkt über eine Sachfrage entscheiden?', 'Referendum',
     ['Primärwahl', 'Kooptation', 'Akklamation'],
     'What is a direct vote by citizens on a specific issue called?', 'Referendum',
     ['Primary', 'Co-optation', 'Acclamation'])


def article_text(cache, article):
    lang, title = ('en', article[3:]) if article.startswith('en:') else ('de', article)
    path = os.path.join(cache, f'{lang}-{re.sub(r"[^A-Za-z0-9]+", "_", title)}.json')
    if not os.path.exists(path):
        params = {'action': 'query', 'prop': 'extracts', 'explaintext': 1, 'redirects': 1, 'titles': title, 'format': 'json'}
        req = urllib.request.Request(f'https://{lang}.wikipedia.org/w/api.php?{urllib.parse.urlencode(params)}',
                                     headers={'User-Agent': 'quiz-factcheck/1.0'})
        for attempt in range(5):
            try:
                with urllib.request.urlopen(req, timeout=30) as r:
                    data = r.read()
                break
            except OSError:
                if attempt == 4:
                    raise
                time.sleep(10 * (attempt + 1))
        with open(path, 'wb') as f:
            f.write(data)
        time.sleep(1)
    with open(path, encoding='utf-8') as f:
        return next(iter(json.load(f)['query']['pages'].values())).get('extract', '')


def verify(cache):
    os.makedirs(cache, exist_ok=True)
    for (de, en), article in zip(Q, ARTICLES):
        q = en if article.startswith('en:') else de
        text = article_text(cache, article)
        if not text:
            print(f'KEIN ARTIKEL {article}')
            continue
        # Bei Fragen wie „Welches Land …?“ reicht auch ein Fragewort als Anker, die Lösung steht dann im Titel
        sentences = [s.strip() for s in re.split(r'(?<=[.!?]) (?=[A-ZÄÖÜ„])|\n+', text) if s.strip()]
        hits = [s for s in sentences if q[1].lower() in s.lower()]
        mark = '' if hits else 'FEHLT '
        words = toks(q[0]) | toks(q[1])
        best = max(hits or sentences, key=lambda s: len(words & toks(s)))
        print(f'{mark}{q[0]} = {q[1]}\n    {best[:220]}')


def main():
    if sys.argv[1] == 'verify':
        verify(sys.argv[2])
        return
    write(sys.argv[1], Q, 'politik', 'politik',
          ('OpenQuiz-Projekt (eigene Fragen zu Politik & Gesellschaft)', 'OpenQuiz project (original politics and society questions)'),
          COVERED, DISTINCT)


# Inhaltlich schon vorhanden, nur anders gefragt (das erkennt der Wortvergleich nicht)
COVERED = {
    'In welchem Jahr kamen die Euro-Münzen und -Scheine in den Umlauf?',
}
assert COVERED <= {q[0] for pair in Q for q in pair if q}, COVERED
# Gleiche Antwort und ähnliche Wörter, aber eine andere Frage
DISTINCT = {
    'Wo hat die Internationale Atomenergie-Organisation ihren Sitz?',
    'In which year did euro coins and banknotes enter circulation?',
    'How many times can a person be elected President of the United States at most?',
}
assert DISTINCT <= {q[0] for pair in Q for q in pair if q}, DISTINCT

if __name__ == '__main__':
    main()
