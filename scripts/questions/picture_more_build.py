#!/usr/bin/env python3
"""Ergänzt die Kategorie „Bilderrätsel“ um Wappen, Markenlogos, Gemälde und Stadtpläne (ADR 0009):

    uv run --no-project --with pillow==12.1.1 --with shapely==2.1.2 \\
        python -I scripts/questions/picture_more_build.py fetch <Ordner>
    uv run --no-project --with pillow==12.1.1 --with shapely==2.1.2 \\
        python -I scripts/questions/picture_more_build.py build <Ordner> data [Migration.sql]

Die Tabellen liegen in data/{wappen,logos,gemaelde,stadtplaene}.txt. `fetch` lädt in einen eigenen Ordner die
Vorlagen von Wikimedia Commons samt Lizenz, prüft bei Gemälden über Wikidata, dass die Urheber seit mindestens 70
Jahren tot sind, und holt die Daten der Stadtpläne von der Overpass-API (OpenStreetMap); Vorhandenes wird nicht erneut
geladen. `build` schreibt daraus data/images und data/questions/{de,en}-{wappen,logos,gemaelde,stadtplaene}.json und auf
Wunsch die SQL-Datei, die die Fragen auf bestehenden Instanzen einspielt.
"""
import datetime
import hashlib
import io
import json
import re
import sys
import time
import urllib.parse
from pathlib import Path
from typing import NamedTuple

# Mit -I steht der Ordner des Skripts nicht im Suchpfad.
sys.path.insert(0, str(Path(__file__).resolve().parent))

import city_map  # noqa: E402
from picture_build import BOX, CATEGORY, describe, encode, get, insert_sql, licence, stable  # noqa: E402

DATA = Path(__file__).resolve().parent / 'data'
WIKIDATA_API = 'https://www.wikidata.org/w/api.php'
# Vorschaugrößen von Commons; Vorlagen, aus denen nur ein Ausschnitt bleibt, brauchen die größere.
WIDTH, CROP_WIDTH = 960, 1920
# Gemeinfrei in der EU ist ein Werk ab dem 71. Jahr nach dem Tod des Urhebers.
PROTECTION_YEARS = 70
# So viele Kunstwerkfragen fragen nach dem Titel, die übrigen nach dem Urheber.
TITLE_SHARE = 0.6
# Wo das Bild auf Wikidata keine gemeinfreie Aufnahme ist, eine andere Datei desselben Werks auf Commons.
REPLACEMENTS = {
    'Q1189907': 'Claude Monet - Water Lilies - 1906, Ryerson.jpg',
    'Q1245354': 'Edouard Manet, A Bar at the Folies-Bergère.jpg',
}
# Urheber, wo eine Lizenz mit Namensnennung gilt, die Datei ihn aber nur über das hochladende Konto nennt.
AUTHORS = {'National coat of arms of Denmark.svg': 'Great Brightstar'}

SOURCE = {'de': 'OpenQuiz-Projekt (Bilderrätsel)', 'en': 'OpenQuiz project (picture puzzles)'}
TEXTS = {
    'de': {
        'land': 'Welches Bundesland hat dieses Wappen?',
        'staat': 'Welcher Staat hat dieses Wappen?',
        'logo': 'Zu welcher Marke gehört dieses Logo?',
        'kunstwerk': 'Von wem stammt dieses Kunstwerk?',
        'titel': 'Wie heißt dieses Kunstwerk?',
        'stadt': 'Welche Stadt zeigt dieser Stadtplan?',
        'stadt_alt': 'Stadtplan ohne Beschriftung mit Straßen, Gewässern und Grünflächen',
    },
    'en': {
        'land': 'Which German state has this coat of arms?',
        'staat': 'Which country has this coat of arms?',
        'logo': 'Which brand does this logo belong to?',
        'kunstwerk': 'Who created this work of art?',
        'titel': 'What is the title of this work of art?',
        'stadt': 'Which city does this street map show?',
        'stadt_alt': 'Unlabelled street map with roads, water and green spaces',
    },
}


class Arms(NamedTuple):
    code: str
    group: str
    name: dict
    file: str
    similar: list
    alt: dict


class Logo(NamedTuple):
    code: str
    group: str
    name: str
    file: str
    crop: tuple
    alt: dict
    wrong: list


class Painting(NamedTuple):
    """Ohne Kennung (`-`) ist der Urheber nur eine falsche Antwort.

    Mit `title` fragt das Werk nach seinem Titel, `wrong_titles` sind dann die falschen Antworten.
    """

    qid: str
    group: str
    painter: dict
    original: str
    alt: dict
    title: dict | None = None
    wrong_titles: dict | None = None


