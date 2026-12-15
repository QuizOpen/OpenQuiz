# Entfernt die Fragen, die zu alten Ereignissen kein Allgemeinwissen abfragen (data/veraltet.txt).
# Aufruf: retire.py <data/questions>   Läuft zuletzt, nach allen Erzeugungsschritten und nach swap.py; mehrfaches Ausführen ändert nichts.
# Mit --sql schreibt es stattdessen die Liste als SQL-Werte (für die Migration 0036) nach stdout.
import glob, json, os, sys

PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'veraltet.txt')


def retired():
    """Die Fragen als (Sprache, Text)."""
    with open(PATH, encoding='utf8') as f:
        return {tuple(line.rstrip('\n').split('|', 1)) for line in f if line.strip() and not line.startswith('#')}


def sql():
    for lang, text in sorted(retired()):
        print("  ('%s', '%s')," % (lang, text.replace("'", "''")))


def main():
    gone = retired()
    for p in sorted(glob.glob(os.path.join(sys.argv[1], '*.json'))):
        with open(p, encoding='utf8') as f:
            data = json.load(f)
        keep = [q for q in data['questions'] if (data['language'], q['text']) not in gone]
        if len(keep) == len(data['questions']): continue
        print(os.path.basename(p), len(data['questions']) - len(keep), 'entfernt, bleiben', len(keep))
        data['questions'] = keep
        with open(p, 'w', encoding='utf8') as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
            f.write('\n')


if __name__ == '__main__':
    sql() if sys.argv[1:] == ['--sql'] else main()
