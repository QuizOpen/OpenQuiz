# Baut de-opentdb.json aus den geprüften Übersetzungen in data/opentdb-de.txt.
# Aufruf: tdb_de_build.py <ausgabeordner>
import json, sys, os
DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data')
OUT = sys.argv[1]
D = {'e': 'easy', 'm': 'medium', 'h': 'hard'}
qs = []
for line in open(os.path.join(DATA, 'opentdb-de.txt'), encoding='utf8'):
    line = line.rstrip('\n')
    if not line.strip(): continue
    idx, cat, diff, text, correct, wrong = line.split('|')
    qs.append({'category': cat, 'text': text.strip(), 'correct': correct.strip(),
               'wrong': [w.strip() for w in wrong.split(';')], 'difficulty': D[diff]})
out = {'language': 'de',
       'source': 'Open Trivia Database (https://opentdb.com), ins Deutsche übersetzt und für ein deutsches Publikum geprüft',
       'license': 'CC BY-SA 4.0', 'questions': qs}
json.dump(out, open(os.path.join(OUT, 'de-opentdb.json'), 'w'), ensure_ascii=False, indent=1)
print(len(qs), 'Fragen')
# Inhaltliche Dubletten zu anderen deutschen Dateien (siehe near_dupes.py) entfernen.
drop = {l.strip() for l in open(os.path.join(DATA, 'opentdb-de-drop.txt'), encoding='utf8') if l.strip()}
out['questions'] = [q for q in qs if q['text'] not in drop]
json.dump(out, open(os.path.join(OUT, 'de-opentdb.json'), 'w'), ensure_ascii=False, indent=1)
print(len(out['questions']), 'nach Entfernen inhaltlicher Dubletten')
