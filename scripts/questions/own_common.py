"""Gemeinsames für die Skripte mit eigenen Fragen (food_build.py, sport_build.py, compare_build.py, politik_build.py): prüfen, Dubletten finden, schreiben."""
import json
import os
import re

def check(q):
    text, right, wrong = q
    assert 10 <= len(text) <= 300 and text[-1] in '?.:…', text
    assert len(wrong) == 3 and len({right.lower(), *[w.lower() for w in wrong]}) == 4, (text, right, wrong)
    assert all(1 <= len(a) <= 100 for a in [right, *wrong]), text


# Dubletten wie in quiz_build.py: gleiche richtige Antwort und gleicher Titel in Anführungszeichen
# oder (nach Abzug von Füllwörtern) mindestens die Hälfte der seltenen Fragewörter gemeinsam.
STOP = set('''der die das ein eine einer eines welche welcher welches wie wer was wo wann in im auf von zu mit und oder ist hat sind
heißt nennt man wird den dem des für als nicht aus am an bei nach stammt land stadt welchem welchen bundesland französischen region
the a an of is are was which who what where when to and or for from by with not this that does do country come'''.split())


def norm(s):
    return ' '.join(re.findall(r'\w+', s.lower()))


def toks(s):
    return {w for w in norm(s).split() if w not in STOP and len(w) > 2}


def quoted(s):
    return {norm(m) for m in re.findall(r'[„"“]([^“"”]+)[“"”]', s)}


# In dieser Reihenfolge kamen die Dateien mit eigenen Fragen dazu: Spätere weichen den früheren, nicht umgekehrt
OWN_FILES = ('food', 'sport', 'compare', 'politik', 'popkultur')


def load_existing(out, lang, skip, tokenize):
    """Vorhandene Fragen der Sprache ohne die Dateien `skip`: richtige Antwort -> Fragetexte, dazu die Häufigkeit jedes Worts."""
    pool, df = {}, {}
    skipped = {f'{lang}-{n}.json' for n in skip}
    for f in sorted(os.listdir(out)):
        if f.startswith(lang + '-') and f.endswith('.json') and f not in skipped:
            for q in json.load(open(os.path.join(out, f), encoding='utf-8'))['questions']:
                if 'correct' not in q or 'image' in q:
                    continue  # Schätzen und Reihenfolge; bei Bildfragen sagt der Text nichts über den Inhalt
                pool.setdefault(q['correct'].lower(), []).append(q['text'])
                for w in tokenize(q['text']):
                    df[w] = df.get(w, 0) + 1
    return pool, df


def duplicate_of(text, right, pool, df):
    rare = lambda t: {w for w in t if df.get(w, 0) <= 60}
    tq, qq = rare(toks(text)), quoted(text)
    for other in pool.get(right.lower(), []):
        if qq & quoted(other):
            return other
        to = rare(toks(other))
        if tq and to and len(tq & to) / min(len(tq), len(to)) >= 0.5:
            return other
    return next((t for ts in pool.values() for t in ts if norm(t) == norm(text)), None)


def write(out, questions, name, category, sources, covered=frozenset(), distinct=frozenset(), license='CC BY-SA 4.0'):
    """Schreibt <sprache>-<name>.json. questions: (de, en) je (frage, richtig, [3 falsch]) oder None.

    Ein drittes Element je Frage ersetzt category.

    covered: Fragen, die der Wortvergleich nicht als Dublette erkennt, die es aber schon gibt.
    distinct: Fragen, die er fälschlich für eine Dublette hält. Gleicher Wortlaut fällt trotzdem weg.
    """
    for lang, idx, src in (('de', 0, sources[0]), ('en', 1, sources[1])):
        qs, seen = [], set()
        pool, df = load_existing(out, lang, OWN_FILES[OWN_FILES.index(name):], toks)
        for item in questions:
            q = item[idx]
            if not q or q[0] in covered:
                continue
            check(q)
            if norm(q[0]) in seen:
                raise SystemExit(f'Doppelte Frage: {q[0]}')
            seen.add(norm(q[0]))
            dup = duplicate_of(q[0], q[1], pool, df)
            if dup and (q[0] not in distinct or norm(dup) == norm(q[0])):
                print(f'  [{lang}] entfernt: {q[0]}  (schon vorhanden: {dup})')
                continue
            qs.append({'category': item[2] if len(item) > 2 else category, 'text': q[0], 'correct': q[1], 'wrong': list(q[2])})
        with open(os.path.join(out, f'{lang}-{name}.json'), 'w', encoding='utf-8') as f:
            json.dump({'language': lang, 'source': src, 'license': license, 'questions': qs}, f, ensure_ascii=False, indent=1)
            f.write('\n')
        print(lang, len(qs))
