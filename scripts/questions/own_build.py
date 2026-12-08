# Eigene, von Hand geschriebene Fragen (vor allem zu Deutschland/DACH), Fakten gegen Wikipedia geprüft.
import json, sys
out = sys.argv[1]
# (kategorie, schwierigkeit (nicht mehr verwendet), de_frage, de_richtig, de_falsch, en_frage, en_richtig, en_falsch)
Q = [
('geografie','easy','Welcher ist der höchste Berg Deutschlands?','Zugspitze',['Watzmann','Feldberg','Brocken'],"What is Germany's highest mountain?",'Zugspitze',['Watzmann','Feldberg','Brocken']),
('geografie','medium','Welcher ist der größte See, der vollständig in Deutschland liegt?','Müritz',['Chiemsee','Bodensee','Starnberger See'],'What is the largest lake lying entirely within Germany?','Müritz',['Chiemsee','Lake Constance','Lake Starnberg']),
('geografie','medium','Wie viele Nachbarstaaten hat Deutschland?','Neun',['Sieben','Acht','Zehn'],'How many countries share a land border with Germany?','Nine',['Seven','Eight','Ten']),
('geografie','medium','Welcher Fluss bildet einen großen Teil der Grenze zwischen Deutschland und Polen?','Oder',['Elbe','Weichsel','Memel'],'Which river forms a large part of the border between Germany and Poland?','Oder',['Elbe','Vistula','Neman']),
('geografie','medium','Welche ist die größte Insel Deutschlands?','Rügen',['Usedom','Fehmarn','Sylt'],"What is Germany's largest island?",'Rügen',['Usedom','Fehmarn','Sylt']),
('geografie','medium','In welchem Bundesland liegt die Insel Sylt?','Schleswig-Holstein',['Niedersachsen','Mecklenburg-Vorpommern','Hamburg'],'In which German state is the island of Sylt?','Schleswig-Holstein',['Lower Saxony','Mecklenburg-Western Pomerania','Hamburg']),
('geografie','easy','Welches Gebirge gilt üblicherweise als Grenze zwischen Europa und Asien?','Ural',['Kaukasus','Karpaten','Altai'],'Which mountain range is commonly regarded as the boundary between Europe and Asia?','Ural Mountains',['Caucasus','Carpathians','Altai']),
('geografie','medium','In welchem Land liegt der Kilimandscharo?','Tansania',['Kenia','Uganda','Äthiopien'],'In which country is Mount Kilimanjaro?','Tanzania',['Kenya','Uganda','Ethiopia']),
('geografie','easy','Welches ist das flächenmäßig größte Land der Erde?','Russland',['Kanada','China','USA'],'What is the largest country in the world by area?','Russia',['Canada','China','United States']),
('geografie','easy','Welche Millionenstadt liegt sowohl in Europa als auch in Asien?','Istanbul',['Kairo','Moskau','Athen'],'Which major city lies on both the European and the Asian continent?','Istanbul',['Cairo','Moscow','Athens']),
('geografie','easy','Welcher Fluss fließt durch Wien, Budapest und Belgrad?','Donau',['Rhein','Moldau','Save'],'Which river flows through Vienna, Budapest and Belgrade?','Danube',['Rhine','Vltava','Sava']),
('geografie','hard','Wie heißt die Meerenge zwischen der dänischen Insel Seeland und Schweden?','Öresund',['Skagerrak','Kattegat','Fehmarnbelt'],'What is the name of the strait between the Danish island of Zealand and Sweden?','Øresund',['Skagerrak','Kattegat','Fehmarn Belt']),
('geschichte','easy','In welchem Jahr wurde die Deutsche Einheit vollzogen?','1990',['1989','1991','1992'],'In which year was German reunification completed?','1990',['1989','1991','1992']),
('geschichte','medium','Welcher Bundeskanzler erhielt 1971 den Friedensnobelpreis?','Willy Brandt',['Helmut Schmidt','Konrad Adenauer','Helmut Kohl'],'Which German chancellor was awarded the Nobel Peace Prize in 1971?','Willy Brandt',['Helmut Schmidt','Konrad Adenauer','Helmut Kohl']),
('geschichte','easy','Wer veröffentlichte 1517 die 95 Thesen gegen den Ablasshandel?','Martin Luther',['Johannes Calvin','Huldrych Zwingli','Philipp Melanchthon'],'Who published the Ninety-five Theses against the sale of indulgences in 1517?','Martin Luther',['John Calvin','Huldrych Zwingli','Philip Melanchthon']),
('geschichte','medium','Welcher Friedensschluss beendete 1648 den Dreißigjährigen Krieg?','Westfälischer Friede',['Frieden von Utrecht','Wiener Kongress','Augsburger Religionsfriede'],"Which peace settlement ended the Thirty Years' War in 1648?",'Peace of Westphalia',['Peace of Utrecht','Congress of Vienna','Peace of Augsburg']),
('geschichte','medium','In welchem Jahr wurde Karl der Große in Rom zum Kaiser gekrönt?','800',['768','814','962'],'In which year was Charlemagne crowned emperor in Rome?','800',['768','814','962']),
('geschichte','medium','Welcher germanische Anführer besiegte im Jahr 9 n. Chr. die Legionen des Varus?','Arminius',['Vercingetorix','Marbod','Alarich'],'Which Germanic leader defeated the legions of Varus in AD 9?','Arminius',['Vercingetorix','Maroboduus','Alaric']),
('geschichte','easy','In welchem Jahr begann der Zweite Weltkrieg?','1939',['1938','1940','1941'],'In which year did the Second World War begin?','1939',['1938','1940','1941']),
('geschichte','easy','Wer war der erste Präsident der Vereinigten Staaten?','George Washington',['Thomas Jefferson','John Adams','Abraham Lincoln'],'Who was the first President of the United States?','George Washington',['Thomas Jefferson','John Adams','Abraham Lincoln']),
('geschichte','easy','In welchem Jahr stürmten Pariser Aufständische die Bastille?','1789',['1776','1799','1815'],'In which year was the Bastille stormed in Paris?','1789',['1776','1799','1815']),
('geschichte','easy','Welche Monarchin regierte das Vereinigte Königreich von 1952 bis 2022?','Elisabeth II.',['Victoria','Elisabeth I.','Anne'],'Which monarch reigned over the United Kingdom from 1952 to 2022?','Elizabeth II',['Victoria','Elizabeth I','Anne']),
('geschichte','easy','Welche Stadt wurde 1948/49 über eine Luftbrücke versorgt?','West-Berlin',['Wien','Hamburg','Bonn'],'Which city was supplied by an airlift in 1948–49?','West Berlin',['Vienna','Hamburg','Bonn']),
('geschichte','medium','In welchem Jahr wurde die Berliner Mauer errichtet?','1961',['1949','1953','1968'],'In which year was the Berlin Wall built?','1961',['1949','1953','1968']),
('geschichte','medium','Wer war das einzige Staatsoberhaupt der Sowjetunion mit dem Titel „Präsident“?','Michail Gorbatschow',['Boris Jelzin','Leonid Breschnew','Juri Andropow'],'Who was the only head of state of the Soviet Union to hold the title of President?','Mikhail Gorbachev',['Boris Yeltsin','Leonid Brezhnev','Yuri Andropov']),
('wissenschaft','easy','Welche physikalische Größe wird in Hertz gemessen?','Frequenz',['Kraft','Druck','Leistung'],'Which physical quantity is measured in hertz?','Frequency',['Force','Pressure','Power']),
('wissenschaft','easy','Wie heißt das elektrisch neutrale Teilchen im Atomkern?','Neutron',['Proton','Elektron','Positron'],'What is the electrically neutral particle in the atomic nucleus called?','Neutron',['Proton','Electron','Positron']),
('wissenschaft','medium','Welcher Chemiker veröffentlichte 1869 ein Periodensystem der Elemente, das noch unbekannte Elemente vorhersagte?','Dmitri Mendelejew',['Marie Curie','Niels Bohr','Antoine Lavoisier'],'Which chemist published a periodic table in 1869 that predicted yet undiscovered elements?','Dmitri Mendeleev',['Marie Curie','Niels Bohr','Antoine Lavoisier']),
('wissenschaft','easy','Welcher ist der größte Planet des Sonnensystems?','Jupiter',['Saturn','Neptun','Uranus'],'What is the largest planet in the Solar System?','Jupiter',['Saturn','Neptune','Uranus']),
('wissenschaft','easy','Wer entdeckte 1928 das Penicillin?','Alexander Fleming',['Louis Pasteur','Robert Koch','Paul Ehrlich'],'Who discovered penicillin in 1928?','Alexander Fleming',['Louis Pasteur','Robert Koch','Paul Ehrlich']),
('wissenschaft','easy','Welcher deutsche Physiker entdeckte 1895 eine neue Art von Strahlung, die heute nach ihm benannt ist?','Wilhelm Conrad Röntgen',['Max Planck','Heinrich Hertz','Otto Hahn'],'Which German physicist discovered X-rays in 1895?','Wilhelm Conrad Röntgen',['Max Planck','Heinrich Hertz','Otto Hahn']),
('wissenschaft','easy','Wie groß ist die Winkelsumme eines ebenen Dreiecks?','180 Grad',['90 Grad','270 Grad','360 Grad'],'What is the sum of the interior angles of a flat triangle?','180 degrees',['90 degrees','270 degrees','360 degrees']),
('wissenschaft','easy','In welcher Einheit wird die elektrische Stromstärke gemessen?','Ampere',['Ohm','Watt','Coulomb'],'What is the unit of electric current?','Ampere',['Ohm','Watt','Coulomb']),
('wissenschaft','medium','Wie lange braucht das Sonnenlicht ungefähr bis zur Erde?','Etwa 8 Minuten',['Etwa 8 Sekunden','Etwa 1 Stunde','Etwa 1 Tag'],'Roughly how long does sunlight take to reach Earth?','About 8 minutes',['About 8 seconds','About 1 hour','About 1 day']),
('wissenschaft','medium','Welcher berühmte Physiker wurde 1879 in Ulm geboren?','Albert Einstein',['Max Planck','Werner Heisenberg','Carl Friedrich Gauß'],'Which famous physicist was born in Ulm in 1879?','Albert Einstein',['Max Planck','Werner Heisenberg','Carl Friedrich Gauss']),
('wissenschaft','easy','Wie lautet die Kreiszahl π, auf zwei Nachkommastellen gerundet?','3,14',['3,41','3,16','2,72'],'What is the value of π rounded to two decimal places?','3.14',['3.41','3.16','2.72']),
('natur','easy','Wie viele Magenabschnitte hat eine Kuh?','Vier',['Zwei','Drei','Sechs'],"How many compartments does a cow's stomach have?",'Four',['Two','Three','Six']),
('natur','easy','Welcher Vogel legt die größten Eier?','Strauß',['Emu','Kasuar','Albatros'],'Which bird lays the largest eggs?','Ostrich',['Emu','Cassowary','Albatross']),
('natur','easy','Wie nennt man die männlichen Honigbienen?','Drohnen',['Arbeiterinnen','Hummeln','Königinnen'],'What are male honey bees called?','Drones',['Workers','Bumblebees','Queens']),
('natur','easy','Wovon ernähren sich Große Pandas hauptsächlich?','Bambus',['Eukalyptus','Gras','Insekten'],'What do giant pandas mainly eat?','Bamboo',['Eucalyptus','Grass','Insects']),
('natur','medium','Welcher heimische Nadelbaum wirft im Herbst seine Nadeln ab?','Lärche',['Fichte','Tanne','Kiefer'],'Which conifer native to Europe sheds its needles in autumn?','Larch',['Spruce','Fir','Pine']),
('natur','easy','Zu welcher Tierklasse gehören Wale?','Säugetiere',['Fische','Amphibien','Reptilien'],'To which class of animals do whales belong?','Mammals',['Fish','Amphibians','Reptiles']),
('natur','easy','Wie viele Beine haben Insekten?','Sechs',['Acht','Vier','Zehn'],'How many legs do insects have?','Six',['Eight','Four','Ten']),
('natur','medium','Wie nennt man ein junges Wildschwein?','Frischling',['Ferkel','Kitz','Welpe'],None,None,None),
('natur','medium','Welche Farbe hat das Blut von Kraken?','Blau',['Grün','Rot','Farblos'],'What colour is the blood of an octopus?','Blue',['Green','Red','Colourless']),
('natur','easy','Welches Säugetier ist für seine extrem langsamen Bewegungen bekannt?','Faultier',['Koala','Igel','Maulwurf'],'Which mammal is famous for its extremely slow movements?','Sloth',['Koala','Hedgehog','Mole']),
('sport','medium','Wie viele Spieler einer Handballmannschaft stehen gleichzeitig auf dem Feld (inklusive Torwart)?','Sieben',['Sechs','Acht','Elf'],'How many players per team are on the court in handball, including the goalkeeper?','Seven',['Six','Eight','Eleven']),
('sport','easy','In welcher Sportart wird der Stanley Cup vergeben?','Eishockey',['Basketball','Baseball','American Football'],'In which sport is the Stanley Cup awarded?','Ice hockey',['Basketball','Baseball','American football']),
('sport','easy','Welcher deutsche Rennfahrer wurde siebenmal Formel-1-Weltmeister?','Michael Schumacher',['Sebastian Vettel','Nico Rosberg','Ralf Schumacher'],'Which German driver won the Formula One World Championship seven times?','Michael Schumacher',['Sebastian Vettel','Nico Rosberg','Ralf Schumacher']),
('sport','hard','Wie viele Grand-Slam-Titel im Einzel gewann Steffi Graf?','22',['18','20','24'],'How many Grand Slam singles titles did Steffi Graf win?','22',['18','20','24']),
('sport','easy','Wie lang ist ein Schwimmbecken bei olympischen Wettkämpfen?','50 Meter',['25 Meter','100 Meter','33 Meter'],'How long is an Olympic swimming pool?','50 metres',['25 metres','100 metres','33 metres']),
('sport','medium','In welcher Sportart bezeichnet „Albatros“ ein Ergebnis von drei Schlägen unter Par?','Golf',['Tennis','Cricket','Bowling'],"In which sport does an 'albatross' mean three strokes under par?",'Golf',['Tennis','Cricket','Bowling']),
('kunst','easy','Welcher deutsche Maler der Romantik schuf „Der Wanderer über dem Nebelmeer“?','Caspar David Friedrich',['Albrecht Dürer','Franz Marc','Max Liebermann'],'Which German Romantic painter created "Wanderer above the Sea of Fog"?','Caspar David Friedrich',['Albrecht Dürer','Franz Marc','Max Liebermann']),
('kunst','easy','Welcher Kunstrichtung wird Salvador Dalí zugeordnet?','Surrealismus',['Kubismus','Impressionismus','Expressionismus'],'Which art movement is Salvador Dalí associated with?','Surrealism',['Cubism','Impressionism','Expressionism']),
('kunst','easy','Welche einflussreiche Kunstschule wurde 1919 in Weimar gegründet?','Bauhaus',['Deutscher Werkbund','Die Brücke','Der Blaue Reiter'],'Which influential art school was founded in Weimar in 1919?','Bauhaus',['Deutscher Werkbund','Die Brücke','Der Blaue Reiter']),
('kunst','medium','Welches Künstlerpaar verhüllte 1995 den Berliner Reichstag?','Christo und Jeanne-Claude',['Gilbert & George','Joseph Beuys und Imi Knoebel','Marina Abramović und Ulay'],'Which artist couple wrapped the Reichstag building in Berlin in 1995?','Christo and Jeanne-Claude',['Gilbert & George','Joseph Beuys and Imi Knoebel','Marina Abramović and Ulay']),
('kunst','medium','Wer begründete gemeinsam mit Georges Braque den Kubismus?','Pablo Picasso',['Henri Matisse','Paul Cézanne','Marc Chagall'],'Who founded Cubism together with Georges Braque?','Pablo Picasso',['Henri Matisse','Paul Cézanne','Marc Chagall']),
('kunst','medium','Wie heißt die Technik, bei der auf frischen, noch feuchten Putz gemalt wird?','Fresko',['Aquarell','Gouache','Collage'],'What is the technique of painting on fresh, still-wet plaster called?','Fresco',['Watercolour','Gouache','Collage']),
('musik','easy','Aus wie vielen Linien besteht ein Notensystem?','Fünf',['Vier','Sechs','Sieben'],'How many lines does a musical staff have?','Five',['Four','Six','Seven']),
('musik','medium','Welcher Komponist wurde 1685 in Eisenach geboren?','Johann Sebastian Bach',['Georg Friedrich Händel','Joseph Haydn','Georg Philipp Telemann'],'Which composer was born in Eisenach in 1685?','Johann Sebastian Bach',['George Frideric Handel','Joseph Haydn','Georg Philipp Telemann']),
('musik','medium','Welche Düsseldorfer Band veröffentlichte 1977 das Album „Trans Europa Express“?','Kraftwerk',['Tangerine Dream','Can','Scorpions'],'Which Düsseldorf band released the album "Trans-Europe Express" in 1977?','Kraftwerk',['Tangerine Dream','Can','Scorpions']),
('musik','easy','Wer komponierte „Eine kleine Nachtmusik“?','Wolfgang Amadeus Mozart',['Joseph Haydn','Ludwig van Beethoven','Franz Schubert'],'Who composed "Eine kleine Nachtmusik"?','Wolfgang Amadeus Mozart',['Joseph Haydn','Ludwig van Beethoven','Franz Schubert']),
('musik','easy','Welches Instrument machte Jimi Hendrix berühmt?','E-Gitarre',['Schlagzeug','Bass','Saxophon'],'Which instrument made Jimi Hendrix famous?','Electric guitar',['Drums','Bass guitar','Saxophone']),
('musik','medium','Mit welchem Lied gewann Lena 2010 den Eurovision Song Contest?','Satellite',['Euphoria','Ein bißchen Frieden','Taken by a Stranger'],'With which song did Lena win the Eurovision Song Contest in 2010?','Satellite',['Euphoria','Ein bißchen Frieden','Taken by a Stranger']),
('musik','medium','Mit welchem Lied gewann Nicole 1982 als erste deutsche Teilnehmerin den Eurovision Song Contest?','Ein bißchen Frieden',['Satellite','Dschinghis Khan','Theater'],'With which song did Nicole become the first German winner of the Eurovision Song Contest in 1982?','Ein bißchen Frieden',['Satellite','Dschinghis Khan','Theater']),
('film','medium','Welcher deutsche Film gewann 2007 den Oscar als bester fremdsprachiger Film?','Das Leben der Anderen',['Good Bye, Lenin!','Der Untergang','Lola rennt'],'Which German film won the 2007 Academy Award for Best Foreign Language Film?','The Lives of Others',['Good Bye, Lenin!','Downfall','Run Lola Run']),
('film','easy','Wie heißt die ARD-Krimireihe, die seit 1970 ausgestrahlt wird?','Tatort',['Polizeiruf 110','Derrick','Der Alte'],'What is the name of the German ARD crime series that has been running since 1970?','Tatort',['Polizeiruf 110','Derrick','Der Alte']),
('film','medium','Welcher deutsche Film gewann 2023 den Oscar als bester internationaler Film?','Im Westen nichts Neues',['Das Lehrerzimmer','Toni Erdmann','Systemsprenger'],'Which German film won the 2023 Academy Award for Best International Feature Film?','All Quiet on the Western Front',["The Teachers' Lounge",'Toni Erdmann','System Crasher']),
('film','medium','Wer führte Regie bei „Lola rennt“ (1998)?','Tom Tykwer',['Wolfgang Petersen','Fatih Akin','Wim Wenders'],'Who directed "Run Lola Run" (1998)?','Tom Tykwer',['Wolfgang Petersen','Fatih Akin','Wim Wenders']),
('film','easy','Wie heißt Wolfgang Petersens U-Boot-Film aus dem Jahr 1981?','Das Boot',['Die Brücke','Stalingrad','Der Untergang'],"What is the title of Wolfgang Petersen's 1981 U-boat film?",'Das Boot',['The Bridge','Stalingrad','Downfall']),
('film','easy','Welche Farbe hat der kleine Elefant in der „Sendung mit der Maus“?','Blau',['Grau','Rosa','Grün'],'What colour is the little elephant in the German children\'s show "Die Sendung mit der Maus"?','Blue',['Grey','Pink','Green']),
('literatur','easy','Wer schrieb „Die unendliche Geschichte“?','Michael Ende',['Cornelia Funke','Otfried Preußler','Erich Kästner'],'Who wrote "The Neverending Story"?','Michael Ende',['Cornelia Funke','Otfried Preußler','Erich Kästner']),
('literatur','easy','Wer schrieb „Emil und die Detektive“?','Erich Kästner',['Michael Ende','James Krüss','Otfried Preußler'],'Who wrote "Emil and the Detectives"?','Erich Kästner',['Michael Ende','James Krüss','Otfried Preußler']),
('literatur','medium','In welcher Stadt spielt Thomas Manns Roman „Buddenbrooks“?','Lübeck',['Hamburg','Bremen','München'],'In which city is Thomas Mann\'s novel "Buddenbrooks" set?','Lübeck',['Hamburg','Bremen','Munich']),
('literatur','easy','Wer schrieb die Ballade „Erlkönig“?','Johann Wolfgang von Goethe',['Friedrich Schiller','Heinrich Heine','Joseph von Eichendorff'],'Who wrote the ballad "Der Erlkönig" (The Erl-King)?','Johann Wolfgang von Goethe',['Friedrich Schiller','Heinrich Heine','Joseph von Eichendorff']),
('literatur','medium','Wer schrieb den Roman „Der Vorleser“?','Bernhard Schlink',['Patrick Süskind','Daniel Kehlmann','Uwe Timm'],'Who wrote the novel "The Reader" (Der Vorleser)?','Bernhard Schlink',['Patrick Süskind','Daniel Kehlmann','Uwe Timm']),
('literatur','easy','Wer schrieb den Roman „Das Parfum“?','Patrick Süskind',['Bernhard Schlink','Daniel Kehlmann','Günter Grass'],'Who wrote the novel "Perfume: The Story of a Murderer"?','Patrick Süskind',['Bernhard Schlink','Daniel Kehlmann','Günter Grass']),
('literatur','easy','Wie heißt der Räuber in Otfried Preußlers bekanntem Kinderbuch?','Hotzenplotz',['Rumpelstilzchen','Rinaldo Rinaldini','Karl Moor'],"What is the name of the robber in Otfried Preußler's famous children's book?",'Hotzenplotz',['Rumpelstiltskin','Rinaldo Rinaldini','Karl Moor']),
('literatur','medium','Welches Werk enthält den Monolog „Habe nun, ach! Philosophie, Juristerei und Medizin …“?','Faust',['Die Räuber','Nathan der Weise','Woyzeck'],'Which work contains the monologue beginning "Habe nun, ach! Philosophie …"?','Faust',['The Robbers','Nathan the Wise','Woyzeck']),
('literatur','easy','Wer schrieb und zeichnete „Max und Moritz“?','Wilhelm Busch',['Heinrich Hoffmann','Erich Kästner','Heinrich Zille'],'Who wrote and illustrated "Max and Moritz"?','Wilhelm Busch',['Heinrich Hoffmann','Erich Kästner','Heinrich Zille']),
('literatur','medium','Welcher Dichter schrieb „Die Lore-Ley“ („Ich weiß nicht, was soll es bedeuten …“)?','Heinrich Heine',['Johann Wolfgang von Goethe','Joseph von Eichendorff','Friedrich Hölderlin'],'Which poet wrote "Die Lorelei" ("Ich weiß nicht, was soll es bedeuten …")?','Heinrich Heine',['Johann Wolfgang von Goethe','Joseph von Eichendorff','Friedrich Hölderlin']),
('essen','medium','Welche Stadt ist besonders für ihre Lebkuchen bekannt?','Nürnberg',['Köln','Dresden','Lübeck'],'Which German city is especially famous for its Lebkuchen (gingerbread)?','Nuremberg',['Cologne','Dresden','Lübeck']),
('essen','easy','Welche Hansestadt ist für ihr Marzipan berühmt?','Lübeck',['Bremen','Rostock','Kiel'],'Which Hanseatic city is famous for its marzipan?','Lübeck',['Bremen','Rostock','Kiel']),
('essen','easy','Aus welchem Land stammt der Käse Gouda?','Niederlande',['Belgien','Schweiz','Frankreich'],'Which country does Gouda cheese come from?','Netherlands',['Belgium','Switzerland','France']),
('essen','easy','Aus welchem Gemüse wird Sauerkraut hergestellt?','Weißkohl',['Rotkohl','Wirsing','Spinat'],'Which vegetable is sauerkraut made from?','White cabbage',['Red cabbage','Savoy cabbage','Spinach']),
('essen','medium','Aus welchem Teil der Pflanze wird Zimt gewonnen?','Rinde',['Blüte','Wurzel','Samen'],'Which part of the plant does cinnamon come from?','Bark',['Flower','Root','Seed']),
('essen','easy','Welches Weihnachtsgebäck ist besonders eng mit Dresden verbunden?','Stollen',['Panettone','Spekulatius','Baumkuchen'],'Which Christmas bake is especially associated with Dresden?','Stollen',['Panettone','Speculaas','Baumkuchen']),
('essen','medium','Welches alkoholische Getränk wird durch Vergären von Honig hergestellt?','Met',['Most','Cidre','Kwass'],'Which alcoholic drink is made by fermenting honey?','Mead',['Perry','Cider','Kvass']),
('essen','easy','Aus welchem Land stammt das Gericht Gulasch ursprünglich?','Ungarn',['Österreich','Tschechien','Polen'],'Which country does goulash originally come from?','Hungary',['Austria','Czech Republic','Poland']),
('technik','medium','Wer baute 1941 mit der Z3 den ersten funktionsfähigen programmgesteuerten Digitalrechner?','Konrad Zuse',['Alan Turing','John von Neumann','Charles Babbage'],'Who built the Z3 in 1941, the first working programmable digital computer?','Konrad Zuse',['Alan Turing','John von Neumann','Charles Babbage']),
('technik','easy','Wofür steht die Abkürzung „PDF“?','Portable Document Format',['Printable Data File','Public Document Format','Personal Digital File'],'What does the abbreviation "PDF" stand for?','Portable Document Format',['Printable Data File','Public Document Format','Personal Digital File']),
('technik','medium','Welche deutsche Forschungsorganisation entwickelte das MP3-Format maßgeblich?','Fraunhofer-Gesellschaft',['Max-Planck-Gesellschaft','Siemens','Deutsche Telekom'],'Which German research organisation played the leading role in developing the MP3 format?','Fraunhofer Society',['Max Planck Society','Siemens','Deutsche Telekom']),
('technik','medium','Wer meldete 1886 den ersten Motorwagen mit Verbrennungsmotor zum Patent an?','Carl Benz',['Gottlieb Daimler','Rudolf Diesel','Ferdinand Porsche'],'Who filed the 1886 patent for the first motor car powered by an internal combustion engine?','Carl Benz',['Gottlieb Daimler','Rudolf Diesel','Ferdinand Porsche']),
('technik','easy','Wofür steht die Abkürzung „HTTP“?','Hypertext Transfer Protocol',['High Transfer Text Protocol','Hyperlink Text Transmission Process','Host Transfer Type Protocol'],'What does "HTTP" stand for?','Hypertext Transfer Protocol',['High Transfer Text Protocol','Hyperlink Text Transmission Process','Host Transfer Type Protocol']),
('technik','medium','Wie viele Bit hat eine IPv4-Adresse?','32',['16','64','128'],'How many bits does an IPv4 address have?','32',['16','64','128']),
('technik','easy','Wie nennt man Schadsoftware, die Daten verschlüsselt und Lösegeld fordert?','Ransomware',['Spyware','Adware','Rootkit'],'What is malware called that encrypts data and demands a ransom?','Ransomware',['Spyware','Adware','Rootkit']),
('technik','easy','Wer veröffentlichte 1991 die erste Version des Linux-Kernels?','Linus Torvalds',['Richard Stallman','Dennis Ritchie','Ken Thompson'],'Who released the first version of the Linux kernel in 1991?','Linus Torvalds',['Richard Stallman','Dennis Ritchie','Ken Thompson']),
('politik','medium','Welches Organ wählt in Deutschland die Bundeskanzlerin bzw. den Bundeskanzler?','Bundestag',['Bundesrat','Bundesversammlung','Bundesregierung'],'Which body elects the Federal Chancellor of Germany?','Bundestag',['Bundesrat','Federal Convention','Federal Government']),
('politik','easy','Wie viele Stimmen hat jede Wählerin und jeder Wähler bei der Bundestagswahl?','Zwei',['Eine','Drei','Vier'],'How many votes does each voter cast in a German federal election?','Two',['One','Three','Four']),
('politik','easy','Wie hoch ist die Sperrklausel für Parteien bei der Bundestagswahl?','5 Prozent',['3 Prozent','4 Prozent','10 Prozent'],'What is the electoral threshold for parties in German federal elections?','5 percent',['3 percent','4 percent','10 percent']),
('politik','medium','Wie heißen die Verträge von 1957, mit denen die Europäische Wirtschaftsgemeinschaft gegründet wurde?','Römische Verträge',['Vertrag von Maastricht','Vertrag von Lissabon','Élysée-Vertrag'],'What are the 1957 treaties that founded the European Economic Community called?','Treaties of Rome',['Maastricht Treaty','Treaty of Lisbon','Élysée Treaty']),
('politik','medium','Welcher Vertrag von 1963 besiegelte die deutsch-französische Freundschaft?','Élysée-Vertrag',['Moskauer Vertrag','Römische Verträge','Vertrag von Nizza'],'Which 1963 treaty sealed Franco-German friendship?','Élysée Treaty',['Treaty of Moscow','Treaties of Rome','Treaty of Nice']),
('politik','medium','In welcher Stadt hat das Europäische Parlament seinen offiziellen Sitz?','Straßburg',['Brüssel','Luxemburg','Frankfurt am Main'],None,None,None),
('politik','easy','In welcher Stadt hat die Europäische Zentralbank ihren Sitz?','Frankfurt am Main',['Brüssel','Luxemburg','Paris'],'Where is the European Central Bank headquartered?','Frankfurt am Main',['Brussels','Luxembourg','Paris']),
('politik','medium','Wie viele ständige Mitglieder hat der UN-Sicherheitsrat?','Fünf',['Drei','Sieben','Zehn'],'How many permanent members does the UN Security Council have?','Five',['Three','Seven','Ten']),
('politik','easy','Welcher Artikel des Grundgesetzes beginnt mit „Die Würde des Menschen ist unantastbar“?','Artikel 1',['Artikel 3','Artikel 5','Artikel 20'],'Which article of the German Basic Law begins "Human dignity shall be inviolable"?','Article 1',['Article 3','Article 5','Article 20']),
('politik','medium','Ab welchem Alter darf man in Deutschland an der Bundestagswahl teilnehmen?','18 Jahre',['16 Jahre','17 Jahre','21 Jahre'],'From what age can people vote in German federal elections?','18',['16','17','21']),
]

