# Fragt Wikidata ab und legt die Ergebnisse als JSON im Zielordner ab (bereits vorhandene werden wiederverwendet).
# Aufruf: wd_fetch.py <ausgabeordner>
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from wd import q
out = sys.argv[1]
L = lambda v: f'?{v} rdfs:label ?{v}De . FILTER(lang(?{v}De)="de") ?{v} rdfs:label ?{v}En . FILTER(lang(?{v}En)="en")'
Q = {
'capitals': f'''SELECT DISTINCT ?c ?cDe ?cEn ?cap ?capDe ?capEn ?cont ?links WHERE {{
 ?c wdt:P31 wd:Q3624078; wdt:P36 ?cap; wdt:P30 ?cont; wikibase:sitelinks ?links. FILTER NOT EXISTS {{?c wdt:P576 ?e}}
 ?c p:P36 ?st. ?st ps:P36 ?cap. FILTER NOT EXISTS {{?st pq:P582 ?end}}
 {L("c")} {L("cap")} }}''',
'currencies': f'''SELECT DISTINCT ?c ?cDe ?cEn ?cur ?curDe ?curEn ?cont ?links WHERE {{
 ?c wdt:P31 wd:Q3624078; wdt:P38 ?cur; wdt:P30 ?cont; wikibase:sitelinks ?links. FILTER NOT EXISTS {{?c wdt:P576 ?e}}
 ?c p:P38 ?st. ?st ps:P38 ?cur. FILTER NOT EXISTS {{?st pq:P582 ?end}}
 {L("c")} {L("cur")} }}''',
'elements': f'''SELECT DISTINCT ?el ?elDe ?elEn ?sym ?num WHERE {{
 ?el wdt:P31 wd:Q11344; wdt:P246 ?sym; wdt:P1086 ?num. {L("el")} }}''',
'novels': f'''SELECT DISTINCT ?w ?wDe ?wEn ?a ?aDe ?aEn ?links ?date WHERE {{
 ?w wdt:P31/wdt:P279* wd:Q8261; wdt:P50 ?a; wikibase:sitelinks ?links. FILTER(?links > 45)
 OPTIONAL {{?w wdt:P577 ?date}} {L("w")} {L("a")} }}''',
'paintings': f'''SELECT DISTINCT ?w ?wDe ?wEn ?a ?aDe ?aEn ?links WHERE {{
 ?w wdt:P31 wd:Q3305213; wikibase:sitelinks ?links. FILTER(?links > 25) ?w wdt:P170 ?a. {L("w")} {L("a")} }}''',
'operas': f'''SELECT DISTINCT ?w ?wDe ?wEn ?a ?aDe ?aEn ?links WHERE {{
 {{ ?w wdt:P31 wd:Q1344 }} UNION {{ ?w wdt:P7937 wd:Q1344 }} ?w wikibase:sitelinks ?links. FILTER(?links > 25) ?w wdt:P86 ?a. {L("w")} {L("a")} }}''',
'films': f'''SELECT DISTINCT ?w ?wDe ?wEn ?a ?aDe ?aEn ?links ?date WHERE {{
 ?w wdt:P31 wd:Q11424; wdt:P57 ?a; wikibase:sitelinks ?links. FILTER(?links > 70)
 OPTIONAL {{?w wdt:P577 ?date}} {L("w")} {L("a")} }}''',
'buildings': f'''SELECT DISTINCT ?w ?wDe ?wEn ?a ?aDe ?aEn ?links WHERE {{
 ?w wdt:P84 ?a; wikibase:sitelinks ?links. FILTER(?links > 90) ?a wdt:P31 wd:Q5. {L("w")} {L("a")} }}''',
'nobel_lit': f'''SELECT DISTINCT ?p ?pDe ?pEn ?year WHERE {{
 ?p p:P166 ?st. ?st ps:P166 wd:Q37922; pq:P585 ?year. {L("p")} }}''',
'olympics': f'''SELECT DISTINCT ?g ?gDe ?gEn ?city ?cityDe ?cityEn ?start ?kind WHERE {{
 VALUES ?kind {{ wd:Q159821 wd:Q82414 }}
 ?g wdt:P31 ?kind; wdt:P276 ?city; wdt:P580 ?start. FILTER NOT EXISTS {{ ?city wdt:P31 wd:Q3624078 }} FILTER NOT EXISTS {{ ?city wdt:P31 wd:Q6256 }} {L("g")} {L("city")} }}''',
'worldcups': f'''SELECT DISTINCT ?g ?year ?win ?winDe ?winEn ?host ?hostDe ?hostEn WHERE {{
 ?g wdt:P3450 wd:Q19317; wdt:P580 ?year. OPTIONAL {{?g wdt:P1346 ?win. {L("win")} }} OPTIONAL {{?g wdt:P17 ?host. {L("host")} }} }}''',
'eu_members': f'''SELECT DISTINCT ?c ?cDe ?cEn ?start WHERE {{
 ?c p:P463 ?st. ?st ps:P463 wd:Q458; pq:P580 ?start. FILTER NOT EXISTS {{?st pq:P582 ?e}} ?c wdt:P31 wd:Q3624078. {L("c")} }}''',
'dishes': f'''SELECT DISTINCT ?d ?dDe ?dEn ?c ?cDe ?cEn ?links WHERE {{
 VALUES ?t {{ wd:Q746549 wd:Q10943 wd:Q2095 wd:Q182940 }}
 ?d wdt:P31 ?t; wikibase:sitelinks ?links. FILTER(?links > 45) ?d wdt:P495 ?c. {L("d")} {L("c")} }}''',
'proglangs': f'''SELECT DISTINCT ?p ?pDe ?pEn ?a ?aDe ?aEn ?links WHERE {{
 ?p wdt:P31/wdt:P279* wd:Q9143; wdt:P287 ?a; wikibase:sitelinks ?links. ?a wdt:P31 wd:Q5. FILTER(?links > 30) {L("p")} {L("a")} }}''',
'companies': f'''SELECT DISTINCT ?p ?pDe ?pEn ?a ?aDe ?aEn ?links ?ind WHERE {{
 ?p wdt:P31/wdt:P279* wd:Q4830453; wdt:P112 ?a; wikibase:sitelinks ?links. ?a wdt:P31 wd:Q5. FILTER(?links > 70) OPTIONAL {{?p wdt:P452 ?ind}} {L("p")} {L("a")} }}''',
'moons': f'''SELECT DISTINCT ?m ?mDe ?mEn ?p ?pDe ?pEn ?links WHERE {{
 VALUES ?p {{ wd:Q2 wd:Q111 wd:Q319 wd:Q193 wd:Q324 wd:Q332 }}
 ?m wdt:P31/wdt:P279* wd:Q2537; wdt:P397 ?p; wikibase:sitelinks ?links. FILTER(?links > 25) {L("m")} {L("p")} }}''',
'mountains': f'''SELECT DISTINCT ?m ?mDe ?mEn ?c ?cDe ?cEn ?elev ?links WHERE {{
 ?m wdt:P31 wd:Q8502; wdt:P17 ?c; wdt:P2044 ?elev; wikibase:sitelinks ?links. FILTER(?links > 45) ?c wdt:P31 wd:Q3624078. {L("m")} {L("c")} }}''',
'composers_birth': f'''SELECT DISTINCT ?p ?pDe ?pEn ?city ?cityDe ?cityEn ?links WHERE {{
 ?p wdt:P106 wd:Q36834; wdt:P19 ?city; wikibase:sitelinks ?links. FILTER(?links > 120) {L("p")} {L("city")} }}''',
'inventors': f'''SELECT DISTINCT ?x ?xDe ?xEn ?a ?aDe ?aEn ?links WHERE {{
 ?x wdt:P61 ?a; wikibase:sitelinks ?links. ?a wdt:P31 wd:Q5. FILTER(?links > 80) {L("x")} {L("a")} }}''',
'heritage_de': f'''SELECT DISTINCT ?x ?xDe ?xEn ?c ?cDe ?cEn ?links WHERE {{
 ?x wdt:P1435 wd:Q9259; wdt:P17 ?c; wikibase:sitelinks ?links. FILTER(?links > 60) ?c wdt:P31 wd:Q3624078. {L("x")} {L("c")} }}''',
'novels2': f'''SELECT DISTINCT ?w ?wDe ?wEn ?a ?aDe ?aEn ?links ?date WHERE {{
 {{ ?w wdt:P7937 wd:Q8261 }} UNION {{ ?w wdt:P31 wd:Q8261 }} ?w wdt:P50 ?a; wikibase:sitelinks ?links. FILTER(?links > 40)
 OPTIONAL {{?w wdt:P577 ?date}} {L("w")} {L("a")} }}''',
'bundeslaender': f'''SELECT DISTINCT ?s ?sDe ?sEn ?cap ?capDe ?capEn ?c WHERE {{
 VALUES ?t {{ wd:Q1221156 wd:Q261543 }} ?s wdt:P31 ?t; wdt:P36 ?cap; wdt:P17 ?c. {L("s")} {L("cap")} }}''',
'city_rivers': f'''SELECT DISTINCT ?x ?xDe ?xEn ?r ?rDe ?rEn ?pop WHERE {{
 VALUES ?c {{ wd:Q183 wd:Q40 wd:Q39 }} ?x wdt:P31/wdt:P279* wd:Q515; wdt:P17 ?c; wdt:P1082 ?pop; wdt:P206 ?r. ?r wdt:P31/wdt:P279* wd:Q4022.
 FILTER(?pop > 90000) {L("x")} {L("r")} }}''',

}
for name, sparql in Q.items():
    rows = q(sparql, name, out)
    print(name, len(rows), flush=True)
