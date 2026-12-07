# Entfernt aus en-opentriviaqa.json Fragen, die inhaltlich schon in anderen englischen Dateien stehen
# (gleiche richtige Antwort und deutlich überlappender Fragetext), sowie Dubletten innerhalb der Datei.
import json, sys, re
STOP = set('the a an of in on at to for from by with and or is was are were which what who whom whose where when how this that these those it its as be been did does do has have had his her their not name called known'.split())
toks = lambda s: {w for w in re.findall(r'\w+', s.lower()) if w not in STOP and len(w) > 2}
target, others = sys.argv[1], sys.argv[2:]
index = {}
def add(q):
    index.setdefault(q['correct'].strip().lower(), []).append(toks(q['text']))
for p in others:
    for q in json.load(open(p))['questions']: add(q)
f = json.load(open(target)); keep = []; dropped = []
for q in f['questions']:
    tq = toks(q['text']); hit = False
    for tr in index.get(q['correct'].strip().lower(), []):
        if tq and tr and len(tq & tr) / min(len(tq), len(tr)) >= 0.6: hit = True; break
    if hit: dropped.append(q['text']); continue
    keep.append(q); add(q)
print(len(f['questions']), '->', len(keep)); print('\n'.join(dropped[:15]))
f['questions'] = keep
json.dump(f, open(target, 'w'), ensure_ascii=False, indent=1)
