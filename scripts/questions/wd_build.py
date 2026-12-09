# Erzeugt zweisprachige Quizfragen aus Wikidata-Abfragen (CC0).
import json, sys, os, random, hashlib, re
from collections import defaultdict
src, out = sys.argv[1], sys.argv[2]
FIX = {'Königreich der Niederlande': 'Niederlande', 'Kingdom of the Netherlands': 'Netherlands', 'Königreich Dänemark': 'Dänemark',
       'Kingdom of Denmark': 'Denmark', 'Naoero': 'Nauru', 'Freie Hansestadt Bremen': 'Bremen', 'Free Hanseatic City of Bremen': 'Bremen', "People's Republic of China": 'China', 'Volksrepublik China': 'China'}
def load(n):
    p = os.path.join(src, n + '.json')
    rows = json.load(open(p)) if os.path.exists(p) else []
    return [{k: FIX.get(v, v) for k, v in r.items()} for r in rows]
qid = lambda u: u.rsplit('/', 1)[-1]
BAD_LABEL = re.compile(r'^Q\d+$|[()]')
DE, EN = [], []
stats = defaultdict(int)

def rng(key): return random.Random(int(hashlib.sha256(key.encode()).hexdigest()[:12], 16))

def emit(gen, cat, diff, q_de, q_en, correct, pools, exclude=()):
    """correct=(id,de,en); pools: Listen von (id,de,en), bevorzugt in Reihenfolge."""
    cid, cde, cen = correct
    if BAD_LABEL.search(cde) or BAD_LABEL.search(cen): return False
    ex = set(exclude) | {cid}
    used_de, used_en = {cde.lower()}, {cen.lower()}
    picks = []
    r = rng(q_en)
    for pool in pools:
        cand = [p for p in pool if p[0] not in ex]
        r.shuffle(cand)
        for p in cand:
            if len(picks) == 3: break
            if BAD_LABEL.search(p[1]) or BAD_LABEL.search(p[2]): continue
            if p[1].lower() in used_de or p[2].lower() in used_en: continue
            picks.append(p); used_de.add(p[1].lower()); used_en.add(p[2].lower()); ex.add(p[0])
    if len(picks) < 3: return False
    if gen in ('currencies', 'elements', 'dishes'):
        cde, cen = cde[:1].upper() + cde[1:], cen[:1].upper() + cen[1:]
        picks = [(p[0], p[1][:1].upper() + p[1][1:], p[2][:1].upper() + p[2][1:]) for p in picks]
    src_note = f'Wikidata ({cid})' if cid.startswith('Q') else 'Wikidata'
    DE.append({'category': cat, 'text': q_de, 'correct': cde, 'wrong': [p[1] for p in picks], 'source': src_note})
    EN.append({'category': cat, 'text': q_en, 'correct': cen, 'wrong': [p[2] for p in picks], 'source': src_note})
    stats[gen] += 1
    return True

def tiers(rows, key, easy, medium):
    """Schwierigkeit nach Bekanntheit (Anzahl Wikipedia-Sprachversionen)."""
    v = int(rows[key]) if isinstance(rows, dict) else rows
    return 'easy' if v >= easy else 'medium' if v >= medium else 'hard'

EN_THE = {'Netherlands','United States','United Kingdom','Philippines','Bahamas','The Gambia','Gambia','Czech Republic','Central African Republic',
          'Dominican Republic','Democratic Republic of the Congo','Republic of the Congo','United Arab Emirates','Comoros','Maldives',
          'Marshall Islands','Seychelles','Solomon Islands','Vatican City','Kingdom of the Netherlands','People\'s Republic of China'}
def en_country(n): return ('the ' + n) if n in EN_THE and not n.startswith('The ') else n
SEED_SKIP = {'Australien', 'Schweiz', 'Indonesien', 'Israel', 'Äquatorialguinea', 'Palästina'}

