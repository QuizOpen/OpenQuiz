#!/usr/bin/env python3
"""Erzeugt die Kategorie „Zoom“ aus der Motivtabelle data/zoom.txt:

    python3 -I scripts/questions/zoom_build.py fetch <Ordner>
    python3 -I scripts/questions/zoom_build.py sheet <Ordner> <Zielordner> [full|start]
    python3 -I scripts/questions/zoom_build.py build <Ordner> data [Migration.sql]
    python3 -I scripts/questions/zoom_build.py answers data [Migration.sql]

`fetch` lädt in einen eigenen Ordner je Motiv ein Foto von Wikimedia Commons samt Lizenz und Urheber (photos.json);
Vorhandenes wird nicht erneut geladen, was nicht passt, wird genannt. `sheet` legt Übersichtsblätter an: `full` zeigt
die fertigen Bilder mit Raster zum Festlegen der Startpunkte, `start` den Ausschnitt, mit dem die Frage beginnt.
`build` schreibt für alle Motive mit Startpunkt data/images und data/questions/{de,en}-zoom.json und auf Wunsch die
SQL-Datei, die die Fragen auf bestehenden Instanzen einspielt. `answers` zieht in den vorhandenen Dateien nur die
falschen Antworten neu (nach data/zoom_similar.txt), ohne die Fotos anzufassen. Die übrigen Befehle brauchen Pillow.
"""
import hashlib
import io
import json
import sys
import time
import urllib.parse
from pathlib import Path
from typing import NamedTuple

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from picture_build import COMMONS_API, get, plain, sql, stable  # noqa: E402

TABLE = Path(__file__).resolve().parent / 'data' / 'zoom.txt'
SIMILAR = TABLE.with_name('zoom_similar.txt')
CATEGORY = 'zoom'
WIKIPEDIA_API = 'https://en.wikipedia.org/w/api.php'
# Commons rechnet nur feste Vorschaugrößen; 1920 reicht zum Verkleinern auf die Zielgröße.
THUMB_WIDTH = 1920
MIN_SOURCE_WIDTH = 1200
# Längste Kante eines Bilds. Zu Beginn ist davon nur ein Sechstel zu sehen, deshalb größer als die übrigen Bildfragen.
LONG_SIDE = 1440
# Schmaler oder breiter wird mittig beschnitten, damit die Antworten auf den Schirm passen.
ASPECT = (3 / 4, 16 / 9)
# Zielgröße je Datei; jede bleibt für immer im Git.
TARGET_BYTES = 190_000
# Grenze aus data/images/README.md.
MAX_BYTES = 300_000
# Wie in packages/core/src/config.ts (`zoomStartScale`).
START_SCALE = 6

# Gruppe -> (Frage de, Frage en, Alternativtext de, Alternativtext en)
ANIMAL = ('Welches Tier ist das?', 'Which animal is this?', 'Foto eines Tiers', 'Photo of an animal')
PLANT = ('Was wächst hier?', 'Which plant or fungus is this?',
         'Foto einer Pflanze oder eines Pilzes', 'Photo of a plant or fungus')
