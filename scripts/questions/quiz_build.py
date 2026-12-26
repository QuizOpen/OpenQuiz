# Eigene Quizfragen (Geografie, Chemie, Film, Musik, Literatur u. a.), von Hand ausgewählt und gegen Daten geprüft.
# Aufruf: python3 -I scripts/questions/quiz_build.py data/questions
# Schreibt de-quiz.json und en-quiz.json. Wiederkehrende Fragetypen entstehen aus Tabellen; Grenzfragen werden gegen
# die Nachbarlisten unten geprüft, damit richtige und falsche Antworten nicht versehentlich vertauscht sind.
import json, os, re, sys

out = sys.argv[1]
Q = []  # (kategorie, de|None, en|None); de/en = (frage, richtig, [falsch, falsch, falsch])


def add(cat, de=None, en=None):
    Q.append((cat, de, en))


def years(c, i, lo=1930, hi=2025):
    """Drei falsche Jahre mit mindestens 3 Jahren Abstand zum richtigen; das Muster wechselt von Frage zu Frage."""
    patterns = [(-6, -3, 4), (-3, 3, 6), (-4, 4, 7), (-7, -3, 3), (3, 6, 9), (-9, -5, -3), (-5, 4, 8), (-4, 3, 5)]
    for k in range(len(patterns)):
        p = patterns[(i + k) % len(patterns)]
        ys = [c + d for d in p]
        if all(lo <= y <= hi for y in ys):
            return [str(y) for y in ys]
    raise ValueError(c)


# ---------------------------------------------------------------- Geografie: Nachbarländer
NEIGH = {
    'Deutschland': ['Dänemark', 'Polen', 'Tschechien', 'Österreich', 'Schweiz', 'Frankreich', 'Luxemburg', 'Belgien', 'Niederlande'],
    'Frankreich': ['Belgien', 'Luxemburg', 'Deutschland', 'Schweiz', 'Italien', 'Monaco', 'Spanien', 'Andorra'],  # Festland; Übersee (Guayana) nie in Antwortlisten
    'Italien': ['Frankreich', 'Schweiz', 'Österreich', 'Slowenien', 'San Marino', 'Vatikanstadt'],
    'Österreich': ['Deutschland', 'Tschechien', 'Slowakei', 'Ungarn', 'Slowenien', 'Italien', 'Schweiz', 'Liechtenstein'],
    'Schweiz': ['Deutschland', 'Frankreich', 'Italien', 'Österreich', 'Liechtenstein'],
    'Polen': ['Deutschland', 'Tschechien', 'Slowakei', 'Ukraine', 'Belarus', 'Litauen', 'Russland'],
    'Tschechien': ['Deutschland', 'Polen', 'Slowakei', 'Österreich'],
    'Ungarn': ['Österreich', 'Slowakei', 'Ukraine', 'Rumänien', 'Serbien', 'Kroatien', 'Slowenien'],
    'Slowakei': ['Tschechien', 'Polen', 'Ukraine', 'Ungarn', 'Österreich'],
    'Ukraine': ['Polen', 'Slowakei', 'Ungarn', 'Rumänien', 'Moldau', 'Belarus', 'Russland'],
    'Türkei': ['Griechenland', 'Bulgarien', 'Georgien', 'Armenien', 'Aserbaidschan', 'Iran', 'Irak', 'Syrien'],
    'Iran': ['Armenien', 'Aserbaidschan', 'Turkmenistan', 'Afghanistan', 'Pakistan', 'Irak', 'Türkei'],
    'Russland': ['Norwegen', 'Finnland', 'Estland', 'Lettland', 'Litauen', 'Polen', 'Belarus', 'Ukraine', 'Georgien', 'Aserbaidschan', 'Kasachstan', 'China', 'Mongolei', 'Nordkorea'],
    'China': ['Russland', 'Mongolei', 'Nordkorea', 'Vietnam', 'Laos', 'Myanmar', 'Indien', 'Bhutan', 'Nepal', 'Pakistan', 'Afghanistan', 'Tadschikistan', 'Kirgisistan', 'Kasachstan'],
    'Indien': ['Pakistan', 'China', 'Nepal', 'Bhutan', 'Bangladesch', 'Myanmar'],
    'Brasilien': ['Uruguay', 'Argentinien', 'Paraguay', 'Bolivien', 'Peru', 'Kolumbien', 'Venezuela', 'Guyana', 'Suriname'],  # Festland; Übersee (Guayana) nie in Antwortlisten
    'Argentinien': ['Chile', 'Bolivien', 'Paraguay', 'Brasilien', 'Uruguay'],
    'Kolumbien': ['Venezuela', 'Brasilien', 'Peru', 'Ecuador', 'Panama'],
    'Kasachstan': ['Russland', 'China', 'Kirgisistan', 'Usbekistan', 'Turkmenistan'],
    'Kenia': ['Somalia', 'Äthiopien', 'Südsudan', 'Uganda', 'Tansania'],
    'Südafrika': ['Namibia', 'Botswana', 'Simbabwe', 'Mosambik', 'Eswatini', 'Lesotho'],
    'Thailand': ['Myanmar', 'Laos', 'Kambodscha', 'Malaysia'],
    'Tansania': ['Kenia', 'Uganda', 'Ruanda', 'Burundi', 'Demokratische Republik Kongo', 'Sambia', 'Malawi', 'Mosambik'],
    'Norwegen': ['Schweden', 'Finnland', 'Russland'],
    'Belgien': ['Niederlande', 'Deutschland', 'Luxemburg', 'Frankreich'],
    'Griechenland': ['Albanien', 'Nordmazedonien', 'Bulgarien', 'Türkei'],
    'Vietnam': ['China', 'Laos', 'Kambodscha'],
    'Paraguay': ['Bolivien', 'Brasilien', 'Argentinien'],
    'Saudi-Arabien': ['Jordanien', 'Irak', 'Kuwait', 'Katar', 'Vereinigte Arabische Emirate', 'Oman', 'Jemen'],
    'Demokratische Republik Kongo': ['Republik Kongo', 'Zentralafrikanische Republik', 'Südsudan', 'Uganda', 'Ruanda', 'Burundi', 'Tansania', 'Sambia', 'Angola'],
    'Äthiopien': ['Eritrea', 'Dschibuti', 'Somalia', 'Kenia', 'Südsudan', 'Sudan'],
}
# Name im Satz (Nominativ, Akkusativ) und englischer Name mit Artikel, wo einer nötig ist
ART = {'Türkei': 'die Türkei', 'Schweiz': 'die Schweiz', 'Ukraine': 'die Ukraine', 'Slowakei': 'die Slowakei',
       'Demokratische Republik Kongo': 'die Demokratische Republik Kongo'}
ART_NOM = {'Iran': 'der Iran'}
ART_ACC = {'Iran': 'den Iran'}
EN = {'Deutschland': 'Germany', 'Frankreich': 'France', 'Italien': 'Italy', 'Österreich': 'Austria', 'Schweiz': 'Switzerland',
      'Polen': 'Poland', 'Tschechien': 'Czechia', 'Ungarn': 'Hungary', 'Slowakei': 'Slovakia', 'Ukraine': 'Ukraine',
      'Türkei': 'Turkey', 'Iran': 'Iran', 'Russland': 'Russia', 'China': 'China', 'Indien': 'India', 'Brasilien': 'Brazil',
      'Argentinien': 'Argentina', 'Kolumbien': 'Colombia', 'Kasachstan': 'Kazakhstan', 'Kenia': 'Kenya', 'Südafrika': 'South Africa',
      'Thailand': 'Thailand', 'Tansania': 'Tanzania', 'Norwegen': 'Norway', 'Belgien': 'Belgium', 'Griechenland': 'Greece',
      'Vietnam': 'Vietnam', 'Paraguay': 'Paraguay', 'Saudi-Arabien': 'Saudi Arabia', 'Demokratische Republik Kongo': 'Democratic Republic of the Congo',
      'Äthiopien': 'Ethiopia', 'Dänemark': 'Denmark', 'Luxemburg': 'Luxembourg', 'Niederlande': 'Netherlands',
      'Monaco': 'Monaco', 'Spanien': 'Spain', 'Andorra': 'Andorra', 'Slowenien': 'Slovenia', 'San Marino': 'San Marino',
      'Vatikanstadt': 'Vatican City', 'Liechtenstein': 'Liechtenstein', 'Belarus': 'Belarus', 'Litauen': 'Lithuania', 'Rumänien': 'Romania',
      'Serbien': 'Serbia', 'Kroatien': 'Croatia', 'Moldau': 'Moldova', 'Bulgarien': 'Bulgaria', 'Georgien': 'Georgia', 'Armenien': 'Armenia',
      'Aserbaidschan': 'Azerbaijan', 'Irak': 'Iraq', 'Syrien': 'Syria', 'Turkmenistan': 'Turkmenistan', 'Afghanistan': 'Afghanistan',
      'Pakistan': 'Pakistan', 'Finnland': 'Finland', 'Estland': 'Estonia', 'Lettland': 'Latvia', 'Mongolei': 'Mongolia',
      'Nordkorea': 'North Korea', 'Laos': 'Laos', 'Myanmar': 'Myanmar', 'Bhutan': 'Bhutan', 'Nepal': 'Nepal', 'Tadschikistan': 'Tajikistan',
      'Kirgisistan': 'Kyrgyzstan', 'Bangladesch': 'Bangladesh', 'Uruguay': 'Uruguay', 'Bolivien': 'Bolivia', 'Peru': 'Peru',
      'Venezuela': 'Venezuela', 'Guyana': 'Guyana', 'Suriname': 'Suriname', 'Chile': 'Chile', 'Ecuador': 'Ecuador', 'Panama': 'Panama',
      'Usbekistan': 'Uzbekistan', 'Somalia': 'Somalia', 'Südsudan': 'South Sudan', 'Uganda': 'Uganda', 'Namibia': 'Namibia',
      'Botswana': 'Botswana', 'Simbabwe': 'Zimbabwe', 'Mosambik': 'Mozambique', 'Eswatini': 'Eswatini', 'Lesotho': 'Lesotho',
      'Kambodscha': 'Cambodia', 'Malaysia': 'Malaysia', 'Ruanda': 'Rwanda', 'Burundi': 'Burundi', 'Sambia': 'Zambia', 'Malawi': 'Malawi',
      'Schweden': 'Sweden', 'Albanien': 'Albania', 'Nordmazedonien': 'North Macedonia', 'Jordanien': 'Jordan', 'Kuwait': 'Kuwait',
      'Katar': 'Qatar', 'Vereinigte Arabische Emirate': 'United Arab Emirates', 'Oman': 'Oman', 'Jemen': 'Yemen',
      'Republik Kongo': 'Republic of the Congo', 'Zentralafrikanische Republik': 'Central African Republic', 'Angola': 'Angola',
      'Eritrea': 'Eritrea', 'Dschibuti': 'Djibouti', 'Sudan': 'Sudan', 'Libyen': 'Libya', 'Ägypten': 'Egypt', 'Tunesien': 'Tunisia',
      'Algerien': 'Algeria', 'Japan': 'Japan', 'Südkorea': 'South Korea', 'Sri Lanka': 'Sri Lanka', 'Tschad': 'Chad', 'Kuba': 'Cuba',
      'Mexiko': 'Mexico', 'Kanada': 'Canada', 'Israel': 'Israel', 'Libanon': 'Lebanon', 'Portugal': 'Portugal', 'Ghana': 'Ghana',
      'Kamerun': 'Cameroon', 'Nigeria': 'Nigeria', 'Indonesien': 'Indonesia', 'Costa Rica': 'Costa Rica'}
EN_THE = {'Netherlands', 'United Arab Emirates', 'Central African Republic', 'Democratic Republic of the Congo', 'Republic of the Congo'}


def en_the(de):
    n = EN[de]
    return 'the ' + n if n in EN_THE else n


def de_nom(c):
    return ART_NOM.get(c) or ART.get(c) or c


def de_acc(c):
    return ART_ACC.get(c) or ART.get(c) or c


def num_wrong(c, override=None):
    if override:
        return [str(x) for x in override]
    cand = [c - 2, c + 2, c + 4, c - 4, c + 3, c - 3, c + 6]
    ok = [x for x in cand if x >= 1 and abs(x - c) >= 2]
    return [str(x) for x in ok[:3]]


# Anzahl der Nachbarländer (nur Staaten mit eindeutiger Zählung; falsche Antworten mit mindestens einer Zahl Abstand)
COUNT = [  # Land, falsche Zahlen (None = automatisch)
    ('Österreich', None), ('Schweiz', None), ('Italien', None), ('Polen', None), ('Tschechien', None), ('Ungarn', [5, 9, 11]),
    ('Russland', [10, 12, 18]), ('China', [10, 12, 18]), ('Türkei', [6, 10, 12]), ('Ukraine', [5, 9, 11]), ('Iran', [5, 9, 11]),
    ('Kasachstan', [3, 7, 9]), ('Argentinien', [3, 7, 9]), ('Südafrika', [4, 8, 10]), ('Saudi-Arabien', [5, 9, 11]),
    ('Demokratische Republik Kongo', [6, 7, 11]), ('Kolumbien', [3, 7, 9]), ('Vietnam', [1, 5, 7]), ('Thailand', [2, 6, 8]),
    ('Tansania', [5, 10, 12]), ('Paraguay', [1, 5, 7]), ('Äthiopien', [4, 8, 10]), ('Belgien', [2, 6, 8]), ('Griechenland', [2, 6, 8]),
]
for c, w in COUNT:
    n = len(NEIGH[c])
    wr = num_wrong(n, w)
    assert all(abs(int(x) - n) >= 2 for x in wr) and len(set(wr)) == 3, c
    add('geografie',
        (f'Mit wie vielen Ländern hat {de_nom(c)} eine Landgrenze?', str(n), wr),
        (f'How many countries does {en_the(c)} share a land border with?', str(n), wr))

