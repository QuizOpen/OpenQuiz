"""Erzeugt de-compare.json und en-compare.json: Reihenfolge, Schätzen, höher oder tiefer (Daten aus Wikidata, CC0).

    python3 -I scripts/questions/compare_build.py <ablage für Abfragen> data/questions

Abfragen werden in der Ablage zwischengespeichert. Die Themen stehen in compare_data.py. Die Auswahl der vier
Einträge und die falschen Werte sind je Fragetext zufällig, aber bei gleichen Daten immer gleich.
"""
import hashlib
import os
import random
import sys
from datetime import date

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import compare_data as D
from own_common import write
from wd import q

DL, OUT = sys.argv[1], sys.argv[2]
PREFIX = ('PREFIX schema: <http://schema.org/> PREFIX psv: <http://www.wikidata.org/prop/statement/value/> '
          'PREFIX psn: <http://www.wikidata.org/prop/statement/value-normalized/> ')


def ask(sparql):
    rows = q(PREFIX + sparql, 'compare-' + hashlib.sha1(sparql.encode()).hexdigest()[:12], DL)
    if not rows:
        raise SystemExit(f'Keine Ergebnisse: {sparql[:200]}')
    return rows


def qid(uri):
    return uri.rsplit('/', 1)[-1]


def values(ids):
    return ' '.join('wd:' + i for i in sorted(ids))


def labels(subject, *langs):
    """Namen, die in allen Sprachen gleich sind, führt Wikidata oft nur noch als „mul“."""
    return ' '.join(f'OPTIONAL {{ {subject} rdfs:label ?{x} FILTER(lang(?{x})="{x}") }}' for x in (*langs, 'mul'))


# ---------------------------------------------------------------- Titel der Wikipedia -> Wikidata
def all_titles():
    titles = {x for group in (D.DIRECTORS, D.ACTORS, D.AUTHORS, D.ARTISTS, D.PAINTERS) for x, _ in group}
    titles |= {x for o in D.ORDER for x in o[4]} | {x for h in D.HIGHER for x in h[5]}
    titles |= {x[0] for group in (D.MOUNTAINS, D.RIVERS, D.PEOPLE, D.AREAS, D.TOWERS, D.MELTING, D.PLANETS) for x in group}
    return titles | {y[2] for y in D.YEARS if y[3]}


def resolve():
    wanted = sorted(all_titles())
    esc = ' '.join('"' + x.replace('\\', '\\\\').replace('"', '\\"') + '"@en' for x in wanted)
    rows = ask(f'SELECT ?t ?i ?k ?de ?en ?mul WHERE {{ VALUES ?t {{ {esc} }} ?a schema:name ?t; schema:isPartOf <https://en.wikipedia.org/>; '
               f'schema:about ?i . ?i wikibase:sitelinks ?k . {labels("?i", "de", "en")} }}')
    found = {}
    for r in rows:
        title = r['t']
        de, en = D.NAMES.get(title, (r.get('de') or r.get('mul'), r.get('en') or r.get('mul')))
        if de and en:
            found[title] = {'id': qid(r['i']), 'links': int(r['k']), 'de': de, 'en': en}
    missing = [x for x in wanted if x not in found]
    if missing:
        print('Ohne Treffer oder Namen:', missing, file=sys.stderr)
    return found


ITEMS = resolve()


def ids_of(titles):
    return {ITEMS[x]['id'] for x in titles if x in ITEMS}


# ---------------------------------------------------------------- Werte
def years(prop, ids):
    """Frühestes Jahr je Eintrag."""
    out = {}
    if prop.startswith('start:'):
        rows = ask(f'SELECT ?i ?d WHERE {{ VALUES ?i {{ {values(ids)} }} ?i p:P39 ?s . ?s ps:P39 wd:{prop[6:]}; pq:P580 ?d }}')
    elif prop.startswith('member:'):
        rows = ask(f'SELECT ?i ?d WHERE {{ VALUES ?i {{ {values(ids)} }} ?i p:P463 ?s . ?s ps:P463 wd:{prop[7:]}; pq:P580 ?d }}')
    else:
        rows = ask(f'SELECT ?i ?d WHERE {{ VALUES ?i {{ {values(ids)} }} ?i wdt:{prop} ?d }}')
    for r in rows:
        d = r['d']
        y = int(d[:5]) if d.startswith('-') else int(d[:4])
        i = qid(r['i'])
        out[i] = min(y, out.get(i, y))
    return out