import random, hashlib
def pick3(key, correct, pool):
    r = random.Random(int(hashlib.sha256(key.encode()).hexdigest()[:12], 16))
    cand = [p for p in pool if p[0] != correct[0] and p[1] != correct[1]]
    seen, out = set(), []
    r.shuffle(cand)
    for p in cand:
        if p[0] in seen: continue
        seen.add(p[0]); out.append(p)
        if len(out) == 3: break
    return out
# Olympische Spiele (Austragungsorte laut Wikipedia „Olympische Spiele“)
SUMMER = {1900:('Paris','Paris'),1908:('London','London'),1912:('Stockholm','Stockholm'),1920:('Antwerpen','Antwerp'),1928:('Amsterdam','Amsterdam'),
          1932:('Los Angeles','Los Angeles'),1936:('Berlin','Berlin'),1952:('Helsinki','Helsinki'),1956:('Melbourne','Melbourne'),1960:('Rom','Rome'),
          1964:('Tokio','Tokyo'),1968:('Mexiko-Stadt','Mexico City'),1972:('München','Munich'),1976:('Montreal','Montreal'),1980:('Moskau','Moscow'),
          1988:('Seoul','Seoul'),1992:('Barcelona','Barcelona'),1996:('Atlanta','Atlanta'),2000:('Sydney','Sydney'),2004:('Athen','Athens'),
          2008:('Peking','Beijing'),2016:('Rio de Janeiro','Rio de Janeiro'),2024:('Paris','Paris')}