# (Land, richtig, [3 andere]) – positiv: richtig grenzt an Land, die anderen nicht; negativ: richtig grenzt nicht, die anderen schon
BORDER_YES = [
    ('Österreich', 'Slowenien', ['Kroatien', 'Polen', 'Frankreich']),
    ('Ungarn', 'Serbien', ['Bulgarien', 'Polen', 'Tschechien']),
    ('Tschechien', 'Slowakei', ['Ungarn', 'Slowenien', 'Litauen']),
    ('Türkei', 'Georgien', ['Russland', 'Libanon', 'Jordanien']),
    ('Iran', 'Turkmenistan', ['Usbekistan', 'Kasachstan', 'Saudi-Arabien']),
    ('Russland', 'Nordkorea', ['Japan', 'Südkorea', 'Vietnam']),
    ('China', 'Bhutan', ['Thailand', 'Kambodscha', 'Bangladesch']),
    ('Brasilien', 'Suriname', ['Chile', 'Ecuador', 'Panama']),
    ('Argentinien', 'Bolivien', ['Peru', 'Ecuador', 'Kolumbien']),
    ('Kenia', 'Südsudan', ['Sudan', 'Ruanda', 'Malawi']),
    ('Südafrika', 'Eswatini', ['Angola', 'Sambia', 'Malawi']),
    ('Thailand', 'Laos', ['Vietnam', 'China', 'Indonesien']),
    ('Indien', 'Bhutan', ['Thailand', 'Sri Lanka', 'Iran']),
    ('Deutschland', 'Luxemburg', ['Italien', 'Ungarn', 'Slowakei']),
    ('Ukraine', 'Moldau', ['Bulgarien', 'Litauen', 'Estland']),
    ('Polen', 'Litauen', ['Lettland', 'Ungarn', 'Österreich']),
]
BORDER_NO = [
    ('Deutschland', 'Italien', ['Polen', 'Belgien', 'Dänemark']),
    ('Frankreich', 'Portugal', ['Spanien', 'Italien', 'Belgien']),
    ('Italien', 'Deutschland', ['Slowenien', 'Österreich', 'Schweiz']),
    ('Schweiz', 'Luxemburg', ['Liechtenstein', 'Österreich', 'Frankreich']),
    ('Russland', 'Schweden', ['Norwegen', 'Finnland', 'Estland']),
    ('China', 'Thailand', ['Laos', 'Myanmar', 'Vietnam']),
    ('Indien', 'Sri Lanka', ['Nepal', 'Bhutan', 'Bangladesch']),
    ('Türkei', 'Libanon', ['Irak', 'Syrien', 'Iran']),
    ('Brasilien', 'Chile', ['Bolivien', 'Peru', 'Venezuela']),
    ('Argentinien', 'Peru', ['Chile', 'Bolivien', 'Paraguay']),
    ('Kasachstan', 'Tadschikistan', ['Usbekistan', 'Kirgisistan', 'Turkmenistan']),
    ('Ungarn', 'Tschechien', ['Österreich', 'Rumänien', 'Slowenien']),
    ('Kolumbien', 'Bolivien', ['Peru', 'Ecuador', 'Panama']),
    ('Südafrika', 'Sambia', ['Botswana', 'Lesotho', 'Namibia']),
    ('Iran', 'Saudi-Arabien', ['Irak', 'Armenien', 'Pakistan']),
    ('Thailand', 'Vietnam', ['Kambodscha', 'Malaysia', 'Laos']),
    ('Tansania', 'Äthiopien', ['Kenia', 'Malawi', 'Sambia']),
    ('Ukraine', 'Bulgarien', ['Moldau', 'Slowakei', 'Rumänien']),
    ('Norwegen', 'Dänemark', ['Schweden', 'Finnland', 'Russland']),
]
for c, right, others in BORDER_YES:
    assert right in NEIGH[c] and not any(o in NEIGH[c] for o in others), ('ja', c)
    add('geografie',
        (f'Welches dieser Länder grenzt an {de_acc(c)}?', right, others),
        (f'Which of these countries borders {en_the(c)}?', EN[right], [EN[o] for o in others]))
for c, right, others in BORDER_NO:
    assert right not in NEIGH[c] and all(o in NEIGH[c] for o in others), ('nein', c)
    add('geografie',
        (f'Welches dieser Länder grenzt nicht an {de_acc(c)}?', right, others),
        (f'Which of these countries does not border {en_the(c)}?', EN[right], [EN[o] for o in others]))

# ---------------------------------------------------------------- Geografie: Hauptstädte (nur Länder ohne Frage im Bestand)
# Falsche Antworten: größte Städte des Landes oder Hauptstädte/Städte der Nachbarländer
CAPITALS = [
    ('Norwegen', 'Norway', 'Oslo', 'Oslo', ['Bergen', 'Trondheim', 'Stockholm'], ['Bergen', 'Trondheim', 'Stockholm']),
    ('Luxemburg', 'Luxembourg', 'Luxemburg', 'Luxembourg City', ['Esch-sur-Alzette', 'Brüssel', 'Straßburg'], ['Esch-sur-Alzette', 'Brussels', 'Strasbourg']),
    ('Mexiko', 'Mexico', 'Mexiko-Stadt', 'Mexico City', ['Guadalajara', 'Monterrey', 'Guatemala-Stadt'], ['Guadalajara', 'Monterrey', 'Guatemala City']),
    ('Chile', 'Chile', 'Santiago de Chile', 'Santiago', ['Valparaíso', 'Concepción', 'Buenos Aires'], ['Valparaíso', 'Concepción', 'Buenos Aires']),
    ('Panama', 'Panama', 'Panama-Stadt', 'Panama City', ['Colón', 'San José', 'Bogotá'], ['Colón', 'San José', 'Bogotá']),
    ('Guatemala', 'Guatemala', 'Guatemala-Stadt', 'Guatemala City', ['Quetzaltenango', 'San Salvador', 'Tegucigalpa'], ['Quetzaltenango', 'San Salvador', 'Tegucigalpa']),
    ('der Dominikanischen Republik', 'the Dominican Republic', 'Santo Domingo', 'Santo Domingo', ['Santiago de los Caballeros', 'Port-au-Prince', 'Kingston'], ['Santiago de los Caballeros', 'Port-au-Prince', 'Kingston']),
    ('Nigeria', 'Nigeria', 'Abuja', 'Abuja', ['Lagos', 'Kano', 'Accra'], ['Lagos', 'Kano', 'Accra']),
    ('Tunesien', 'Tunisia', 'Tunis', 'Tunis', ['Sfax', 'Algier', 'Tripolis'], ['Sfax', 'Algiers', 'Tripoli']),
    ('Andorra', 'Andorra', 'Andorra la Vella', 'Andorra la Vella', ['Escaldes-Engordany', 'Barcelona', 'Perpignan'], ['Escaldes-Engordany', 'Barcelona', 'Perpignan']),
    ('Kuwait', 'Kuwait', 'Kuwait-Stadt', 'Kuwait City', ['Basra', 'Riad', 'Doha'], ['Basra', 'Riyadh', 'Doha']),
]
for dn, en, dc, ec, dw, ew in CAPITALS:
    add('geografie', (f'Wie heißt die Hauptstadt von {dn}?', dc, dw), (f'What is the capital of {en}?', ec, ew))

# Deutschland: Städte und Bundesländer (nur Deutsch)
CITY_STATE = [  # Stadt, Bundesland, drei andere Bundesländer
    ('Konstanz', 'Baden-Württemberg', ['Bayern', 'Hessen', 'Rheinland-Pfalz']),
    ('Lübeck', 'Schleswig-Holstein', ['Mecklenburg-Vorpommern', 'Niedersachsen', 'Hamburg']),
    ('Rostock', 'Mecklenburg-Vorpommern', ['Schleswig-Holstein', 'Brandenburg', 'Niedersachsen']),
    ('Bremerhaven', 'Bremen', ['Niedersachsen', 'Hamburg', 'Schleswig-Holstein']),
    ('Würzburg', 'Bayern', ['Baden-Württemberg', 'Hessen', 'Thüringen']),
    ('Trier', 'Rheinland-Pfalz', ['Saarland', 'Nordrhein-Westfalen', 'Hessen']),
    ('Wolfsburg', 'Niedersachsen', ['Sachsen-Anhalt', 'Nordrhein-Westfalen', 'Hessen']),
    ('Weimar', 'Thüringen', ['Sachsen', 'Sachsen-Anhalt', 'Hessen']),
    ('Cottbus', 'Brandenburg', ['Sachsen', 'Sachsen-Anhalt', 'Mecklenburg-Vorpommern']),
    ('Görlitz', 'Sachsen', ['Brandenburg', 'Thüringen', 'Sachsen-Anhalt']),
    ('Offenbach am Main', 'Hessen', ['Bayern', 'Rheinland-Pfalz', 'Baden-Württemberg']),
    ('Aachen', 'Nordrhein-Westfalen', ['Rheinland-Pfalz', 'Niedersachsen', 'Saarland']),
    ('Ulm', 'Baden-Württemberg', ['Bayern', 'Hessen', 'Rheinland-Pfalz']),
    ('Passau', 'Bayern', ['Baden-Württemberg', 'Sachsen', 'Thüringen']),
    ('Flensburg', 'Schleswig-Holstein', ['Niedersachsen', 'Mecklenburg-Vorpommern', 'Hamburg']),
    ('Lutherstadt Wittenberg', 'Sachsen-Anhalt', ['Sachsen', 'Thüringen', 'Brandenburg']),
    ('Kaiserslautern', 'Rheinland-Pfalz', ['Saarland', 'Hessen', 'Baden-Württemberg']),
    ('Chemnitz', 'Sachsen', ['Thüringen', 'Brandenburg', 'Sachsen-Anhalt']),
]
for city, state, others in CITY_STATE:
    add('geografie', (f'In welchem Bundesland liegt die Stadt {city}?', state, others))

NO_CAPITAL = [  # große Stadt, die keine Landeshauptstadt ist; drei Landeshauptstädte
    ('Frankfurt am Main', ['Wiesbaden', 'Mainz', 'Hannover']),
    ('Köln', ['Düsseldorf', 'Stuttgart', 'Dresden']),
    ('Nürnberg', ['München', 'Saarbrücken', 'Potsdam']),
    ('Leipzig', ['Magdeburg', 'Erfurt', 'Schwerin']),
    ('Lübeck', ['Kiel', 'Schwerin', 'Potsdam']),
    ('Dortmund', ['Hannover', 'Düsseldorf', 'Mainz']),
]
NO_CAPITAL_TEXT = ['Welche dieser Städte ist keine Landeshauptstadt?', 'Welche dieser Städte ist nicht die Hauptstadt eines deutschen Bundeslandes?',
                   'Bei welcher dieser Städte handelt es sich nicht um eine Landeshauptstadt?', 'Welche dieser Großstädte ist keine Landeshauptstadt?',
                   'Welche dieser Städte hat nicht den Status einer Landeshauptstadt?', 'Welche dieser Städte ist nicht Sitz einer Landesregierung?']
for text, (city, caps) in zip(NO_CAPITAL_TEXT, NO_CAPITAL):
    add('geografie', (text, city, caps))
add('geografie', ('Welche dieser Städte ist selbst ein Bundesland?', 'Bremen', ['Dortmund', 'Hannover', 'Kiel']))
add('geografie', ('Welche dieser Städte ist kein eigenes Bundesland?', 'München', ['Hamburg', 'Berlin', 'Bremen']))
add('geografie', ('Wie heißt die Landeshauptstadt des österreichischen Bundeslandes Salzburg?', 'Salzburg', ['Innsbruck', 'Linz', 'Graz']))

# Englisch: US-Bundesstaaten (die deutsche Redaktion verzichtet darauf); Hauptstadt ist selten die größte Stadt
US = [
    ('California', 'Sacramento', ['Los Angeles', 'San Francisco', 'San Diego']),
    ('Florida', 'Tallahassee', ['Miami', 'Orlando', 'Jacksonville']),
    ('Illinois', 'Springfield', ['Chicago', 'Peoria', 'Rockford']),
    ('Pennsylvania', 'Harrisburg', ['Philadelphia', 'Pittsburgh', 'Allentown']),
    ('Michigan', 'Lansing', ['Detroit', 'Grand Rapids', 'Ann Arbor']),
    ('Washington', 'Olympia', ['Seattle', 'Tacoma', 'Spokane']),
    ('Minnesota', 'Saint Paul', ['Minneapolis', 'Duluth', 'Rochester']),
    ('Missouri', 'Jefferson City', ['St. Louis', 'Kansas City', 'Springfield']),
    ('Louisiana', 'Baton Rouge', ['New Orleans', 'Shreveport', 'Lafayette']),
    ('Maryland', 'Annapolis', ['Baltimore', 'Bethesda', 'Rockville']),
    ('Oregon', 'Salem', ['Portland', 'Eugene', 'Bend']),
    ('Kentucky', 'Frankfort', ['Louisville', 'Lexington', 'Bowling Green']),
]
for st, cap, others in US:
    add('geografie', None, (f'What is the capital of the U.S. state of {st}?', cap, others))