def first_years(props, ids):
    """Wie years(), aber mit Ersatz-Eigenschaften in der angegebenen Reihenfolge."""
    out = {}
    for prop in props.split(','):
        rest = ids - out.keys()
        if not rest:
            break
        try:
            out.update(years(prop, rest))
        except SystemExit:
            pass
    return out


def quantity(prop, ids):
    rows = ask(f'SELECT ?i ?v WHERE {{ VALUES ?i {{ {values(ids)} }} ?i p:{prop} ?s . ?s a wikibase:BestRank; psn:{prop} ?n . ?n wikibase:quantityAmount ?v }}')
    found = {}
    for r in rows:
        found.setdefault(qid(r['i']), []).append(float(r['v']))
    # Weichen mehrere gleichrangige Angaben stark voneinander ab, ist der Eintrag für eine Frage zu unsicher
    return {i: sorted(v)[len(v) // 2] for i, v in found.items() if max(v) - min(v) <= 0.03 * abs(max(v))}


def population(ids):
    """Einwohner mit Stand möglichst nah an 2024."""
    rows = ask(f'SELECT ?i ?v ?d WHERE {{ VALUES ?i {{ {values(ids)} }} ?i p:P1082 ?s . ?s ps:P1082 ?v; pq:P585 ?d; wikibase:rank ?r . '
               'FILTER(?r != wikibase:DeprecatedRank) FILTER(YEAR(?d) >= 2022) }')
    found = {}
    for r in rows:
        found.setdefault(qid(r['i']), []).append((abs(int(r['d'][:4]) - 2024), float(r['v'])))
    out = {}
    for i, v in found.items():
        best = min(age for age, _ in v)
        same = sorted(x for age, x in v if age == best)
        out[i] = same[len(same) // 2]
    return out


def tenure(position, ids):
    """Tage im Amt, über alle Amtszeiten; laufende zählen nicht."""
    rows = ask(f'SELECT ?i ?a ?b WHERE {{ VALUES ?i {{ {values(ids)} }} ?i p:P39 ?s . ?s ps:P39 wd:{position}; pq:P580 ?a; pq:P582 ?b }}')
    spans = {}
    for r in rows:
        spans.setdefault(qid(r['i']), set()).add((date.fromisoformat(r['a'][:10]), date.fromisoformat(r['b'][:10])))
    return {i: sum((b - a).days for a, b in s) for i, s in spans.items()}


def celsius(ids):
    """Schmelzpunkte in °C; die Angaben stehen in °C, K oder °F."""
    convert = {'Q25267': lambda v: v, 'Q11579': lambda v: v - 273.15, 'Q42289': lambda v: (v - 32) / 1.8}
    rows = ask(f'SELECT ?i ?v ?u WHERE {{ VALUES ?i {{ {values(ids)} }} ?i p:P2101 ?s . ?s a wikibase:BestRank; psv:P2101 ?n . '
               '?n wikibase:quantityAmount ?v; wikibase:quantityUnit ?u }')
    found = {}
    for r in rows:
        if qid(r['u']) in convert:
            found.setdefault(qid(r['i']), []).append(convert[qid(r['u'])](float(r['v'])))
    return {i: sorted(v)[len(v) // 2] for i, v in found.items() if max(v) - min(v) <= 10}


def measure(size, ids):
    if size.startswith('tenure:'):
        return tenure(size[7:], ids)
    if size == 'people':
        return population(ids)
    if size == 'melting':
        return celsius(ids)
    prop = {'area': 'P2046', 'elevation': 'P2044', 'height': 'P2048', 'length': 'P2043', 'density': 'P2054', 'diameter': 'P2386'}[size]
    return quantity(prop, ids)


# ---------------------------------------------------------------- Fragen
def rng(text):
    return random.Random(text)


def gives_away(names):
    """„Queen“ und „Queen II“ oder „Toy Story 2“ verraten die Reihenfolge."""
    low = [n.lower() for n in names]
    return len(set(low)) < len(low) or any(a != b and b.startswith(a) for a in low for b in low)


def pick(text, pool, beats, near=None, tries=200):
    """pool: [((de, en), wert)]. Liefert (richtig, [3 falsch]), sodass richtig jeden falschen schlägt.

    near: So viele Einträge mit dem geringsten Abstand kommen als falsche infrage, damit die Frage nicht zu leicht ist.
    """
    r = rng(text)
    eligible = [c for c in pool if sum(beats(c[1], o[1]) for o in pool if o is not c) >= 3]
    for _ in range(tries):
        if not eligible:
            return None
        right = r.choice(eligible)
        others = [o for o in pool if o is not right and beats(right[1], o[1])]
        if near:
            others = sorted(others, key=lambda o: abs(o[1] - right[1]))[:near]
        wrong = r.sample(others, 3)
        chosen = [right, *wrong]
        if not gives_away([c[0][0] for c in chosen]) and not gives_away([c[0][1] for c in chosen]):
            return right[0], [w[0] for w in wrong]
    return None


def question(category, de_text, en_text, result):
    right, wrong = result
    return ((de_text, right[0], [w[0] for w in wrong]), (en_text, right[1], [w[1] for w in wrong]), category)


Q = []


def add_order(category, de_text, en_text, pool, last=False, gap=3):
    res = pick(de_text, pool, (lambda a, b: a - b >= gap) if last else (lambda a, b: b - a >= gap))
    if res:
        Q.append(question(category, de_text, en_text, res))
    else:
        print('  zu wenig Daten:', de_text, file=sys.stderr)


def works(creators, prop, classes, category, de_text, en_text, min_links, gap=3, top=10, extra=''):
    ids = ids_of(x for x, _ in creators)
    rows = ask(f'SELECT ?c ?i (MIN(YEAR(?d)) AS ?y) (SAMPLE(?k) AS ?links) (SAMPLE(?de) AS ?lde) (SAMPLE(?en) AS ?len) (SAMPLE(?mul) AS ?lmul) WHERE {{ '
               f'VALUES ?c {{ {values(ids)} }} VALUES ?t {{ {values(classes)} }} ?i wdt:{prop} ?c; wdt:P31 ?t; wikibase:sitelinks ?k . '
               f'FILTER(?k >= {min_links}) ?i wdt:{"P571" if prop == "P170" else "P577"} ?d . {labels("?i", "de", "en")} '
               f'{extra} }} GROUP BY ?c ?i')
    by_creator = {}
    for r in rows:
        label = (r.get('lde') or r.get('lmul'), r.get('len') or r.get('lmul'))
        if all(label):
            by_creator.setdefault(qid(r['c']), []).append((-int(r['links']), qid(r['i']), label, int(r['y'])))
    generic = ('selbstbildnis', 'selbstporträt', 'stillleben', 'porträt', 'bildnis', 'ohne titel')
    for title, name in creators:
        if title not in ITEMS:
            continue
        found = sorted(by_creator.get(ITEMS[title]['id'], []))
        pool = [(label, y) for _, _, label, y in found if y <= date.today().year and (title, label[0]) not in D.NOT_BY
                and not label[0].lower().startswith(generic) and len(label[0]) <= 70][:top]
        add_order(category, de_text.format(name), en_text.format(ITEMS[title]['en']), pool, gap=gap)


works(D.DIRECTORS, 'P57', ['Q11424', 'Q24869', 'Q202866'], 'film',
      'Welcher dieser Filme von {} erschien zuerst?', 'Which of these films directed by {} was released first?', 30)
works(D.ACTORS, 'P161', ['Q11424', 'Q24869'], 'film',
      'Welcher dieser Filme mit {} erschien zuerst?', 'Which of these films starring {} was released first?', 45)
works(D.AUTHORS, 'P50', ['Q7725634', 'Q47461344', 'Q8261', 'Q25379', 'Q149537', 'Q1279564'], 'literatur',
      'Welches dieser Werke von {} erschien zuerst?', 'Which of these works by {} was published first?', 18, top=9)
works(D.ARTISTS, 'P175', ['Q482994'], 'musik',
      'Welches dieser Alben von {} erschien zuerst?', 'Which of these albums by {} was released first?', 20,
      extra='FILTER NOT EXISTS { ?i wdt:P7937 ?form . VALUES ?form { wd:Q222910 wd:Q209939 wd:Q4176708 wd:Q10590726 wd:Q963099 wd:Q723849 } }')
works(D.PAINTERS, 'P170', ['Q3305213'], 'kunst',
      'Welches dieser Gemälde von {} entstand zuerst?', 'Which of these paintings by {} was created first?', 15, gap=5, top=12)

for category, prop, first, last, titles in D.ORDER:
    found = first_years(prop, ids_of(titles))
    pool = [((ITEMS[x]['de'], ITEMS[x]['en']), found[ITEMS[x]['id']]) for x in titles if x in ITEMS and ITEMS[x]['id'] in found]
    gap = 1 if prop.startswith(('start:', 'member:')) else 3
    add_order(category, *first, pool, gap=gap)
    if last:
        add_order(category, *last, pool, last=True, gap=gap)


# ---------------------------------------------------------------- Schätzen
def fmt(n, lang):
    s = f'{n:,}'
    return s.replace(',', '.') if lang == 'de' else s


def significant(x, digits):
    step = 10 ** max(0, len(str(int(x))) - digits)
    return int(round(x / step) * step)


def spread(text, value, ratio, cap=None, floor=0, round_to=round):
    """Vier Werte mit deutlichem Abstand; an welcher Stelle der richtige steht, wechselt."""
    r = rng(text)
    ranks = [0, 1, 2, 3]
    r.shuffle(ranks)
    for rank in ranks:
        vals = [round_to(value) if i == rank else round_to(value * ratio ** (i - rank) * r.uniform(0.96, 1.04)) for i in range(4)]
        if len(set(vals)) == 4 and min(vals) > floor and (cap is None or max(v for i, v in enumerate(vals) if i != rank) <= cap):
            return vals[rank], [v for i, v in enumerate(vals) if i != rank]
    raise SystemExit(f'Keine falschen Werte für: {text}')


def estimate(category, de_text, en_text, result, unit_de, unit_en):
    right, wrong = result
    Q.append(((de_text, unit_de(right), [unit_de(w) for w in wrong]), (en_text, unit_en(right), [unit_en(w) for w in wrong]), category))


def measured(entries, size, category, de_text, en_text, ratio, unit, factor=1.0, **kw):
    found = measure(size, ids_of(e[0] for e in entries))
    for title, de, en in entries:
        if title not in ITEMS or ITEMS[title]['id'] not in found:
            print('  ohne Wert:', title, size, file=sys.stderr)
            continue
        value = found[ITEMS[title]['id']] * factor
        text = de_text.format(de)
        estimate(category, text, en_text.format(en), spread(text, value, ratio, **kw),
                 lambda n: f'{fmt(n, "de")} {unit}', lambda n: f'{fmt(n, "en")} {unit}')


measured(D.MOUNTAINS, 'elevation', 'geografie', 'Wie hoch ist {}?', 'How high is {}?', 1.22, 'm', cap=8900)
measured(D.RIVERS, 'length', 'geografie', 'Wie lang ist {} ungefähr?', 'Roughly how long is {}?', 1.45, 'km', factor=0.001, cap=7500,
         round_to=lambda x: significant(x, 2))
measured(D.TOWERS, 'height', 'technik', 'Wie hoch ist {}?', 'How tall is {}?', 1.25, 'm', cap=1000)
measured(D.MELTING, 'melting', 'wissenschaft', 'Bei welcher Temperatur schmilzt {} ungefähr?', 'At roughly what temperature does {} melt?', 1.4, '°C',
         cap=4000, round_to=lambda x: int(round(x / 10) * 10))
measured(D.PLANETS, 'diameter', 'wissenschaft', 'Welchen Durchmesser hat {} ungefähr?', 'What is the approximate diameter of {}?', 1.7, 'km',
         factor=0.001, cap=200000, round_to=lambda x: significant(x, 2))


def people_label(n, lang):
    if n >= 1_000_000:
        mio = n / 1_000_000
        num = f'{mio:.0f}' if mio >= 10 else f'{mio:.1f}'.removesuffix('.0')
        if lang == 'de':
            return f'rund {num.replace(".", ",")} {"Million" if num == "1" else "Millionen"}'
        return f'about {num} million'
    return ('rund ' if lang == 'de' else 'about ') + fmt(n, lang)


found = population(ids_of(e[0] for e in D.PEOPLE))
for title, de, en in D.PEOPLE:
    if title not in ITEMS or ITEMS[title]['id'] not in found:
        print('  ohne Einwohnerzahl:', title, file=sys.stderr)
        continue
    text = f'Wie viele Einwohner {"hatten" if title == "Netherlands" else "hatte"} {de} 2024?'
    estimate('geografie', text, f'What was the population of {en} in 2024?',
             spread(text, found[ITEMS[title]['id']], 1.9, round_to=lambda x: significant(x, 2)),
             lambda n: people_label(n, 'de'), lambda n: people_label(n, 'en'))

found = quantity('P2046', ids_of(e[0] for e in D.AREAS))
for title, de, en in D.AREAS:
    if title not in ITEMS or ITEMS[title]['id'] not in found:
        print('  ohne Fläche:', title, file=sys.stderr)
        continue
    text = f'Wie groß ist die Fläche von {de} ungefähr?'.replace('von der Bodensee', 'des Bodensees').replace('von die Schweiz', 'der Schweiz')
    estimate('geografie', text, f'What is the approximate area of {en}?',
             spread(text, found[ITEMS[title]['id']] / 1e6, 1.8, round_to=lambda x: significant(x, 2)),
             lambda n: f'{fmt(n, "de")} km²', lambda n: f'{fmt(n, "en")} km²')


def year_spread(text, year):
    """Drei falsche Jahre; je älter das Ereignis, desto weiter auseinander."""
    step = max(7, min(60, abs(2026 - year) // 10))
    r = rng(text)
    ranks = [0, 1, 2, 3]
    r.shuffle(ranks)
    for rank in ranks:
        vals = [year + step * (i - rank) + (0 if i == rank else r.randint(-(step // 4), step // 4)) for i in range(4)]
        if max(vals) <= 2024 or vals[rank] == max(vals):
            return str(year), [str(v) for i, v in enumerate(vals) if i != rank]
    raise SystemExit(f'Keine falschen Jahre für: {text}')


for category, prop, title, de_text, en_text in D.YEARS:
    if not de_text:
        continue
    found = first_years(prop, ids_of([title]))
    if not found:
        print('  ohne Jahr:', title, prop, file=sys.stderr)
        continue
    year = next(iter(found.values()))
    # Wikidata zählt astronomisch: Das Jahr 0 ist 1 v. Chr.
    right, wrong = year_spread(de_text, year if year > 0 else 1 - year)
    Q.append(((de_text, right, wrong), (en_text, right, wrong), category))


# ---------------------------------------------------------------- höher oder tiefer
MARGIN = {'people': 1.25, 'melting': 1.1}
for category, size, smallest, de_text, en_text, titles in D.HIGHER:
    found = measure(size, ids_of(titles))
    pool = [((ITEMS[x]['de'], ITEMS[x]['en']), found[ITEMS[x]['id']]) for x in titles if x in ITEMS and ITEMS[x]['id'] in found]
    margin = MARGIN.get(size, 1.1)
    res = pick(de_text, pool, (lambda a, b: b >= a * margin) if smallest else (lambda a, b: a >= b * margin), near=6)
    if res:
        Q.append(question(category, de_text, en_text, res))
    else:
        print('  zu wenig Daten:', de_text, file=sys.stderr)

# Der Wortvergleich hält diese für Dubletten; sie fragen aber nach etwas anderem als die vorhandenen Fragen
DISTINCT = {
    'Welches dieser Werke von Stephen King erschien zuerst?', 'Which of these works by Stephen King was published first?',
    'Welches dieser Gemälde von Édouard Manet entstand zuerst?', 'Which of these albums by Led Zeppelin was released first?',
    'Wer von diesen wurde zuerst deutscher Bundeskanzler?', 'Who of these became Chancellor of Germany first?',
    'In welchem Jahr wurde die FIFA gegründet?', 'Welche dieser deutschen Städte hatte 2024 die wenigsten Einwohner?',
    'Welcher dieser Flüsse in Europa ist der längste?', 'Which of these European rivers is the longest?',
    'Welche dieser Inseln im Mittelmeer ist die größte?', 'Which of these Mediterranean islands is the largest?',
    'Which of these Asian countries is the smallest by area?', 'Which of these African countries is the largest by area?',
    'Which of these African countries had the largest population in 2024?',
}
# Diese gibt es mit anderem Wortlaut schon
COVERED = {'What is the approximate diameter of Mercury?', 'What was the population of Luxembourg in 2024?'}
write(OUT, Q, 'compare', None, ('Wikidata (https://www.wikidata.org)', 'Wikidata (https://www.wikidata.org)'),
      covered=COVERED, distinct=DISTINCT, license='CC0 1.0')
