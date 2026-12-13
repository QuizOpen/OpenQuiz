# Entfernt die Fragen, die durch eine Formulierung aus „Obmanns Kinder“ ersetzt sind (data/obmanns-tausch.txt).
# Aufruf: swap.py <data/questions>   Läuft nach allen Erzeugungsschritten; mehrfaches Ausführen ändert nichts.
import glob, json, os, sys

PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'obmanns-tausch.txt')


def replaced():
    """Die Texte der ersetzten Fragen."""
    with open(PATH, encoding='utf8') as f:
        return {line.rstrip('\n').split('|', 1)[1] for line in f if line.strip() and not line.startswith('#')}


def main():
    gone = replaced()
    for p in sorted(glob.glob(os.path.join(sys.argv[1], 'de-*.json'))):
        if os.path.basename(p) == 'de-obmannskinder.json': continue
        with open(p, encoding='utf8') as f:
            data = json.load(f)
        keep = [q for q in data['questions'] if q['text'] not in gone]
        if len(keep) == len(data['questions']): continue
        print(os.path.basename(p), len(data['questions']) - len(keep), 'ersetzt, bleiben', len(keep))
        data['questions'] = keep
        with open(p, 'w', encoding='utf8') as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
            f.write('\n')


if __name__ == '__main__':
    main()