# ---------------------------------------------------------------- Chemie
ELEM = {  # Symbol: (deutsch, englisch)
    'Ag': ('Silber', 'Silver'), 'As': ('Arsen', 'Arsenic'), 'At': ('Astat', 'Astatine'), 'Au': ('Gold', 'Gold'), 'B': ('Bor', 'Boron'),
    'Ba': ('Barium', 'Barium'), 'Be': ('Beryllium', 'Beryllium'), 'Bi': ('Wismut', 'Bismuth'), 'Br': ('Brom', 'Bromine'),
    'C': ('Kohlenstoff', 'Carbon'), 'Ca': ('Calcium', 'Calcium'), 'Cd': ('Cadmium', 'Cadmium'), 'Ce': ('Cer', 'Cerium'),
    'Co': ('Kobalt', 'Cobalt'), 'Cr': ('Chrom', 'Chromium'), 'Cs': ('Caesium', 'Caesium'), 'Cu': ('Kupfer', 'Copper'),
    'Fe': ('Eisen', 'Iron'), 'Ga': ('Gallium', 'Gallium'), 'Gd': ('Gadolinium', 'Gadolinium'), 'Ge': ('Germanium', 'Germanium'),
    'I': ('Iod (Jod)', 'Iodine'), 'In': ('Indium', 'Indium'), 'Ir': ('Iridium', 'Iridium'), 'K': ('Kalium', 'Potassium'),
    'Kr': ('Krypton', 'Krypton'), 'Mg': ('Magnesium', 'Magnesium'), 'Mn': ('Mangan', 'Manganese'), 'Mo': ('Molybdän', 'Molybdenum'),
    'N': ('Stickstoff', 'Nitrogen'), 'Na': ('Natrium', 'Sodium'), 'Nb': ('Niob', 'Niobium'), 'Ni': ('Nickel', 'Nickel'),
    'O': ('Sauerstoff', 'Oxygen'), 'Og': ('Oganesson', 'Oganesson'), 'Os': ('Osmium', 'Osmium'), 'P': ('Phosphor', 'Phosphorus'),
    'Pa': ('Protactinium', 'Protactinium'), 'Pb': ('Blei', 'Lead'), 'Pd': ('Palladium', 'Palladium'), 'Po': ('Polonium', 'Polonium'),
    'Pt': ('Platin', 'Platinum'), 'Pu': ('Plutonium', 'Plutonium'), 'Rh': ('Rhodium', 'Rhodium'), 'S': ('Schwefel', 'Sulfur'),
    'Sb': ('Antimon', 'Antimony'), 'Sc': ('Scandium', 'Scandium'), 'Se': ('Selen', 'Selenium'), 'Si': ('Silizium', 'Silicon'),
    'Sn': ('Zinn', 'Tin'), 'Sr': ('Strontium', 'Strontium'), 'Ti': ('Titan', 'Titanium'), 'U': ('Uran', 'Uranium'),
    'V': ('Vanadium', 'Vanadium'), 'W': ('Wolfram', 'Tungsten'), 'Zn': ('Zink', 'Zinc'), 'Zr': ('Zirconium', 'Zirconium'),
    'Hg': ('Quecksilber', 'Mercury'), 'Th': ('Thorium', 'Thorium'), 'Ra': ('Radium', 'Radium'), 'Fr': ('Francium', 'Francium'),
    'Fm': ('Fermium', 'Fermium'), 'Er': ('Erbium', 'Erbium'), 'Am': ('Americium', 'Americium'), 'Ne': ('Neon', 'Neon'),
    'Ar': ('Argon', 'Argon'), 'Al': ('Aluminium', 'Aluminium'),
}
# Name -> Symbol: falsche Symbole sind überwiegend echte Symbole anderer Elemente
SYMBOL_OF = [
    ('Fe', ['Fr', 'Fm', 'Er']), ('Cu', ['Co', 'Cr', 'Ku']), ('Ag', ['Si', 'Sr', 'Sb']), ('Na', ['N', 'Ne', 'Nb']),
    ('Sb', ['An', 'Am', 'At']), ('W', ['Wo', 'V', 'Tu']), ('Ca', ['C', 'Cd', 'Ce']), ('Br', ['B', 'Be', 'Bo']),
    ('Co', ['Cu', 'Ca', 'Cr']), ('Mn', ['Mg', 'Ma', 'Mo']), ('P', ['Ph', 'Pt', 'Pb']), ('Zn', ['Zi', 'Z', 'Sn']),
    ('Pt', ['Pl', 'Pa', 'Pb']), ('U', ['Ur', 'Ua', 'V']),
]
for s, wrong in SYMBOL_OF:
    de, en = ELEM[s]
    add('wissenschaft',
        (f'Welches chemische Symbol hat {de}?', s, wrong),
        (f'What is the chemical symbol for {en.lower()}?', s, wrong))
# Symbol -> Name
NAME_OF = [
    ('Ba', ['B', 'Br', 'Be']), ('Br', ['B', 'Ba', 'Bi']), ('Cd', ['Ca', 'Cs', 'Ce']), ('Ge', ['Ga', 'Gd', 'Au']),
    ('Kr', ['K', 'Co', 'Cu']), ('Pd', ['Pt', 'P', 'Po']), ('Pu', ['Pt', 'Po', 'Pa']), ('Se', ['Si', 'S', 'Sc']),
    ('Mo', ['Mn', 'Mg', 'Fm']), ('As', ['Ar', 'Al', 'At']), ('Os', ['O', 'Og', 'Rh']), ('Ir', ['I', 'In', 'Fe']),
    ('Sr', ['S', 'Ag', 'Se']), ('Po', ['Pt', 'P', 'Pu']), ('Ga', ['Au', 'Ge', 'Gd']), ('Cs', ['Ca', 'Cd', 'Ce']),
]
for s, wrong in NAME_OF:
    de, en = ELEM[s]
    add('wissenschaft',
        (f'Welches Element trägt das Symbol {s}?', de, [ELEM[w][0] for w in wrong]),
        (f'Which element has the chemical symbol {s}?', en, [ELEM[w][1] for w in wrong]))
# Ordnungszahlen: Nachbarn im Periodensystem als Ablenker
for z, s, wrong in [(79, 'Au', ['Pt', 'Hg', 'Ag']), (26, 'Fe', ['Co', 'Mn', 'Ni']), (82, 'Pb', ['Bi', 'Sn', 'Hg']), (92, 'U', ['Ra', 'Pu', 'Th']), (8, 'O', ['N', 'C', 'S'])]:
    de, en = ELEM[s]
    add('wissenschaft',
        (f'Welches Element hat die Ordnungszahl {z}?', de, [ELEM[w][0] for w in wrong]),
        (f'Which element has the atomic number {z}?', en, [ELEM[w][1] for w in wrong]))
# Namensgeber
for de, en in [
    (('Welches Element ist nach Albert Einstein benannt?', 'Einsteinium', ['Fermium', 'Curium', 'Bohrium']),
     ('Which element is named after Albert Einstein?', 'Einsteinium', ['Fermium', 'Curium', 'Bohrium'])),
    (('Welches Element ist nach Marie und Pierre Curie benannt?', 'Curium', ['Einsteinium', 'Radium', 'Nobelium']),
     ('Which element is named after Marie and Pierre Curie?', 'Curium', ['Einsteinium', 'Radium', 'Nobelium'])),
    (('Welches Element ist nach Marie Curies Heimatland Polen benannt?', 'Polonium', ['Francium', 'Germanium', 'Europium']),
     ("Which element is named after Marie Curie's home country, Poland?", 'Polonium', ['Francium', 'Germanium', 'Europium'])),
    (('Welches Element ist nach dem Donnergott Thor benannt?', 'Thorium', ['Thulium', 'Titan', 'Tantal']),
     ('Which element is named after the thunder god Thor?', 'Thorium', ['Thulium', 'Titanium', 'Tantalum'])),
    (('Welches Element ist nach der Stadt Darmstadt benannt?', 'Darmstadtium', ['Dubnium', 'Berkelium', 'Hassium']),
     ('Which element is named after the German city of Darmstadt?', 'Darmstadtium', ['Dubnium', 'Berkelium', 'Hassium'])),
    (('Welches Element ist nach dem lateinischen Namen des Bundeslandes Hessen benannt?', 'Hassium', ['Bohrium', 'Rhenium', 'Meitnerium']),
     ('Which element is named after the Latin name of the German state of Hesse?', 'Hassium', ['Bohrium', 'Rhenium', 'Meitnerium'])),
    (('Welches Element ist nach dem Titanen Prometheus benannt, der den Menschen das Feuer brachte?', 'Promethium', ['Neptunium', 'Tellur', 'Tantal']),
     ('Which element is named after the Titan Prometheus, who brought fire to humankind?', 'Promethium', ['Neptunium', 'Tellurium', 'Tantalum'])),
    (('Welches Element ist nach dem Himmelskörper Pluto benannt?', 'Plutonium', ['Neptunium', 'Uran', 'Palladium']),
     ('Which element is named after the celestial body Pluto?', 'Plutonium', ['Neptunium', 'Uranium', 'Palladium'])),
]:
    add('wissenschaft', de, en)

# ---------------------------------------------------------------- Film
DIRECTORS = [  # deutscher Titel, englischer Titel, Jahr, Regie, drei andere
    ('Der Pate', 'The Godfather', 1972, 'Francis Ford Coppola', ['Martin Scorsese', 'Brian De Palma', 'Sidney Lumet']),
    ('Pulp Fiction', 'Pulp Fiction', 1994, 'Quentin Tarantino', ['Guy Ritchie', 'Robert Rodriguez', 'Oliver Stone']),
    ('Der Herr der Ringe: Die Gefährten', 'The Lord of the Rings: The Fellowship of the Ring', 2001, 'Peter Jackson', ['Ridley Scott', 'Chris Columbus', 'Sam Raimi']),
    ('Jurassic Park', 'Jurassic Park', 1993, 'Steven Spielberg', ['Roland Emmerich', 'Robert Zemeckis', 'James Cameron']),
    ('Zurück in die Zukunft', 'Back to the Future', 1985, 'Robert Zemeckis', ['Joe Dante', 'Ron Howard', 'Steven Spielberg']),
    ('Matrix', 'The Matrix', 1999, 'Lana und Lilly Wachowski', ['James Cameron', 'Christopher Nolan', 'David Fincher']),
    ('Inception', 'Inception', 2010, 'Christopher Nolan', ['Denis Villeneuve', 'Ridley Scott', 'Michael Mann']),
    ('Fight Club', 'Fight Club', 1999, 'David Fincher', ['Danny Boyle', 'Spike Jonze', 'Terry Gilliam']),
    ('Gladiator', 'Gladiator', 2000, 'Ridley Scott', ['Mel Gibson', 'Oliver Stone', 'Wolfgang Petersen']),
    ('Terminator', 'The Terminator', 1984, 'James Cameron', ['John Carpenter', 'Paul Verhoeven', 'George Miller']),
    ('RoboCop', 'RoboCop', 1987, 'Paul Verhoeven', ['James Cameron', 'John McTiernan', 'Ridley Scott']),
    ('Stirb langsam', 'Die Hard', 1988, 'John McTiernan', ['Michael Bay', 'Tony Scott', 'Richard Donner']),
    ('Edward mit den Scherenhänden', 'Edward Scissorhands', 1990, 'Tim Burton', ['Terry Gilliam', 'Sam Raimi', 'David Lynch']),
    ('Das Leben des Brian', 'Life of Brian', 1979, 'Terry Jones', ['Terry Gilliam', 'John Cleese', 'Mel Brooks']),
    ('Chihiros Reise ins Zauberland', 'Spirited Away', 2001, 'Hayao Miyazaki', ['Isao Takahata', 'Satoshi Kon', 'Makoto Shinkai']),
    ('Vom Winde verweht', 'Gone with the Wind', 1939, 'Victor Fleming', ['Frank Capra', 'John Ford', 'William Wyler']),
    ('Die fabelhafte Welt der Amélie', 'Amélie', 2001, 'Jean-Pierre Jeunet', ['Luc Besson', 'François Ozon', 'Michel Gondry']),
    ('Leon – Der Profi', 'Léon: The Professional', 1994, 'Luc Besson', ['Jean-Pierre Jeunet', 'Roman Polanski', 'Quentin Tarantino']),
    ('Toy Story', 'Toy Story', 1995, 'John Lasseter', ['Brad Bird', 'Pete Docter', 'Andrew Stanton']),
    ('Black Swan', 'Black Swan', 2010, 'Darren Aronofsky', ['David Fincher', 'Danny Boyle', 'Christopher Nolan']),
    ('Slumdog Millionär', 'Slumdog Millionaire', 2008, 'Danny Boyle', ['Guy Ritchie', 'Mira Nair', 'Ang Lee']),
    ('La La Land', 'La La Land', 2016, 'Damien Chazelle', ['Tom Hooper', 'Barry Jenkins', 'Greta Gerwig']),
    ('Rocky', 'Rocky', 1976, 'John G. Avildsen', ['Sylvester Stallone', 'Martin Scorsese', 'Sidney Lumet']),
    ('Der Club der toten Dichter', 'Dead Poets Society', 1989, 'Peter Weir', ['Rob Reiner', 'Ron Howard', 'Barry Levinson']),
    ('Pretty Woman', 'Pretty Woman', 1990, 'Garry Marshall', ['Rob Reiner', 'Nora Ephron', 'Penny Marshall']),
    ('Ghostbusters – Die Geisterjäger', 'Ghostbusters', 1984, 'Ivan Reitman', ['John Landis', 'Harold Ramis', 'Joe Dante']),
    ('Die Vögel', 'The Birds', 1963, 'Alfred Hitchcock', ['Orson Welles', 'Billy Wilder', 'Stanley Kubrick']),
    ('Citizen Kane', 'Citizen Kane', 1941, 'Orson Welles', ['John Ford', 'Frank Capra', 'Alfred Hitchcock']),
    ('Der Exorzist', 'The Exorcist', 1973, 'William Friedkin', ['Roman Polanski', 'Brian De Palma', 'Wes Craven']),
    ('Die Verurteilten', 'The Shawshank Redemption', 1994, 'Frank Darabont', ['Rob Reiner', 'Robert Zemeckis', 'Ron Howard']),
    ('Findet Nemo', 'Finding Nemo', 2003, 'Andrew Stanton', ['John Lasseter', 'Pete Docter', 'Brad Bird']),
    # Deutsche Filme (im Englischen mit dem internationalen Titel)
    ('Das Boot', 'Das Boot', 1981, 'Wolfgang Petersen', ['Werner Herzog', 'Wim Wenders', 'Rainer Werner Fassbinder']),
    ('Good Bye Lenin!', 'Good Bye Lenin!', 2003, 'Wolfgang Becker', ['Tom Tykwer', 'Florian Henckel von Donnersmarck', 'Fatih Akin']),
    ('Das Leben der Anderen', 'The Lives of Others', 2006, 'Florian Henckel von Donnersmarck', ['Wolfgang Becker', 'Caroline Link', 'Oliver Hirschbiegel']),
    ('Der Untergang', 'Downfall', 2004, 'Oliver Hirschbiegel', ['Wolfgang Petersen', 'Edgar Reitz', 'Uli Edel']),
    ('Gegen die Wand', 'Head-On', 2004, 'Fatih Akin', ['Tom Tykwer', 'Doris Dörrie', 'Wim Wenders']),
    ('Der Schuh des Manitu', "Manitou's Shoe", 2001, 'Michael Herbig', ['Til Schweiger', 'Matthias Schweighöfer', 'Sönke Wortmann']),
    ('Das Wunder von Bern', 'The Miracle of Bern', 2003, 'Sönke Wortmann', ['Wolfgang Becker', 'Michael Herbig', 'Detlev Buck']),
    ('Fack ju Göhte', 'Fack ju Göhte', 2013, 'Bora Dağtekin', ['Til Schweiger', 'Sönke Wortmann', 'Marc Rothemund']),
]
for de, en, y, d, others in DIRECTORS:
    d_en = d.replace(' und ', ' and ')
    add('film',
        (f'Wer führte Regie bei „{de}“ ({y})?', d, others),
        (f'Who directed "{en}" ({y})?', d_en, others))