WINTER = {1924:('Chamonix','Chamonix'),1928:('St. Moritz','St. Moritz'),1936:('Garmisch-Partenkirchen','Garmisch-Partenkirchen'),1952:('Oslo','Oslo'),
          1956:("Cortina d'Ampezzo","Cortina d'Ampezzo"),1964:('Innsbruck','Innsbruck'),1968:('Grenoble','Grenoble'),1972:('Sapporo','Sapporo'),
          1980:('Lake Placid','Lake Placid'),1984:('Sarajevo','Sarajevo'),1988:('Calgary','Calgary'),1992:('Albertville','Albertville'),
          1994:('Lillehammer','Lillehammer'),1998:('Nagano','Nagano'),2002:('Salt Lake City','Salt Lake City'),2006:('Turin','Turin'),
          2010:('Vancouver','Vancouver'),2014:('Sotschi','Sochi'),2018:('Pyeongchang','Pyeongchang'),2022:('Peking','Beijing')}
for games, de_kind, en_kind in ((SUMMER, 'Sommerspiele', 'Summer Olympics'), (WINTER, 'Winterspiele', 'Winter Olympics')):
    pool = [(v[1], v[0], v[1]) for v in games.values()]
    for y, (de, en) in games.items():
        if y == 1896: continue
        w = pick3(f'oly{y}{en_kind}', (en, de, en), pool)
        diff = 'easy' if y in (1972, 2000, 2008, 2016, 2024, 2006, 2018, 2022, 1936) else 'medium' if y >= 1960 else 'hard'
        Q.append(('sport', diff, f'In welcher Stadt fanden die Olympischen {de_kind} {y} statt?', de, [p[1] for p in w],
                  f'Which city hosted the {y} {en_kind}?', en, [p[2] for p in w]))