# --- Hauptstädte ---
rows = load('capitals')
by_c = defaultdict(list)
for x in rows: by_c[x['c']].append(x)
caps = {}
for c, xs in by_c.items():
    if len({x['cap'] for x in xs}) != 1: continue  # mehrere Hauptstädte (z. B. Bolivien) überspringen
    caps[c] = xs[0] | {'conts': {x['cont'] for x in xs}}
pool_by_cont = defaultdict(list)
for c, x in caps.items():
    for k in x['conts']: pool_by_cont[k].append((qid(x['cap']), x['capDe'], x['capEn']))
allcaps = [(qid(x['cap']), x['capDe'], x['capEn']) for x in caps.values()]
for c, x in caps.items():
    if x['cDe'] in SEED_SKIP: continue
    if x['cDe'][:4].lower() in x['capDe'].lower() or x['cEn'][:4].lower() in x['capEn'].lower(): continue  # Stadtstaaten u. Ä.
    links = int(x['links'])
    diff = 'easy' if links >= 340 else 'medium' if links >= 290 else 'hard'
    emit('capitals', 'geografie', diff, f"Wie heißt die Hauptstadt des Staates {x['cDe']}?", f"What is the capital of {en_country(x['cEn'])}?",
         (qid(x['cap']), x['capDe'], x['capEn']), [p for k in x['conts'] for p in [pool_by_cont[k]]] + [allcaps])

# --- Währungen ---
rows = load('currencies')
by_c = defaultdict(list)
for x in rows: by_c[x['c']].append(x)
cur_pool = defaultdict(list); allcur = {}
for c, xs in by_c.items():
    for x in xs:
        cur_pool[x['cont']].append((qid(x['cur']), x['curDe'], x['curEn'])); allcur[qid(x['cur'])] = (qid(x['cur']), x['curDe'], x['curEn'])
for c, xs in by_c.items():
    if len({x['cur'] for x in xs}) != 1: continue
    x = xs[0]
    if x['curEn'] == 'euro' or x['cEn'] in ('State of Palestine', 'Palestine', 'Peru'): continue
    stem_de, stem_en = x['cDe'][:4].lower(), x['cEn'][:4].lower()
    if stem_de in x['curDe'].lower() or stem_en in x['curEn'].lower(): continue  # Name verrät die Antwort
    links = int(x['links'])
    diff = 'medium' if links >= 330 else 'hard'
    pools = [[p for p in cur_pool[k] if p[0] != qid(x['cur'])] for k in {y['cont'] for y in xs}] + [list(allcur.values())]
    # Distraktoren dürfen den Ländernamen ebenfalls nicht enthalten (sonst wird geraten)
    pools = [[p for p in pl if stem_de not in p[1].lower()] for pl in pools]
    emit('currencies', 'politik', diff, f"Welche Währung gilt im Staat {x['cDe']}?", f"What is the currency of {en_country(x['cEn'])}?",
         (qid(x['cur']), x['curDe'], x['curEn']), pools)

def cap1(s): return s[:1].upper() + s[1:] if s else s

# --- Chemische Elemente: Symbol -> Name ---
els = {}
for x in load('elements'):
    n = int(float(x['num']))
    if n > 92 or x['sym'] in ('Au', 'K'): continue
    els.setdefault(qid(x['el']), (n, x['sym'], cap1(x['elDe']), cap1(x['elEn'])))
famous = {1,2,6,7,8,10,11,12,13,14,15,16,17,18,20,26,29,30,47,50,53,74,78,80,82,86,88,92}
elpool = [(k, v[2], v[3]) for k, v in els.items()]
for k, (n, sym, de, en) in sorted(els.items(), key=lambda kv: kv[1][0]):
    if n not in famous and n > 30: continue
    diff = 'easy' if n in {1,2,6,7,8,26,29} else 'medium' if n <= 20 or n in famous else 'hard'
    first = [p for p in elpool if p[1][0] == sym[0] or p[2][0] == sym[0]]
    emit('elements', 'wissenschaft', diff, f'Welches chemische Element hat das Symbol {sym}?', f'Which chemical element has the symbol {sym}?',
         (k, de, en), [first, [p for p in elpool if els[p[0]][0] <= 56]])