FILM_YEARS = [  # deutscher Titel, englischer Titel, Jahr der Erstaufführung im Herkunftsland
    ('Star Wars: Episode IV – Eine neue Hoffnung', 'Star Wars: Episode IV – A New Hope', 1977),
    ('Zurück in die Zukunft', 'Back to the Future', 1985),
    ('Jurassic Park', 'Jurassic Park', 1993),
    ('Forrest Gump', 'Forrest Gump', 1994),
    ('Der König der Löwen', 'The Lion King', 1994),
    ('Matrix', 'The Matrix', 1999),
    ('Der Herr der Ringe: Die Gefährten', 'The Lord of the Rings: The Fellowship of the Ring', 2001),
    ('Harry Potter und der Stein der Weisen', "Harry Potter and the Philosopher's Stone", 2001),
    ('Shrek – Der tollkühne Held', 'Shrek', 2001),
    ('Fluch der Karibik', 'Pirates of the Caribbean: The Curse of the Black Pearl', 2003),
    ('Avatar – Aufbruch nach Pandora', 'Avatar', 2009),
    ('Die Eiskönigin – Völlig unverfroren', 'Frozen', 2013),
    ('Titanic', 'Titanic', 1997),
    ('Dirty Dancing', 'Dirty Dancing', 1987),
    ('Pulp Fiction', 'Pulp Fiction', 1994),
    ('Terminator 2 – Tag der Abrechnung', 'Terminator 2: Judgment Day', 1991),
    ('Casino Royale (mit Daniel Craig)', 'Casino Royale (with Daniel Craig)', 2006),
    ('Gladiator', 'Gladiator', 2000),
    ('Inception', 'Inception', 2010),
    ('Der Pate', 'The Godfather', 1972),
    ('Das Boot', 'Das Boot', 1981),
    ('Good Bye Lenin!', 'Good Bye Lenin!', 2003),
]
for i, (de, en, y) in enumerate(FILM_YEARS):
    w = years(y, i)
    add('film', (f'Aus welchem Jahr stammt der Film „{de}“?', str(y), w), (f'In which year was the film "{en}" first released?', str(y), w))

NOT_IN = [  # Schauspieler, drei Filme mit ihm/ihr (de, en), ein Film ohne (de, en); None = nur Deutsch
    ('Tom Hanks', [('Apollo 13', 'Apollo 13'), ('Cast Away – Verschollen', 'Cast Away'), ('Captain Phillips', 'Captain Phillips')], ('Der Marsianer – Rettet Mark Watney', 'The Martian')),
    ('Leonardo DiCaprio', [('Shutter Island', 'Shutter Island'), ('Django Unchained', 'Django Unchained'), ('Departed – Unter Feinden', 'The Departed')], ('Interstellar', 'Interstellar')),
    ('Brad Pitt', [('Sieben', 'Se7en'), ('Fight Club', 'Fight Club'), ('12 Monkeys', '12 Monkeys')], ('Gone Girl – Das perfekte Opfer', 'Gone Girl')),
    ('Julia Roberts', [('Pretty Woman', 'Pretty Woman'), ('Notting Hill', 'Notting Hill'), ('Die Hochzeit meines besten Freundes', "My Best Friend's Wedding")], ('Harry und Sally', 'When Harry Met Sally...')),
    ('Arnold Schwarzenegger', [('Predator', 'Predator'), ('Total Recall – Die totale Erinnerung', 'Total Recall'), ('Phantom-Kommando', 'Commando')], ('Stirb langsam', 'Die Hard')),
    ('Bruce Willis', [('Armageddon – Das jüngste Gericht', 'Armageddon'), ('Das fünfte Element', 'The Fifth Element'), ('12 Monkeys', '12 Monkeys')], ('Independence Day', 'Independence Day')),
    ('Harrison Ford', [('Blade Runner', 'Blade Runner'), ('Auf der Flucht', 'The Fugitive'), ('Air Force One', 'Air Force One')], ('Alien', 'Alien')),
    ('Keanu Reeves', [('Matrix', 'The Matrix'), ('John Wick', 'John Wick'), ('Speed', 'Speed')], ('Equilibrium', 'Equilibrium')),
    ('Will Smith', [('Men in Black', 'Men in Black'), ('I, Robot', 'I, Robot'), ('Independence Day', 'Independence Day')], ('Minority Report', 'Minority Report')),
    ('Johnny Depp', [('Edward mit den Scherenhänden', 'Edward Scissorhands'), ('Sleepy Hollow', 'Sleepy Hollow'), ('Sweeney Todd', 'Sweeney Todd')], ('Batmans Rückkehr', 'Batman Returns')),
    ('Robert De Niro', [('Taxi Driver', 'Taxi Driver'), ('GoodFellas', 'GoodFellas'), ('Casino', 'Casino')], ('Scarface', 'Scarface')),
    ('Morgan Freeman', [('Die Verurteilten', 'The Shawshank Redemption'), ('Sieben', 'Se7en'), ('Million Dollar Baby', 'Million Dollar Baby')], ('The Green Mile', 'The Green Mile')),
    ('Jim Carrey', [('Die Maske', 'The Mask'), ('Ace Ventura – Ein tierischer Detektiv', 'Ace Ventura: Pet Detective'), ('Die Truman Show', 'The Truman Show')], ('Mrs. Doubtfire', 'Mrs. Doubtfire')),
    ('Eddie Murphy', [('Beverly Hills Cop', 'Beverly Hills Cop'), ('Der Prinz aus Zamunda', 'Coming to America'), ('Die Glücksritter', 'Trading Places')], ('Ghostbusters – Die Geisterjäger', 'Ghostbusters')),
    ('Robin Williams', [('Jumanji', 'Jumanji'), ('Hook', 'Hook'), ('Aladdin', 'Aladdin')], ('Kevin – Allein zu Haus', 'Home Alone')),
    ('Christoph Waltz', [('Inglourious Basterds', 'Inglourious Basterds'), ('Django Unchained', 'Django Unchained'), ('Spectre', 'Spectre')], ('Skyfall', 'Skyfall')),
    ('Christian Bale', [('Batman Begins', 'Batman Begins'), ('The Prestige – Die Meister der Magie', 'The Prestige'), ('The Dark Knight', 'The Dark Knight')], ('Inception', 'Inception')),
    ('Daniel Craig', [('Casino Royale', 'Casino Royale'), ('Skyfall', 'Skyfall'), ('Spectre', 'Spectre')], ('Goldfinger', 'Goldfinger')),
    ('Meryl Streep', [('Mamma Mia!', 'Mamma Mia!'), ('Der Teufel trägt Prada', 'The Devil Wears Prada'), ('Julie & Julia', 'Julie & Julia')], ('Bridget Jones – Schokolade zum Frühstück', "Bridget Jones's Diary")),
    ('Clint Eastwood', [('Dirty Harry', 'Dirty Harry'), ('Gran Torino', 'Gran Torino'), ('Für eine Handvoll Dollar', 'A Fistful of Dollars')], ('Spiel mir das Lied vom Tod', 'Once Upon a Time in the West')),
    ('Terence Hill', [('Mein Name ist Nobody', 'My Name Is Nobody'), ('Vier Fäuste für ein Halleluja', 'Trinity Is Still My Name'), ('Die rechte und die linke Hand des Teufels', 'They Call Me Trinity')], ('Für eine Handvoll Dollar', 'A Fistful of Dollars')),
    ('Til Schweiger', [('Keinohrhasen', None), ('Kokowääh', None), ("Knockin' on Heaven's Door", None)], ('Der Schuh des Manitu', None)),
]
for actor, ins, out_ in NOT_IN:
    de = (f'In welchem dieser Filme hat {actor} nicht mitgespielt?', out_[0], [x[0] for x in ins])
    en = None
    if out_[1] and all(x[1] for x in ins):
        en = (f'In which of these films did {actor} not appear?', out_[1], [x[1] for x in ins])
    add('film', de, en)

# ---------------------------------------------------------------- Musik
SONGS = [  # Titel, Interpret, drei andere; Sprache: 'both' oder 'de'
    ('Bohemian Rhapsody', 'Queen', ['Led Zeppelin', 'Pink Floyd', 'Deep Purple'], 'both'),
    ('Smells Like Teen Spirit', 'Nirvana', ['Pearl Jam', 'Soundgarden', 'Red Hot Chili Peppers'], 'both'),
    ('Billie Jean', 'Michael Jackson', ['Prince', 'Stevie Wonder', 'Lionel Richie'], 'both'),
    ('Like a Prayer', 'Madonna', ['Cyndi Lauper', 'Whitney Houston', 'Janet Jackson'], 'both'),
    ('Hotel California', 'Eagles', ['Fleetwood Mac', 'The Doobie Brothers', 'Creedence Clearwater Revival'], 'both'),
    ('Wonderwall', 'Oasis', ['Blur', 'Pulp', 'The Verve'], 'both'),
    ("Sweet Child o' Mine", "Guns N' Roses", ['Bon Jovi', 'Mötley Crüe', 'Aerosmith'], 'both'),
    ('Dancing Queen', 'ABBA', ['Boney M.', 'Bee Gees', 'Fleetwood Mac'], 'both'),
    ('(I Can\'t Get No) Satisfaction', 'The Rolling Stones', ['The Who', 'The Kinks', 'The Animals'], 'both'),
    ('Rolling in the Deep', 'Adele', ['Amy Winehouse', 'Duffy', 'Florence + the Machine'], 'both'),
    ('Shake It Off', 'Taylor Swift', ['Katy Perry', 'Kelly Clarkson', 'Demi Lovato'], 'both'),
    ('Umbrella', 'Rihanna', ['Beyoncé', 'Shakira', 'Katy Perry'], 'both'),
    ("Hips Don't Lie", 'Shakira', ['Jennifer Lopez', 'Beyoncé', 'Rihanna'], 'both'),
    ('Purple Rain', 'Prince', ['David Bowie', 'George Michael', 'Lenny Kravitz'], 'both'),
    ('Space Oddity', 'David Bowie', ['Elton John', 'Lou Reed', 'T. Rex'], 'both'),
    ('Imagine', 'John Lennon', ['Paul McCartney', 'George Harrison', 'Ringo Starr'], 'both'),
    ('Born to Run', 'Bruce Springsteen', ['Bob Seger', 'Billy Joel', 'Bryan Adams'], 'both'),
    ("Livin' on a Prayer", 'Bon Jovi', ['Def Leppard', 'Europe', 'Journey'], 'both'),
    ('The Final Countdown', 'Europe', ['Whitesnake', 'Scorpions', 'Bon Jovi'], 'both'),
    ('Wind of Change', 'Scorpions', ['Rammstein', 'Accept', 'Modern Talking'], 'both'),
    ('99 Luftballons', 'Nena', ['Ideal', 'Trio', 'Spliff'], 'both'),
    ('Du hast', 'Rammstein', ['Die Ärzte', 'Oomph!', 'Eisbrecher'], 'both'),
    ('Rock Me Amadeus', 'Falco', ['Opus', 'Udo Jürgens', 'Nena'], 'both'),
    ('Shape of You', 'Ed Sheeran', ['Sam Smith', 'Shawn Mendes', 'Justin Bieber'], 'both'),
    ('Despacito', 'Luis Fonsi', ['J Balvin', 'Enrique Iglesias', 'Maluma'], 'both'),
    ('Gangnam Style', 'PSY', ['BTS', 'Rain', 'BIGBANG'], 'both'),
    ('Happy', 'Pharrell Williams', ['Bruno Mars', 'John Legend', 'Justin Timberlake'], 'both'),
    ('Bad Guy', 'Billie Eilish', ['Dua Lipa', 'Lorde', 'Ariana Grande'], 'both'),
    ('Blinding Lights', 'The Weeknd', ['Drake', 'Post Malone', 'Justin Bieber'], 'both'),
    ('Dance Monkey', 'Tones and I', ['Dua Lipa', 'Sia', 'Lizzo'], 'both'),
    ('Poker Face', 'Lady Gaga', ['Katy Perry', 'P!nk', 'Britney Spears'], 'both'),
    ('Take On Me', 'a-ha', ['Duran Duran', 'Depeche Mode', 'Spandau Ballet'], 'both'),
    ('Girls Just Want to Have Fun', 'Cyndi Lauper', ['Madonna', 'Pat Benatar', 'Belinda Carlisle'], 'both'),
    ('Sweet Dreams (Are Made of This)', 'Eurythmics', ['Soft Cell', 'The Human League', 'Yazoo'], 'both'),
    ('Stairway to Heaven', 'Led Zeppelin', ['Deep Purple', 'Black Sabbath', 'Pink Floyd'], 'both'),
    ('Smoke on the Water', 'Deep Purple', ['Led Zeppelin', 'Black Sabbath', 'Uriah Heep'], 'both'),
    ('Born to Be Wild', 'Steppenwolf', ['The Doors', 'Creedence Clearwater Revival', 'Jimi Hendrix'], 'both'),
    ('Like a Rolling Stone', 'Bob Dylan', ['Neil Young', 'Leonard Cohen', 'Bruce Springsteen'], 'both'),
    ("Stayin' Alive", 'Bee Gees', ['Earth, Wind & Fire', 'KC and the Sunshine Band', 'Boney M.'], 'both'),
    ('Wannabe', 'Spice Girls', ['All Saints', "Destiny's Child", 'Girls Aloud'], 'both'),
    ('...Baby One More Time', 'Britney Spears', ['Christina Aguilera', 'Jessica Simpson', 'P!nk'], 'both'),
    ('I Want It That Way', 'Backstreet Boys', ['*NSYNC', 'Take That', 'Westlife'], 'both'),
    ('Creep', 'Radiohead', ['Muse', 'Coldplay', 'Blur'], 'both'),
    ('Yellow', 'Coldplay', ['Keane', 'Snow Patrol', 'Travis'], 'both'),
    ('Mr. Brightside', 'The Killers', ['The Strokes', 'Kings of Leon', 'Arctic Monkeys'], 'both'),
    ('Seven Nation Army', 'The White Stripes', ['The Black Keys', 'Arctic Monkeys', 'Kings of Leon'], 'both'),
    ('Lose Yourself', 'Eminem', ['50 Cent', 'Dr. Dre', 'Jay-Z'], 'both'),
    ("Gangsta's Paradise", 'Coolio', ['Snoop Dogg', 'Tupac Shakur', 'The Notorious B.I.G.'], 'both'),
    ('Atemlos durch die Nacht', 'Helene Fischer', ['Andrea Berg', 'Beatrice Egli', 'Vanessa Mai'], 'de'),
    ('Major Tom (Völlig losgelöst)', 'Peter Schilling', ['Falco', 'Nena', 'Markus'], 'de'),
    ('Über den Wolken', 'Reinhard Mey', ['Udo Lindenberg', 'Herbert Grönemeyer', 'Konstantin Wecker'], 'de'),
    ('Männer', 'Herbert Grönemeyer', ['Marius Müller-Westernhagen', 'Udo Lindenberg', 'Peter Maffay'], 'de'),
    ('Griechischer Wein', 'Udo Jürgens', ['Roland Kaiser', 'Howard Carpendale', 'Roy Black'], 'de'),
    ('Tage wie diese', 'Die Toten Hosen', ['Die Ärzte', 'Silbermond', 'Wir sind Helden'], 'de'),
    ('Schrei nach Liebe', 'Die Ärzte', ['Die Toten Hosen', 'Böhse Onkelz', 'Rammstein'], 'de'),
    ('Ein Hoch auf uns', 'Andreas Bourani', ['Mark Forster', 'Clueso', 'Max Giesinger'], 'de'),
]
for t, a, others, lang in SONGS:
    de = (f'Von welchem Interpreten stammt der Song „{t}“?', a, others)
    en = (f'Which artist is known for the song "{t}"?', a, others) if lang == 'both' else None
    add('musik', de, en)

