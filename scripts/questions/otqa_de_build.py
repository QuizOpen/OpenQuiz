# Baut de-opentriviaqa.json aus den geprüften Übersetzungen in data/opentriviaqa-de.txt.
# Die Nummer am Zeilenanfang ist der Index der Vorlage in en-opentriviaqa.json.
# Aufruf: otqa_de_build.py <ausgabeordner>
import json, sys, os
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data')
OUT = sys.argv[1]
D = {'e': 'easy', 'm': 'medium', 'h': 'hard'}
CATS = {'geografie', 'geschichte', 'wissenschaft', 'natur', 'sport', 'kunst', 'musik', 'film',
        'literatur', 'essen', 'technik', 'politik'}


def load_drop(name):
    path = os.path.join(DATA, name)
    if not os.path.exists(path): return set()
    return {l.strip() for l in open(path, encoding='utf8') if l.strip()}


qs, seen, errors = [], set(), []
for n, line in enumerate(open(os.path.join(DATA, 'opentriviaqa-de.txt'), encoding='utf8'), 1):
    line = line.rstrip('\n')
    if not line.strip(): continue
    parts = line.split('|')
    if len(parts) != 6:
        errors.append(f'Zeile {n}: {len(parts)} Felder statt 6'); continue
    idx, cat, diff, text, correct, wrong = (p.strip() for p in parts)
    wrong = [w.strip() for w in wrong.split(';')]
    answers = [correct] + wrong
    if idx in seen: errors.append(f'Zeile {n}: Nummer {idx} doppelt')
    seen.add(idx)
    if cat not in CATS: errors.append(f'Zeile {n}: unbekannte Kategorie {cat}')
    if diff not in D: errors.append(f'Zeile {n}: Schwierigkeit {diff}')
    if not 10 <= len(text) <= 300 or text[-1] not in '?.:…': errors.append(f'Zeile {n}: Fragetext')
    if len(wrong) != 3 or len(set(answers)) != 4 or not all(1 <= len(a) <= 100 for a in answers):
        errors.append(f'Zeile {n}: Antworten')
    qs.append({'category': cat, 'text': text, 'correct': correct, 'wrong': wrong, 'difficulty': D.get(diff)})
if errors:
    sys.exit('\n'.join(errors))
print(len(qs), 'Fragen')

# Inhaltliche Dubletten zu anderen deutschen Dateien (siehe near_dupes.py) entfernen.
drop = load_drop('opentriviaqa-de-drop.txt')
qs = [q for q in qs if q['text'] not in drop]
out = {'language': 'de',
       'source': 'OpenTriviaQA (https://github.com/uberspot/OpenTriviaQA), ins Deutsche übersetzt und für ein deutsches Publikum geprüft',
       'license': 'CC BY-SA 4.0 laut Repository, Herkunft der Fragen unklar', 'questions': qs}
json.dump(out, open(os.path.join(OUT, 'de-opentriviaqa.json'), 'w'), ensure_ascii=False, indent=1)
print(len(qs), 'nach Entfernen inhaltlicher Dubletten')