GROUPS = {
    'saeugetier': ANIMAL,
    'vogel': ('Welcher Vogel ist das?', 'Which bird is this?', 'Foto eines Vogels', 'Photo of a bird'),
    'reptil': ANIMAL,
    'meer': ANIMAL,
    'insekt': ANIMAL,
    'bauwerk': ('Welches Bauwerk ist das?', 'Which landmark is this?', 'Foto eines Bauwerks', 'Photo of a landmark'),
    'landschaft': ('Welcher Ort ist das?', 'Which place is this?', 'Foto einer Landschaft', 'Photo of a landscape'),
    'obst': ('Welche Frucht ist das?', 'Which fruit or nut is this?',
             'Foto von Obst oder Nüssen', 'Photo of fruit or nuts'),
    'gemuese': ('Welches Gemüse ist das?', 'Which vegetable is this?', 'Foto eines Gemüses', 'Photo of a vegetable'),
    'speise': ('Welche Speise ist das?', 'Which food is this?', 'Foto einer Speise', 'Photo of a dish'),
    'blume': ('Welche Blume ist das?', 'Which flower is this?', 'Foto einer Blume', 'Photo of a flower'),
    'pflanze': PLANT,
    'instrument': ('Welches Instrument ist das?', 'Which instrument is this?',
                   'Foto eines Musikinstruments', 'Photo of a musical instrument'),
    'werkzeug': ('Welches Werkzeug ist das?', 'Which tool is this?', 'Foto eines Werkzeugs', 'Photo of a tool'),
    'ding': ('Was ist das?', 'What is this?', 'Foto eines Gegenstands', 'Photo of an object'),
    'fahrzeug': ('Welches Fahrzeug ist das?', 'Which vehicle is this?', 'Foto eines Fahrzeugs', 'Photo of a vehicle'),
}
# Fragt die Frage nur allgemein („Welches Tier“, „Was ist das?“), passen auch Motive aus diesen Gruppen als Antwort.
ANIMALS = {'saeugetier', 'reptil', 'meer', 'insekt'}
FITTING = {**{group: ANIMALS for group in ANIMALS}, 'ding': {'ding', 'werkzeug', 'instrument', 'fahrzeug'}}
LANGUAGES = {
    'de': {'source': 'OpenQuiz-Projekt (Zoom)', 'index': 0},
    'en': {'source': 'OpenQuiz project (zoom)', 'index': 1},
}


class Subject(NamedTuple):
    group: str
    name: dict
    source: str
    focus: tuple | None

    @property
    def key(self) -> str:
        return f'{self.group}/{self.name["en"]}'

    @property
    def photo_key(self) -> str:
        """Je Foto eindeutig: Ein Motiv kann mit mehreren Fotos in der Tabelle stehen."""
        return f'{self.key}|{self.source}'


def subjects() -> list:
    result = []
    for line in TABLE.read_text(encoding='utf-8').splitlines():
        if not line or line.startswith('#'):
            continue
        group, de, en, source, focus = line.split('|')
        if group not in GROUPS:
            raise SystemExit(f'Unbekannte Gruppe: {group}')
        point = tuple(float(v) for v in focus.split(',')) if focus else None
        if point and not (len(point) == 2 and all(0 <= v <= 1 for v in point)):
            raise SystemExit(f'Ungültiger Startpunkt bei {de}: {focus}')
        result.append(Subject(group, {'de': de, 'en': en}, source, point))
    return result


# --- Falsche Antworten ---

def lookalikes(table: list) -> dict:
    """Je Motiv die Motive, die mit ihm in einer Zeile von zoom_similar.txt stehen."""
    names = {}
    for subject in table:
        names.setdefault(subject.name['de'], {})[subject.key] = subject
        names[f'{subject.group}/{subject.name["de"]}'] = {subject.key: subject}
    result = {subject.key: {} for subject in table}
    for line in SIMILAR.read_text(encoding='utf-8').splitlines():
        if not line or line.startswith('#'):
            continue
        members = []
        for name in (part.strip() for part in line.split(',')):
            found = names.get(name, {})
            if len(found) != 1:
                raise SystemExit(f'{"Mehrdeutiger" if found else "Unbekannter"} Name in {SIMILAR.name}: {name}')
            members.extend(found.values())
        for member in members:
            result[member.key].update({other.key: other for other in members if other.key != member.key})
    return result


def wrong_answers(subject: Subject, similar: dict) -> list:
    """Drei ähnliche Motive, die auch zur Frage passen; bei gleicher Tabelle immer dieselben."""
    groups = FITTING.get(subject.group, {subject.group})
    fitting = {key: other for key, other in similar[subject.key].items() if other.group in groups}
    if len(fitting) < 3:
        raise SystemExit(f'Weniger als drei ähnliche Motive in {SIMILAR.name}: {subject.name["de"]}')
    return [fitting[key] for key in stable(list(fitting), subject.key)[:3]]


