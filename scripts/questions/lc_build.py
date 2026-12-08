# Kuratierte Auswahl aus LearnClash Open Trivia (CC BY 4.0): Fragetexte übernommen,
# Antworten gekürzt, falsche Antworten (Distraktoren) selbst ergänzt.
import json, sys
src = sys.argv[1]; outdir = sys.argv[2]
de = {x['id']: x for x in json.load(open(f'{src}/de.json'))}
en = {x['id']: x for x in json.load(open(f'{src}/en.json'))}
# id: (kategorie, schwierigkeit (nicht mehr verwendet), de_richtig, de_falsch, en_richtig, en_falsch)
C = {
 1: ('wissenschaft','medium','Venus',['Merkur','Mars','Jupiter'],'Venus',['Mercury','Mars','Jupiter']),
 3: ('wissenschaft','medium','Stickstoff',['Sauerstoff','Kohlendioxid','Argon'],'Nitrogen',['Oxygen','Carbon dioxide','Argon']),
 5: ('wissenschaft','medium','Steigbügel',['Hammer','Amboss','Kleiner Zeh'],'Stapes',['Malleus','Incus','Coccyx']),
 6: ('wissenschaft','easy','Gravitation',['Magnetismus','Fliehkraft','Elektrostatische Kraft'],'Gravity',['Magnetism','Centrifugal force','Electrostatic force']),
 7: ('wissenschaft','medium','46',['23','44','48'],'46',['23','44','48']),
 8: ('wissenschaft','medium','Bauchspeicheldrüse',['Leber','Niere','Milz'],'Pancreas',['Liver','Kidney','Spleen']),
 9: ('wissenschaft','easy','NaCl',['KCl','NaOH','CaCO₃'],'NaCl',['KCl','NaOH','CaCO₃']),
 10: ('wissenschaft','medium','Etwa 300.000 km/s',['Etwa 30.000 km/s','Etwa 3.000.000 km/s','Etwa 343 m/s'],'About 300,000 km/s',['About 30,000 km/s','About 3,000,000 km/s','About 343 m/s']),
 12: ('wissenschaft','medium','K',['P','Ka','Po'],'K',['P','Po','Pt']),
 14: ('geografie','hard','Antarktis',['Sahara','Gobi','Arabische Wüste'],'Antarctica',['Sahara','Gobi','Arabian Desert']),
 17: ('geografie','medium','Challengertief im Marianengraben',['Tongagraben','Puerto-Rico-Graben','Kurilengraben'],'Challenger Deep in the Mariana Trench',['Tonga Trench','Puerto Rico Trench','Kuril Trench']),
 18: ('geografie','medium','Afrika',['Asien','Europa','Südamerika'],'Africa',['Asia','Europe','South America']),
 19: ('geografie','medium','Baikalsee',['Tanganjikasee','Kaspisches Meer','Lago Maggiore'],'Lake Baikal',['Lake Tanganyika','Caspian Sea','Lake Superior']),
 20: ('geografie','medium','Anden',['Rocky Mountains','Himalaya','Ural'],'Andes',['Rocky Mountains','Himalayas','Urals']),
 21: ('geografie','easy','Vatikanstadt',['Monaco','San Marino','Liechtenstein'],'Vatican City',['Monaco','San Marino','Liechtenstein']),
 22: ('geografie','easy','Straße von Gibraltar',['Bosporus','Straße von Messina','Ärmelkanal'],'Strait of Gibraltar',['Bosphorus','Strait of Messina','English Channel']),
 24: ('geografie','medium','Australien',['Afrika','Südamerika','Asien'],'Australia',['Africa','South America','Asia']),
 27: ('geschichte','easy','Inka',['Maya','Azteken','Olmeken'],'The Inca',['The Maya','The Aztecs','The Olmecs']),
 28: ('geschichte','medium','Hundertjähriger Krieg',['Dreißigjähriger Krieg','Rosenkriege','Achtzigjähriger Krieg'],"Hundred Years' War",["Thirty Years' War",'Wars of the Roses',"Eighty Years' War"]),
 29: ('kunst','easy','Michelangelo',['Raffael','Leonardo da Vinci','Botticelli'],'Michelangelo',['Raphael','Leonardo da Vinci','Botticelli']),
 30: ('geschichte','easy','Mongolisches Reich',['Osmanisches Reich','Perserreich','Chinesisches Kaiserreich'],'Mongol Empire',['Ottoman Empire','Persian Empire','Chinese Empire']),
 32: ('geschichte','hard','Anglo-Sansibar-Krieg',['Fußballkrieg','Sechstagekrieg','Falklandkrieg'],'Anglo-Zanzibar War',['Football War','Six-Day War','Falklands War']),
 33: ('geschichte','medium','Vertrag von Versailles',['Wiener Kongress','Vertrag von Trianon','Westfälischer Friede'],'Treaty of Versailles',['Congress of Vienna','Treaty of Trianon','Peace of Westphalia']),
 34: ('geschichte','medium','Mayflower',['Santa María','Endeavour','Bounty'],'Mayflower',['Santa María','Endeavour','Bounty']),
 35: ('geschichte','easy','Martin Luther King Jr.',['Malcolm X','John F. Kennedy','Nelson Mandela'],'Martin Luther King Jr.',['Malcolm X','John F. Kennedy','Nelson Mandela']),
 36: ('geschichte','medium','Leuchtturm von Alexandria',['Koloss von Rhodos','Hängende Gärten der Semiramis','Mausoleum von Halikarnassos'],'Lighthouse of Alexandria',['Colossus of Rhodes','Hanging Gardens of Babylon','Mausoleum at Halicarnassus']),
 38: ('wissenschaft','easy','Haut',['Leber','Lunge','Darm'],'Skin',['Liver','Lungs','Intestine']),
 39: ('sport','easy','64',['49','81','100'],'64',['49','81','100']),
 42: ('kunst','medium','Mandarin-Chinesisch',['Englisch','Spanisch','Hindi'],'Mandarin Chinese',['English','Spanish','Hindi']),
 43: ('wissenschaft','easy','2',['1','3','0'],'2',['1','3','0']),
 44: ('wissenschaft','medium','Desoxyribonukleinsäure',['Diaminonukleinsäure','Desoxyribonitratase','Dinukleotidase'],'Deoxyribonucleic acid',['Diaminonucleic acid','Deoxyribonitrate','Dinucleotide amine']),
 46: ('geografie','hard','Q',['J','X','Z'],'Q',['J','X','Z']),
 47: ('technik','easy','Alexander Graham Bell',['Thomas Edison','Nikola Tesla','Guglielmo Marconi'],'Alexander Graham Bell',['Thomas Edison','Nikola Tesla','Guglielmo Marconi']),
 49: ('kunst','medium','Hebräisch',['Griechisch','Latein','Arabisch'],'Hebrew',['Greek','Latin','Arabic']),
 51: ('sport','medium','Tennis',['Golf','Cricket','Badminton'],'Tennis',['Golf','Cricket','Badminton']),
 54: ('sport','easy','18',['9','12','24'],'18',['9','12','24']),
 58: ('sport','medium','French Open',['Wimbledon','US Open','Australian Open'],'French Open',['Wimbledon','US Open','Australian Open']),
 59: ('sport','hard','100',['50','10','1.000'],'100',['50','10','1,000']),
 62: ('sport','easy','Michael Phelps',['Usain Bolt','Carl Lewis','Mark Spitz'],'Michael Phelps',['Usain Bolt','Carl Lewis','Mark Spitz']),
 64: ('essen','easy','Kichererbsen',['Linsen','Weiße Bohnen','Erbsen'],'Chickpeas',['Lentils','White beans','Peas']),
 65: ('essen','medium','Brasilien',['Kolumbien','Vietnam','Äthiopien'],'Brazil',['Colombia','Vietnam','Ethiopia']),
 66: ('essen','medium','Orecchiette',['Farfalle','Fusilli','Rigatoni'],'Orecchiette',['Farfalle','Fusilli','Rigatoni']),
 68: ('essen','medium','Tee',['Kaffee','Bier','Milch'],'Tea',['Coffee','Beer','Milk']),
 70: ('essen','easy','Mandeln',['Haselnüsse','Walnüsse','Cashewkerne'],'Almonds',['Hazelnuts','Walnuts','Cashews']),
 72: ('essen','easy','Sojabohnen',['Reis','Kichererbsen','Weizen'],'Soybeans',['Rice','Chickpeas','Wheat']),
 74: ('essen','easy','Kurkuma',['Safran','Paprika','Kreuzkümmel'],'Turmeric',['Saffron','Paprika','Cumin']),
 75: ('kunst','easy','Mjölnir',['Gungnir','Gram','Draupnir'],'Mjölnir',['Gungnir','Gram','Draupnir']),
 76: ('kunst','easy','Medusa',['Kirke','Hydra','Echidna'],'Medusa',['Circe','Hydra','Echidna']),
 77: ('kunst','easy','Loki',['Odin','Baldur','Heimdall'],'Loki',['Odin','Baldr','Heimdall']),
 78: ('kunst','easy','Die Ferse',['Die Schulter','Das Knie','Der Nacken'],'His heel',['His shoulder','His knee','His neck']),
 79: ('kunst','hard','Lethe',['Styx','Acheron','Kokytos'],'Lethe',['Styx','Acheron','Cocytus']),
 80: ('kunst','easy','Mars',['Jupiter','Merkur','Neptun'],'Mars',['Jupiter','Mercury','Neptune']),
 81: ('kunst','easy','Ikarus',['Dädalus','Phaethon','Perseus'],'Icarus',['Daedalus','Phaethon','Perseus']),
 82: ('kunst','easy','Phönix',['Greif','Basilisk','Pegasus'],'Phoenix',['Griffin','Basilisk','Pegasus']),
 83: ('kunst','medium','Yggdrasil',['Asgard','Bifröst','Walhall'],'Yggdrasil',['Asgard','Bifröst','Valhalla']),
 84: ('kunst','easy','Athene',['Hera','Aphrodite','Artemis'],'Athena',['Hera','Aphrodite','Artemis']),
 85: ('kunst','easy','Zeus',['Poseidon','Hades','Apollon'],'Zeus',['Poseidon','Hades','Apollo']),
 86: ('kunst','easy','Sphinx',['Chimäre','Mantikor','Greif'],'Sphinx',['Chimera','Manticore','Griffin']),
 88: ('film','medium','Vibranium',['Adamantium','Mithril','Kryptonit'],'Vibranium',['Adamantium','Mithril','Kryptonite']),
 89: ('literatur','easy','Sucher',['Hüter','Treiber','Jäger'],'Seeker',['Keeper','Beater','Chaser']),
 90: ('film','easy','Westeros',['Mittelerde','Narnia','Tamriel'],'Westeros',['Middle-earth','Narnia','Tamriel']),
 91: ('film','hard','Lila',['Grün','Blau','Rot'],'Purple',['Green','Blue','Red']),
 93: ('literatur','medium','Schattenfell',['Brego','Asfaloth','Bill'],'Shadowfax',['Brego','Asfaloth','Bill']),
 94: ('musik','easy','The Beatles',['The Rolling Stones','The Who','The Kinks'],'The Beatles',['The Rolling Stones','The Who','The Kinks']),
 95: ('technik','easy','Luigi',['Wario','Toad','Yoshi'],'Luigi',['Wario','Toad','Yoshi']),
 96: ('film','easy','Alfred',['Jarvis','James','Lucius'],'Alfred',['Jarvis','James','Lucius']),
 98: ('literatur','easy','Hogwarts',['Durmstrang','Beauxbatons','Ilvermorny'],'Hogwarts',['Durmstrang','Beauxbatons','Ilvermorny']),
 99: ('film','easy','Duff',['Buzz Cola','Fudd','Krusty'],'Duff',['Buzz Cola','Fudd','Krusty']),
 100: ('technik','medium','1985',['1981','1989','1991'],'1985',['1981','1989','1991']),
}
FIX_DE = {44: 'Wofür steht die Abkürzung DNA (deutsch DNS)?', 96: 'Wie heißt Batmans Butler mit Vornamen?', 99: 'Welche Biermarke trinkt Homer in „Die Simpsons“ am liebsten?', 5: 'Was ist der kleinste Knochen im menschlichen Körper?', 42: 'Welche Sprache hat weltweit die meisten Muttersprachler?'}
FIX_EN = {96: "What is the first name of Batman's butler?", 99: "In The Simpsons, what is Homer's favourite beer brand?", 98: 'What is the name of the school of witchcraft and wizardry in the Harry Potter series?'}
FIX_DE[98] = 'Wie heißt die Zauberschule in der Harry-Potter-Reihe?'
FIX_DE[47] = 'Wer erhielt 1876 das US-Patent auf das Telefon?'; FIX_EN[47] = 'Who was granted the US patent for the telephone in 1876?'
for lang, base, fix, ia, iw in (('de', de, FIX_DE, 2, 3), ('en', en, FIX_EN, 4, 5)):
    qs = []
    for i, c in C.items():
        qs.append({'category': c[0], 'text': fix.get(i, base[i]['q']), 'correct': c[ia], 'wrong': c[iw]})
    f = {'language': lang, 'source': 'LearnClash Open Trivia (https://github.com/Pluxia-GmbH/learnclash-open-trivia), Antworten gekürzt und falsche Antworten ergänzt',
         'license': 'CC BY 4.0', 'questions': qs}
    json.dump(f, open(f'{outdir}/{lang}-learnclash.json', 'w'), ensure_ascii=False, indent=1)
    print(lang, len(qs))
