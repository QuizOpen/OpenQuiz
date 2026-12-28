#!/usr/bin/env python3
"""Erzeugt die Kategorie „Schätzen“ aus der Tabelle data/schaetzen.txt:

    python3 -I scripts/questions/estimate_build.py verify <Ordner>
    python3 -I scripts/questions/estimate_build.py build data [Migration.sql]

`verify` lädt die genannten Artikel der englischen Wikipedia in den Ordner und zeigt je Frage, wo der Wert dort steht;
die Fundstellen prüft ein Mensch. `build` schreibt data/questions/{de,en}-schaetzen.json und auf Wunsch die SQL-Datei,
die die Fragen auf bestehenden Instanzen einspielt.

Die Grenzen des Reglers: Wo die Lösung darin liegt (zwischen 5 und 95 %), folgt aus dem Fragetext; ein erneuter Lauf
ändert nichts. Weil beide Spieler die Grenzen vor dem Tipp sehen, darf aus ihnen nicht folgen, ob die Lösung eher links
oder rechts liegt. Deshalb wird nie ein Regler nachträglich bei null oder beim laufenden Jahr abgeschnitten (sonst
stünde die Lösung in jedem Regler ab 0 rechts der Mitte):
- Liegt der Wert mindestens 2,5 Spannweiten von der Schranke entfernt (null, bei Jahreszahlen das laufende Jahr) oder
  ist er negativ, gilt die Spannweite der Tabelle.
- Sonst wird das Verhältnis der beiden Abstände zur Schranke gezogen, ohne die Lage zu kennen; daraus folgt die Breite.
  Ein Teil der Mengen-Regler beginnt bei 0, Jahresregler enden nie beim laufenden Jahr.
"""
import hashlib
import json
import math
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from decimal import Decimal
from pathlib import Path

TABLE = Path(__file__).resolve().parent / 'data' / 'schaetzen.txt'
CATEGORY = 'schaetzen'
WIKIPEDIA_API = 'https://en.wikipedia.org/w/api.php'
UA = 'OpenQuiz-question-builder/1.0 (open-source quiz game)'
# Kein Regler für Jahreszahlen reicht in die Zukunft.
LAST_YEAR = 2026
LOWEST, HIGHEST = Decimal('0.05'), Decimal('0.95')
# Näher als so viele Spannweiten an der Schranke folgt die Breite aus dem Verhältnis.
FAR = Decimal('2.5')
# Abstand des näheren Endes zur Schranke im Verhältnis zum ferneren. Bei Jahren enger begrenzt, sonst reichten die Regler
# über Jahrhunderte.
AMOUNT_RATIOS = Decimal('0.1'), Decimal('0.5')
YEAR_RATIOS = Decimal('0.2'), Decimal('0.6')
# Jeder zweite Mengen-Regler beginnt bei 0, sofern die Schritte das zulassen.
ZERO_SHARE = Decimal(1) / 2
# Schritte eines Reglers mit etwas Abstand zu den erlaubten 10 bis 1000, weil die Grenzen noch gerundet werden.
FEWEST_STEPS, MOST_STEPS = 12, 900

LANGUAGES = {
    'de': {'source': 'OpenQuiz-Projekt (Schätzen)'},
    'en': {'source': 'OpenQuiz project (estimation)'},
}


def load_table():
    rows = []
    for number, line in enumerate(TABLE.read_text(encoding='utf-8').splitlines(), 1):
        line = line.strip()
        if not line or line.startswith('#'):
            continue
        parts = [p.strip() for p in line.split(' | ')]
        if len(parts) != 7:
            raise SystemExit(f'Zeile {number}: {len(parts)} statt 7 Spalten')
        width, step, value, unit, article, de, en = parts
        year = unit == '-'
        units = (None, None) if year or unit == '-;-' else tuple(unit.split(';'))
        rows.append({'line': number, 'width': Decimal(width), 'step': Decimal(step), 'value': Decimal(value), 'year': year,
                     'unit': {'de': units[0], 'en': units[1]}, 'article': article, 'text': {'de': de, 'en': en}})
    return rows