# --- Werk -> Urheber (Romane, Gemälde, Opern, Filme, Bauwerke, Programmiersprachen) ---
SKIP_WORKS = {'Odyssee', 'Ilias', 'Der Ursprung der Welt', 'Bibel'}
SEED_TITLES = {'1984', 'Die Blechtrommel', 'Der kleine Prinz', 'Mona Lisa', 'Der Schrei', 'Titanic', 'Sagrada Família', 'David', 'Die vier Jahreszeiten', 'Faust'}
def works(name, cat, q_de, q_en, easy, medium, kind_filter=None, limit=60):
    rows = [{('w' + k[1:] if k[:1] == 'p' and k[1:] in ('', 'De', 'En') else k): v for k, v in r.items()} for r in load(name)]
    by_w = defaultdict(list)
    for x in rows: by_w[x['w']].append(x)
    creators = {}
    for xs in by_w.values():
        for x in xs: creators[qid(x['a'])] = (qid(x['a']), x['aDe'], x['aEn'])
    pool = list(creators.values())
    seen_titles, seen_auth, n = set(), set(), 0
    for w, xs in sorted(by_w.items(), key=lambda kv: -int(kv[1][0]['links'])):
        x = xs[0]
        if n >= limit or x['a'] in seen_auth or x['wDe'] in SKIP_WORKS: continue
        if x['wDe'] in SEED_TITLES or x['wDe'].lower() in seen_titles: continue
        if kind_filter and not kind_filter(x): continue
        auth = {qid(y['a']) for y in xs}
        if len(auth) > 1 and name != 'companies': continue  # mehrere Urheber: nicht eindeutig
        surname = x['aEn'].split()[-1].lower()
        if surname in x['wEn'].lower() or surname in x['wDe'].lower(): continue  # Titel verrät den Urheber
        seen_titles.add(x['wDe'].lower())
        year = (x.get('date') or '')[:4]
        diff = tiers(x, 'links', easy, medium)
        fmt = dict(de=x['wDe'], en=x['wEn'], year=year)
        if emit(name, cat, diff, q_de.format(**fmt), q_en.format(**fmt), (qid(x['a']), x['aDe'], x['aEn']), [pool], exclude=auth):
            seen_auth.add(x['a']); n += 1

works('novels2', 'literatur', 'Wer schrieb den Roman „{de}“?', 'Who wrote the novel "{en}"?', 110, 75, limit=70)
works('paintings', 'kunst', 'Wer malte das Bild „{de}“?', 'Who painted "{en}"?', 60, 40)
works('operas', 'musik', 'Wer komponierte die Oper „{de}“?', 'Who composed the opera "{en}"?', 55, 38)
works('films', 'film', 'Wer führte Regie bei „{de}“ ({year})?', 'Who directed "{en}" ({year})?', 120, 80, kind_filter=lambda x: (x.get('date') or '')[:4].isdigit())
# works('buildings', 'kunst', 'Wer war der Architekt des Bauwerks „{de}“?', 'Who was the architect of "{en}"?', 120, 80)
# works('proglangs', 'technik', 'Wer entwarf die Programmiersprache {de}?', 'Who designed the programming language {en}?', 80, 50)

# --- Monde -> Planet (nur die bekannteren Monde) ---
rows = load('moons')
planets = {'Q111': ('Q111', 'Mars', 'Mars'), 'Q319': ('Q319', 'Jupiter', 'Jupiter'), 'Q193': ('Q193', 'Saturn', 'Saturn'),
           'Q324': ('Q324', 'Uranus', 'Uranus'), 'Q332': ('Q332', 'Neptun', 'Neptune')}