# Fußball-Weltmeisterschaften der Männer (Sieger und Gastgeber laut Wikipedia „Fußball-Weltmeisterschaft“)
C = {'URU':('Uruguay','Uruguay'),'ITA':('Italien','Italy'),'GER':('Deutschland','Germany'),'BRA':('Brasilien','Brazil'),'ENG':('England','England'),
     'ARG':('Argentinien','Argentina'),'FRA':('Frankreich','France'),'ESP':('Spanien','Spain'),'SUI':('Schweiz','Switzerland'),'SWE':('Schweden','Sweden'),
     'CHI':('Chile','Chile'),'MEX':('Mexiko','Mexico'),'USA':('USA','United States'),'RSA':('Südafrika','South Africa'),'RUS':('Russland','Russia'),
     'QAT':('Katar','Qatar'),'NED':('Niederlande','Netherlands'),'CRO':('Kroatien','Croatia')}
WC = {1930:('URU','URU'),1934:('ITA','ITA'),1938:('ITA','FRA'),1950:('URU','BRA'),1954:('GER','SUI'),1958:('BRA','SWE'),1962:('BRA','CHI'),
      1966:('ENG','ENG'),1970:('BRA','MEX'),1974:('GER','GER'),1978:('ARG','ARG'),1982:('ITA','ESP'),1986:('ARG','MEX'),1990:('GER','ITA'),
      1994:('BRA','USA'),1998:('FRA','FRA'),2002:('BRA',None),2006:('ITA','GER'),2010:('ESP','RSA'),2018:('FRA','RUS'),2022:('ARG','QAT')}
