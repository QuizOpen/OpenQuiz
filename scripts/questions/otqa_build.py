# OpenTriviaQA (github.com/uberspot/OpenTriviaQA, als CC BY-SA 4.0 ausgewiesen, Herkunft der Fragen unklar)
import re, sys, os, json
from collections import Counter
src, out = sys.argv[1], sys.argv[2]
CAT = {'animals':'natur','geography':'geografie','history':'geschichte','literature':'literatur','humanities':'kunst','sports':'sport',
       'religion-faith':'kunst','world':'geografie','science-technology':'wissenschaft'}
TECH = re.compile(r'\b(computer|software|internet|program|email|e-mail|web|digital|microsoft|apple|google|engine|car|aircraft|telephone|radio|invent)', re.I)
TIME = re.compile(r'\b(current(ly)?|as of|this year|latest|most recent|recent(ly)?|newest|nowadays|today|so far|to date|right now|upcoming|still|in 20\d\d)\b', re.I)
US = re.compile(r"\b(U\.S\.|USA|United States|American|America|state of|US state|Canadian|province|NFL|NBA|MLB|NHL|NCAA|baseball|Super Bowl|sitcom|Congress|Senat\w*|Governor|county|college|Miss Universe|Genre:)", re.I)
BAD = {'all of the above','none of the above','both','neither','all of these','none of these','true','false'}
qs, seen, drop = [], set(), Counter()
for name, cat in CAT.items():
    text = open(os.path.join(src, name + '.txt'), encoding='utf-8', errors='replace').read()
    for block in re.split(r'\n\s*\n(?=#Q )', text):
        m = re.match(r'#Q (.*?)\n\^ (.*?)\n((?:[A-Z] .*\n?)+)', block.strip() + '\n', re.S)
        if not m: drop['parse'] += 1; continue
        q = re.sub(r'\s+', ' ', m.group(1)).strip(); c = m.group(2).strip()
        opts = [l[2:].strip() for l in m.group(3).strip().split('\n')]
        if len(opts) != 4 or c not in opts: drop['opts'] += 1; continue
        w = [o for o in opts if o != c]
        if len(w) != 3 or len({o.lower() for o in opts}) != 4: drop['dup'] += 1; continue
        if {o.lower().rstrip('.!') for o in opts} & BAD: drop['bad'] += 1; continue
        if TIME.search(q): drop['time'] += 1; continue
        if US.search(q) or US.search(c): drop['us'] += 1; continue
        if len(q) > 160: drop['long'] += 1; continue
        if not 10 <= len(q) <= 300 or any(not 1 <= len(o) <= 100 for o in opts): drop['len'] += 1; continue
        if not re.search(r'[?.:…]$', q): q += '?' if not q.endswith('?') else ''
        if q.lower() in seen: drop['seen'] += 1; continue
        seen.add(q.lower())
        k = cat
        if name == 'science-technology' and TECH.search(q): k = 'technik'
        qs.append({'category': k, 'text': q, 'correct': c, 'wrong': w, 'difficulty': 'medium', 'source': f'OpenTriviaQA, Kategorie {name}'})
print(len(qs), dict(drop)); print(Counter(q['category'] for q in qs))
json.dump({'language': 'en', 'source': 'OpenTriviaQA (https://github.com/uberspot/OpenTriviaQA)', 'license': 'CC BY-SA 4.0 laut Repository, Herkunft der Fragen unklar',
           'questions': qs}, open(os.path.join(out, 'en-opentriviaqa.json'), 'w'), ensure_ascii=False, indent=1)
