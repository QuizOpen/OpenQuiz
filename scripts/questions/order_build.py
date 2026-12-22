"""Erzeugt de-order.json und en-order.json: Fragen der Kategorie „Reihenfolge“ (Daten aus Wikidata, CC0).

    python3 -B scripts/questions/order_build.py <ablage für Abfragen> data/questions [--table]

Abfragen werden in der Ablage zwischengespeichert. Die Themen stehen in order_data.py. Welche vier Einträge eine Frage
bekommt, ist zufällig, aber bei gleichen Daten immer gleich. `--table` gibt alle Werte zum Gegenlesen aus.
"""
import hashlib
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from order_data import NAMES, TOPICS
from wd import q

DL, OUT = sys.argv[1], sys.argv[2]
SOURCE = 'Wikidata (https://www.wikidata.org)'
PREFIX = ('PREFIX schema: <http://schema.org/> PREFIX psn: <http://www.wikidata.org/prop/statement/value-normalized/> ')


def ask(sparql):
    rows = q(PREFIX + sparql, 'order-' + hashlib.sha1(sparql.encode()).hexdigest()[:12], DL)
    if not rows:
        raise SystemExit(f'Keine Ergebnisse: {sparql[:200]}')
    return rows


def qid(uri):
    return uri.rsplit('/', 1)[-1]


def values(ids):
    return ' '.join('wd:' + i for i in sorted(ids))


def resolve(titles):
    """Titel der englischen Wikipedia -> Wikidata-Kennung und Namen. Namen, die überall gleich sind, stehen oft nur als „mul“."""
    esc = ' '.join('"' + x.replace('\\', '\\\\').replace('"', '\\"') + '"@en' for x in sorted(titles))
    labels = ' '.join(f'OPTIONAL {{ ?i rdfs:label ?{x} FILTER(lang(?{x})="{x}") }}' for x in ('de', 'en', 'mul'))
    rows = ask(f'SELECT ?t ?i ?de ?en ?mul WHERE {{ VALUES ?t {{ {esc} }} ?a schema:name ?t; '
               f'schema:isPartOf <https://en.wikipedia.org/>; schema:about ?i . {labels} }}')
    found = {}
    for r in rows:
        de, en = NAMES.get(r['t'], (r.get('de') or r.get('mul'), r.get('en') or r.get('mul')))
        if de and en:
            # Die englischen Namen von Begriffen schreibt Wikidata klein („hydrogen“).
            en = en[0].upper() + en[1:]
            found[r['t']] = {'id': qid(r['i']), 'de': de, 'en': en}
    missing = sorted(set(titles) - found.keys())
    if missing:
        print('Ohne Treffer oder Namen:', missing, file=sys.stderr)
    return found


def years(prop, ids):
    """Frühestes Jahr je Eintrag."""
    if prop.startswith('start:'):
        rows = ask(f'SELECT ?i ?d WHERE {{ VALUES ?i {{ {values(ids)} }} ?i p:P39 ?s . ?s ps:P39 wd:{prop[6:]}; pq:P580 ?d }}')
    else:
        rows = ask(f'SELECT ?i ?d WHERE {{ VALUES ?i {{ {values(ids)} }} ?i wdt:{prop} ?d }}')
    out = {}
    for r in rows:
        d = r['d']
        y = int(d[:5]) if d.startswith('-') else int(d[:4])
        i = qid(r['i'])
        out[i] = min(y, out.get(i, y))
    return out


