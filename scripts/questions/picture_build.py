#!/usr/bin/env python3
"""Erzeugt die Kategorie „Bilderrätsel“ aus der Ländertabelle data/bilderraetsel.txt:

    python3 -I scripts/questions/picture_build.py fetch <Ordner>
    python3 -I scripts/questions/picture_build.py build <Ordner> data [Migration.sql]

`fetch` lädt in einen eigenen Ordner die Flaggen als PNG von Wikimedia Commons samt Lizenz und Urheber (flags.json)
und die Ländergrenzen von Natural Earth in der deutschen Sicht auf umstrittene Gebiete (countries.geojson);
Vorhandenes wird nicht erneut geladen. `build` schreibt daraus data/images und data/questions/{de,en}-bilder.json und
auf Wunsch die SQL-Datei, die die Fragen auf bestehenden Instanzen einspielt. Braucht Pillow.
"""
import hashlib
import html
import json
import math
import re
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path
from typing import NamedTuple

TABLE = Path(__file__).resolve().parent / 'data' / 'bilderraetsel.txt'
CATEGORY = 'bilderraetsel'
COMMONS_API = 'https://commons.wikimedia.org/w/api.php'
# Commons rechnet nur feste Vorschaugrößen; 960 reicht zum Verkleinern auf die Zielgröße.
THUMB_WIDTH = 960
NATURAL_EARTH_URL = ('https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/'
                     'ne_10m_admin_0_countries_deu.geojson')

# Größter Rahmen eines Bilds.
BOX = (640, 440)
# Rand um Flaggen, damit weiße Flächen auf hellem Grund nicht ausfransen.
BORDER = (128, 128, 128, 170)
# Füllfarbe der Umrisse: hebt sich im hellen und im dunklen Design ab.
FILL = (63, 151, 168)
# Teile eines Staats, die weiter als so viel vom Hauptgebiet entfernt liegen (Kilometer), zeigt der Umriss nicht.
MAX_GAP_KM = 500
# Ausnahmen: Norwegen hinge sonst über die Bäreninsel an Spitzbergen, und das Festland würde winzig.
GAP_KM = {'NOR': 350}
EARTH_KM = 6371

LANGUAGES = {
    'de': {
        'source': 'OpenQuiz-Projekt (Bilderrätsel)',
        'flag': 'Welches Land hat diese Flagge?',
        'outline': 'Welches Land hat diesen Umriss?',
        'outline_alt': 'Umriss eines Landes, als Fläche dargestellt',
    },
    'en': {
        'source': 'OpenQuiz project (picture puzzles)',
        'flag': 'Which country does this flag belong to?',
        'outline': 'Which country has this outline?',
        'outline_alt': 'Outline of a country, shown as a filled shape',
    },
}


class Country(NamedTuple):
    code: str
    kinds: str
    name: dict
    flag_file: str
    similar: list
    flag_alt: dict


def countries() -> list:
    result = []
    for line in TABLE.read_text(encoding='utf-8').splitlines():
        if not line or line.startswith('#'):
            continue
        fields = line.split('|')
        code, kinds, de, en = fields[:4]
        flag_file, similar, alt_de, alt_en = fields[4:] if len(fields) > 4 else ('', '', '', '')
        result.append(Country(code, kinds, {'de': de, 'en': en}, flag_file, similar.split(), {'de': alt_de, 'en': alt_en}))
    return result


# --- Laden ---

def get(url: str) -> bytes:
    request = urllib.request.Request(url, headers={'User-Agent': 'quiz-picture-build/1.0 (Python urllib)'})
    for attempt in range(6):
        try:
            with urllib.request.urlopen(request, timeout=120) as response:
                return response.read()
        except urllib.error.HTTPError as error:
            if error.code != 429 or attempt == 5:
                raise
            time.sleep(int(error.headers.get('Retry-After') or 30))
    raise AssertionError('unerreichbar')


def plain(value: str) -> str:
    return ' '.join(html.unescape(re.sub(r'<[^>]+>', ' ', value)).split())


