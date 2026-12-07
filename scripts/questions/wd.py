import sys, json, urllib.request, urllib.parse, os, time
UA = 'OpenQuiz-question-generator/1.0 (open-source quiz game)'
def q(sparql, name, outdir):
    path = os.path.join(outdir, name + '.json')
    if os.path.exists(path):
        rows = json.load(open(path))
        if rows: return rows
    pre = ('PREFIX wd: <http://www.wikidata.org/entity/> PREFIX wdt: <http://www.wikidata.org/prop/direct/> '
           'PREFIX p: <http://www.wikidata.org/prop/> PREFIX ps: <http://www.wikidata.org/prop/statement/> '
           'PREFIX pq: <http://www.wikidata.org/prop/qualifier/> PREFIX wikibase: <http://wikiba.se/ontology#> '
           'PREFIX rdfs: <http://www.w3.org/2000/01/rdf-schema#> ')
    body = urllib.parse.urlencode({'query': pre + sparql}).encode()
    req = urllib.request.Request('https://qlever.dev/api/wikidata', data=body, headers={'User-Agent': UA, 'Accept': 'application/sparql-results+json'})
    for attempt in range(3):
        try:
            data = json.loads(urllib.request.urlopen(req, timeout=90).read().decode('utf-8'), strict=False)
            rows = [{k: v['value'] for k, v in b.items()} for b in data['results']['bindings']]
            json.dump(rows, open(path, 'w'), ensure_ascii=False, indent=0)
            time.sleep(1)
            return rows
        except Exception as e:
            print(name, "error", e, file=sys.stderr); time.sleep(5)
    return []
