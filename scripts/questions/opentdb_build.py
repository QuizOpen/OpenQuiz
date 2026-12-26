# Filtert Open-Trivia-DB-Fragen (CC BY-SA 4.0) und bildet sie auf die OpenQuiz-Kategorien ab.
import json, sys, glob, re, os
from urllib.parse import unquote
src, out = sys.argv[1], sys.argv[2]
CAT = {10:'literatur',11:'film',12:'musik',13:'kunst',14:'film',17:'wissenschaft',18:'technik',19:'wissenschaft',
       20:'kunst',21:'sport',22:'geografie',23:'geschichte',24:'politik',25:'kunst',27:'natur',28:'technik',30:'technik'}
NATURE = re.compile(r'\b(animal|species|plant|bird|fish|mammal|tree|insect|flower|reptile|amphibian|whale|shark|dog|cat|horse|frog|snake|spider|bee|ant|fung|leaf|seed|fruit|bacteri|dinosaur)', re.I)
TIME = re.compile(r'\b(current(ly)?|as of|this year|latest|most recent|recent(ly)?|newest|nowadays|today|at the time of writing|so far|to date|right now|upcoming|still)\b', re.I)
BAD_ANS = {'all of the above','none of the above','both','neither','all of these','none of these'}
# Von Hand geändert, weil eine vorgegebene falsche Antwort auch richtig war (auf bestehenden Instanzen: Migration 0055).
FIX = {
    'Sting, the lead vocalist of The Police, primarily plays what instrument?':
        {'wrong': ['Drums', 'Trumpet', 'Keyboards']},
}
seen, qs, drop = set(), [], {}
def skip(reason):
    drop[reason] = drop.get(reason, 0) + 1
for f in sorted(glob.glob(os.path.join(src, 'c*_*.json'))):
    cat = int(re.search(r'c(\d+)_', os.path.basename(f)).group(1))
    for r in json.load(open(f))['results']:
        t = re.sub(r'\s+', ' ', unquote(r['question'])).strip()
        c = unquote(r['correct_answer']).strip(); w = [unquote(x).strip() for x in r['incorrect_answers']]
        if t.lower() in seen: skip('dupe'); continue
        if TIME.search(t): skip('time'); continue
        if {a.lower() for a in [c, *w]} & BAD_ANS: skip('allabove'); continue
        if len({a.lower() for a in [c, *w]}) != 4 or len(w) != 3: skip('answers'); continue
        if not (10 <= len(t) <= 300) or any(not (1 <= len(a) <= 100) for a in [c, *w]): skip('length'); continue
        if not re.search(r'[?.:…]$|_{2,}$', t): skip('punct'); continue
        if cat in (10, 11, 12, 14) and r['difficulty'] == 'hard': skip('popculture-hard'); continue  # sehr speziell
        if re.search(r'youtube|meme|rapper|\bvine\b|twitch|internet personality', t, re.I): skip('niche'); continue
        k = CAT[cat]
        if cat == 17 and NATURE.search(t + ' ' + c): k = 'natur'
        seen.add(t.lower())
        qs.append({'category': k, 'text': t, 'correct': c, 'wrong': w,
                   'source': 'Open Trivia DB (opentdb.com), Kategorie ' + unquote(r['category'])})
        qs[-1].update(FIX.get(t, {}))
print(len(qs), drop)
from collections import Counter; print(Counter(q['category'] for q in qs))
json.dump({'language': 'en', 'source': 'Open Trivia Database (https://opentdb.com)', 'license': 'CC BY-SA 4.0', 'questions': qs},
          open(os.path.join(out, 'en-opentdb.json'), 'w'), ensure_ascii=False, indent=1)
