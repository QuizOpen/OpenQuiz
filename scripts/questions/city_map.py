"""Stadtpläne ohne Beschriftung aus OpenStreetMap-Daten (picture_more_build.py).

Gezeichnet wird aus den Rohdaten der Overpass-API, nie aus fertigen Kacheln (Nutzungsregeln von tile.openstreetmap.org,
und auf Kacheln stehen Namen). Das Ergebnis ist ein „Produced Work“ nach ODbL und trägt „© OpenStreetMap“ am Bild.
Braucht Pillow und Shapely.
"""
import json
import math
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

OVERPASS_API = 'https://overpass-api.de/api/interpreter'
# Der öffentliche Server ist oft ausgelastet und weist dann sofort ab.
ATTEMPTS = 400
KM_PER_DEGREE = 111.32
ASPECT = 640 / 440
SCALE = 3  # Kantenglättung: erst größer zeichnen, dann verkleinern.

LAND, WATER, GREEN = (242, 238, 230), (130, 178, 214), (186, 214, 160)
ROAD, RAIL = (72, 72, 78), (150, 146, 150)
# Strichbreite je Straßenklasse in Pixeln des fertigen Bilds bei 4 km Breite.
ROADS = {
    'motorway': 4.2, 'trunk': 3.8, 'primary': 3.2, 'secondary': 2.6, 'tertiary': 2.1, 'unclassified': 1.3,
    'residential': 1.3, 'living_street': 1.1, 'pedestrian': 1.1, 'motorway_link': 2.0, 'trunk_link': 1.8,
    'primary_link': 1.6, 'secondary_link': 1.4, 'tertiary_link': 1.2,
}


def bounds(city) -> tuple:
    """Süd, West, Nord, Ost des Ausschnitts im Seitenverhältnis des Bilds."""
    half_width = city.width_km / 2 / (KM_PER_DEGREE * math.cos(math.radians(city.lat)))
    half_height = city.width_km / ASPECT / 2 / KM_PER_DEGREE
    return city.lat - half_height, city.lon - half_width, city.lat + half_height, city.lon + half_width


def query(city) -> str:
    box = ','.join(f'{v:.5f}' for v in bounds(city))
    return f"""[out:json][timeout:180][bbox:{box}];
(
  way["highway"~"^({'|'.join(ROADS)})$"];
  way["railway"="rail"][!"tunnel"];
  way["natural"~"^(water|coastline|wood)$"];
  relation["natural"~"^(water|wood)$"];
  way["waterway"~"^(river|canal|riverbank|dock)$"][!"tunnel"];
  relation["waterway"="riverbank"];
  way["leisure"="park"];
  relation["leisure"="park"];
  way["landuse"~"^(forest|cemetery|reservoir|basin)$"];
  relation["landuse"~"^(forest|cemetery|reservoir|basin)$"];
);
out geom qt;"""


def download(city) -> bytes:
    body = urllib.parse.urlencode({'data': query(city)}).encode()
    request = urllib.request.Request(OVERPASS_API, data=body, headers={'User-Agent': 'quiz-picture-build/1.0 (Python urllib)'})
    for attempt in range(ATTEMPTS):
        try:
            with urllib.request.urlopen(request, timeout=240) as response:
                data = response.read()
            # Bei Zeitüberschreitung antwortet der Server mit 200 und unvollständigen Daten.
            parsed = json.loads(data)
            if 'remark' not in parsed and parsed.get('elements'):
                return data
        except (urllib.error.URLError, TimeoutError, ConnectionError, ValueError) as error:
            if attempt % 10 == 9:
                print(f'{city.name["de"]}: {attempt + 1}. Versuch gescheitert ({error})')
        time.sleep(min(30, 5 * (attempt + 1)))
    raise SystemExit(f'Keine Daten von der Overpass-API für {city.name["en"]}; ein neuer Lauf setzt hier fort')


def fetch(target: Path, cities: list) -> None:
    target.mkdir(parents=True, exist_ok=True)
    for city in cities:
        path = target / f'{city.code}.json'
        if not path.exists():
            path.write_bytes(download(city))
            print(f'Stadtplan geladen: {city.name["de"]}')
            time.sleep(2)