# --- Laden ---

def query(api: str, params: dict) -> dict:
    params = {'action': 'query', 'format': 'json', 'formatversion': '2', 'redirects': '1', **params}
    data = json.loads(get(f'{api}?{urllib.parse.urlencode(params)}'))['query']
    time.sleep(1)
    return data


def resolve(titles: list, api: str, params: dict) -> dict:
    """Seite je angefragtem Titel; Weiterleitungen und Schreibweisen werden aufgelöst."""
    result = {}
    for start in range(0, len(titles), 25):
        batch = titles[start:start + 25]
        data = query(api, {**params, 'titles': '|'.join(batch)})
        renamed = {r['from']: r['to'] for key in ('normalized', 'redirects') for r in data.get(key, [])}
        pages = {p['title']: p for p in data['pages']}
        for title in batch:
            final = title
            for _ in range(3):
                final = renamed.get(final, final)
            result[title] = pages.get(final, {})
    return result


def licence(short_name: str) -> str | None:
    if short_name == 'Public domain':
        return 'PD'
    if short_name in ('CC0', 'CC0 1.0'):
        return 'CC0 1.0'
    parts = short_name.split()
    if len(parts) in (3, 4) and parts[0] == 'CC' and parts[1] in ('BY', 'BY-SA') and parts[2] in ('1.0', '2.0', '2.5', '3.0', '4.0'):
        return short_name
    return None