def round_grid(width, step):
    """Runde Grenzen: der größte Wert aus 1, 2, 5 mal Zehnerpotenz bis zu einem Zwanzigstel der Spannweite."""
    limit = width / 20
    exponent = math.floor(math.log10(limit))
    nice = max(Decimal(m).scaleb(exponent) for m in (1, 2, 5) if Decimal(m).scaleb(exponent) <= limit)
    return max(nice, step) if nice % step == 0 else step


def draw(digest, index):
    """Die `index`-te Zahl zwischen 0 und 1 aus dem Fragetext."""
    return Decimal(int.from_bytes(digest[8 * index:8 * index + 8], 'big')) / Decimal(2**64)


def limit_ratio(row, digest, distance):
    """Abstand des näheren Endes zur Schranke durch den des ferneren. Die Lage der Lösung geht nicht ein, nur deshalb
    verrät sie nichts."""
    steps = distance / row['step']
    widest, narrowest = MOST_STEPS / steps, FEWEST_STEPS / steps
    # Aus den Schritten: Bei jeder möglichen Lage muss der Regler bedienbar bleiben.
    lowest = max(Decimal(0), (1 - LOWEST * widest) / (1 + HIGHEST * widest))
    highest = (1 - HIGHEST * narrowest) / (1 + LOWEST * narrowest)
    bottom, top = YEAR_RATIOS if row['year'] else AMOUNT_RATIOS
    if not row['year'] and lowest == 0 and (draw(digest, 1) < ZERO_SHARE or highest < bottom):
        return Decimal(0)
    low, high = max(lowest, bottom), min(highest, top)
    if low > high:
        raise SystemExit(f'Zeile {row["line"]}: kein bedienbarer Regler für {row["value"]} mit Schritt {row["step"]}')
    return low + (high - low) * draw(digest, 2)


def from_zero(row, position):
    """(0, max): Die Obergrenze folgt aus der Lage."""
    value, step = row['value'], row['step']
    grid = round_grid(value / position, step)
    # Die Rundung darf die Lösung nicht aus dem Bereich schieben.
    first, last = math.ceil(value / HIGHEST / grid), math.floor(value / LOWEST / grid)
    high = min(max(round(value / position / grid), first), last) * grid
    if not 10 <= high / step <= 1000:
        raise SystemExit(f'Zeile {row["line"]}: keine Obergrenze für {value} ab 0')
    return Decimal(0), high


def scale_of(row):
    """(min, max) des Reglers."""
    width, step, value = row['width'], row['step'], row['value']
    if width % step or not 10 <= width / step <= 1000:
        raise SystemExit(f'Zeile {row["line"]}: Spannweite und Schritt passen nicht zusammen')
    digest = hashlib.sha256(row['text']['de'].encode()).digest()
    position = LOWEST + (HIGHEST - LOWEST) * draw(digest, 0)
    # Mengen reichen nicht unter null, Jahre nicht in die Zukunft.
    limit = LAST_YEAR if row['year'] else 0 if value >= 0 else None
    ratio = None
    if limit is not None and abs(value - limit) < FAR * width:
        distance = abs(value - limit)
        ratio = limit_ratio(row, digest, distance)
        if not ratio:
            return from_zero(row, position)
        share = 1 - position if row['year'] else position
        width = distance * (1 - ratio) / (ratio + share * (1 - ratio))
    width = max(width, 10 * step)
    grid = round_grid(width, step)
    width = round(width / grid) * grid
    for wider in (0, -1, 1, -2, 2):
        span = width + wider * grid
        first = math.ceil((value - HIGHEST * span) / grid)
        last = math.floor((value - LOWEST * span) / grid)
        minimums = [k * grid for k in range(first, last + 1)]
        if row['year']:
            minimums = [m for m in minimums if m + span < LAST_YEAR]
        elif limit is not None:
            # Ein gezogener Abstand zu 0 darf beim Runden nicht verschwinden.
            minimums = [m for m in minimums if m >= (grid if ratio else 0)]
        if minimums and span / step >= 10:
            low = min(minimums, key=lambda m: abs((value - m) / span - position))
            return low, low + span
    raise SystemExit(f'Zeile {row["line"]}: keine Grenzen für {value} mit Spannweite {row["width"]}')