winners = [(k, *C[k]) for k in ('URU','ITA','GER','BRA','ENG','ARG','FRA','ESP','NED','CRO')]
hosts = [(k, *v) for k, v in C.items() if k not in ('NED', 'CRO')]
for y, (win, host) in WC.items():
    win_de = 'BR Deutschland' if win == 'GER' and y < 1991 else C[win][0]
    win_en = 'West Germany' if win == 'GER' and y < 1991 else C[win][1]
    w = pick3(f'wc{y}', (win, win_de, win_en), winners)
    Q.append(('sport', 'medium' if y >= 1974 else 'hard', f'Welche Nationalmannschaft gewann die Fußball-Weltmeisterschaft der Männer {y}?', win_de,
              [p[1] for p in w], f'Which national team won the {y} FIFA World Cup?', win_en, [p[2] for p in w]))
    if host and y not in (1934, 1966, 1978, 1998, 1930, 1974):  # Gastgeber = Sieger wäre zu nah an der Siegerfrage
        w = pick3(f'wch{y}', (host, *C[host]), hosts)
        Q.append(('sport', 'medium' if y >= 1974 else 'hard', f'In welchem Land fand die Fußball-Weltmeisterschaft der Männer {y} statt?', C[host][0],
                  [p[1] for p in w], f'Which country hosted the {y} FIFA World Cup?', C[host][1], [p[2] for p in w]))
