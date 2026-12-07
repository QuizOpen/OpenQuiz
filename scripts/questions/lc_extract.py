import re, sys, json
for lang in ('de', 'en'):
    s = open(f'{sys.argv[1]}/{lang}.html').read()
    js = re.search(r'const questions = \[(.*?)\n\];', s, re.S).group(1)
    out = []
    for m in re.finditer(r'\{id:(\d+),category:"(.*?)",q:"(.*?)",a:"(.*?)",explain:"(.*?)"\}', js):
        dec = lambda x: json.loads('"' + x + '"')
        out.append({'id': int(m.group(1)), 'cat': dec(m.group(2)), 'q': dec(m.group(3)), 'a': dec(m.group(4))})
    json.dump(out, open(f'{sys.argv[1]}/{lang}.json', 'w'), ensure_ascii=False, indent=0)
    print(lang, len(out))