MOON_FIX = {'Neptun I Triton': 'Triton'}
seen = set()
for x in sorted(rows, key=lambda x: -int(x['links'])):
    if x['m'] in seen or qid(x['p']) not in planets or len(seen) >= 18: continue
    seen.add(x['m'])
    m_de = MOON_FIX.get(x['mDe'], x['mDe'])
    diff = 'medium' if x['mEn'] in ('Titan', 'Phobos', 'Europa', 'Io', 'Ganymede', 'Callisto', 'Deimos', 'Triton') else 'hard'
    emit('moons', 'wissenschaft', diff, f'Um welchen Planeten kreist der Mond {m_de}?', f'Which planet does the moon {x["mEn"]} orbit?',
         planets[qid(x['p'])], [list(planets.values())])

# Kontinent je Staat (für plausible falsche Antworten aus derselben Weltgegend)
continent = defaultdict(set)
for x in load('capitals'): continent[qid(x['c'])].add(x['cont'])
def same_continent(cid, pool):
    cs = continent.get(cid, set())
    return [p for p in pool if continent.get(p[0], set()) & cs]
country_pool = {}
for x in load('capitals'): country_pool[qid(x['c'])] = (qid(x['c']), x['cDe'], x['cEn'])
country_pool = list(country_pool.values())

# --- Berge -> Land (nur Berge in genau einem Staat) ---
rows = load('mountains')
by_m = defaultdict(list)
for x in rows: by_m[x['m']].append(x)
n = 0
for m, xs in sorted(by_m.items(), key=lambda kv: -int(kv[1][0]['links'])):
    x = xs[0]; cs = {qid(y['c']) for y in xs}
    if len(cs) != 1 or n >= 45 or x['mDe'] in ('Mount Everest', 'Mount Rushmore', 'Zugspitze', 'Montagne Pelée'): continue
    name_de = x['mDe'][5:] if x['mDe'].startswith('Berg ') else x['mDe']
    if emit('mountains', 'geografie', tiers(x, 'links', 110, 70), f'In welchem Land liegt der Berg {name_de}?', f'In which country is {x["mEn"]}?',
            (qid(x['c']), x['cDe'], x['cEn']), [same_continent(qid(x['c']), country_pool), country_pool], exclude=cs):
        n += 1

# --- Welterbestätten -> Land (ohne Städte, deren Land offensichtlich ist) ---
capital_names = {x['capDe'] for x in load('capitals')}
rows = load('heritage_de')
by_x = defaultdict(list)
for x in rows: by_x[x['x']].append(x)
n = 0
for k, xs in sorted(by_x.items(), key=lambda kv: -int(kv[1][0]['links'])):
    x = xs[0]; cs = {qid(y['c']) for y in xs}
    if len(cs) > 1 or n >= 60 or x['xDe'] in capital_names or x['xDe'] in ('Taj Mahal', 'Kölner Dom', 'KZ Auschwitz', 'Berg Olymp'): continue
    if x['cDe'][:5] in x['xDe'] or x['cEn'][:5] in x['xEn']: continue
    if emit('heritage', 'kunst', tiers(x, 'links', 130, 90), f'In welchem Land befindet sich die Welterbestätte „{x["xDe"]}“?',
            f'In which country is the World Heritage Site "{x["xEn"]}"?', (qid(x['c']), x['cDe'], x['cEn']),
            [same_continent(qid(x['c']), country_pool), country_pool], exclude=cs):
        n += 1

# --- Literaturnobelpreis ---
FAMOUS = {'Thomas Mann','Hermann Hesse','Heinrich Böll','Günter Grass','Ernest Hemingway','Albert Camus','Gabriel García Márquez','Toni Morrison',
          'Bob Dylan','Kazuo Ishiguro','Herta Müller','Elfriede Jelinek','Peter Handke','Rudyard Kipling','George Bernard Shaw','T. S. Eliot',
          'John Steinbeck','Samuel Beckett','William Faulkner','Pablo Neruda','Orhan Pamuk','Doris Lessing','Mario Vargas Llosa','Winston Churchill',
          'Theodor Mommsen','Gerhart Hauptmann','Paul Heyse','Nelly Sachs','Alice Munro','Annie Ernaux','Jon Fosse','Han Kang','Olga Tokarczuk',
          'Rabindranath Tagore','Selma Lagerlöf','Knut Hamsun','Boris Pasternak','Alexander Solschenizyn','Wisława Szymborska','José Saramago'}