SONG_YEARS = [  # Titel, Interpret, Jahr, Art ('Song'/'Album'), Sprache
    ('Bohemian Rhapsody', 'Queen', 1975, 'Song', 'both'), ('Imagine', 'John Lennon', 1971, 'Song', 'both'),
    ('Hey Jude', 'The Beatles', 1968, 'Song', 'both'), ('Smells Like Teen Spirit', 'Nirvana', 1991, 'Song', 'both'),
    ('Billie Jean', 'Michael Jackson', 1983, 'Song', 'both'), ('Like a Prayer', 'Madonna', 1989, 'Song', 'both'),
    ('99 Luftballons', 'Nena', 1983, 'Song', 'both'), ('Wonderwall', 'Oasis', 1995, 'Song', 'both'),
    ('Gangnam Style', 'PSY', 2012, 'Song', 'both'), ('Despacito', 'Luis Fonsi', 2017, 'Song', 'both'),
    ('Happy', 'Pharrell Williams', 2013, 'Song', 'both'), ('Dancing Queen', 'ABBA', 1976, 'Song', 'both'),
    ('Purple Rain', 'Prince', 1984, 'Song', 'both'), ('Space Oddity', 'David Bowie', 1969, 'Song', 'both'),
    ('Smoke on the Water', 'Deep Purple', 1972, 'Song', 'both'), ('Blinding Lights', 'The Weeknd', 2019, 'Song', 'both'),
    ('Über den Wolken', 'Reinhard Mey', 1974, 'Song', 'de'), ('Major Tom (Völlig losgelöst)', 'Peter Schilling', 1982, 'Song', 'de'),
    ('Atemlos durch die Nacht', 'Helene Fischer', 2013, 'Song', 'de'),
    ('Thriller', 'Michael Jackson', 1982, 'Album', 'both'), ('The Dark Side of the Moon', 'Pink Floyd', 1973, 'Album', 'both'),
    ('Nevermind', 'Nirvana', 1991, 'Album', 'both'), ('Abbey Road', 'The Beatles', 1969, 'Album', 'both'),
    ("Sgt. Pepper's Lonely Hearts Club Band", 'The Beatles', 1967, 'Album', 'both'), ('Back in Black', 'AC/DC', 1980, 'Album', 'both'),
    ('Rumours', 'Fleetwood Mac', 1977, 'Album', 'both'), ('Hotel California', 'Eagles', 1976, 'Album', 'both'),
    ('The Wall', 'Pink Floyd', 1979, 'Album', 'both'),
]
for i, (t, a, y, kind, lang) in enumerate(SONG_YEARS):
    w = years(y, i + 3, 1950)
    if kind == 'Song':
        de = (f'In welchem Jahr erschien der Song „{t}“ von {a}?', str(y), w)
        en = (f'In which year was the song "{t}" by {a} released?', str(y), w)
    else:
        de = (f'In welchem Jahr erschien das Album „{t}“ von {a}?', str(y), w)
        en = (f'In which year was the album "{t}" by {a} released?', str(y), w)
    add('musik', de, en if lang == 'both' else None)

# ---------------------------------------------------------------- Literatur
BOOKS = [  # deutscher Titel, englischer Titel, Autor, drei andere, Sprache
    ('Die Verwandlung', 'The Metamorphosis', 'Franz Kafka', ['Hermann Hesse', 'Thomas Mann', 'Robert Musil'], 'both'),
    ('Der Steppenwolf', 'Steppenwolf', 'Hermann Hesse', ['Franz Kafka', 'Erich Maria Remarque', 'Alfred Döblin'], 'both'),
    ('Im Westen nichts Neues', 'All Quiet on the Western Front', 'Erich Maria Remarque', ['Ernst Jünger', 'Carl Zuckmayer', 'Hans Fallada'], 'both'),
    ('Die Blechtrommel', 'The Tin Drum', 'Günter Grass', ['Heinrich Böll', 'Siegfried Lenz', 'Martin Walser'], 'both'),
    ('Homo faber', 'Homo Faber', 'Max Frisch', ['Friedrich Dürrenmatt', 'Hermann Hesse', 'Heinrich Böll'], 'both'),
    ('Das Parfum', 'Perfume', 'Patrick Süskind', ['Michael Ende', 'Bernhard Schlink', 'Daniel Kehlmann'], 'both'),
    ('Der Vorleser', 'The Reader', 'Bernhard Schlink', ['Patrick Süskind', 'Daniel Kehlmann', 'Uwe Timm'], 'both'),
    ('Die Vermessung der Welt', 'Measuring the World', 'Daniel Kehlmann', ['Bernhard Schlink', 'Juli Zeh', 'Christian Kracht'], 'both'),
    ('Momo', 'Momo', 'Michael Ende', ['Otfried Preußler', 'Astrid Lindgren', 'Erich Kästner'], 'both'),
    ('Das doppelte Lottchen', 'Lottie and Lisa', 'Erich Kästner', ['Michael Ende', 'Otfried Preußler', 'Wilhelm Busch'], 'both'),
    ('Die kleine Hexe', 'The Little Witch', 'Otfried Preußler', ['Michael Ende', 'Astrid Lindgren', 'Cornelia Funke'], 'both'),
    ('Tintenherz', 'Inkheart', 'Cornelia Funke', ['Kirsten Boie', 'Michael Ende', 'Andreas Steinhöfel'], 'both'),
    ('Tschick', 'Why We Took the Car', 'Wolfgang Herrndorf', ['Benedict Wells', 'Juli Zeh', 'Christian Kracht'], 'both'),
    ('Der Hobbit', 'The Hobbit', 'J. R. R. Tolkien', ['C. S. Lewis', 'Terry Pratchett', 'Michael Ende'], 'both'),
    ('Die Tribute von Panem', 'The Hunger Games', 'Suzanne Collins', ['Veronica Roth', 'Stephenie Meyer', 'Cassandra Clare'], 'both'),
    ('Sakrileg', 'The Da Vinci Code', 'Dan Brown', ['Ken Follett', 'John Grisham', 'Stephen King'], 'both'),
    ('Die Säulen der Erde', 'The Pillars of the Earth', 'Ken Follett', ['Noah Gordon', 'Dan Brown', 'Rebecca Gablé'], 'both'),
    ('Es', 'It', 'Stephen King', ['Dean Koontz', 'Clive Barker', 'Anne Rice'], 'both'),
    ('Das Schweigen der Lämmer', 'The Silence of the Lambs', 'Thomas Harris', ['Stephen King', 'Patricia Highsmith', 'John Grisham'], 'both'),
    ('Mord im Orientexpress', 'Murder on the Orient Express', 'Agatha Christie', ['Arthur Conan Doyle', 'Dorothy L. Sayers', 'Raymond Chandler'], 'both'),
    ('Der Hund von Baskerville', 'The Hound of the Baskervilles', 'Arthur Conan Doyle', ['Agatha Christie', 'Edgar Allan Poe', 'Wilkie Collins'], 'both'),
    ('Der Alchimist', 'The Alchemist', 'Paulo Coelho', ['Gabriel García Márquez', 'Isabel Allende', 'Mario Vargas Llosa'], 'both'),
    ('Der Graf von Monte Christo', 'The Count of Monte Cristo', 'Alexandre Dumas', ['Victor Hugo', 'Jules Verne', 'Honoré de Balzac'], 'both'),
    ('Die Schatzinsel', 'Treasure Island', 'Robert Louis Stevenson', ['Daniel Defoe', 'Jonathan Swift', 'Mark Twain'], 'both'),
    ('Moby Dick', 'Moby-Dick', 'Herman Melville', ['Jack London', 'Ernest Hemingway', 'Mark Twain'], 'both'),
    ('Der Fänger im Roggen', 'The Catcher in the Rye', 'J. D. Salinger', ['John Steinbeck', 'Jack Kerouac', 'F. Scott Fitzgerald'], 'both'),
    ('Fahrenheit 451', 'Fahrenheit 451', 'Ray Bradbury', ['Isaac Asimov', 'Philip K. Dick', 'Aldous Huxley'], 'both'),
    ('Per Anhalter durch die Galaxis', "The Hitchhiker's Guide to the Galaxy", 'Douglas Adams', ['Terry Pratchett', 'Isaac Asimov', 'Arthur C. Clarke'], 'both'),
    ('Der Schwarm', 'The Swarm', 'Frank Schätzing', ['Dan Brown', 'Sebastian Fitzek', 'Ken Follett'], 'de'),
    ('Effi Briest', 'Effi Briest', 'Theodor Fontane', ['Thomas Mann', 'Theodor Storm', 'Gottfried Keller'], 'both'),
    ('Der Schimmelreiter', 'The Rider on the White Horse', 'Theodor Storm', ['Theodor Fontane', 'Gottfried Keller', 'Adalbert Stifter'], 'de'),
    ('Der Zauberberg', 'The Magic Mountain', 'Thomas Mann', ['Hermann Hesse', 'Robert Musil', 'Stefan Zweig'], 'both'),
    ('Die Physiker', 'The Physicists', 'Friedrich Dürrenmatt', ['Max Frisch', 'Bertolt Brecht', 'Friedrich Schiller'], 'both'),
    ('Mutter Courage und ihre Kinder', 'Mother Courage and Her Children', 'Bertolt Brecht', ['Friedrich Dürrenmatt', 'Carl Zuckmayer', 'Gerhart Hauptmann'], 'both'),
    ('Max und Moritz', 'Max and Moritz', 'Wilhelm Busch', ['Heinrich Hoffmann', 'Erich Kästner', 'Christian Morgenstern'], 'de'),
    ('Der Struwwelpeter', 'Struwwelpeter', 'Heinrich Hoffmann', ['Wilhelm Busch', 'Erich Kästner', 'Joachim Ringelnatz'], 'de'),
]
for dt, et, a, others, lang in BOOKS:
    de = (f'Wer schrieb „{dt}“?', a, others)
    en = (f'Who wrote "{et}"?', a, others) if lang == 'both' else None
    add('literatur', de, en)

