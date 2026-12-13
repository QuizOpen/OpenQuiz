# Entfernt Duplikate gegenüber den Startdateien und zwischen den neuen Dateien und schreibt nach data/questions.
import json, sys, re, os
out, repo = sys.argv[1], sys.argv[2]
norm = lambda s: re.sub(r'\s+', ' ', s).strip().lower()
ORDER = ['extra', 'learnclash', 'wikidata', 'opentdb', 'quizfragen', 'opentriviaqa',
         'obmannskinder', 'quizzie', 'zepcon', 'sp4c38', 'gerritkainz']  # Vorrang bei Dubletten
for lang in ('de', 'en'):
    base = [json.load(open(os.path.join(repo, f))) for f in os.listdir(repo) if f.startswith(lang + '-') and f.endswith('seed.json')]
    texts = {norm(q['text']) for b in base for q in b['questions']}
    quoted = {m.lower() for b in base for q in b['questions'] for m in re.findall(r'[„"“]([^“"”]+)[“"”]', q['text'])}
    for name in ORDER:
        p = os.path.join(out, f'{lang}-{name}.json')
        if not os.path.exists(p): continue
        f = json.load(open(p)); keep = []; dropped = []
        for q in f['questions']:
            t = norm(q['text'])
            titles = [m.lower() for m in re.findall(r'[„"“]([^“"”]+)[“"”]', q['text'])]
            if t in texts or (name == 'wikidata' and any(x in quoted for x in titles)):
                dropped.append(q['text']); continue
            texts.add(t); keep.append(q)
        f['questions'] = keep
        json.dump(f, open(os.path.join(repo, f'{lang}-{name}.json'), 'w'), ensure_ascii=False, indent=1)
        open(os.path.join(repo, f'{lang}-{name}.json'), 'a').write('\n')
        print(lang, name, len(keep), 'gespeichert,', len(dropped), 'Dubletten entfernt', dropped[:5])