class City(NamedTuple):
    code: str
    group: str
    name: dict
    lat: float
    lon: float
    width_km: float


def rows(name: str) -> list:
    lines = (DATA / f'{name}.txt').read_text(encoding='utf-8').splitlines()
    return [line.split('|') for line in lines if line and not line.startswith('#')]


def arms() -> list:
    return [Arms(c, g, {'de': de, 'en': en}, f, similar.split(), {'de': alt_de, 'en': alt_en})
            for c, g, de, en, f, similar, alt_de, alt_en in rows('wappen')]


def logos() -> list:
    return [Logo(c, g, n, f, tuple(float(x) for x in crop.split(',')) if crop else (), {'de': alt_de, 'en': alt_en},
                 picked[0].split(';') if picked else [])
            for c, g, n, f, crop, alt_de, alt_en, *picked in rows('logos')]


def painting(q, g, painter_de, painter_en, original, alt_de, alt_en, *titles) -> Painting:
    asked = ()
    if titles:
        title_de, title_en, wrong_de, wrong_en = titles
        asked = ({'de': title_de, 'en': title_en}, {'de': wrong_de.split(';'), 'en': wrong_en.split(';')})
    return Painting(q, g, {'de': painter_de, 'en': painter_en}, original, {'de': alt_de, 'en': alt_en}, *asked)


def paintings() -> list:
    return [painting(*row) for row in rows('gemaelde')]


def cities() -> list:
    return [City(c, g, {'de': de, 'en': en}, float(lat), float(lon), float(width))
            for c, g, de, en, lat, lon, width in rows('stadtplaene')]


# --- Laden ---

def entities(ids: list) -> dict:
    result = {}
    for start in range(0, len(ids), 40):
        query = {'action': 'wbgetentities', 'format': 'json', 'props': 'claims|labels|aliases|sitelinks',
                 'languages': 'de|en|mul', 'sitefilter': 'dewiki|enwiki', 'ids': '|'.join(ids[start:start + 40])}
        result.update(json.loads(get(f'{WIKIDATA_API}?{urllib.parse.urlencode(query)}'))['entities'])
        time.sleep(1)
    return result


def values(entity: dict, prop: str) -> list:
    claims = [c for c in entity.get('claims', {}).get(prop, []) if c['rank'] != 'deprecated']
    claims.sort(key=lambda c: c['rank'] != 'preferred')
    return [c['mainsnak']['datavalue']['value'] for c in claims if 'datavalue' in c['mainsnak']]


def title_key(title: str) -> str:
    """Vergleichsform eines Titels: ohne Artikel am Anfang, Klammerzusatz, Groß- und Kleinschreibung."""
    title = re.sub(r' \([^)]*\)$', '', title.replace('’', "'")).casefold()
    return ' '.join(re.sub(r'^(der|die|das|ein|eine|the|a|an) ', '', title).split())


def work_names(entity: dict, language: str) -> set:
    """Unter welchen Namen Wikidata und Wikipedia das Werk führen."""
    labels, aliases = entity.get('labels', {}), entity.get('aliases', {})
    names = [labels[l]['value'] for l in (language, 'mul') if l in labels]
    names += [alias['value'] for l in (language, 'mul') for alias in aliases.get(l, [])]
    article = entity.get('sitelinks', {}).get(f'{language}wiki')
    return {title_key(name) for name in names + ([article['title']] if article else [])}


def check_titles(item: Painting, entity: dict) -> None:
    """Der richtige Titel steht so in der Quelle, und keine falsche Antwort ist ein anderer Name desselben Werks.

    Die Tabelle übernimmt die Titel nicht ungeprüft: Einzelne Einträge auf Wikidata sind falsch oder verunstaltet.
    """
    for language in TEXTS:
        names = work_names(entity, language)
        if title_key(item.title[language]) not in names:
            raise SystemExit(f'Titel steht nicht in der Quelle: {item.qid} „{item.title[language]}“ ({language})')
        for wrong in item.wrong_titles[language]:
            if title_key(wrong) in names:
                raise SystemExit(f'Falsche Antwort ist ein Name des Werks: {item.qid} „{wrong}“ ({language})')


