# Redaktionelle Prüfung der deutschen Wikidata-Fragen für ein deutsches Publikum:
# entfernt sehr entlegene oder mehrdeutige Fragen, korrigiert Namensformen.
# Die Indizes beziehen sich auf die ungeprüfte Ausgabe von wd_build.py (647 deutsche Fragen); die Datei wird an Ort und Stelle geändert.
# Aufruf: wd_review_de.py <ausgabeordner>/de-wikidata.json
import json, sys, re
out_file = sys.argv[1]
ref = json.load(open(out_file))['questions']
assert len(ref) == 647, 'wd_build.py hat eine andere Ausgabe erzeugt – Indizes in DROP/TEXT prüfen'
T = lambda i: ref[i]['text']
DROP = [89,92,93,95,96,97,98,99,110,111,112,114,118,163,                      # Hauptstädte von Kleinst-Inselstaaten
        167,168,169,170,171,172,173,175,176,186,187,188,189,190,191,193,194,195,196,197,198,199,202,203,205,206,207,208,209,210,211,213,  # entlegene Währungen
        257,277,282,287,306,                                                  # in Deutschland kaum bekannte Romane
        337,351,359,360,361,362,365,366,368,370,                              # sehr entlegene Gemälde / Dublette
        405,408,410,411,413,                                                  # sehr entlegene Opern
        441,446,                                                              # Nebenwerke
        453,458,459,462,463,464,465,466,                                      # entlegene Monde / Überschneidung mit Open-Trivia-Fragen
        472,490,498,505,506,509,511,                                          # Grenzberge, entlegen, Dublette
        517,532,534,538,546,559,563,570,                                      # mehrdeutig (Salvador), politisch strittig, entlegen
        574,642]                                                              # entlegen / Fluss fraglich
TEXT = {479:'In welchem Land liegt der Berg Mount Kenya?', 530:'In welchem Land befindet sich die Welterbestätte „Historisches Kyōto“?',
        548:'In welchem Land befindet sich die Welterbestätte „Halong-Bucht“?', 370:None,
        380:'Wer komponierte die Oper „Der Barbier von Sevilla“?', 384:'Wer komponierte die Oper „Der Bajazzo“ (Pagliacci)?',
        383:'Wer komponierte die Rockoper „Jesus Christ Superstar“?', 342:'Wer malte das Bild „Die Arnolfini-Hochzeit“?',
        391:'Wer komponierte die Operette „Die Fledermaus“?', 392:'Wer komponierte die Operette „Die lustige Witwe“?',
        502:'In welchem Land liegt der Berg Pico de Orizaba (Citlaltépetl)?', 499:'In welchem Land liegt der Berg Aoraki/Mount Cook?'}
NAMES = {'Lew Nikolajewitsch Tolstoi':'Leo Tolstoi','Fjodor Michailowitsch Dostojewski':'Fjodor Dostojewski',
         'Alexander Sergejewitsch Puschkin':'Alexander Puschkin','Nikolai Wassiljewitsch Gogol':'Nikolai Gogol',
         'Boris Leonidowitsch Pasternak':'Boris Pasternak','Elwyn Brooks White':'E. B. White','Lyman Frank Baum':'L. Frank Baum',
         'Joanne K. Rowling':'J. K. Rowling','Ilja Jefimowitsch Repin':'Ilja Repin','Iwan Konstantinowitsch Aiwasowski':'Iwan Aiwasowski',
         'Kasimir Sewerinowitsch Malewitsch':'Kasimir Malewitsch','Iwan Nikolajewitsch Kramskoi':'Iwan Kramskoi',
         'Karl Pawlowitsch Brjullow':'Karl Brjullow','Michelangelo Merisi da Caravaggio':'Caravaggio',
         'Modest Petrowitsch Mussorgski':'Modest Mussorgski','Alexander Porfirjewitsch Borodin':'Alexander Borodin',
         'Dmitri Dmitrijewitsch Schostakowitsch':'Dmitri Schostakowitsch','Sergei Sergejewitsch Prokofjew':'Sergei Prokofjew',
         'Pjotr Iljitsch Tschaikowski':'Pjotr Tschaikowski','Sergei Michailowitsch Eisenstein':'Sergei Eisenstein',
         'Johann Strauss':'Johann Strauss (Sohn)','Aşgabat':'Aschgabat','Ulaanbaatar':'Ulan-Bator','Silicium':'Silizium',
         'Cobalt':'Kobalt','Iod':'Iod (Jod)','South Tarawa':'Süd-Tarawa','Lew Tolstoi':'Leo Tolstoi'}
drop = {T(i) for i in DROP}
text = {T(i): t for i, t in TEXT.items() if t}
f = json.load(open(out_file)); keep = []
for q in f['questions']:
    t = q['text']
    if t in drop: continue
    if t in text: q['text'] = text[t]
    q['correct'] = NAMES.get(q['correct'], q['correct'])
    q['wrong'] = [NAMES.get(w, w) for w in q['wrong']]
    keep.append(q)
print(len(f['questions']), '->', len(keep))
f['questions'] = keep
json.dump(f, open(out_file, 'w'), ensure_ascii=False, indent=1)
