# Baut die Dateien aus den fünf Quellen mit unklarer Lizenz (siehe fetch_unclear.sh).
# Aufruf: unclear_build.py list  <quellordner> <data/questions>   zeigt die zu prüfenden Fragen
#         unclear_build.py build <quellordner> <data/questions> <ausgabeordner>
# Die Prüfentscheidungen stehen in data/unclear-decisions.txt:
#   a12g ...                     Nummer und Kategorie (siehe CODES), „-“ verwirft die Frage
#   =a12g|frage|richtig|f1;f2;f3 Korrektur; leere Felder bleiben wie in der Vorlage
import csv, glob, itertools, json, os, re, sys

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data')
CODES = {'g': 'geografie', 'h': 'geschichte', 'w': 'wissenschaft', 'n': 'natur', 's': 'sport', 'k': 'kunst',
         'm': 'musik', 'f': 'film', 'l': 'literatur', 'e': 'essen', 't': 'technik', 'p': 'politik'}
# Reihenfolge = Vorrang bei Dubletten zwischen den Quellen
SOURCES = [
    ('e', 'obmannskinder', 'Obmanns Kinder (https://github.com/ThomasAchatz/obmanns-kinder)',
     'unklar (keine Lizenzangabe)'),
    ('d', 'quizzie', 'quizzie (https://github.com/bym0/quizzie)',
     'MIT laut README, Herkunft der Fragen unklar'),
    ('c', 'zepcon', 'Zepcon/quiz (https://github.com/Zepcon/quiz)',
     'MIT laut Repository, Herkunft der Fragen unklar'),
    ('a', 'sp4c38', 'sp4c38/WerWirdMillionaer (https://github.com/sp4c38/WerWirdMillionaer)',
     'unklar (keine Lizenzangabe)'),
    ('b', 'gerritkainz', 'GerritKainz/wer_wird_millionaer (https://github.com/GerritKainz/wer_wird_millionaer)',
     'unklar (GPL-3.0 laut Repository, Fragen offenbar aus der Fernsehsendung „Wer wird Millionär?“)'),
]


# ---- Vorlagen lesen: je Quelle eine Liste (frage, richtig, [falsch]); None = in der Vorlage entfernt/unbrauchbar

def entry(text, answers, correct):
    answers = [str(a).strip() for a in answers]
    correct = str(correct).strip()
    if correct not in answers: return None
    wrong = list(answers); wrong.remove(correct)
    return [str(text).strip(), correct, wrong]


def read_wwmclone(d):
    j = json.load(open(os.path.join(d, 'wwmclone', 'questions.json'), encoding='utf8'))
    return [entry(q['question'], [q['answerA'], q['answerB'], q['answerC'], q['answerD']], q['correctAnswer'])
            for level in j['prizeLevels'] for q in level['questions']]


def read_wwmtv(d):
    j = json.load(open(os.path.join(d, 'wwmtv', 'questions.json'), encoding='utf8'))
    return [entry(q[0], q[1:5], q[5]) for k in sorted((k for k in j if k.isdigit()), key=int) for q in j[k]]


def read_zepcon(d):
    rows = csv.reader(open(os.path.join(d, 'zepcon', 'fragen.csv'), encoding='utf-8-sig'), delimiter=';')
    return [entry(r[0], r[1:5], r[int(r[5])]) if len(r) >= 6 and r[5] in ('1', '2', '3', '4') else None for r in rows]


def read_quizzie(d):
    out = []
    for p in sorted(glob.glob(os.path.join(d, 'quizzie', '*.json'))):
        out += [entry(q['question'], q['answers'], q['answers'][q['correctAnswer']])
                for q in json.load(open(p, encoding='utf8'))]
    return out