def painting_files(table: list) -> dict:
    """Bilddatei je Gemälde aus Wikidata; bricht ab, wenn ein Urheber noch keine 70 Jahre tot ist oder ein Titel
    nicht zur Quelle passt."""
    works = entities([p.qid for p in table])
    painters = sorted({v['id'] for p in table for v in values(works[p.qid], 'P170')})
    people = entities(painters)
    newest_allowed = datetime.date.today().year - PROTECTION_YEARS - 1
    files = {}
    for painting in table:
        work = works[painting.qid]
        if painting.title:
            check_titles(painting, work)
        for creator in values(work, 'P170'):
            died = [int(v['time'][1:5]) for v in values(people[creator['id']], 'P570') if v['time'].startswith('+')]
            born = [int(v['time'][1:5]) for v in values(people[creator['id']], 'P569') if v['time'].startswith('+')]
            # Ohne Todesjahr gilt nur, wer vor mehr als 200 Jahren geboren ist.
            if (died and died[0] > newest_allowed) or (not died and born and born[0] > newest_allowed - 130):
                raise SystemExit(f'Noch geschützt: {painting.original or painting.qid} ({painting.painter["en"]})')
        images = values(work, 'P18')
        if not images:
            raise SystemExit(f'Ohne Bild auf Wikidata: {painting.qid} {painting.original}')
        files[painting.qid] = REPLACEMENTS.get(painting.qid, images[0])
    return files


def commons(target: Path, kind: str, wanted: dict, width: int) -> None:
    """Lädt je Code die Vorschau einer Commons-Datei; Lizenz und Quelle stehen in <kind>.json."""
    (target / kind).mkdir(parents=True, exist_ok=True)
    index = target / f'{kind}.json'
    known = json.loads(index.read_text(encoding='utf-8')) if index.exists() else {}
    missing = {code: name for code, name in wanted.items() if known.get(code, {}).get('file') != name}
    meta = describe(list(missing.values()), suffix='', width=width) if missing else {}
    for code, name in missing.items():
        known[code] = {'file': name, **meta[name]}
        (target / kind / f'{code}.img').unlink(missing_ok=True)
    index.write_text(json.dumps(known, ensure_ascii=False, indent=1), encoding='utf-8')
    for code in wanted:
        path = target / kind / f'{code}.img'
        if not path.exists():
            path.write_bytes(get(known[code]['thumbUrl']))
            time.sleep(1)


def fetch(target: Path) -> None:
    target.mkdir(parents=True, exist_ok=True)
    commons(target, 'wappen', {a.code: a.file for a in arms()}, WIDTH)
    commons(target, 'logos', {logo.code: logo.file for logo in logos() if logo.file and not logo.crop}, WIDTH)
    commons(target, 'logos-crop', {logo.code: logo.file for logo in logos() if logo.crop}, CROP_WIDTH)
    commons(target, 'gemaelde', painting_files([p for p in paintings() if p.qid != '-']), WIDTH)
    city_map.fetch(target / 'stadtplaene', cities())
    print(f'Die Vorlagen liegen in {target}')


# --- Bilder ---

def smallest(image, lossy_above: int) -> tuple:
    """Verlustfrei wie in picture_build; Fotos und Stadtpläne (`lossy_above=0`) und große Bilder verlustbehaftet."""
    if lossy_above:
        name, data = encode(image)
        if len(data) <= lossy_above:
            return name, data
    buffer = io.BytesIO()
    image.save(buffer, 'WEBP', quality=80, method=6)
    data = buffer.getvalue()
    return f'{hashlib.sha256(data).hexdigest()[:32]}.webp', data


def card(path: Path, box: tuple, crop: tuple = ()):
    """Wappen und Logos auf weißer Karte: Schwarze Zeichen wären sonst im dunklen Design unsichtbar."""
    from PIL import Image, ImageChops, ImageDraw
    source = Image.open(path).convert('RGBA')
    if crop:
        source = source.crop((round(crop[0] * source.width), round(crop[1] * source.height),
                              round(crop[2] * source.width), round(crop[3] * source.height)))
    flat = Image.new('RGBA', source.size, (255, 255, 255, 255))
    flat.alpha_composite(source)
    # Weißen Rand entfernen, damit alle Zeichen gleich groß erscheinen.
    difference = ImageChops.difference(flat.convert('RGB'), Image.new('RGB', flat.size, (255, 255, 255)))
    bounds = difference.point(lambda v: 255 if v > 12 else 0).getbbox()
    flat = flat.crop(bounds)
    scale = min(box[0] / flat.width, box[1] / flat.height)
    flat = flat.resize((max(1, round(flat.width * scale)), max(1, round(flat.height * scale))), Image.LANCZOS)
    padding = 24
    image = Image.new('RGBA', (flat.width + 2 * padding, flat.height + 2 * padding), (255, 255, 255, 0))
    ImageDraw.Draw(image).rounded_rectangle((0, 0, image.width - 1, image.height - 1), radius=14, fill=(255, 255, 255, 255))
    image.paste(flat, (padding, padding))
    return image