NOT_WRITTEN = [  # Autor; drei Werke von ihm (de, en); ein Werk eines anderen (de, en); Sprache
    ('Stephen King', [('Es', 'It'), ('Misery', 'Misery'), ('Carrie', 'Carrie')], ('Das Schweigen der Lämmer', 'The Silence of the Lambs')),
    ('Agatha Christie', [('Mord im Orientexpress', 'Murder on the Orient Express'), ('Tod auf dem Nil', 'Death on the Nile'), ('Das Böse unter der Sonne', 'Evil Under the Sun')], ('Der Hund von Baskerville', 'The Hound of the Baskervilles')),
    ('Jules Verne', [('In 80 Tagen um die Welt', 'Around the World in Eighty Days'), ('20.000 Meilen unter dem Meer', 'Twenty Thousand Leagues Under the Seas'), ('Reise zum Mittelpunkt der Erde', 'Journey to the Center of the Earth')], ('Die Zeitmaschine', 'The Time Machine')),
    ('Charles Dickens', [('Oliver Twist', 'Oliver Twist'), ('David Copperfield', 'David Copperfield'), ('Große Erwartungen', 'Great Expectations')], ('Jane Eyre', 'Jane Eyre')),
    ('Mark Twain', [('Die Abenteuer des Tom Sawyer', 'The Adventures of Tom Sawyer'), ('Die Abenteuer des Huckleberry Finn', 'Adventures of Huckleberry Finn'), ('Der Prinz und der Bettelknabe', 'The Prince and the Pauper')], ('Die Schatzinsel', 'Treasure Island')),
    ('Hermann Hesse', [('Siddhartha', 'Siddhartha'), ('Demian', 'Demian'), ('Unterm Rad', 'Beneath the Wheel')], ('Der Zauberberg', 'The Magic Mountain')),
    ('Thomas Mann', [('Buddenbrooks', 'Buddenbrooks'), ('Der Tod in Venedig', 'Death in Venice'), ('Doktor Faustus', 'Doctor Faustus')], ('Der Steppenwolf', 'Steppenwolf')),
    ('Johann Wolfgang von Goethe', [('Faust', 'Faust'), ('Die Leiden des jungen Werthers', 'The Sorrows of Young Werther'), ('Egmont', 'Egmont')], ('Wilhelm Tell', 'William Tell')),
    ('Friedrich Schiller', [('Die Räuber', 'The Robbers'), ('Kabale und Liebe', 'Intrigue and Love'), ('Maria Stuart', 'Mary Stuart')], ('Faust', 'Faust')),
    ('Astrid Lindgren', [('Pippi Langstrumpf', 'Pippi Longstocking'), ('Ronja Räubertochter', "Ronia, the Robber's Daughter"), ('Die Brüder Löwenherz', 'The Brothers Lionheart')], ('Die wunderbare Reise des kleinen Nils Holgersson', 'The Wonderful Adventures of Nils')),
    ('Roald Dahl', [('Charlie und die Schokoladenfabrik', 'Charlie and the Chocolate Factory'), ('Matilda', 'Matilda'), ('Hexen hexen', 'The Witches')], ('Mary Poppins', 'Mary Poppins')),
    ('Michael Ende', [('Momo', 'Momo'), ('Jim Knopf und Lukas der Lokomotivführer', 'Jim Button and Luke the Engine Driver'), ('Die unendliche Geschichte', 'The Neverending Story')], ('Krabat', 'Krabat')),
    ('Dan Brown', [('Sakrileg', 'The Da Vinci Code'), ('Illuminati', 'Angels & Demons'), ('Inferno', 'Inferno')], ('Der Name der Rose', 'The Name of the Rose')),
    ('J. K. Rowling', [('Harry Potter und der Stein der Weisen', "Harry Potter and the Philosopher's Stone"), ('Ein plötzlicher Todesfall', 'The Casual Vacancy'), ('Der Ickabog', 'The Ickabog')], ('Der goldene Kompass', 'Northern Lights')),
    ('Franz Kafka', [('Der Prozess', 'The Trial'), ('Das Schloss', 'The Castle'), ('Die Verwandlung', 'The Metamorphosis')], ('Der Vorleser', 'The Reader')),
    ('Ernest Hemingway', [('Der alte Mann und das Meer', 'The Old Man and the Sea'), ('Wem die Stunde schlägt', 'For Whom the Bell Tolls'), ('Fiesta', 'The Sun Also Rises')], ('Der große Gatsby', 'The Great Gatsby')),
    ('John Steinbeck', [('Früchte des Zorns', 'The Grapes of Wrath'), ('Von Mäusen und Menschen', 'Of Mice and Men'), ('Jenseits von Eden', 'East of Eden')], ('Wer die Nachtigall stört', 'To Kill a Mockingbird')),
    ('Gabriel García Márquez', [('Hundert Jahre Einsamkeit', 'One Hundred Years of Solitude'), ('Die Liebe in den Zeiten der Cholera', 'Love in the Time of Cholera'), ('Chronik eines angekündigten Todes', 'Chronicle of a Death Foretold')], ('Das Geisterhaus', 'The House of the Spirits')),
    ('Umberto Eco', [('Der Name der Rose', 'The Name of the Rose'), ('Das Foucaultsche Pendel', "Foucault's Pendulum"), ('Baudolino', 'Baldassare')], ('Das Parfum', 'Perfume')),
    ('Ken Follett', [('Die Säulen der Erde', 'The Pillars of the Earth'), ('Die Nadel', 'Eye of the Needle'), ('Sturz der Titanen', 'Fall of Giants')], ('Die Päpstin', 'Pope Joan')),
    ('Sebastian Fitzek', [('Die Therapie', 'Therapy'), ('Passagier 23', 'Passenger 23'), ('Der Seelenbrecher', 'The Soul Breaker')], ('Der Schwarm', 'The Swarm')),
    ('Erich Kästner', [('Emil und die Detektive', 'Emil and the Detectives'), ('Das fliegende Klassenzimmer', 'The Flying Classroom'), ('Das doppelte Lottchen', 'Lottie and Lisa')], ('Heidi', 'Heidi')),
    ('J. R. R. Tolkien', [('Der Hobbit', 'The Hobbit'), ('Der Herr der Ringe', 'The Lord of the Rings'), ('Das Silmarillion', 'The Silmarillion')], ('Die unendliche Geschichte', 'The Neverending Story')),
]
for author, works, other in NOT_WRITTEN:
    add('literatur',
        (f'Welches dieser Bücher hat {author} nicht geschrieben?', other[0], [w[0] for w in works]),
        (f'Which of these books was not written by {author}?', other[1], [w[1] for w in works]))
add('literatur', ('Welches dieser Märchen stammt nicht von den Brüdern Grimm?', 'Die kleine Meerjungfrau', ['Hänsel und Gretel', 'Rumpelstilzchen', 'Der Froschkönig']),
    ('Which of these fairy tales was not collected by the Brothers Grimm?', 'The Little Mermaid', ['Hansel and Gretel', 'Rumpelstiltskin', 'The Frog Prince']))
add('literatur', ('Welches dieser Märchen stammt nicht von Hans Christian Andersen?', 'Aschenputtel', ['Die kleine Meerjungfrau', 'Das hässliche Entlein', 'Die Schneekönigin']),
    ('Which of these fairy tales was not written by Hans Christian Andersen?', 'Cinderella', ['The Little Mermaid', 'The Ugly Duckling', 'The Snow Queen']))

# ---------------------------------------------------------------- weitere Kategorien
INVENTORS = [  # Erfindung (de, en), Erfinder, drei andere, Kategorie
    (('Wer erfand das Dynamit?', 'Who invented dynamite?'), 'Alfred Nobel', ['Werner von Siemens', 'Robert Bosch', 'Alfred Krupp'], 'technik'),
    (('Wer meldete 1886 den „Motorwagen“ zum Patent an, der als Geburtsurkunde des Automobils gilt?', 'Who filed the 1886 patent for the "Motorwagen", often regarded as the birth certificate of the automobile?'), 'Carl Benz', ['Rudolf Diesel', 'Gottlieb Daimler', 'Ferdinand Porsche'], 'technik'),
    (('Wer erfand den nach ihm benannten Motor, der Kraftstoff durch Verdichtung zündet?', 'Who invented the engine named after him that ignites fuel by compression?'), 'Rudolf Diesel', ['Carl Benz', 'Nikolaus Otto', 'Wilhelm Maybach'], 'technik'),
    (('Wer erfand 1817 das Laufrad, den Vorläufer des Fahrrads?', 'Who invented the draisine, the forerunner of the bicycle, in 1817?'), 'Karl Drais', ['Carl Benz', 'Pierre Michaux', 'John Kemp Starley'], 'technik'),
    (('Wer erfand 1908 den Kaffeefilter aus Papier?', 'Who invented the paper coffee filter in 1908?'), 'Melitta Bentz', ['Henriette Davidis', 'Marie Curie', 'Bertha Benz'], 'essen'),
    (('Wer gilt als Erfinderin der Berliner Currywurst?', 'Who is credited with inventing the Berlin currywurst?'), 'Herta Heuwer', ['Henriette Davidis', 'Marlene Dietrich', 'Erika Fuchs'], 'essen'),
    (('Wer erfand die Gummibärchen?', 'Who invented gummy bears?'), 'Hans Riegel', ['August Oetker', 'Theodor Hildebrand', 'Ludwig Stollwerck'], 'essen'),
    (('Wer entwickelte das World Wide Web?', 'Who invented the World Wide Web?'), 'Tim Berners-Lee', ['Bill Gates', 'Steve Jobs', 'Vint Cerf'], 'technik'),
    (('Wer erfand den Blitzableiter?', 'Who invented the lightning rod?'), 'Benjamin Franklin', ['Thomas Edison', 'Alessandro Volta', 'Michael Faraday'], 'wissenschaft'),
    (('Wer entwickelte die erste Impfung gegen die Pocken?', 'Who developed the first smallpox vaccine?'), 'Edward Jenner', ['Louis Pasteur', 'Robert Koch', 'Alexander Fleming'], 'wissenschaft'),
    (('Wer entwickelte den Phonographen, den ersten Apparat zur Tonaufnahme und -wiedergabe?', 'Who invented the phonograph, the first device for recording and playing back sound?'), 'Thomas Edison', ['Alexander Graham Bell', 'Nikola Tesla', 'Guglielmo Marconi'], 'technik'),
]
GERMAN_ONLY = {'Karl Drais', 'Melitta Bentz', 'Herta Heuwer', 'Hans Riegel'}
for (dq, eq), a, others, cat in INVENTORS:
    add(cat, (dq, a, others), None if a in GERMAN_ONLY else (eq, a, others))

FOOD = [  # Frage (de, en), richtig (de, en), falsch (de, en), Kategorie
    (('Aus welchem Land stammt das Gericht Pierogi?', 'Which country do pierogi come from?'), 'Polen', ['Russland', 'Tschechien', 'Ungarn'], ('Poland', ['Russia', 'Czechia', 'Hungary'])),
    (('Aus welchem Land stammt das Gericht Kimchi?', 'Which country is kimchi from?'), 'Korea', ['Japan', 'China', 'Vietnam'], ('Korea', ['Japan', 'China', 'Vietnam'])),
    (('Aus welchem Land stammt das Gericht Poutine?', 'Which country is poutine from?'), 'Kanada', ['USA', 'Frankreich', 'Belgien'], ('Canada', ['USA', 'France', 'Belgium'])),
    (('Aus welchem Land stammt das Gericht Pad Thai?', 'Which country is pad thai from?'), 'Thailand', ['Vietnam', 'Indonesien', 'Malaysia'], ('Thailand', ['Vietnam', 'Indonesia', 'Malaysia'])),
    (('Aus welchem Land stammt das Gericht Gulasch?', 'Which country is goulash originally from?'), 'Ungarn', ['Polen', 'Rumänien', 'Österreich'], ('Hungary', ['Poland', 'Romania', 'Austria'])),
    (('Aus welchem Land stammt das Gericht Paella?', 'Which country is paella from?'), 'Spanien', ['Portugal', 'Italien', 'Mexiko'], ('Spain', ['Portugal', 'Italy', 'Mexico'])),
    (('Aus welchem Land stammt das Gericht Raclette?', 'Which country is raclette from?'), 'Schweiz', ['Österreich', 'Deutschland', 'Italien'], ('Switzerland', ['Austria', 'Germany', 'Italy'])),
    (('Woraus besteht Hummus hauptsächlich?', 'What is hummus mainly made from?'), 'Kichererbsen', ['Linsen', 'Weiße Bohnen', 'Erbsen'], ('Chickpeas', ['Lentils', 'White beans', 'Peas'])),
    (('Welche Frucht ist die Hauptzutat von Guacamole?', 'Which fruit is the main ingredient of guacamole?'), 'Avocado', ['Mango', 'Papaya', 'Limette'], ('Avocado', ['Mango', 'Papaya', 'Lime'])),
    (('Woraus wird Tofu hergestellt?', 'What is tofu made from?'), 'Sojabohnen', ['Reis', 'Kichererbsen', 'Mais'], ('Soybeans', ['Rice', 'Chickpeas', 'Corn'])),
    (('Aus welcher Pflanze wird Tequila hergestellt?', 'Which plant is tequila made from?'), 'Agave', ['Zuckerrohr', 'Kaktusfeige', 'Mais'], ('Agave', ['Sugar cane', 'Prickly pear', 'Corn'])),
    (('Aus welcher Frucht wird Calvados gebrannt?', 'Which fruit is calvados distilled from?'), 'Äpfel', ['Kirschen', 'Pflaumen', 'Trauben'], ('Apples', ['Cherries', 'Plums', 'Grapes'])),
    (('Aus welchem Getreide wird Sake gebraut?', 'Which grain is sake brewed from?'), 'Reis', ['Gerste', 'Hirse', 'Weizen'], ('Rice', ['Barley', 'Millet', 'Wheat'])),
    (('Was ist die Hauptzutat von Marzipan?', 'What is the main ingredient of marzipan?'), 'Mandeln', ['Haselnüsse', 'Pistazien', 'Kokosraspeln'], ('Almonds', ['Hazelnuts', 'Pistachios', 'Coconut'])),
    (('Welches Kraut ist die Hauptzutat von Pesto alla genovese?', 'Which herb is the main ingredient of pesto alla genovese?'), 'Basilikum', ['Petersilie', 'Oregano', 'Rucola'], ('Basil', ['Parsley', 'Oregano', 'Arugula'])),
]
for (dq, eq), a, others, (ea, eo) in FOOD:
    add('essen', (dq, a, others), (eq, ea, eo))

ABBR = [  # Abkürzung, richtig, falsch (de), richtig, falsch (en)
    ('USB', 'Universal Serial Bus', ['Universal System Bus', 'United Serial Board', 'Unified Storage Block']),
    ('LED', 'Light Emitting Diode', ['Low Energy Display', 'Laser Emission Device', 'Light Enhanced Detector']),
    ('GPS', 'Global Positioning System', ['General Positioning Service', 'Global Planetary Sensor', 'Ground Position Signal']),
    ('RAM', 'Random Access Memory', ['Rapid Application Module', 'Read And Maintain', 'Remote Access Mode']),
    ('PDF', 'Portable Document Format', ['Printable Data File', 'Personal Document Folder', 'Protected Digital Form']),
    ('HTML', 'HyperText Markup Language', ['High Transfer Mode Link', 'Hyper Terminal Machine Language', 'Home Tool Markup Level']),
    ('WLAN', 'Wireless Local Area Network', ['Wide Link Access Node', 'Wired Local Area Network', 'World Line Access Network']),
    ('PIN', 'Personal Identification Number', ['Private Input Number', 'Personal Internet Node', 'Protected Identity Name']),
]
for a, r, w in ABBR:
    add('technik', (f'Wofür steht die Abkürzung „{a}“?', r, w), None if a == 'WLAN' else (f'What does the abbreviation "{a}" stand for?', r, w))