def describe(names: list, suffix: str = '.svg', width: int = THUMB_WIDTH) -> dict:
    """Lizenz, Urheber und Vorschau-Adresse je Commons-Datei; Weiterleitungen werden aufgelöst."""
    result = {}
    for start in range(0, len(names), 40):
        batch = names[start:start + 40]
        titles = [f'File:{name}{suffix}' for name in batch]
        query = {
            'action': 'query', 'format': 'json', 'formatversion': '2', 'redirects': '1', 'prop': 'imageinfo',
            'iiprop': 'url|extmetadata', 'iiurlwidth': str(width), 'titles': '|'.join(titles),
        }
        data = json.loads(get(f'{COMMONS_API}?{urllib.parse.urlencode(query)}'))['query']
        renamed = {r['from']: r['to'] for key in ('normalized', 'redirects') for r in data.get(key, [])}
        pages = {p['title']: p for p in data['pages']}
        for name, title in zip(batch, titles):
            while title in renamed:
                title = renamed[title]
            info = pages.get(title, {}).get('imageinfo')
            if not info:
                raise SystemExit(f'Auf Commons fehlt: {name}')
            meta = info[0]['extmetadata']
            result[name] = {
                'license': meta.get('LicenseShortName', {}).get('value', ''),
                'author': plain(meta.get('Artist', {}).get('value', '')),
                'sourceUrl': info[0]['descriptionurl'],
                'thumbUrl': info[0]['thumburl'],
            }
        time.sleep(1)
    return result


def fetch(target: Path) -> None:
    (target / 'flags').mkdir(parents=True, exist_ok=True)
    wanted = {c.code: c.flag_file for c in countries() if 'F' in c.kinds}
    meta = describe(list(wanted.values()))
    flags = {code: meta[name] for code, name in wanted.items()}
    (target / 'flags.json').write_text(json.dumps(flags, ensure_ascii=False, indent=1), encoding='utf-8')
    for code, entry in flags.items():
        png = target / 'flags' / f'{code}.png'
        if not png.exists():
            png.write_bytes(get(entry['thumbUrl']))
            time.sleep(1)
    borders = target / 'countries.geojson'
    if not borders.exists():
        borders.write_bytes(get(NATURAL_EARTH_URL))
    print(f'{len(wanted)} Flaggen und die Ländergrenzen liegen in {target}')


# --- Bilder ---

def encode(image) -> tuple:
    """Verlustfreies WebP ohne Angaben; der Name folgt aus dem Inhalt."""
    import io
    buffer = io.BytesIO()
    image.save(buffer, 'WEBP', lossless=True, quality=100, method=6)
    data = buffer.getvalue()
    return f'{hashlib.sha256(data).hexdigest()[:32]}.webp', data


def flag_image(png: Path):
    from PIL import Image, ImageDraw
    source = Image.open(png).convert('RGBA')
    scale = min(BOX[0] / source.width, BOX[1] / source.height)
    image = source.resize((round(source.width * scale), round(source.height * scale)), Image.LANCZOS)
    # Nepals Flagge ist nicht rechteckig und bekommt deshalb keinen Rahmen. Die übrigen sind manchmal nur am Rand
    # minimal durchsichtig; das entfällt.
    if image.getchannel('A').getextrema()[0] > 0:
        image.putalpha(255)
        ImageDraw.Draw(image).rectangle((0, 0, image.width - 1, image.height - 1), outline=BORDER, width=2)
    return image


def vector(lon: float, lat: float) -> tuple:
    lon, lat = math.radians(lon), math.radians(lat)
    return math.cos(lat) * math.cos(lon), math.cos(lat) * math.sin(lon), math.sin(lat)


def ring_area(ring: list) -> float:
    total = 0.0
    for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
        total += math.radians(x2 - x1) * (2 + math.sin(math.radians(y1)) + math.sin(math.radians(y2)))
    return abs(total) * EARTH_KM ** 2 / 2