def read_obmann(d):
    """Spielt die SQL-Migrationen der Vorlage nach: Einfügen, spätere Korrekturen und Entfernungen."""
    S = r"'((?:[^']|'')*)'"
    unq = lambda s: s.replace("''", "'")
    rows = []
    for p in sorted(glob.glob(os.path.join(d, 'obmann', '*.sql'))):
        sql = open(p, encoding='utf8').read()
        for m in re.finditer(r'delete from public\.questions q\s+where [^(]*?q\.text in \((.*?)\);', sql, re.S):
            gone = {unq(t) for t in re.findall(S, m.group(1))}
            rows = [None if r and r[0] in gone else r for r in rows]
        for m in re.finditer(rf'update public\.questions set text = {S}(.*?)where author_id is null and text = {S};', sql, re.S):
            new, rest, old = unq(m.group(1)), m.group(2), unq(m.group(3))
            fields = {k: unq(v) for k, v in re.findall(rf'(correct|wrong_[123]) = {S}', rest)}
            for r in rows:
                if r and r[0] == old:
                    r[0] = new
                    r[1] = fields.get('correct', r[1])
                    r[2] = [fields.get(f'wrong_{i + 1}', w) for i, w in enumerate(r[2])]
        for m in re.finditer(rf"^\s*\({S}, {S}, {S}, {S}, {S}, {S}, (?:null|{S})\)", sql, re.M):
            _, text, correct, w1, w2, w3 = (unq(g) for g in m.groups()[:6])
            if not any(r and r[0] == text for r in rows):
                rows.append([text, correct, [w1, w2, w3]])
    return rows


READERS = {'a': read_wwmclone, 'b': read_wwmtv, 'c': read_zepcon, 'd': read_quizzie, 'e': read_obmann}


# ---- Schreibweise: die Vorlage von GerritKainz schreibt ae/oe/ue/ss statt Umlauten und ß

def umlaut_fixer(vocab):
    table = {}
    path = os.path.join(DATA, 'unclear-umlaute.txt')
    if os.path.exists(path):
        for line in open(path, encoding='utf8'):
            if line.strip(): old, new = line.split(); table[old] = new
    pairs = {'ae': 'ä', 'oe': 'ö', 'ue': 'ü', 'Ae': 'Ä', 'Oe': 'Ö', 'Ue': 'Ü', 'ss': 'ß'}

    def word(m):
        w = m.group(0)
        if w in table: return table[w]
        parts = re.split('(ae|oe|ue|Ae|Oe|Ue|ss)', w)
        spots = range(1, len(parts), 2)
        if not spots or w.lower() in vocab: return w
        for n in range(len(spots), 0, -1):
            for chosen in itertools.combinations(spots, n):
                v = ''.join(pairs[p] if i in chosen else p for i, p in enumerate(parts))
                if v.lower() in vocab: return v
        return w

    return lambda s: re.sub(r'[A-Za-zÄÖÜäöüß]+', word, s)


def tidy(text):
    text = re.sub(r'\s+', ' ', text).strip()
    text = re.sub(r"(^|[\s(])'([^']+)'(?=$|[\s?.,:;!)…-])", r'\1„\2“', text)
    text = re.sub(r'(^|[\s(])"([^"]+)"', r'\1„\2“', text)
    text = text.replace('...', '…').replace(' ?', '?').replace('…?', ' …?').replace('  ', ' ')
    return text if text[-1:] in '?.:…' else text + '?'


# ---- Dubletten

STOP = set('der die das den dem des ein eine einer eines einem einen welche welcher welches welchem welchen wie wer was wo '
           'wann in im auf von vom zu zum zur mit und oder ist sind hat hatte war waren wurde wird für als nicht aus am an bei '
           'beim nach heißt hieß nennt man gilt liegt befindet viele land stadt jahr'.split())


def norm(s):
    s = s.lower().replace('ä', 'ae').replace('ö', 'oe').replace('ü', 'ue').replace('ß', 'ss')
    return re.sub(r'\W+', '', s)


def tokens(s):
    return {w for w in re.findall(r'\w+', s.lower()) if w not in STOP and len(w) > 2}