MISC = [
    ('politik', ('Welcher Bundeskanzler war am längsten im Amt?', 'Helmut Kohl', ['Angela Merkel', 'Konrad Adenauer', 'Helmut Schmidt']), None),
    ('natur', ('Wie viele Herzen hat ein Oktopus?', '3', ['1', '2', '4']), ('How many hearts does an octopus have?', '3', ['1', '2', '4'])),
    ('natur', ('Welches Säugetier legt Eier?', 'Schnabeltier', ['Gürteltier', 'Ameisenbär', 'Faultier']), ('Which mammal lays eggs?', 'Platypus', ['Armadillo', 'Anteater', 'Sloth'])),
    ('natur', ('Welcher Vogel kann rückwärts fliegen?', 'Kolibri', ['Schwalbe', 'Mauersegler', 'Spatz']), ('Which bird can fly backwards?', 'Hummingbird', ['Swallow', 'Swift', 'Sparrow'])),
    ('natur', ('Welche Farbe hat das Blut eines Oktopus?', 'Blau', ['Rot', 'Grün', 'Farblos']), ('What colour is the blood of an octopus?', 'Blue', ['Red', 'Green', 'Colourless'])),
]
for cat, de, en in MISC:
    add(cat, de, en)


# ---------------------------------------------------------------- Runde 2: Erfinder, Herkunft, Rekorde, Flüsse, Tiere, Sport, Sprachen, Serien
INVENTORS2 = [  # (de, en), Erfinder, drei andere, Kategorie, nur deutsch?
    (('Wer entwickelte das nach ihm benannte Verfahren, Milch durch kurzes Erhitzen haltbar zu machen?', 'Who developed the heating process named after him that makes milk keep longer?'), 'Louis Pasteur', ['Robert Koch', 'Justus von Liebig', 'Antoine Lavoisier'], 'wissenschaft', False),
    (('Wer baute 1941 mit der „Z3“ den ersten funktionsfähigen programmgesteuerten Computer?', 'Who built the Z3 in 1941, the first working programmable computer?'), 'Konrad Zuse', ['Alan Turing', 'Charles Babbage', 'John von Neumann'], 'technik', False),
    (('Wer entwickelte 1876 den Viertakt-Verbrennungsmotor, der nach ihm benannt ist?', 'Who developed the four-stroke internal combustion engine in 1876 that is named after him?'), 'Nikolaus Otto', ['Rudolf Diesel', 'Gottlieb Daimler', 'Felix Wankel'], 'technik', False),
    (('Wer erfand die Kältemaschine, auf der der moderne Kühlschrank beruht?', 'Who developed the refrigeration machine on which the modern refrigerator is based?'), 'Carl von Linde', ['Rudolf Diesel', 'Werner von Siemens', 'Robert Bosch'], 'technik', True),
    (('Wer erfand den Zauberwürfel?', "Who invented the Rubik's Cube?"), 'Ernő Rubik', ['Alexei Paschitnow', 'Ole Kirk Christiansen', 'Hans Beck'], 'technik', False),
    (('Wer entwickelte das Computerspiel Tetris?', 'Who created the video game Tetris?'), 'Alexei Paschitnow', ['Ernő Rubik', 'Shigeru Miyamoto', 'Nolan Bushnell'], 'technik', False),
    (('Wer gründete 1932 die Spielwarenfirma LEGO?', 'Who founded the toy company LEGO in 1932?'), 'Ole Kirk Christiansen', ['Hans Beck', 'Walt Disney', 'Margarete Steiff'], 'technik', False),
]
for (dq, eq), a, others, cat, de_only in INVENTORS2:
    add(cat, (dq, a, others), None if de_only else (eq, a, others))

# Herkunft von Speisen, Getränken und Instrumenten (nur Länder mit unstrittiger Zuordnung)
ORIGIN = [  # Gegenstand (de, en), Art, Land (de, en), falsche Länder (de, en), Kategorie
    (('das Gericht Tiramisu', 'the dessert tiramisu'), ('Italien', 'Italy'), (['Frankreich', 'Spanien', 'Griechenland'], ['France', 'Spain', 'Greece']), 'essen'),
    (('die kalte Suppe Gazpacho', 'the cold soup gazpacho'), ('Spanien', 'Spain'), (['Italien', 'Portugal', 'Mexiko'], ['Italy', 'Portugal', 'Mexico']), 'essen'),
    (('die Nudelsuppe Pho', 'the noodle soup pho'), ('Vietnam', 'Vietnam'), (['Thailand', 'China', 'Laos'], ['Thailand', 'China', 'Laos']), 'essen'),
    (('der Likör Ouzo', 'the spirit ouzo'), ('Griechenland', 'Greece'), (['Türkei', 'Italien', 'Zypern'], ['Turkey', 'Italy', 'Cyprus']), 'essen'),
    (('der Tresterbrand Grappa', 'the pomace brandy grappa'), ('Italien', 'Italy'), (['Spanien', 'Frankreich', 'Griechenland'], ['Spain', 'France', 'Greece']), 'essen'),
    (('das Stout-Bier Guinness', 'the stout Guinness'), ('Irland', 'Ireland'), (['England', 'Schottland', 'Belgien'], ['England', 'Scotland', 'Belgium']), 'essen'),
    (('das Instrument Didgeridoo', 'the instrument didgeridoo'), ('Australien', 'Australia'), (['Neuseeland', 'Südafrika', 'Kanada'], ['New Zealand', 'South Africa', 'Canada']), 'musik'),
    (('das Instrument Sitar', 'the instrument sitar'), ('Indien', 'India'), (['Türkei', 'Thailand', 'Marokko'], ['Turkey', 'Thailand', 'Morocco']), 'musik'),
    (('das Instrument Balalaika', 'the instrument balalaika'), ('Russland', 'Russia'), (['Polen', 'Ungarn', 'Finnland'], ['Poland', 'Hungary', 'Finland']), 'musik'),
    (('das Instrument Alphorn', 'the instrument alphorn'), ('Schweiz', 'Switzerland'), (['Norwegen', 'Schottland', 'Spanien'], ['Norway', 'Scotland', 'Spain']), 'musik'),
    (('das Instrument Bouzouki', 'the instrument bouzouki'), ('Griechenland', 'Greece'), (['Italien', 'Spanien', 'Portugal'], ['Italy', 'Spain', 'Portugal']), 'musik'),
    (('das Instrument Steelpan', 'the instrument steelpan'), ('Trinidad und Tobago', 'Trinidad and Tobago'), (['Jamaika', 'Kuba', 'Brasilien'], ['Jamaica', 'Cuba', 'Brazil']), 'musik'),
    (('das Orchester Gamelan', 'the orchestra type gamelan'), ('Indonesien', 'Indonesia'), (['Indien', 'Japan', 'Mongolei'], ['India', 'Japan', 'Mongolia']), 'musik'),
    (('das Instrument Shamisen', 'the instrument shamisen'), ('Japan', 'Japan'), (['China', 'Korea', 'Thailand'], ['China', 'Korea', 'Thailand']), 'musik'),
]
for (dn, en), (dl, el), (dw, ew), cat in ORIGIN:
    add(cat, (f'Aus welchem Land stammt {dn}?', dl, dw), (f'Which country does {en} come from?', el, ew))

# Rekorde und Superlative
SUPER = [  # (de, en) Frage, richtig, falsch, Kategorie
    (('Welcher Fluss ist der längste Europas?', 'Which is the longest river in Europe?'), ('Wolga', 'Volga'), (['Donau', 'Rhein', 'Dnepr'], ['Danube', 'Rhine', 'Dnieper']), 'geografie'),
    (('Welcher Fluss ist der längste, der in Deutschland fließt (auf deutschem Gebiet)?', 'Which river has the longest course within Germany?'), ('Rhein', 'Rhine'), (['Elbe', 'Donau', 'Main'], ['Elbe', 'Danube', 'Main']), 'geografie'),
    (('Welcher ist der größte Süßwassersee Europas?', 'What is the largest freshwater lake in Europe?'), ('Ladogasee', 'Lake Ladoga'), (['Onegasee', 'Vänern', 'Balaton'], ['Lake Onega', 'Lake Vänern', 'Lake Balaton']), 'geografie'),
    (('Welcher See ist der tiefste der Erde?', 'Which lake is the deepest in the world?'), ('Baikalsee', 'Lake Baikal'), (['Tanganjikasee', 'Titicacasee', 'Victoriasee'], ['Lake Tanganyika', 'Lake Titicaca', 'Lake Victoria']), 'geografie'),
    (('Welche ist die größte Heißwüste der Erde?', 'What is the largest hot desert in the world?'), ('Sahara', 'Sahara'), (['Gobi', 'Kalahari', 'Arabische Wüste'], ['Gobi', 'Kalahari', 'Arabian Desert']), 'geografie'),
    (('Welcher Berg ist der höchste Südamerikas?', 'What is the highest mountain in South America?'), ('Aconcagua', 'Aconcagua'), (['Chimborazo', 'Huascarán', 'Ojos del Salado'], ['Chimborazo', 'Huascarán', 'Ojos del Salado']), 'geografie'),
    (('Welcher Berg ist der höchste Nordamerikas?', 'What is the highest mountain in North America?'), ('Denali', 'Denali'), (['Mount Logan', 'Mount Whitney', 'Pico de Orizaba'], ['Mount Logan', 'Mount Whitney', 'Pico de Orizaba']), 'geografie'),
    (('Welches Land hat die meisten Zeitzonen (einschließlich Überseegebieten)?', 'Which country has the most time zones (including overseas territories)?'), ('Frankreich', 'France'), (['Russland', 'USA', 'China'], ['Russia', 'United States', 'China']), 'geografie'),
    (('Welches ist das flächenmäßig größte Land Afrikas?', 'What is the largest country in Africa by area?'), ('Algerien', 'Algeria'), (['Sudan', 'Demokratische Republik Kongo', 'Libyen'], ['Sudan', 'Democratic Republic of the Congo', 'Libya']), 'geografie'),
    (('Welches ist das flächenmäßig kleinste Land Afrikas?', 'What is the smallest country in Africa by area?'), ('Seychellen', 'Seychelles'), (['Gambia', 'Mauritius', 'Komoren'], ['The Gambia', 'Mauritius', 'Comoros']), 'geografie'),
    (('Welches Land hat die meisten Einwohner?', 'Which country has the largest population?'), ('Indien', 'India'), (['China', 'USA', 'Indonesien'], ['China', 'United States', 'Indonesia']), 'geografie'),
    (('Welche ist die größte Insel der Erde (ohne Kontinente)?', 'What is the largest island in the world (not counting continents)?'), ('Grönland', 'Greenland'), (['Neuguinea', 'Borneo', 'Madagaskar'], ['New Guinea', 'Borneo', 'Madagascar']), 'geografie'),
    (('Welche ist die größte Insel Europas?', 'What is the largest island in Europe?'), ('Großbritannien', 'Great Britain'), (['Island', 'Irland', 'Sizilien'], ['Iceland', 'Ireland', 'Sicily']), 'geografie'),
    (('Welches ist das längste Gebirge der Erde (an Land)?', 'What is the longest mountain range on land?'), ('Anden', 'Andes'), (['Rocky Mountains', 'Himalaya', 'Alpen'], ['Rocky Mountains', 'Himalayas', 'Alps']), 'geografie'),
    (('Welche Katze ist die größte der Welt?', 'Which is the largest cat species in the world?'), ('Tiger', 'Tiger'), (['Löwe', 'Jaguar', 'Leopard'], ['Lion', 'Jaguar', 'Leopard']), 'natur'),
    (('Welcher Vogel ist der kleinste der Welt?', 'Which is the smallest bird in the world?'), ('Bienenelfe', 'Bee hummingbird'), (['Zaunkönig', 'Wintergoldhähnchen', 'Blaumeise'], ['Wren', 'Goldcrest', 'Blue tit']), 'natur'),
    (('Welches Tier hat das größte Gehirn?', 'Which animal has the largest brain?'), ('Pottwal', 'Sperm whale'), (['Elefant', 'Blauwal', 'Delfin'], ['Elephant', 'Blue whale', 'Dolphin']), 'natur'),
    (('Welches Landtier hat die größten Augen?', 'Which land animal has the largest eyes?'), ('Strauß', 'Ostrich'), (['Elefant', 'Eule', 'Giraffe'], ['Elephant', 'Owl', 'Giraffe']), 'natur'),
    (('Welches Wirbeltier wird am ältesten?', 'Which vertebrate lives the longest?'), ('Grönlandhai', 'Greenland shark'), (['Riesenschildkröte', 'Blauwal', 'Elefant'], ['Giant tortoise', 'Blue whale', 'Elephant']), 'natur'),
    (('Welcher Vogel ist der schnellste im Sturzflug?', 'Which bird is the fastest in a dive?'), ('Wanderfalke', 'Peregrine falcon'), (['Steinadler', 'Mauersegler', 'Kolibri'], ['Golden eagle', 'Swift', 'Hummingbird']), 'natur'),
]
for (dq, eq), (dr, er), (dw, ew), cat in SUPER:
    add(cat, (dq, dr, dw), (eq, er, ew))

add('natur', ('Wie lange ist ein Elefantenweibchen trächtig?', '22 Monate', ['9 Monate', '12 Monate', '16 Monate']),
    ('How long is an elephant pregnant?', '22 months', ['9 months', '12 months', '16 months']))
add('natur', ('Welches Landsäugetier hat die längste Tragzeit?', 'Elefant', ['Nashorn', 'Giraffe', 'Flusspferd']),
    ('Which land mammal has the longest gestation period?', 'Elephant', ['Rhinoceros', 'Giraffe', 'Hippopotamus']))
add('natur', ('Bei welchem Tier trägt das Männchen die Jungen aus?', 'Seepferdchen', ['Delfin', 'Hai', 'Kugelfisch']),
    ('In which animal does the male carry the young until birth?', 'Seahorse', ['Dolphin', 'Shark', 'Pufferfish']))