rows = load('nobel_lit')
by_year = defaultdict(list)
for x in rows: by_year[x['year'][:4]].append(x)
laureates = {qid(x['p']): (qid(x['p']), x['pDe'], x['pEn']) for x in rows if x['pDe'] in FAMOUS}
for y, xs in sorted(by_year.items()):
    if len({x['p'] for x in xs}) != 1 or xs[0]['pDe'] not in FAMOUS: continue
    x = xs[0]
    diff = 'medium' if x['pDe'] in {'Thomas Mann','Hermann Hesse','Günter Grass','Ernest Hemingway','Bob Dylan','Winston Churchill','Heinrich Böll'} else 'hard'
    emit('nobel', 'literatur', diff, f'Wer erhielt im Jahr {y} den Nobelpreis für Literatur?', f'Who was awarded the Nobel Prize in Literature in {y}?',
         (qid(x['p']), x['pDe'], x['pEn']), [list(laureates.values())])

# --- Landeshauptstädte (Deutschland, Österreich) ---
# Falsche Antworten: größere Städte desselben Bundeslands (deutsch, englisch). Fehlt ein Bundesland, zieht emit
# andere Landeshauptstädte desselben Staats.
BIG_CITIES = {
    'Schleswig-Holstein': (['Lübeck', 'Flensburg', 'Neumünster'], ['Lübeck', 'Flensburg', 'Neumünster']),
    'Nordrhein-Westfalen': (['Köln', 'Dortmund', 'Essen'], ['Cologne', 'Dortmund', 'Essen']),
    'Hessen': (['Frankfurt am Main', 'Kassel', 'Darmstadt'], ['Frankfurt', 'Kassel', 'Darmstadt']),
    'Rheinland-Pfalz': (['Ludwigshafen am Rhein', 'Koblenz', 'Trier'], ['Ludwigshafen', 'Koblenz', 'Trier']),
    'Sachsen': (['Leipzig', 'Chemnitz', 'Zwickau'], ['Leipzig', 'Chemnitz', 'Zwickau']),
    'Brandenburg': (['Cottbus', 'Brandenburg an der Havel', 'Frankfurt (Oder)'], ['Cottbus', 'Brandenburg an der Havel', 'Frankfurt (Oder)']),
    'Bayern': (['Nürnberg', 'Augsburg', 'Regensburg'], ['Nuremberg', 'Augsburg', 'Regensburg']),
    'Niedersachsen': (['Braunschweig', 'Osnabrück', 'Oldenburg'], ['Brunswick', 'Osnabrück', 'Oldenburg']),
    'Mecklenburg-Vorpommern': (['Rostock', 'Stralsund', 'Greifswald'], ['Rostock', 'Stralsund', 'Greifswald']),
    'Saarland': (['Neunkirchen', 'Homburg', 'Völklingen'], ['Neunkirchen', 'Homburg', 'Völklingen']),
    'Thüringen': (['Jena', 'Gera', 'Weimar'], ['Jena', 'Gera', 'Weimar']),
    'Sachsen-Anhalt': (['Halle (Saale)', 'Dessau-Roßlau', 'Wittenberg'], ['Halle', 'Dessau-Roßlau', 'Wittenberg']),
    'Baden-Württemberg': (['Mannheim', 'Karlsruhe', 'Freiburg im Breisgau'], ['Mannheim', 'Karlsruhe', 'Freiburg']),
    'Kärnten': (['Villach', 'Spittal an der Drau', 'Wolfsberg'], ['Villach', 'Spittal an der Drau', 'Wolfsberg']),
    'Oberösterreich': (['Wels', 'Steyr', 'Ried im Innkreis'], ['Wels', 'Steyr', 'Ried im Innkreis']),
    'Niederösterreich': (['Wiener Neustadt', 'Krems an der Donau', 'Baden bei Wien'], ['Wiener Neustadt', 'Krems an der Donau', 'Baden bei Wien']),
    'Tirol': (['Kufstein', 'Lienz', 'Schwaz'], ['Kufstein', 'Lienz', 'Schwaz']),
    'Vorarlberg': (['Dornbirn', 'Feldkirch', 'Bludenz'], ['Dornbirn', 'Feldkirch', 'Bludenz']),
    'Burgenland': (['Neusiedl am See', 'Oberwart', 'Mattersburg'], ['Neusiedl am See', 'Oberwart', 'Mattersburg']),
    'Steiermark': (['Leoben', 'Kapfenberg', 'Bruck an der Mur'], ['Leoben', 'Kapfenberg', 'Bruck an der Mur']),
}
rows = load('bundeslaender')
for country, label_de, label_en in (('Q183', 'deutschen Bundeslandes', 'German state'), ('Q40', 'österreichischen Bundeslandes', 'Austrian state')):
    xs = [x for x in rows if qid(x['c']) == country]
    pool = {qid(x['cap']): (qid(x['cap']), x['capDe'], x['capEn']) for x in xs}
    done = set()
    for x in xs:
        if x['s'] in done or x['capDe'] in x['sDe'] or x['sDe'][:5] in x['capDe'] or x['sDe'] in ('Wien',): continue
        done.add(x['s'])
        emit('states', 'geografie', 'easy' if x['sDe'] in ('Bayern', 'Nordrhein-Westfalen', 'Hessen', 'Baden-Württemberg', 'Sachsen', 'Tirol') else 'medium',
             f'Wie heißt die Landeshauptstadt des {label_de} {x["sDe"]}?', f'What is the capital of the {label_en} of {x["sEn"]}?',
             (qid(x['cap']), x['capDe'], x['capEn']),
             [[(f'big:{d}', d, e) for d, e in zip(*BIG_CITIES[x['sDe']])]] if x['sDe'] in BIG_CITIES else [list(pool.values())])

