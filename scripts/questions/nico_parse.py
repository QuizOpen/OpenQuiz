import json, csv, sys, re
d = sys.argv[1]; items = []
for q in json.load(open(f'{d}/aggregated.json')):
    a = q['answers']; items.append((q['question'], a[q['correctAnswerIndex']], [x for i, x in enumerate(a) if i != q['correctAnswerIndex']], q.get('difficulty', '').lower(), 'aggregated.json'))
w = json.load(open(f'{d}/wwmQuestions.json'))
for lvl in w['prizeLevels']:
    for q in lvl['questions']:
        a = [q['answerA'], q['answerB'], q['answerC'], q['answerD']]
        items.append((q['question'], q['correctAnswer'], [x for x in a if x != q['correctAnswer']], '', 'wwmQuestions.json'))
for row in csv.reader(open(f'{d}/wwm.csv', encoding='utf-8'), delimiter=';'):
    if len(row) >= 7 and not row[0].startswith('#'):
        items.append((row[2], row[3], row[4:7], '', 'wwm.csv'))
seen, out = set(), []
for t, c, wr, diff, f in items:
    t = re.sub(r'\s+', ' ', t).strip(); k = t.lower()
    if k in seen or len(wr) != 3: continue
    seen.add(k); out.append({'i': len(out), 't': t, 'c': c.strip(), 'w': [x.strip() for x in wr], 'd': diff, 'f': f})
json.dump(out, open(f'{d}/all.json', 'w'), ensure_ascii=False, indent=0)
print(len(out))