def fetch(target: Path) -> None:
    (target / 'raw').mkdir(parents=True, exist_ok=True)
    store = target / 'photos.json'
    photos = json.loads(store.read_text(encoding='utf-8')) if store.exists() else {}
    missing = [s for s in subjects() if s.photo_key not in photos]

    articles = [s.source for s in missing if not s.source.startswith('File:')]
    lead = resolve(articles, WIKIPEDIA_API, {'prop': 'pageimages', 'piprop': 'name', 'pilimit': '25'})
    files = {}
    for subject in missing:
        if subject.source.startswith('File:'):
            files[subject.photo_key] = subject.source
        elif lead.get(subject.source, {}).get('pageimage'):
            files[subject.photo_key] = 'File:' + lead[subject.source]['pageimage'].replace('_', ' ')
        else:
            print(f'Kein Titelbild: {subject.key}')

    info = resolve(sorted(set(files.values())), COMMONS_API,
                   {'prop': 'imageinfo', 'iiprop': 'url|size|mime|extmetadata', 'iiurlwidth': str(THUMB_WIDTH)})
    for subject in missing:
        name = files.get(subject.photo_key)
        if not name:
            continue
        found = info[name].get('imageinfo')
        if not found:
            print(f'Nicht auf Commons: {subject.key} ({name})')
            continue
        found = found[0]
        meta = {k: v.get('value', '') for k, v in found['extmetadata'].items()}
        short = licence(meta.get('LicenseShortName', ''))
        author = plain(str(meta.get('Artist', '')))
        problem = None
        if found['mime'] not in ('image/jpeg', 'image/png', 'image/tiff'):
            problem = f'kein Foto ({found["mime"]})'
        elif found['width'] < MIN_SOURCE_WIDTH:
            problem = f'zu klein ({found["width"]} px)'
        elif not short:
            problem = f'Lizenz {meta.get("LicenseShortName")!r}'
        elif short not in ('PD', 'CC0 1.0') and not 0 < len(author) <= 120:
            problem = f'Urheber unbrauchbar ({author[:60]!r})'
        elif 'personality' in str(meta.get('Restrictions', '')):
            problem = 'Persönlichkeitsrechte'
        if problem:
            print(f'Verworfen: {subject.key} ({name}): {problem}')
            continue
        raw = target / 'raw' / f'{hashlib.sha256(name.encode()).hexdigest()[:20]}'
        if not raw.exists():
            raw.write_bytes(get(found.get('thumburl') or found['url']))
            time.sleep(1)
        photos[subject.photo_key] = {
            'raw': raw.name, 'license': short, 'author': author,
            'title': name.removeprefix('File:').rsplit('.', 1)[0], 'sourceUrl': found['descriptionurl'],
        }
        store.write_text(json.dumps(photos, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'{sum(s.photo_key in photos for s in subjects())} von {len(subjects())} Motiven haben ein Foto')


# --- Bilder ---

def picture(path: Path):
    """Das Bild, wie es ausgeliefert wird: aufrecht, in sRGB, beschnitten und verkleinert."""
    from PIL import Image, ImageCms, ImageOps
    Image.MAX_IMAGE_PIXELS = 200_000_000
    source = ImageOps.exif_transpose(Image.open(path))
    profile = source.info.get('icc_profile')
    if profile and source.mode in ('RGB', 'CMYK'):
        source = ImageCms.profileToProfile(source, ImageCms.ImageCmsProfile(io.BytesIO(profile)),
                                           ImageCms.createProfile('sRGB'), outputMode='RGB')
    if source.mode in ('RGBA', 'LA', 'P'):
        source = source.convert('RGBA')
        source = Image.alpha_composite(Image.new('RGBA', source.size, 'white'), source)
    image = source.convert('RGB')
    width, height = image.size
    if width / height < ASPECT[0]:
        cut = round(height - width / ASPECT[0])
        image = image.crop((0, cut // 2, width, height - (cut - cut // 2)))
    elif width / height > ASPECT[1]:
        cut = round(width - height * ASPECT[1])
        image = image.crop((cut // 2, 0, width - (cut - cut // 2), height))
    image.thumbnail((LONG_SIDE, LONG_SIDE), Image.LANCZOS)
    return image


def encode(image) -> tuple:
    """WebP ohne Angaben, so gut wie die Zielgröße erlaubt; der Name folgt aus dem Inhalt.

    Bleibt ein sehr unruhiges Foto auch in der niedrigsten Güte über der Grenze, wird es kleiner. Gibt Name, Daten
    und das tatsächlich gespeicherte Bild zurück.
    """
    while True:
        for quality in (82, 76, 70, 64, 58, 50):
            buffer = io.BytesIO()
            image.save(buffer, 'WEBP', quality=quality, method=6)
            data = buffer.getvalue()
            if len(data) <= TARGET_BYTES:
                return f'{hashlib.sha256(data).hexdigest()[:32]}.webp', data, image
        if len(data) <= MAX_BYTES:
            return f'{hashlib.sha256(data).hexdigest()[:32]}.webp', data, image
        image = image.resize((round(image.width * 0.85), round(image.height * 0.85)))


def start_crop(image, focus: tuple):
    """Der Ausschnitt, mit dem die Frage beginnt: um den Startpunkt, aber ganz im Bild (`zoomOrigin` in core)."""
    width, height = image.width / START_SCALE, image.height / START_SCALE
    left = min(max(focus[0] * image.width - width / 2, 0), image.width - width)
    top = min(max(focus[1] * image.height - height / 2, 0), image.height - height)
    return image.crop((round(left), round(top), round(left + width), round(top + height)))


def sheet(source: Path, target: Path, mode: str) -> None:
    from PIL import Image, ImageDraw
    photos = json.loads((source / 'photos.json').read_text(encoding='utf-8'))
    wanted = [(n, s) for n, s in enumerate(subjects()) if s.photo_key in photos and (mode == 'full' or s.focus)]
    cell, label, columns, rows = (480, 360), 22, 3, 4
    target.mkdir(parents=True, exist_ok=True)
    (target / 'cache').mkdir(exist_ok=True)
    for page in range(0, len(wanted), columns * rows):
        canvas = Image.new('RGB', (columns * cell[0], rows * (cell[1] + label)), 'white')
        draw = ImageDraw.Draw(canvas)
        for i, (number, subject) in enumerate(wanted[page:page + columns * rows]):
            raw = photos[subject.photo_key]['raw']
            cached = target / 'cache' / f'{raw}.png'
            if not cached.exists():
                picture(source / 'raw' / raw).save(cached)
            image = Image.open(cached)
            if mode == 'start':
                image = start_crop(image, subject.focus)
                image = image.resize((image.width * START_SCALE, image.height * START_SCALE), Image.BILINEAR)
            image.thumbnail(cell, Image.LANCZOS)
            x, y = (i % columns) * cell[0], (i // columns) * (cell[1] + label)
            canvas.paste(image, (x, y + label))
            draw.text((x + 4, y + 6), f'#{number} {subject.name["de"]} [{subject.group}] {photos[subject.photo_key]["license"]}', fill='black')
            if mode == 'full':
                for tenth in range(1, 10):
                    gx, gy = x + image.width * tenth / 10, y + label + image.height * tenth / 10
                    colour = (255, 40, 40) if tenth == 5 else (255, 190, 0)
                    draw.line((gx, y + label, gx, y + label + 10), fill=colour, width=2)
                    draw.line((gx, y + label + image.height - 10, gx, y + label + image.height), fill=colour, width=2)
                    draw.line((x, gy, x + 10, gy), fill=colour, width=2)
                    draw.line((x + image.width - 10, gy, x + image.width, gy), fill=colour, width=2)
        canvas.save(target / f'{mode}-{page // (columns * rows):02d}.jpg', quality=80)
    print(f'{len(wanted)} Bilder auf den Blättern in {target}')


# --- Fragen ---

def build(source: Path, data_dir: Path, migration: Path | None) -> None:
    table = subjects()
    similar = lookalikes(table)
    photos = json.loads((source / 'photos.json').read_text(encoding='utf-8'))
    written, questions = {}, []
    for subject in table:
        if not subject.focus:
            continue
        photo = photos.get(subject.photo_key)
        if not photo:
            raise SystemExit(f'Foto fehlt, erst `fetch`: {subject.key}')
        image = picture(source / 'raw' / photo['raw'])
        name, data, image = encode(image)
        written[name] = data
        info = {'file': name, 'width': image.width, 'height': image.height, 'focus': list(subject.focus),
                'license': photo['license']}
        if photo['author']:
            info['author'] = photo['author']
        info.update(title=photo['title'].strip(), sourceUrl=photo['sourceUrl'], modified=True)
        questions.append((subject, wrong_answers(subject, similar), info))

    images_dir = data_dir / 'images'
    # Alte Bilder dieser Kategorie entfernen, die keine Frage mehr verwendet.
    for language in LANGUAGES:
        path = data_dir / 'questions' / f'{language}-zoom.json'
        if path.exists():
            for question in json.loads(path.read_text(encoding='utf-8'))['questions']:
                if question['image']['file'] not in written:
                    (images_dir / question['image']['file']).unlink(missing_ok=True)
    for name, data in written.items():
        (images_dir / name).write_bytes(data)

    files = {}
    for language, texts in LANGUAGES.items():
        index = texts['index']
        entries = [{
            'category': CATEGORY, 'text': GROUPS[subject.group][index], 'correct': subject.name[language],
            'wrong': [w.name[language] for w in wrong],
            'image': {'file': image['file'], 'alt': GROUPS[subject.group][2 + index], **image},
        } for subject, wrong, image in questions]
        files[language] = {'language': language, 'source': texts['source'], 'license': 'CC BY-SA 4.0', 'questions': entries}
    write_questions(files, data_dir)

    if migration:
        migration.write_text(migration_sql(files), encoding='utf-8')
    total = sum(len(data) for data in written.values())
    print(f'{len(written)} Bilder ({total / 1e6:.1f} MB), {len(questions)} Fragen je Sprache')


def write_questions(files: dict, data_dir: Path) -> None:
    for language, content in files.items():
        lines = ',\n'.join('    ' + json.dumps(q, ensure_ascii=False) for q in content['questions'])
        head = ''.join(f'  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)},\n'
                       for k, v in content.items() if k != 'questions')
        (data_dir / 'questions' / f'{language}-zoom.json').write_text(
            f'{{\n{head}  "questions": [\n{lines}\n  ]\n}}\n', encoding='utf-8')


def answers(data_dir: Path, migration: Path | None) -> None:
    table = subjects()
    similar = lookalikes(table)
    files = {}
    for language, texts in LANGUAGES.items():
        index = texts['index']
        by_question = {(GROUPS[s.group][index], s.name[language]): s for s in table if s.focus}
        content = json.loads((data_dir / 'questions' / f'{language}-zoom.json').read_text(encoding='utf-8'))
        for question in content['questions']:
            subject = by_question[question['text'], question['correct']]
            question['wrong'] = [w.name[language] for w in wrong_answers(subject, similar)]
        files[language] = content
    write_questions(files, data_dir)
    if migration:
        migration.write_text(migration_sql(files), encoding='utf-8')
    print(', '.join(f'{len(c["questions"])} Fragen ({language})' for language, c in files.items()))


# --- Migration ---

def migration_sql(files: dict) -> str:
    images, rows = {}, []
    for language, content in files.items():
        note = f"{content['source']}, {content['license']}"
        for q in content['questions']:
            image = q['image']
            values = (image['file'], image['width'], image['height'], image['license'], image.get('author'),
                      image['title'], image['sourceUrl'], image['modified'])
            images[image['file']] = ', '.join(sql(v) for v in values) + f", {image['focus'][0]}, {image['focus'][1]}"
            # Dieselbe stabile Mischung wie beim Import (packages/server/src/questions/import.ts).
            answers = stable([q['correct'], *q['wrong']], q['text'])
            array = 'ARRAY[' + ', '.join(sql(a) for a in answers) + ']::text[]'
            rows.append(f"  ({sql(CATEGORY)}, {sql(language)}, {sql(q['text'])}, {array}, {answers.index(q['correct'])}, "
                        f"{sql(content['source'])}, {sql(note)}, {sql(image['file'])}, {sql(image['alt'])})")
    image_rows = ',\n'.join(f'  ({values})' for values in images.values())
    question_rows = ',\n'.join(rows)
    return f"""-- Kategorie „Zoom“ (docs/fragetypen.md): Zoomfragen mit Fotos von Wikimedia Commons.
-- Die Kategorie entsteht immer; die Fragen (data/questions/de-zoom.json und en-zoom.json) nur auf bestehenden
-- Instanzen: Eine neue Datenbank bekommt sie über die Erstbefüllung (siehe 0010_initial_questions.sql). Doppelt ist
-- eine Frage nur bei gleichem Text und gleichem Bild. Erzeugt mit scripts/questions/zoom_build.py.
INSERT INTO categories (id, name, language, position, question_type) VALUES ('{CATEGORY}', 'Zoom', 'de', 17, 'zoom')
ON CONFLICT (id) DO NOTHING;

WITH incoming (file, width, height, license, author, title, source_url, modified, focus_x, focus_y) AS (VALUES
{image_rows}
)
INSERT INTO images (file, width, height, license, author, title, source_url, modified, focus_x, focus_y)
SELECT file, width, height, license, author, title, source_url, modified, focus_x, focus_y FROM incoming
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


if __name__ == '__main__':
    command, *args = sys.argv[1:]
    if command == 'fetch':
        fetch(Path(args[0]))
    elif command == 'sheet':
        sheet(Path(args[0]), Path(args[1]), args[2] if len(args) > 2 else 'full')
    elif command == 'build':
        build(Path(args[0]), Path(args[1]), Path(args[2]) if len(args) > 2 else None)
    elif command == 'answers':
        answers(Path(args[0]), Path(args[1]) if len(args) > 1 else None)
    else:
        raise SystemExit(__doc__)