add('natur', ('Wovon bekommen Flamingos ihre rosa Farbe?', 'Von ihrer Nahrung (Carotinoide)', ['Vom Sonnenlicht', 'Vom Salzwasser', 'Von ihrem Erbgut']),
    ('Where do flamingos get their pink colour from?', 'Their food (carotenoids)', ['Sunlight', 'Salt water', 'Their genes']))

# Flüsse: durch welches Land fließt der Fluss nicht?
RIVERS = [  # Fluss (de, en), nicht, drei Länder durch die er fließt (de, en)
    (('die Donau', 'the Danube'), ('Tschechien', 'Czechia'), (['Slowakei', 'Ungarn', 'Serbien'], ['Slovakia', 'Hungary', 'Serbia'])),
    (('der Rhein', 'the Rhine'), ('Belgien', 'Belgium'), (['Schweiz', 'Deutschland', 'Niederlande'], ['Switzerland', 'Germany', 'the Netherlands'])),
    (('der Nil', 'the Nile'), ('Libyen', 'Libya'), (['Ägypten', 'Sudan', 'Uganda'], ['Egypt', 'Sudan', 'Uganda'])),
    (('der Amazonas', 'the Amazon'), ('Argentinien', 'Argentina'), (['Brasilien', 'Peru', 'Kolumbien'], ['Brazil', 'Peru', 'Colombia'])),
    (('der Mekong', 'the Mekong'), ('Malaysia', 'Malaysia'), (['Laos', 'Kambodscha', 'Vietnam'], ['Laos', 'Cambodia', 'Vietnam'])),
    (('der Euphrat', 'the Euphrates'), ('Iran', 'Iran'), (['Türkei', 'Syrien', 'Irak'], ['Turkey', 'Syria', 'Iraq'])),
    (('der Dnepr', 'the Dnieper'), ('Polen', 'Poland'), (['Russland', 'Belarus', 'Ukraine'], ['Russia', 'Belarus', 'Ukraine'])),
    (('der Sambesi', 'the Zambezi'), ('Kenia', 'Kenya'), (['Sambia', 'Angola', 'Mosambik'], ['Zambia', 'Angola', 'Mozambique'])),
    (('der Indus', 'the Indus'), ('Bangladesch', 'Bangladesh'), (['Pakistan', 'Indien', 'China'], ['Pakistan', 'India', 'China'])),
]
for (dr, er), (dn, en_), (dy, ey) in RIVERS:
    add('geografie', (f'Durch welches dieser Länder fließt {dr} nicht?', dn, dy), (f'Which of these countries does {er} not flow through?', en_, ey))

# Sport-Rekorde (nur Rekorde, die nicht zeitabhängig kippen können)
SPORT = [
    (('Wer erzielte die meisten Tore in der Geschichte der Fußball-Bundesliga?', 'Who scored the most goals in Bundesliga history?'), ('Gerd Müller', 'Gerd Müller'), (['Klaus Fischer', 'Jupp Heynckes', 'Robert Lewandowski'],) * 2),
    (('Welcher Verein hat die Champions League (inklusive Europapokal der Landesmeister) am häufigsten gewonnen?', 'Which club has won the European Cup / Champions League most often?'), ('Real Madrid', 'Real Madrid'), (['AC Mailand', 'FC Liverpool', 'FC Bayern München'], ['AC Milan', 'Liverpool', 'Bayern Munich'])),
    (('Welche Nationalmannschaft hat an allen Fußball-Weltmeisterschaften teilgenommen?', 'Which national team has played at every FIFA World Cup?'), ('Brasilien', 'Brazil'), (['Deutschland', 'Italien', 'Argentinien'], ['Germany', 'Italy', 'Argentina'])),
    (('Wer ist der beste Punktesammler der NBA-Geschichte?', "Who is the NBA's all-time leading scorer?"), ('LeBron James', 'LeBron James'), (['Kareem Abdul-Jabbar', 'Michael Jordan', 'Kobe Bryant'],) * 2),
]
for (dq, eq), (dr, er), (dw, ew) in SPORT:
    add('sport', (dq, dr, dw), (eq, er, ew))

# Sprachen: Amtssprache in welchem Land?
LANG = [  # Sprache (de, en), Land (de, en), falsche (de, en)
    (('Portugiesisch', 'Portuguese'), ('Mosambik', 'Mozambique'), (['Kenia', 'Tansania', 'Südafrika'], ['Kenya', 'Tanzania', 'South Africa'])),
    (('Spanisch', 'Spanish'), ('Äquatorialguinea', 'Equatorial Guinea'), (['Brasilien', 'Belize', 'Haiti'], ['Brazil', 'Belize', 'Haiti'])),
    (('Französisch', 'French'), ('Senegal', 'Senegal'), (['Ghana', 'Nigeria', 'Kenia'], ['Ghana', 'Nigeria', 'Kenya'])),
    (('Englisch', 'English'), ('Ghana', 'Ghana'), (['Senegal', 'Angola', 'Brasilien'], ['Senegal', 'Angola', 'Brazil'])),
    (('Deutsch', 'German'), ('Luxemburg', 'Luxembourg'), (['Niederlande', 'Tschechien', 'Ungarn'], ['the Netherlands', 'Czechia', 'Hungary'])),
    (('Niederländisch', 'Dutch'), ('Suriname', 'Suriname'), (['Guyana', 'Venezuela', 'Brasilien'], ['Guyana', 'Venezuela', 'Brazil'])),
    (('Arabisch', 'Arabic'), ('Tschad', 'Chad'), (['Niger', 'Mali', 'Nigeria'], ['Niger', 'Mali', 'Nigeria'])),
    (('Russisch', 'Russian'), ('Belarus', 'Belarus'), (['Ukraine', 'Moldau', 'Litauen'], ['Ukraine', 'Moldova', 'Lithuania'])),
    (('Suaheli', 'Swahili'), ('Tansania', 'Tanzania'), (['Äthiopien', 'Sambia', 'Mosambik'], ['Ethiopia', 'Zambia', 'Mozambique'])),
    (('Quechua (neben Spanisch)', 'Quechua (alongside Spanish)'), ('Peru', 'Peru'), (['Argentinien', 'Chile', 'Brasilien'], ['Argentina', 'Chile', 'Brazil'])),
    (('Guaraní (neben Spanisch)', 'Guaraní (alongside Spanish)'), ('Paraguay', 'Paraguay'), (['Uruguay', 'Chile', 'Venezuela'], ['Uruguay', 'Chile', 'Venezuela'])),
    (('Amharisch', 'Amharic'), ('Äthiopien', 'Ethiopia'), (['Kenia', 'Nigeria', 'Ghana'], ['Kenya', 'Nigeria', 'Ghana'])),
]
for (ds, es), (dl, el), (dw, ew) in LANG:
    add('geografie', (f'In welchem dieser Länder ist {ds} Amtssprache?', dl, dw), (f'In which of these countries is {es} an official language?', el, ew))

# Serien: Wer spielt die Hauptrolle?
SERIES = [  # Serie (de, en), Hauptdarsteller, falsche, nur deutsch?
    ('Breaking Bad', 'Bryan Cranston', ['Aaron Paul', 'Bob Odenkirk', 'Jon Hamm'], False),
    ('Sherlock', 'Benedict Cumberbatch', ['Martin Freeman', 'Jude Law', 'Robert Downey Jr.'], False),
    ('Dr. House', 'Hugh Laurie', ['Dominic West', 'Patrick Dempsey', 'Noah Wyle'], False),
    ('Die Sopranos', 'James Gandolfini', ['Steve Buscemi', 'Michael Imperioli', 'Joe Pantoliano'], False),
    ('Mad Men', 'Jon Hamm', ['John Slattery', 'Vincent Kartheiser', 'Bryan Cranston'], False),
    ('The Walking Dead', 'Andrew Lincoln', ['Norman Reedus', 'Jon Bernthal', 'Steven Yeun'], False),
    ('Dexter', 'Michael C. Hall', ['Bryan Cranston', 'Jon Hamm', 'Hugh Laurie'], False),
    ('Grey’s Anatomy', 'Ellen Pompeo', ['Sandra Oh', 'Katherine Heigl', 'Kate Walsh'], False),
    ('Magnum', 'Tom Selleck', ['Don Johnson', 'Lee Majors', 'Erik Estrada'], False),
    ('MacGyver', 'Richard Dean Anderson', ['David Hasselhoff', 'Lee Majors', 'Michael Landon'], False),
    ('Knight Rider', 'David Hasselhoff', ['Lee Majors', 'Tom Selleck', 'Don Johnson'], False),
    ('Derrick', 'Horst Tappert', ['Fritz Wepper', 'Götz George', 'Gustl Bayrhammer'], True),
    ('Die Schwarzwaldklinik', 'Klausjürgen Wussow', ['Sascha Hehn', 'Thomas Fritsch', 'Horst Tappert'], True),
    ('Stromberg', 'Christoph Maria Herbst', ['Bastian Pastewka', 'Michael Kessler', 'Oliver Pocher'], True),
]
for t, a, others, de_only in SERIES:
    add('film', (f'Wer spielt die Hauptrolle in der Serie „{t}“?', a, others),
        None if de_only else (f'Who plays the lead role in the TV series "{t}"?', a, others))


# ---------------------------------------------------------------- schreiben
def check(q, lang):
    text, right, wrong = q
    assert 10 <= len(text) <= 300 and text[-1] in '?.:…', text
    assert len(wrong) == 3 and len({right.lower(), *[w.lower() for w in wrong]}) == 4, (text, right, wrong)
    assert all(1 <= len(a) <= 100 for a in [right, *wrong]), text


# Dubletten gegenüber den vorhandenen Dateien: gleiche richtige Antwort und gleicher Titel in Anführungszeichen
# oder (nach Abzug von Füllwörtern) mindestens die Hälfte der Fragewörter gemeinsam.
STOP = set('''der die das ein eine einer eines welche welcher welches wie wer was wo wann in im auf von zu mit und oder ist hat war wurde
wird den dem des für als nicht aus am an bei nach heißt dieser dieses diese führte regie jahr jahre stammt erschien song album film schrieb
viele vielen land länder ländern landgrenze bundesland stadt grenzt liegt element ordnungszahl symbol hat
the a an of is was which who what where when to and or for from by with not these this that are did does do directed wrote year
released first song album film countries country border borders share many does have has land these following one capital state
chemical atomic number many'''.split())


def norm(s):
    return ' '.join(re.findall(r'\w+', s.lower()))


def toks(s):
    return {w for w in norm(s).split() if w not in STOP and len(w) > 2}


def quoted(s):
    return {norm(m) for m in re.findall(r'[„"“]([^“"”]+)[“"”]', s)}


# Diese Fragen waren Dubletten von Fragen, die swap.py inzwischen ersetzt hat. Der Vergleich sieht die Vorgänger nicht
# mehr, die Nachfolger stehen in de-obmannskinder.json (hat Nachrang).
COVERED = {
    'Wer schrieb „Max und Moritz“?',
    'Wer meldete 1886 den „Motorwagen“ zum Patent an, der als Geburtsurkunde des Automobils gilt?',
    'Woraus besteht Hummus hauptsächlich?',
    'Woraus wird Tofu hergestellt?',
    'Wie viele Herzen hat ein Oktopus?',
    'Welcher See ist der tiefste der Erde?',
    'Welches ist das flächenmäßig größte Land Afrikas?',
    'Welcher Vogel ist der schnellste im Sturzflug?',
    'Wie lange ist ein Elefantenweibchen trächtig?',
}


def load_existing(lang):
    """Liest alle vorhandenen Fragen der Sprache: richtige Antwort -> Fragetexte, dazu die Häufigkeit jedes Worts."""
    pool, df = {}, {}
    # Die später ergänzten Dateien (unclear_build.py, food_build.py, sport_build.py, compare_build.py) haben Nachrang:
    # Sie weichen den Quiz-Fragen, nicht umgekehrt
    later = {f'{lang}-{n}.json' for n in ('obmannskinder', 'quizzie', 'zepcon', 'sp4c38', 'gerritkainz', 'food', 'sport', 'compare')}
    for f in sorted(os.listdir(out)):
        if f.startswith(lang + '-') and f.endswith('.json') and f != f'{lang}-quiz.json' and f not in later:
            for q in json.load(open(os.path.join(out, f), encoding='utf-8'))['questions']:
                if 'correct' not in q or 'image' in q:
                    continue  # Schätzen und Reihenfolge; bei Bildfragen sagt der Text nichts über den Inhalt
                pool.setdefault(q['correct'].lower(), []).append(q['text'])
                for w in toks(q['text']):
                    df[w] = df.get(w, 0) + 1
    return pool, df


def duplicate_of(text, right, pool, df):
    # Nur seltene Wörter zählen (nicht „Land“, „Stadt“, „Element“ …), sonst melden Vorlagenfragen sich gegenseitig
    rare = lambda t: {w for w in t if df.get(w, 0) <= 60}
    tq, qq = rare(toks(text)), quoted(text)
    for other in pool.get(right.lower(), []):
        if norm(other) == norm(text) or (qq & quoted(other)):
            return other
        to = rare(toks(other))
        if tq and to and len(tq & to) / min(len(tq), len(to)) >= 0.5:
            return other
    return None


for lang, idx, src in (('de', 1, 'OpenQuiz-Projekt (eigene Fragen nach festen Mustern)'), ('en', 2, 'OpenQuiz project (original questions from fixed patterns)')):
    qs = []
    pool, df = load_existing(lang)
    seen = set()
    for item in Q:
        q = item[idx]
        if not q:
            continue
        check(q, lang)
        if norm(q[0]) in seen:
            raise SystemExit(f'Doppelte Frage: {q[0]}')
        seen.add(norm(q[0]))
        if q[0] in COVERED:
            continue
        dup = duplicate_of(q[0], q[1], pool, df) or next((t for ts in pool.values() for t in ts if norm(t) == norm(q[0])), None)
        if dup:
            print(f'  [{lang}] entfernt: {q[0]}  (schon vorhanden: {dup})')
            continue
        qs.append({'category': item[0], 'text': q[0], 'correct': q[1], 'wrong': list(q[2])})
    path = os.path.join(out, f'{lang}-quiz.json')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump({'language': lang, 'source': src, 'license': 'CC BY-SA 4.0', 'questions': qs}, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(lang, len(qs))
