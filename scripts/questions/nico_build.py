# Wendet die manuelle Prüfung (data/quizfragen-decisions.txt) auf die deutschen Fragen aus nicoruti/quizfragen an.
# Aufruf: nico_build.py <download-ordner mit all.json> <ausgabeordner>
import json, sys, re, os
d, out = sys.argv[1], sys.argv[2]
DECISIONS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'quizfragen-decisions.txt')
items = {x['i']: x for x in json.load(open(f'{d}/all.json'))}
DIFF = {'e': 'easy', 'm': 'medium', 'h': 'hard'}
SWISS = [(r'\bheisst\b', 'heißt'), (r'\bhiess\b', 'hieß'), (r'\bheissen\b', 'heißen'), (r'\bweisse', 'weiße'), (r'\bgrösst', 'größt'),
         (r'strasse\b', 'straße'), (r'Strasse\b', 'Straße'), (r'Fussball', 'Fußball'), (r'\bausser\b', 'außer'), (r'\bbeissen', 'beißen'),
         (r'\bliess\b', 'ließ'), (r'Flächenmass\b', 'Flächenmaß'), (r'\bgross\b', 'groß'), (r'“([^“”"]+)[“”]', r'„\1“'), (r'"([^"]+)"', r'„\1“')]
def fix(s):
    s = s.replace('­', '').strip()
    for a, b in SWISS: s = re.sub(a, b, s)
    return s
qs = []
for line in open(DECISIONS, encoding='utf-8'):
    if not line.strip() or line.startswith('#'): continue
    i, cat, diff, correct, wrong, text = (line.rstrip('\n').split('|') + [''] * 6)[:6]
    x = items[int(i)]
    c = correct or x['c']; w = wrong.split(';') if wrong else x['w']
    if not correct and wrong and c in w: raise SystemExit(f'{i}: richtige Antwort steht in falschen')
    if correct and not wrong:
        opts = [x['c'], *x['w']]
        w = [a for a in opts if a != correct] if correct in opts else x['w']
    t = fix(text or x['t'])
    if not re.search(r'[?…:.]$', t): t += '?'
    qs.append({'category': cat, 'text': t, 'correct': fix(c), 'wrong': [fix(a) for a in w], 'difficulty': DIFF[diff],
               'source': f"github.com/nicoruti/quizfragen ({x['f']}), geprüft und überarbeitet"})
json.dump({'language': 'de', 'source': 'nicoruti/quizfragen (https://github.com/nicoruti/quizfragen), gesammelt aus Patrick-DE/OOT_WWM und PatrikLeg/WerWirdMillionaer',
           'license': 'unklar (keine Lizenzangabe in der Quelle)', 'questions': qs}, open(f'{out}/de-quizfragen.json', 'w'), ensure_ascii=False, indent=1)
from collections import Counter
print(len(qs), Counter(q['category'] for q in qs), Counter(q['difficulty'] for q in qs))