def plain(number):
    """Ganze Zahlen ohne Nachkommastellen in JSON und SQL."""
    return int(number) if number == number.to_integral_value() else float(number)


def questions(rows, lang):
    out = []
    for row in rows:
        low, high = scale_of(row)
        out.append({
            'category': CATEGORY,
            'text': row['text'][lang],
            'estimate': {'target': plain(row['value']), 'min': plain(low), 'max': plain(high), 'step': plain(row['step']),
                         'unit': row['unit'][lang]},
            'source': 'https://en.wikipedia.org/wiki/' + urllib.parse.quote(row['article'].replace(' ', '_'), safe="_(),'.-:&"),
        })
    return out


def check(rows):
    for lang in LANGUAGES:
        texts = [r['text'][lang].lower() for r in rows]
        double = sorted({t for t in texts if texts.count(t) > 1})
        if double:
            raise SystemExit(f'Doppelte Fragen: {double}')
        for row in rows:
            text = row['text'][lang]
            if not (10 <= len(text) <= 300 and text.endswith('?')):
                raise SystemExit(f'Zeile {row["line"]}: Fragetext „{text}“')


def sql_value(v):
    if v is None:
        return 'NULL'
    if isinstance(v, str):
        return "'" + v.replace("'", "''") + "'"
    return repr(v)


def write_migration(path, rows):
    values = []
    for lang, meta in LANGUAGES.items():
        for q in questions(rows, lang):
            e = q['estimate']
            note = f'{meta["source"]}, CC BY-SA 4.0'
            fields = [q['category'], lang, q['text'], e['target'], e['min'], e['max'], e['step'], e['unit'], q['source'], note]
            values.append('  (' + ', '.join(sql_value(f) for f in fields) + ')')
    sql = f"""-- Kategorie „Schätzen“ (docs/fragetypen.md) mit Schätzfragen.
-- Die Kategorie entsteht immer; die Fragen (data/questions/de-schaetzen.json und en-schaetzen.json) nur auf bestehenden
-- Instanzen: Eine neue Datenbank bekommt sie über die Erstbefüllung (siehe 0010_initial_questions.sql). Doppelt ist
-- eine Frage hier nur innerhalb der Kategorie: In anderen darf dieselbe Frage mit vier Antworten stehen.
-- Erzeugt mit scripts/questions/estimate_build.py.
INSERT INTO categories (id, name, language, position, question_type) VALUES ('{CATEGORY}', 'Schätzen', 'de', 16, 'estimate')
ON CONFLICT (id) DO NOTHING;

WITH incoming (category_id, language, text, target, low, high, step, unit, source, license_note) AS (VALUES
""" + ',\n'.join(values) + """
), todo AS (
  SELECT i.*, gen_random_uuid() AS id
    FROM incoming i
   WHERE EXISTS (SELECT 1 FROM initial_question_import WHERE finished_at IS NOT NULL)
     AND NOT EXISTS (
       SELECT 1 FROM questions q
         JOIN question_versions v ON v.question_id = q.id AND v.version = q.current_version
        WHERE q.category_id = i.category_id AND q.language = i.language AND lower(v.text) = lower(i.text))
), added AS (
  INSERT INTO questions (id, category_id, language, status, origin)
  SELECT id, category_id, language, 'approved', 'import' FROM todo
)
INSERT INTO question_versions (question_id, version, text, answers, correct_index, source, license_note,
                               estimate_target, estimate_min, estimate_max, estimate_step, estimate_unit)
SELECT id, 1, text, '{}', 0, source, license_note, target, low, high, step, unit FROM todo;
"""
    Path(path).write_text(sql, encoding='utf-8')