# Unternehmen und Programmiersprachen
PEOPLE = [('Bill Gates','Microsoft'),('Steve Jobs','Apple'),('Jeff Bezos','Amazon'),('Mark Zuckerberg','Facebook'),('Larry Page','Google'),
          ('Ingvar Kamprad','IKEA'),('Adolf Dassler','Adidas'),('Rudolf Dassler','Puma'),('Ferdinand Porsche','Porsche'),('Werner von Siemens','Siemens'),
          ('Robert Bosch','Bosch'),('Henry Ford','Ford'),('Soichiro Honda','Honda'),('Enzo Ferrari','Ferrari'),('Reed Hastings','Netflix'),
          ('Hasso Plattner','SAP'),('Elon Musk','SpaceX'),('Jimmy Wales','Wikipedia'),('Walt Disney','The Walt Disney Company'),('Linus Torvalds','Linux')]
COMP = ['Microsoft','IKEA','Adidas','Puma','Netflix','Amazon','SpaceX']
for comp in COMP:
    who = next(p for p, c in PEOPLE if c == comp)
    pool = [(p, p, p) for p, c in PEOPLE if c != comp]
    w = pick3('co' + comp, (who, who, who), pool)
    founded = {'Microsoft': 'Wer gründete 1975 zusammen mit Paul Allen das Unternehmen Microsoft?', 'Puma': 'Wer gründete den Sportartikelhersteller Puma?',
               'Adidas': 'Wer gründete den Sportartikelhersteller Adidas?'}
    en = {'Microsoft': 'Who co-founded Microsoft with Paul Allen in 1975?', 'Puma': 'Who founded the sportswear company Puma?',
          'Adidas': 'Who founded the sportswear company Adidas?'}
    diff = 'easy' if comp in ('Microsoft', 'Amazon', 'Ford', 'IKEA', 'Ferrari') else 'medium'
    Q.append(('technik', diff, founded.get(comp, f'Wer gründete das Unternehmen {comp}?'), who, [p[1] for p in w],
              en.get(comp, f'Who founded {comp}?'), who, [p[2] for p in w]))