def painting_image(path: Path):
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = 50_000_000
    source = Image.open(path).convert('RGB')
    scale = min(BOX[0] / source.width, BOX[1] / source.height)
    return source.resize((round(source.width * scale), round(source.height * scale)), Image.LANCZOS)


# --- Fragen ---

def overlaps(a: str, b: str) -> bool:
    """Steckt ein Name als ganze Wörter im anderen („Adobe“ in „Adobe Photoshop“), sind beide Antworten vertretbar."""
    x, y = (f' {" ".join(re.findall(r"[^\W_]+", name.casefold()))} ' for name in (a, b))
    return x in y or y in x


def others(pool: list, correct: str, seed: str) -> list:
    """Drei falsche Antworten aus `pool`, für jede Frage andere, aber bei jedem Lauf dieselben."""
    candidates = sorted({name for name in pool if not overlaps(name, correct)})
    if len(candidates) < 3:
        raise SystemExit(f'Zu wenige falsche Antworten zu {correct}')
    return stable(candidates, seed)[:3]


def painting_question(item: Painting, gallery: list) -> tuple:
    """Art, richtige und falsche Antworten je Sprache: nach dem Titel gefragt oder nach dem Urheber."""
    if item.title:
        return 'titel', item.title, item.wrong_titles
    group = [p.painter for p in gallery if p.group == item.group]
    wrong = {l: others([painter[l] for painter in group], item.painter[l], item.qid) for l in TEXTS}
    return 'kunstwerk', item.painter, wrong


class Entry(NamedTuple):
    topic: str
    kind: str
    correct: dict
    wrong: dict
    alt: dict
    image: dict