def quantity(prop, ids, normalized):
    """Wert der besten Angaben; `normalized` rechnet in die Grundeinheit (m, m²) um."""
    value = f'psn:{prop} ?n . ?n wikibase:quantityAmount ?v' if normalized else f'ps:{prop} ?v'
    rows = ask(f'SELECT ?i ?v WHERE {{ VALUES ?i {{ {values(ids)} }} ?i p:{prop} ?s . ?s a wikibase:BestRank; {value} }}')
    found = {}
    for r in rows:
        found.setdefault(qid(r['i']), []).append(float(r['v']))
    # Weichen mehrere gleichrangige Angaben stark voneinander ab, ist der Eintrag zu unsicher.
    return {i: sorted(v)[len(v) // 2] for i, v in found.items() if max(v) - min(v) <= 0.03 * abs(max(v))}


def latest(prop, ids, since=2020):
    """Jüngster Wert je Eintrag mit Stichtag (etwa Einwohner); ältere als `since` zählen nicht."""
    rows = ask(f'SELECT ?i (YEAR(?d) AS ?y) ?v WHERE {{ VALUES ?i {{ {values(ids)} }} ?i p:{prop} ?s . ?s ps:{prop} ?v; pq:P585 ?d . '
               f'FILTER(YEAR(?d) >= {since}) }}')
    found = {}
    for r in rows:
        found.setdefault(qid(r['i']), {}).setdefault(int(r['y']), []).append(float(r['v']))
    return {i: sorted(by[max(by)])[len(by[max(by)]) // 2] for i, by in found.items()}


def values_of(kind, props, ids):
    if kind == 'population':
        return latest(props, ids)
    if kind == 'year':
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
    return quantity(props, ids, normalized=kind != 'number')


def group(n, lang):
    """Ganze Zahl mit Tausendertrennzeichen der Sprache."""
    return f'{n:,}'.replace(',', '.') if lang == 'de' else f'{n:,}'


def show(kind, v, lang):
    """Der Wert, wie ihn die Auflösung zeigt."""
    if kind == 'year':
        y = int(v)
        # Die Abfrage zählt astronomisch: Jahr 0 ist 1 v. Chr.
        if y <= 0:
            return f'{1 - y} v. Chr.' if lang == 'de' else f'{1 - y} BC'
        return str(y)
    if kind == 'number':
        return str(int(v))
    if kind == 'height':
        return group(round(v), lang) + ' m'
    if kind in ('diameter', 'length'):
        return group(int(round(v / 1000, -1)), lang) + ' km'
    if kind == 'population':
        return people(v, lang)
    km2 = v / 1e6
    # Drei gültige Stellen: Wikidata rundet Flächen verschieden, mehr Genauigkeit wäre vorgetäuscht.
    digits = len(str(int(km2)))
    return group(int(round(km2, min(0, 3 - digits))), lang) + ' km²'


def people(v, lang):
    """Zwei gültige Stellen: Die Zahlen stammen aus verschiedenen Jahren."""
    v = int(round(v, 2 - len(str(int(v)))))
    for size, de, en in ((10**9, 'Mrd.', 'billion'), (10**6, 'Mio.', 'million')):
        if v >= size:
            n = f'{v / size:g}'
            return f'{n.replace(".", ",")} {de}' if lang == 'de' else f'{n} {en}'
    return group(v, lang)


def apart(kind, gap, a, b):
    """Liegen zwei Werte weit genug auseinander, dass man sie ordnen kann?"""
    if kind in ('year', 'number'):
        return abs(a - b) >= gap
    return abs(a - b) >= gap * min(a, b)


def pick(topic, kind, gap, count, pool):
    """`count` verschiedene Viererauswahlen; selten benutzte Einträge kommen zuerst dran."""
    rng = random.Random(f'order-{topic}')
    used = {x: 0 for x in pool}
    seen, out = set(), []
    for _ in range(count * 200):
        if len(out) == count:
            break
        order = sorted(sorted(pool), key=lambda x: (used[x], rng.random()))
        four = []
        for x in order:
            if all(apart(kind, gap, pool[x], pool[y]) for y in four):
                four.append(x)
            if len(four) == 4:
                break
        key = frozenset(four)
        if len(four) < 4 or key in seen:
            continue
        seen.add(key)
        for x in four:
            used[x] += 1
        # Jahre und Ordnungszahlen aufsteigend, Größen absteigend.
        out.append(sorted(four, key=pool.get, reverse=kind not in ('year', 'number')))
    if len(out) < count:
        print(f'{topic}: nur {len(out)} von {count} Fragen', file=sys.stderr)
    return out


ITEMS = resolve({x for t in TOPICS for x in t[7]})
QUESTIONS = {'de': [], 'en': []}
for topic, kind, props, gap, count, de, en, titles in TOPICS:
    known = [t for t in titles if t in ITEMS]
    found = values_of(kind, props, {ITEMS[t]['id'] for t in known})
    pool = {t: found[ITEMS[t]['id']] for t in known if ITEMS[t]['id'] in found}
    if len(pool) < len(titles):
        print(f'{topic}: ohne Wert: {[t for t in known if t not in pool]}', file=sys.stderr)
    if '--table' in sys.argv:
        print(topic, ' | '.join(f'{ITEMS[t]["de"]} / {ITEMS[t]["en"]} = {show(kind, pool[t], "de")}' for t in sorted(pool, key=pool.get)))
    for four in pick(topic, kind, gap, count, pool):
        for lang, text in (('de', de), ('en', en)):
            shown = [show(kind, pool[t], lang) for t in four]
            # Nach dem Runden dürfen zwei Werte nicht gleich aussehen.
            assert len(set(shown)) == 4, (topic, four, shown)
            QUESTIONS[lang].append({'category': 'reihenfolge', 'text': text, 'order': [ITEMS[t][lang] for t in four], 'values': shown})

for lang, questions in QUESTIONS.items():
    with open(os.path.join(OUT, f'{lang}-order.json'), 'w', encoding='utf-8') as f:
        json.dump({'language': lang, 'source': SOURCE, 'license': 'CC0 1.0', 'questions': questions}, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(lang, len(questions))
