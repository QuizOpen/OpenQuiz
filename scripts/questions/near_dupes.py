# Findet inhaltlich doppelte Fragen: gleiche richtige Antwort und ähnliche Wörter im Fragetext.
import json, sys, re
STOP = set('der die das ein eine einer eines welche welcher welches wie wer was wo wann in im auf von zu mit und oder ist hat war wurde wird den dem des für als nicht aus am an bei nach heißt'.split())
def toks(s): return {w for w in re.findall(r'\w+', s.lower()) if w not in STOP and len(w) > 2}
target = sys.argv[1]; others = sys.argv[2:]
pool = []
for p in others:
    for q in json.load(open(p))['questions']:
        if 'correct' in q: pool.append((p.split('/')[-1], q))  # Schätzen und Reihenfolge haben keine
t = json.load(open(target))
# auch innerhalb der Zieldatei
for i, q in enumerate(t['questions']):
    if 'correct' not in q: continue
    a = q['correct'].lower(); tq = toks(q['text'])
    cands = pool + [('self', r) for j, r in enumerate(t['questions']) if j < i and 'correct' in r]
    for name, r in cands:
        if r['correct'].lower() != a: continue
        tr = toks(r['text'])
        if not tq or not tr: continue
        j = len(tq & tr) / min(len(tq), len(tr))
        if j >= 0.4: print(f'{i}\t{name}\t{q["text"]}  ||  {r["text"]}  [{a}]')