# --- Städte an großen Flüssen (DACH) ---
MAJOR = {'Rhein','Elbe','Donau','Main','Neckar','Weser','Spree','Havel','Ruhr','Mosel','Isar','Inn','Saale','Oder','Ems','Aller','Leine',
         'Fulda','Lech','Mur','Salzach','Aare','Limmat','Rhone','Wupper','Lahn','Saar','Mulde','Werra','Traun','Pleiße','Weiße Elster','Warnow'}
rows = load('city_rivers')
by_x = defaultdict(list)
for x in rows: by_x[x['x']].append(x)
rivers = {qid(x['r']): (qid(x['r']), x['rDe'], x['rEn']) for x in rows if x['rDe'] in MAJOR}
for k, xs in sorted(by_x.items(), key=lambda kv: -max(float(y['pop']) for y in kv[1])):
    x = xs[0]; rs = {qid(y['r']) for y in xs}
    if len(rs) > 1 or x['rDe'] not in MAJOR or x['rDe'] in x['xDe']: continue
    pop = max(float(y['pop']) for y in xs)
    emit('rivers', 'geografie', 'easy' if pop > 500000 else 'medium' if pop > 150000 else 'hard', f'An welchem Fluss liegt die Stadt {x["xDe"]}?',
         f'Which river does the city of {x["xEn"]} lie on?', (qid(x['r']), x['rDe'], x['rEn']), [list(rivers.values())], exclude=rs)

print(dict(stats))
for lang, qs in (('de', DE), ('en', EN)):
    json.dump({'language': lang, 'source': 'Wikidata (https://www.wikidata.org), automatisch erzeugt', 'license': 'CC0 1.0', 'questions': qs},
              open(os.path.join(out, f'{lang}-wikidata.json'), 'w'), ensure_ascii=False, indent=1)