def build(data, migration=None):
    rows = load_table()
    check(rows)
    for lang, meta in LANGUAGES.items():
        file = {'language': lang, 'source': meta['source'], 'license': 'CC BY-SA 4.0', 'questions': questions(rows, lang)}
        path = Path(data) / 'questions' / f'{lang}-{CATEGORY}.json'
        path.write_text(json.dumps(file, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    if migration:
        write_migration(migration, rows)
    print(f'{len(rows)} Fragen je Sprache')


def fetch_json(url):
    """Die Wikipedia drosselt schnelle Folgen von Anfragen; dann wird gewartet, so lange sie es verlangt."""
    for attempt in range(6):
        try:
            return json.load(urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=90))
        except urllib.error.HTTPError as error:
            if error.code != 429 or attempt == 5:
                raise
            time.sleep(min(int(error.headers.get('Retry-After') or 0) or 15 * (attempt + 1), 120))


def fetch_articles(titles, folder):
    cache = Path(folder) / 'articles.json'
    found = json.loads(cache.read_text(encoding='utf-8')) if cache.exists() else {}
    missing = sorted(set(titles) - set(found))
    while missing:
        batch, missing = missing[:40], missing[40:]
        params = {'action': 'query', 'format': 'json', 'prop': 'revisions', 'rvprop': 'content', 'rvslots': 'main',
                  'redirects': 1, 'titles': '|'.join(batch), 'maxlag': 5}
        rest = {}
        while True:
            data = fetch_json(WIKIPEDIA_API + '?' + urllib.parse.urlencode({**params, **rest}))
            query = data.get('query', {})
            names = {t: t for t in batch}
            for key in ('normalized', 'redirects'):
                for move in query.get(key, []):
                    names = {asked: (move['to'] if now == move['from'] else now) for asked, now in names.items()}
            for page in query.get('pages', {}).values():
                if 'revisions' in page:
                    for asked, now in names.items():
                        if now == page['title']:
                            found[asked] = page['revisions'][0]['slots']['main']['*']
            if 'continue' not in data:
                break
            rest = data['continue']
            time.sleep(3)
        cache.write_text(json.dumps(found, ensure_ascii=False), encoding='utf-8')
        time.sleep(5)
    return found


def spellings(value):
    """Schreibweisen, in denen ein Artikel den Wert nennen kann."""
    number = abs(value)
    forms = {f'{number.normalize():f}'}
    if number == number.to_integral_value():
        forms |= {f'{int(number):,}', str(int(number))}
    else:
        forms.add(f'{number:,}')
    if number >= 1000:
        forms |= {f'{(number / 1000).normalize():f}', f'{int(number):,}'.replace(',', '{{,}}')}
    return forms


def verify(folder):
    rows = load_table()
    articles = fetch_articles([r['article'] for r in rows], folder)
    for row in rows:
        text = articles.get(row['article'])
        if text is None:
            print(f'{row["line"]}\tKEIN ARTIKEL\t{row["article"]}')
            continue
        text = re.sub(r'<ref[^>]*/>|<ref[^>]*>.*?</ref>|<!--.*?-->', ' ', text, flags=re.S)
        text = re.sub(r'\s+', ' ', text.replace('&nbsp;', ' '))
        hits = []
        for form in spellings(row['value']):
            hits += [m.start() for m in re.finditer(rf'(?<![\d.,]){re.escape(form)}(?![\d]|[.,]\d)', text)]
        if not hits:
            print(f'{row["line"]}\tFEHLT\t{row["value"]}\t{row["article"]}')
            continue
        at = min(hits)
        print(f'{row["line"]}\t{row["value"]}\t{row["article"]}\t…{text[max(0, at - 55):at + 35]}…')


if __name__ == '__main__':
    if len(sys.argv) == 3 and sys.argv[1] == 'verify':
        verify(sys.argv[2])
    elif len(sys.argv) in (3, 4) and sys.argv[1] == 'build':
        build(*sys.argv[2:])
    else:
        sys.exit(__doc__)