def render(path: Path, city, box: tuple):
    from PIL import Image, ImageDraw
    from shapely.geometry import LineString, Point, Polygon, box as rectangle
    from shapely.ops import polygonize, unary_union

    south, west, north, east = bounds(city)
    width, height = box[0] * SCALE, box[1] * SCALE

    def place(node: dict) -> tuple:
        return (node['lon'] - west) / (east - west) * width, (north - node['lat']) / (north - south) * height

    image = Image.new('RGB', (width, height), LAND)
    draw = ImageDraw.Draw(image)

    def area(points: list):
        return Polygon(points).buffer(0) if len(points) >= 4 and points[0] == points[-1] else None

    def rings(members: list, role: str):
        lines = [LineString([place(n) for n in m['geometry']]) for m in members
                 if m['type'] == 'way' and m.get('role', '') == role and len(m.get('geometry', [])) >= 2]
        return unary_union(list(polygonize(unary_union(lines)))) if lines else Polygon()

    def fill(shape, colour) -> None:
        for part in getattr(shape, 'geoms', [shape]):
            if part.geom_type != 'Polygon' or part.is_empty:
                continue
            # Löcher (Inseln, Lichtungen) bleiben durch eine Maske ausgespart.
            mask = Image.new('1', (width, height), 0)
            pen = ImageDraw.Draw(mask)
            pen.polygon(list(part.exterior.coords), fill=1)
            for hole in part.interiors:
                pen.polygon(list(hole.coords), fill=0)
            image.paste(colour, mask=mask)

    green, water, coast, waterways, roads, rails = [], [], [], [], [], []
    for element in json.loads(path.read_text(encoding='utf-8'))['elements']:
        tags = element.get('tags', {})
        is_water = tags.get('natural') == 'water' or tags.get('waterway') in ('riverbank', 'dock') \
            or tags.get('landuse') in ('reservoir', 'basin')
        if element['type'] == 'relation':
            members = element.get('members', [])
            shape = rings(members, 'outer').difference(rings(members, 'inner'))
            (water if is_water else green).append(shape)
            continue
        points = [place(n) for n in element.get('geometry', [])]
        if len(points) < 2:
            continue
        if tags.get('highway') in ROADS:
            roads.append((ROADS[tags['highway']], points))
        elif tags.get('railway') == 'rail':
            rails.append(points)
        elif tags.get('natural') == 'coastline':
            coast.append(points)
        elif is_water:
            water.append(area(points))
        elif tags.get('waterway') in ('river', 'canal'):
            waterways.append(points)
        else:
            green.append(area(points))

    # Meer: Die Küstenlinien zerlegen den Ausschnitt in Flächen. In OSM liegt das Wasser rechts der Linienrichtung.
    if coast:
        frame = rectangle(0, 0, width, height)
        lines = [LineString(points) for points in coast]
        faces = list(polygonize(unary_union([frame.exterior, *[line.intersection(frame) for line in lines]])))
        votes = [0] * len(faces)
        for points in coast:
            for (x1, y1), (x2, y2) in zip(points, points[1:]):
                length = math.hypot(x2 - x1, y2 - y1)
                if length == 0:
                    continue
                # Im Bild zeigt y nach unten, rechts der Richtung (dx, dy) ist deshalb (-dy, dx).
                x = (x1 + x2) / 2 - (y2 - y1) / length * 0.5
                y = (y1 + y2) / 2 + (x2 - x1) / length * 0.5
                point = Point(x, y)
                for i, face in enumerate(faces):
                    if face.contains(point):
                        votes[i] += 1
                        break
                left = Point((x1 + x2) / 2 + (y2 - y1) / length * 0.5, (y1 + y2) / 2 - (x2 - x1) / length * 0.5)
                for i, face in enumerate(faces):
                    if face.contains(left):
                        votes[i] -= 1
                        break
        sea = [face for face, vote in zip(faces, votes) if vote > 0]
    else:
        sea = []

    for shape in green:
        if shape is not None:
            fill(shape, GREEN)
    for shape in [*sea, *water]:
        if shape is not None:
            fill(shape, WATER)

    zoom = min(1.4, max(0.5, (4 / city.width_km) ** 0.5))

    def stroke(points: list, size: float, colour) -> None:
        draw.line(points, fill=colour, width=max(1, round(size * zoom * SCALE)), joint='curve')

    for points in waterways:
        stroke(points, 2.5, WATER)
    for points in rails:
        stroke(points, 1.0, RAIL)
    for size, points in sorted(roads, key=lambda road: road[0]):
        stroke(points, size, ROAD)
    return image.resize(box, Image.LANCZOS)