LANGS = [('C','Dennis Ritchie'),('C++','Bjarne Stroustrup'),('Java','James Gosling'),('Python','Guido van Rossum'),('JavaScript','Brendan Eich'),
         ('Ruby','Yukihiro Matsumoto'),('PHP','Rasmus Lerdorf'),('Pascal','Niklaus Wirth'),('Perl','Larry Wall'),('Lisp','John McCarthy')]
for lang, who in LANGS:
    pool = [(p, p, p) for l, p in LANGS if l != lang]
    w = pick3('pl' + lang, (who, who, who), pool)
    Q.append(('technik', 'medium' if lang in ('Python', 'C++', 'Java', 'C', 'JavaScript') else 'hard', f'Wer entwickelte die Programmiersprache {lang}?', who,
              [p[1] for p in w], f'Who created the programming language {lang}?', who, [p[2] for p in w]))

for lang, (iq, ia, iw) in (('de', (2, 3, 4)), ('en', (5, 6, 7))):
    qs = [{'category': q[0], 'text': q[iq], 'correct': q[ia], 'wrong': q[iw]} for q in Q if q[iq]]
    json.dump({'language': lang, 'source': 'OpenQuiz-Projekt (eigene Fragen, Fakten anhand Wikipedia geprüft)', 'license': 'CC BY-SA 4.0', 'questions': qs},
              open(f'{out}/{lang}-extra.json', 'w'), ensure_ascii=False, indent=1)
print(len(Q))