def build(source: Path, data_dir: Path, migration: Path | None) -> None:
    images_dir = data_dir / 'images'
    written, entries = {}, []

    def meta(kind: str) -> dict:
        return json.loads((source / f'{kind}.json').read_text(encoding='utf-8'))

    def add(topic, kind, correct, wrong, alt, image, credit, lossy_above=300_000) -> None:
        name, data = smallest(image, lossy_above)
        written[name] = data
        entries.append(Entry(topic, kind, correct, wrong, alt,
                             {'file': name, 'width': image.width, 'height': image.height, **credit}))

    def commons_credit(info: dict, modified: bool = True) -> dict:
        short = licence(info['license'])
        credit = {'license': short}
        if short not in ('PD', 'CC0 1.0'):
            author = info['author'] or AUTHORS.get(info['file'])
            if not author:
                raise SystemExit(f'Urheber fehlt: {info["file"]}')
            credit['author'] = author
        credit.update(sourceUrl=info['sourceUrl'], modified=modified)
        return credit

    table = arms()
    by_code = {a.code: a for a in table}
    info = meta('wappen')
    for item in table:
        wrong = [by_code[code] for code in item.similar]
        add('wappen', item.group, item.name, {l: [w.name[l] for w in wrong] for l in TEXTS}, item.alt,
            card(source / 'wappen' / f'{item.code}.img', (440, 390)), commons_credit(info[item.code]))

    brands = logos()
    plain, cropped = meta('logos'), meta('logos-crop')
    for logo in brands:
        if not logo.file:
            continue
        kind = 'logos-crop' if logo.crop else 'logos'
        credit = commons_credit((cropped if logo.crop else plain)[logo.code])
        # Ein Logo mit Namensnennung verriete die Marke schon während der Frage.
        if credit['license'] not in ('PD', 'CC0 1.0'):
            raise SystemExit(f'Logo nicht gemeinfrei: {logo.name}')
        wrong = logo.wrong or others([b.name for b in brands if b.group == logo.group], logo.name, logo.code)
        add('logos', 'logo', {l: logo.name for l in TEXTS}, {l: wrong for l in TEXTS}, logo.alt,
            card(source / kind / f'{logo.code}.img', (360, 260), logo.crop), credit)

    gallery = paintings()
    asked = [p for p in gallery if p.qid != '-']
    titled, wanted = sum(1 for p in asked if p.title), round(TITLE_SHARE * len(asked))
    if titled != wanted:
        raise SystemExit(f'{titled} von {len(asked)} Kunstwerken fragen nach dem Titel, es sollen {wanted} sein')
    info = meta('gemaelde')
    for work in gallery:
        if work.qid == '-':
            continue
        credit = commons_credit(info[work.qid])
        if credit['license'] not in ('PD', 'CC0 1.0'):
            raise SystemExit(f'Kunstwerk nicht gemeinfrei: {work.original or work.qid}')
        # Urheber und Originaltitel erscheinen erst mit der Antwort.
        credit.update(author=work.painter['en'], **({'title': work.original} if work.original else {}))
        add('gemaelde', *painting_question(work, gallery), work.alt,
            painting_image(source / 'gemaelde' / f'{work.qid}.img'), credit, lossy_above=0)

    towns = cities()
    for city in towns:
        image = city_map.render(source / 'stadtplaene' / f'{city.code}.json', city, BOX)
        wrong = {}
        picked = others([c.code for c in towns if c.group == city.group], city.code, city.code)
        for language in TEXTS:
            wrong[language] = [next(c.name[language] for c in towns if c.code == code) for code in picked]
        add('stadtplaene', 'stadt', city.name, wrong, {l: TEXTS[l]['stadt_alt'] for l in TEXTS}, image,
            {'license': 'ODbL 1.0', 'author': '© OpenStreetMap',
             'sourceUrl': 'https://www.openstreetmap.org/copyright', 'modified': False}, lossy_above=0)

    topics = ('wappen', 'logos', 'gemaelde', 'stadtplaene')
    # Bilder entfernen, die keine dieser Fragen mehr verwendet.
    for language in TEXTS:
        for topic in topics:
            path = data_dir / 'questions' / f'{language}-{topic}.json'
            if path.exists():
                for question in json.loads(path.read_text(encoding='utf-8'))['questions']:
                    if question['image']['file'] not in written:
                        (images_dir / question['image']['file']).unlink(missing_ok=True)
    for name, data in written.items():
        (images_dir / name).write_bytes(data)

    files = {}
    for language, texts in TEXTS.items():
        for topic in topics:
            questions = [{
                'category': CATEGORY, 'text': texts[e.kind], 'correct': e.correct[language], 'wrong': e.wrong[language],
                'image': {'file': e.image['file'], 'alt': e.alt[language], **e.image},
            } for e in entries if e.topic == topic]
            content = {'language': language, 'source': SOURCE[language], 'license': 'CC BY-SA 4.0', 'questions': questions}
            files[f'{language}-{topic}'] = content
            head = ''.join(f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)},\n'
                           for k, v in content.items() if k != 'questions')
            lines = ',\n'.join('    ' + json.dumps(q, ensure_ascii=False) for q in questions)
            (data_dir / 'questions' / f'{language}-{topic}.json').write_text(
                f'{{\n{head}  "questions": [\n{lines}\n  ]\n}}\n', encoding='utf-8')

    if migration:
        migration.write_text(migration_sql(files), encoding='utf-8')
    print(f'{len(written)} Bilder, {len(entries)} Fragen je Sprache')


def migration_sql(files: dict) -> str:
    # insert_sql liest die Sprache aus dem Schlüssel; die Dateien je Sprache werden dafür zusammengelegt.
    merged = {}
    for content in files.values():
        target = merged.setdefault(content['language'], {**content, 'questions': []})
        target['questions'] += content['questions']
    return f"""-- Bilderrätsel mit Wappen, Markenlogos, Gemälden und Stadtplänen (docs/fragetypen.md, ADR 0009).
-- Die Fragen (data/questions/*-{{wappen,logos,gemaelde,stadtplaene}}.json) kommen nur auf bestehende Instanzen: Eine neue
-- Datenbank bekommt sie über die Erstbefüllung (siehe 0010_initial_questions.sql). Die Kategorie legt
-- 0044_picture_puzzles.sql an. Doppelt ist eine Frage nur bei gleichem Text und gleichem Bild.
-- Erzeugt mit scripts/questions/picture_more_build.py.

{insert_sql(merged)}"""


if __name__ == '__main__':
    command, *args = sys.argv[1:]
    if command == 'fetch':
        fetch(Path(args[0]))
    elif command == 'build':
        build(Path(args[0]), Path(args[1]), Path(args[2]) if len(args) > 2 else None)
    else:
        raise SystemExit(__doc__)