def load(src, repo):
    names = {s[1] for s in SOURCES}
    existing = [q for p in sorted(glob.glob(os.path.join(repo, 'de-*.json')))
                if os.path.basename(p)[3:-5] not in names for q in json.load(open(p, encoding='utf8'))['questions']]
    # Schätzen- und Reihenfolge-Fragen haben keine Antworttexte: Für sie zählt nur der Fragetext
    answered = [q for q in existing if 'correct' in q]
    raw = {key: READERS[key](src) for key, *_ in SOURCES}
    texts = [q['text'] for q in existing] + [r[0] for key, rows in raw.items() if key != 'b' for r in rows if r]
    texts += [a for q in answered for a in [q['correct']] + q['wrong']]
    texts += [a for key, rows in raw.items() if key != 'b' for r in rows if r for a in [r[1]] + r[2]]
    umlaut = umlaut_fixer({w.lower() for t in texts for w in re.findall(r'[A-Za-zÄÖÜäöüß]+', t)})

    seen = {norm(q['text']) for q in existing}
    # Ersetzte Fragen (swap.py) zählen weiter als vorhanden, sonst entstünden nach dem Tausch neue Kandidaten
    with open(os.path.join(DATA, 'obmanns-tausch.txt'), encoding='utf8') as f:
        seen |= {norm(line.rstrip('\n').split('|', 1)[1]) for line in f if line.strip() and not line.startswith('#')}
    by_answer = {}
    for q in answered:
        by_answer.setdefault(norm(q['correct']), []).append((q['text'], tokens(q['text'])))
    cands, stats = [], {}
    for key, name, *_ in SOURCES:
        st = stats[name] = {'vorlage': len(raw[key]), 'unbrauchbar': 0, 'dubletten': 0}
        for i, r in enumerate(raw[key]):
            if not r:
                st['unbrauchbar'] += 1; continue
            text, correct, wrong = r
            if key == 'b':
                text, correct, wrong = umlaut(text), umlaut(correct), [umlaut(w) for w in wrong]
            text = tidy(text)
            if norm(text) in seen:
                st['dubletten'] += 1; continue
            seen.add(norm(text))
            tk = tokens(text)
            near = None
            for other, tr in by_answer.get(norm(correct), []):
                common = len(tk & tr)
                if tk and tr and (common >= 2 and common / min(len(tk), len(tr)) >= 0.4 or common / min(len(tk), len(tr)) >= 0.75):
                    near = other; break
            by_answer.setdefault(norm(correct), []).append((text, tk))
            cands.append((f'{key}{i}', name, text, correct, wrong, near))
    return cands, stats


def decisions():
    codes, fixes = {}, {}
    path = os.path.join(DATA, 'unclear-decisions.txt')
    for line in open(path, encoding='utf8'):
        line = line.rstrip('\n')
        if not line.strip() or line.startswith('#'): continue
        if line.startswith('='):
            head, *fields = line[1:].split('|')
            ident, code = head[:-1], head[-1]
            fixes[ident] = fields
            codes[ident] = code
        else:
            for tok in line.split():
                m = re.fullmatch(r'([a-e]\d+)([ghwnskmfletp-])', tok)
                if not m: sys.exit(f'Unverständliche Entscheidung: {tok}')
                if m.group(2) == '-': codes[m.group(1)] = '-'  # Streichen gilt auch nach einer Korrektur
                else: codes.setdefault(m.group(1), m.group(2))  # Korrekturzeilen haben Vorrang
    return codes, fixes


def main():
    mode, src, repo = sys.argv[1:4]
    cands, stats = load(src, repo)
    if mode == 'list':
        for ident, _, text, correct, wrong, near in cands:
            print(f'{ident} {text} = {correct} | {" / ".join(wrong)}' + (f'  ≈ {near}' if near else ''))
        print(json.dumps(stats, ensure_ascii=False), len(cands), file=sys.stderr)
        return
    out = sys.argv[4]
    codes, fixes = decisions()
    missing = [c[0] for c in cands if c[0] not in codes]
    if missing: sys.exit(f'{len(missing)} Fragen ohne Entscheidung: {" ".join(missing[:30])}')
    files, errors, seen = {}, [], set()
    for ident, name, text, correct, wrong, _ in cands:
        code = codes[ident]
        if code == '-': continue
        if ident in fixes:
            f = fixes[ident] + [''] * (3 - len(fixes[ident]))
            text, correct = f[0] or text, f[1] or correct
            wrong = f[2].split(';') if f[2] else wrong
        answers = [correct] + wrong
        if (len(wrong) != 3 or len({a.strip().lower() for a in answers}) != 4 or not all(1 <= len(a) <= 100 for a in answers)
                or not 10 <= len(text) <= 300 or text[-1] not in '?.:…'):
            errors.append(f'{ident}: {text} = {answers}'); continue
        if norm(text) in seen: continue
        seen.add(norm(text))
        files.setdefault(name, []).append({'category': CODES[code], 'text': text, 'correct': correct, 'wrong': wrong})
    if errors: sys.exit('\n'.join(errors))
    for _, name, source, licence in SOURCES:
        data = {'language': 'de', 'source': source, 'license': licence, 'questions': files.get(name, [])}
        json.dump(data, open(os.path.join(out, f'de-{name}.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=1)
        print(name, stats[name], '->', len(data['questions']))


main()