def main_territory(polygons: list, gap_km: int) -> list:
    """Das größte Teilstück und alles, was sich in Sprüngen von höchstens `gap_km` daran anschließt."""
    samples = [[vector(*p) for p in poly[0][::max(1, len(poly[0]) // 80)]] for poly in polygons]
    limit = (gap_km / EARTH_KM) ** 2

    def near(a: list, b: list) -> bool:
        return any((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2 <= limit for p in a for q in b)

    largest = max(range(len(polygons)), key=lambda i: ring_area(polygons[i][0]))
    chosen, frontier, rest = [largest], [largest], set(range(len(polygons))) - {largest}
    while frontier:
        current = frontier.pop()
        found = [i for i in sorted(rest) if near(samples[current], samples[i])]
        rest -= set(found)
        chosen += found
        frontier += found
    return [polygons[i] for i in sorted(chosen)]


def centre(polygons: list) -> tuple:
    """Mittelpunkt (Länge, Breite) der Teilstücke, nach Fläche gewichtet."""
    total = [0.0, 0.0, 0.0]
    for poly in polygons:
        points = [vector(*p) for p in poly[0]]
        weight = ring_area(poly[0]) / len(points)
        for axis in range(3):
            total[axis] += weight * sum(p[axis] for p in points)
    x, y, z = total
    return math.degrees(math.atan2(y, x)), math.degrees(math.atan2(z, math.hypot(x, y)))


def project(ring: list, origin: tuple) -> list:
    """Flächentreue Azimutalprojektion (Lambert) um den Mittelpunkt, sodass auch große Länder ihre Form behalten."""
    lon0, lat0 = math.radians(origin[0]), math.radians(origin[1])
    points = []
    for lon, lat in ring:
        lon, lat = math.radians(lon) - lon0, math.radians(lat)
        k = math.sqrt(2 / (1 + math.sin(lat0) * math.sin(lat) + math.cos(lat0) * math.cos(lat) * math.cos(lon)))
        x = k * math.cos(lat) * math.sin(lon)
        y = k * (math.cos(lat0) * math.sin(lat) - math.sin(lat0) * math.cos(lat) * math.cos(lon))
        points.append((x, -y))
    return points


def outline_image(polygons: list):
    from PIL import Image, ImageDraw
    origin = centre(polygons)
    shapes = [[project(ring, origin) for ring in poly] for poly in polygons]
    xs = [x for poly in shapes for x, _ in poly[0]]
    ys = [y for poly in shapes for _, y in poly[0]]
    padding, oversample = 6, 4
    scale = min((BOX[0] - 2 * padding) / (max(xs) - min(xs)), (BOX[1] - 2 * padding) / (max(ys) - min(ys)))
    width = round((max(xs) - min(xs)) * scale) + 2 * padding
    height = round((max(ys) - min(ys)) * scale) + 2 * padding
    mask = Image.new('L', (width * oversample, height * oversample), 0)
    draw = ImageDraw.Draw(mask)

    def place(ring: list) -> list:
        return [(((x - min(xs)) * scale + padding) * oversample, ((y - min(ys)) * scale + padding) * oversample)
                for x, y in ring]

    # Große Teile zuerst, damit ein Teil im Loch eines anderen nicht wieder verschwindet.
    for poly in sorted(shapes, key=lambda p: -(max(x for x, _ in p[0]) - min(x for x, _ in p[0]))):
        draw.polygon(place(poly[0]), fill=255)
        for hole in poly[1:]:
            draw.polygon(place(hole), fill=0)
    image = Image.new('RGBA', (width, height), FILL + (0,))
    image.putalpha(mask.resize((width, height), Image.LANCZOS))
    return image


# --- Fragen ---

def licence(short_name: str) -> str:
    if short_name == 'Public domain':
        return 'PD'
    if short_name in ('CC0', 'CC0 1.0'):
        return 'CC0 1.0'
    if re.fullmatch(r'CC BY(-SA)? [1-4]\.[05]( [a-z]{2})?', short_name):
        return short_name
    raise SystemExit(f'Unbekannte oder unzulässige Lizenz auf Commons: {short_name!r}')


def stable(items: list, seed: str) -> list:
    return sorted(items, key=lambda item: hashlib.sha256(f'{seed}|{item}'.encode()).hexdigest())


def outline_wrong(country: Country, outlines: list, centres: dict) -> list:
    """Drei aus den acht nächstgelegenen Ländern der Umrissfragen."""
    here = vector(*centres[country.code])
    nearest = sorted((c for c in outlines if c.code != country.code),
                     key=lambda c: -sum(a * b for a, b in zip(here, vector(*centres[c.code]))))[:8]
    by_code = {c.code: c for c in nearest}
    return [by_code[code] for code in stable(list(by_code), country.code)[:3]]


def build(source: Path, data_dir: Path, migration: Path | None) -> None:
    table = countries()
    by_code = {c.code: c for c in table}
    flags = json.loads((source / 'flags.json').read_text(encoding='utf-8'))
    features = json.loads((source / 'countries.geojson').read_text(encoding='utf-8'))['features']
    geometry = {}
    for feature in features:
        shape = feature['geometry']
        polygons = shape['coordinates'] if shape['type'] == 'MultiPolygon' else [shape['coordinates']]
        geometry[feature['properties']['ADM0_A3']] = polygons

    images_dir = data_dir / 'images'
    written = {}
    questions = []  # (Art, Land, falsche Antworten, Bildangaben)

    def add(kind: str, country: Country, wrong: list, image, credit: dict) -> None:
        name, data = encode(image)
        written[name] = data
        questions.append((kind, country, wrong, {'file': name, 'width': image.width, 'height': image.height, **credit}))

    for country in table:
        if 'F' in country.kinds:
            meta = flags[country.code]
            short = licence(meta['license'])
            credit = {'license': short}
            if short not in ('PD', 'CC0 1.0'):
                credit['author'] = meta['author']
            credit.update(sourceUrl=meta['sourceUrl'], modified=True)
            add('flag', country, [by_code[code] for code in country.similar], flag_image(source / 'flags' / f'{country.code}.png'), credit)

    outlines = [c for c in table if 'U' in c.kinds]
    territory = {c.code: main_territory(geometry[c.code], GAP_KM.get(c.code, MAX_GAP_KM)) for c in outlines}
    centres = {code: centre(polygons) for code, polygons in territory.items()}
    for country in outlines:
        credit = {'license': 'PD', 'author': 'Natural Earth', 'sourceUrl': 'https://www.naturalearthdata.com/', 'modified': True}
        add('outline', country, outline_wrong(country, outlines, centres), outline_image(territory[country.code]), credit)

    # Alte Bilder dieser Kategorie entfernen, die keine Frage mehr verwendet.
    for language in LANGUAGES:
        path = data_dir / 'questions' / f'{language}-bilder.json'
        if path.exists():
            for question in json.loads(path.read_text(encoding='utf-8'))['questions']:
                if question['image']['file'] not in written:
                    (images_dir / question['image']['file']).unlink(missing_ok=True)
    for name, data in written.items():
        (images_dir / name).write_bytes(data)

    files = {}
    for language, texts in LANGUAGES.items():
        entries = []
        for kind, country, wrong, image in questions:
            alt = country.flag_alt[language] if kind == 'flag' else texts['outline_alt']
            entries.append({
                'category': CATEGORY, 'text': texts[kind], 'correct': country.name[language],
                'wrong': [w.name[language] for w in wrong], 'image': {'file': image['file'], 'alt': alt, **image},
            })
        files[language] = {'language': language, 'source': texts['source'], 'license': 'CC BY-SA 4.0', 'questions': entries}
        lines = ',\n'.join('    ' + json.dumps(q, ensure_ascii=False) for q in entries)
        head = ''.join(f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)},\n' for k, v in files[language].items() if k != 'questions')
        (data_dir / 'questions' / f'{language}-bilder.json').write_text(f'{{\n{head}  "questions": [\n{lines}\n  ]\n}}\n', encoding='utf-8')

    if migration:
        migration.write_text(migration_sql(files), encoding='utf-8')
    print(f'{len(written)} Bilder, {len(questions)} Fragen je Sprache')


# --- Migration ---

def sql(value) -> str:
    if value is None:
        return 'NULL'
    if isinstance(value, bool):
        return 'true' if value else 'false'
    if isinstance(value, int):
        return str(value)
    return "'" + value.replace("'", "''") + "'"


def insert_sql(files: dict) -> str:
    """Bilder und Fragen für bestehende Instanzen. Die Spalte `title` erscheint nur, wenn ein Bild einen Titel hat."""
    titled = any(q['image'].get('title') for content in files.values() for q in content['questions'])
    columns = f"file, width, height, license, author, {'title, ' if titled else ''}source_url, modified"
    images, rows = {}, []
    for language, content in files.items():
        note = f"{content['source']}, {content['license']}"
        for q in content['questions']:
            image = q['image']
            images[image['file']] = (image['file'], image['width'], image['height'], image['license'], image.get('author'),
                                     *([image.get('title')] if titled else []), image.get('sourceUrl'),
                                     image.get('modified', False))
            # Dieselbe stabile Mischung wie beim Import (packages/server/src/questions/import.ts).
            answers = stable([q['correct'], *q['wrong']], q['text'])
            array = 'ARRAY[' + ', '.join(sql(a) for a in answers) + ']::text[]'
            rows.append(f"  ({sql(CATEGORY)}, {sql(language)}, {sql(q['text'])}, {array}, {answers.index(q['correct'])}, "
                        f"{sql(content['source'])}, {sql(note)}, {sql(image['file'])}, {sql(image['alt'])})")
    image_rows = ',\n'.join('  (' + ', '.join(sql(v) for v in values) + ')' for values in images.values())
    question_rows = ',\n'.join(rows)
    return f"""WITH incoming ({columns}) AS (VALUES
{image_rows}
)
INSERT INTO images ({columns})
SELECT {columns} FROM incoming
 WHERE EXISTS (SELECT 1 FROM initial_question_import WHERE finished_at IS NOT NULL)
ON CONFLICT (file) DO NOTHING;

WITH incoming (category_id, language, text, answers, correct_index, source, license_note, image, image_alt) AS (VALUES
{question_rows}
), todo AS (
  SELECT i.*, gen_random_uuid() AS id
    FROM incoming i
   WHERE EXISTS (SELECT 1 FROM initial_question_import WHERE finished_at IS NOT NULL)
     AND NOT EXISTS (
       SELECT 1 FROM questions q
         JOIN question_versions v ON v.question_id = q.id AND v.version = q.current_version
        WHERE q.language = i.language AND lower(v.text) = lower(i.text) AND v.image = i.image)
), added AS (
  INSERT INTO questions (id, category_id, language, status, origin)
  SELECT id, category_id, language, 'approved', 'import' FROM todo
)
INSERT INTO question_versions (question_id, version, text, answers, correct_index, source, license_note, image, image_alt)
SELECT id, 1, text, answers, correct_index, source, license_note, image, image_alt FROM todo;
"""


def migration_sql(files: dict) -> str:
    return f"""-- Kategorie „Bilderrätsel“ (docs/fragetypen.md) mit Flaggen und Umrissen.
-- Die Kategorie entsteht immer; die Fragen (data/questions/de-bilder.json und en-bilder.json) nur auf bestehenden
-- Instanzen: Eine neue Datenbank bekommt sie über die Erstbefüllung (siehe 0010_initial_questions.sql). Doppelt ist
-- eine Frage nur bei gleichem Text und gleichem Bild. Erzeugt mit scripts/questions/picture_build.py.
INSERT INTO categories (id, name, language, position, question_type) VALUES ('{CATEGORY}', 'Bilderrätsel', 'de', 14, 'image')
ON CONFLICT (id) DO NOTHING;

{insert_sql(files)}"""


if __name__ == '__main__':
    command, *args = sys.argv[1:]
    if command == 'fetch':
        fetch(Path(args[0]))
    elif command == 'build':
        build(Path(args[0]), Path(args[1]), Path(args[2]) if len(args) > 2 else None)
    else:
        raise SystemExit(__doc__)
