"""Themen für compare_build.py. Einträge sind Titel der englischen Wikipedia; Namen, Jahre und Zahlen kommen aus Wikidata.

Jedes Thema ergibt höchstens eine Frage je Richtung, weil der Fragetext je Sprache eindeutig sein muss.
"""


def t(s):
    return s.split('|')


# Deutsche Schreibweise von Namen im Fragetext, wo sie vom englischen Titel abweicht
GERMAN = {'Fyodor Dostoevsky': 'Fjodor Dostojewski', 'Leo Tolstoy': 'Leo Tolstoi', 'Raphael': 'Raffael'}

# ---------------------------------------------------------------- Werke nach Urheber (erschien zuerst)
# (Titel, Name im Satz deutsch)
DIRECTORS = [(x, x) for x in t(
    'Steven Spielberg|Christopher Nolan|Quentin Tarantino|Alfred Hitchcock|Stanley Kubrick|Martin Scorsese|James Cameron|'
    'Ridley Scott|Tim Burton|Peter Jackson|David Fincher|Francis Ford Coppola|Clint Eastwood|Wes Anderson|Woody Allen|'
    'Billy Wilder|Robert Zemeckis|Roman Polanski|Hayao Miyazaki|David Lynch|Guy Ritchie|Roland Emmerich|Wolfgang Petersen|'
    'Wim Wenders|Fatih Akin|Pedro Almodóvar|Danny Boyle|Denis Villeneuve|Ang Lee|Charlie Chaplin|Ron Howard|Sergio Leone|'
    'Akira Kurosawa|Federico Fellini|Sam Mendes|Michael Haneke|Werner Herzog|Oliver Stone|Brian De Palma|Luc Besson')]
ACTORS = [(x, x) for x in t(
    'Tom Hanks|Leonardo DiCaprio|Brad Pitt|Johnny Depp|Julia Roberts|Meryl Streep|Tom Cruise|Arnold Schwarzenegger|'
    'Keanu Reeves|Harrison Ford|Will Smith|Sandra Bullock|Bruce Willis|Jim Carrey|Robin Williams')]
AUTHORS = [(x, GERMAN.get(x, x)) for x in t(
    'Thomas Mann|Hermann Hesse|Bertolt Brecht|Friedrich Schiller|Theodor Fontane|Erich Kästner|Heinrich Böll|Günter Grass|'
    'Stefan Zweig|Friedrich Dürrenmatt|Max Frisch|Charles Dickens|Mark Twain|Ernest Hemingway|John Steinbeck|George Orwell|'
    'Agatha Christie|Stephen King|J. R. R. Tolkien|Fyodor Dostoevsky|Leo Tolstoy|Jules Verne|Victor Hugo|Oscar Wilde|'
    'Virginia Woolf|Astrid Lindgren|Michael Ende|Dan Brown|John Grisham|Roald Dahl|Haruki Murakami|Gabriel García Márquez|'
    'Albert Camus|Jane Austen|Johann Wolfgang von Goethe|Arthur Conan Doyle|H. G. Wells|Cornelia Funke')]
ARTISTS = [
    ('The Beatles', 'den Beatles'), ('The Rolling Stones', 'den Rolling Stones'), ('Queen (band)', 'Queen'),
    ('Pink Floyd', 'Pink Floyd'), ('Led Zeppelin', 'Led Zeppelin'), ('AC/DC', 'AC/DC'), ('U2', 'U2'), ('Metallica', 'Metallica'),
    ('Coldplay', 'Coldplay'), ('Radiohead', 'Radiohead'), ('Depeche Mode', 'Depeche Mode'), ('ABBA', 'ABBA'),
    ('David Bowie', 'David Bowie'), ('Michael Jackson', 'Michael Jackson'), ('Madonna', 'Madonna'), ('Bob Dylan', 'Bob Dylan'),
    ('Elton John', 'Elton John'), ('Taylor Swift', 'Taylor Swift'), ('Rihanna', 'Rihanna'), ('Eminem', 'Eminem'),
    ('Linkin Park', 'Linkin Park'), ('Green Day', 'Green Day'), ('Red Hot Chili Peppers', 'den Red Hot Chili Peppers'),
    ('Die Toten Hosen', 'den Toten Hosen'), ('Die Ärzte', 'den Ärzten'), ('Rammstein', 'Rammstein'),
    ('Scorpions (band)', 'den Scorpions'), ('Iron Maiden', 'Iron Maiden'), ('Deep Purple', 'Deep Purple'),
    ('Bruce Springsteen', 'Bruce Springsteen'), ('Lady Gaga', 'Lady Gaga'), ('Oasis (band)', 'Oasis'), ('Bon Jovi', 'Bon Jovi'),
]
PAINTERS = [(x, GERMAN.get(x, x)) for x in t(
    'Vincent van Gogh|Claude Monet|Pablo Picasso|Rembrandt|Gustav Klimt|Salvador Dalí|Edvard Munch|Paul Cézanne|'
    'Pierre-Auguste Renoir|Caspar David Friedrich|Albrecht Dürer|Francisco Goya|Caravaggio|Peter Paul Rubens|Édouard Manet|'
    'Paul Gauguin|Raphael|Henri Matisse|Edgar Degas')]

# ---------------------------------------------------------------- Reihenfolge aus Listen
# (Kategorie, Jahres-Eigenschaft, (de zuerst, en first), (de zuletzt, en last) oder None, Titel)
ORDER = [
    ('geschichte', 'start:Q842606', ('Welcher dieser römischen Kaiser kam zuerst an die Macht?', 'Which of these Roman emperors came to power first?'),
     ('Welcher dieser römischen Kaiser kam zuletzt an die Macht?', 'Which of these Roman emperors came to power last?'),
     t('Augustus|Nero|Caligula|Trajan|Hadrian|Marcus Aurelius|Commodus|Caracalla|Diocletian|Constantine the Great|Vespasian|Claudius')),
    ('geschichte', 'start:Q19546', ('Welcher dieser Päpste trat sein Amt zuerst an?', 'Which of these popes took office first?'),
     ('Welcher dieser Päpste trat sein Amt zuletzt an?', 'Which of these popes took office last?'),
     t('Pope Pius IX|Pope Leo XIII|Pope Pius X|Pope Pius XII|Pope John XXIII|Pope Paul VI|Pope John Paul II|Pope Benedict XVI|Pope Francis')),
    ('geschichte', 'P580', ('Welcher dieser Kriege begann zuerst?', 'Which of these wars began first?'),
     ('Welcher dieser Kriege begann zuletzt?', 'Which of these wars began last?'),
     t("Hundred Years' War|Thirty Years' War|Seven Years' War|Crimean War|American Civil War|Franco-Prussian War|Korean War|"
       "Vietnam War|Gulf War|Spanish Civil War|Wars of the Roses|War of the Spanish Succession")),
    ('geschichte', 'P585', ('Welche dieser Schlachten fand zuerst statt?', 'Which of these battles took place first?'),
     ('Welche dieser Schlachten fand zuletzt statt?', 'Which of these battles took place last?'),
     t('Battle of Marathon|Battle of Cannae|Battle of the Teutoburg Forest|Battle of Hastings|Battle of Grunwald|'
       'Battle of Waterloo|Battle of Gettysburg|Battle of Stalingrad|Battle of Austerlitz|Battle of Leipzig|Battle of Trafalgar')),
    ('geschichte', 'P585', ('Welcher dieser Verträge wurde zuerst geschlossen?', 'Which of these treaties was concluded first?'),
     ('Welcher dieser Verträge wurde zuletzt geschlossen?', 'Which of these treaties was concluded last?'),
     t('Treaty of Verdun|Peace of Westphalia|Peace of Utrecht|Treaty of Versailles|Treaty of Tordesillas|Treaty of Rome|'
       'Maastricht Treaty|Treaty of Lisbon')),
    ('geschichte', 'P571', ('Welche dieser deutschen Universitäten wurde zuerst gegründet?', 'Which of these German universities was founded first?'),
     ('Welche dieser deutschen Universitäten wurde zuletzt gegründet?', 'Which of these German universities was founded last?'),
     t('Heidelberg University|University of Freiburg|University of Tübingen|University of Göttingen|Humboldt University of Berlin|'
       'University of Bonn|Leipzig University|University of Konstanz|Ruhr University Bochum|University of Würzburg')),
    ('geschichte', 'P571', ('Welche dieser US-amerikanischen Universitäten wurde zuerst gegründet?', 'Which of these US universities was founded first?'),
     None,
     t('Harvard University|Yale University|Princeton University|Stanford University|Massachusetts Institute of Technology|'
       'Columbia University|University of Chicago|Cornell University')),
    ('geschichte', 'P571', ('Welcher dieser Staaten in Afrika wurde zuerst unabhängig?', 'Which of these African countries became independent first?'),
     ('Welcher dieser Staaten in Afrika wurde zuletzt unabhängig?', 'Which of these African countries became independent last?'),
     t('Ghana|Kenya|Zimbabwe|Namibia|South Sudan|Eritrea|Mozambique|Botswana|Libya')),
    ('geschichte', 'P585,P580,P571', ('Welches dieser Ereignisse des Kalten Krieges begann zuerst?', 'Which of these Cold War events began first?'),
     ('Welches dieser Ereignisse des Kalten Krieges begann zuletzt?', 'Which of these Cold War events began last?'),
     t('Berlin Blockade|Korean War|Cuban Missile Crisis|Prague Spring|Soviet–Afghan War|Hungarian Revolution of 1956|Sputnik 1')),
    ('geschichte', 'P585,P580', ('Welche dieser Katastrophen ereignete sich zuerst?', 'Which of these disasters happened first?'),
     ('Welche dieser Katastrophen ereignete sich zuletzt?', 'Which of these disasters happened last?'),
     t('Sinking of the Titanic|Hindenburg disaster|Chernobyl disaster|Space Shuttle Challenger disaster|1906 San Francisco earthquake|'
       'Fukushima nuclear accident|1755 Lisbon earthquake|Great Fire of London')),
    ('geschichte', 'P580,P585', ('Welche dieser Revolutionen begann zuerst?', 'Which of these revolutions began first?'),
     ('Welche dieser Revolutionen begann zuletzt?', 'Which of these revolutions began last?'),
     t('French Revolution|American Revolution|Russian Revolution|Iranian Revolution|Glorious Revolution|Cuban Revolution|'
       'German revolutions of 1848–1849|Mexican Revolution|July Revolution|Carnation Revolution')),
    ('geschichte', 'P571,P1619', ('Welches dieser Bauwerke ist am ältesten?', 'Which of these structures is the oldest?'),
     ('Welches dieser Bauwerke ist am jüngsten?', 'Which of these structures is the newest?'),
     t('Great Pyramid of Giza|Colosseum|Hagia Sophia|Notre-Dame de Paris|Taj Mahal|Brandenburg Gate|Eiffel Tower|Parthenon|'
       'Pantheon, Rome|Sydney Opera House')),

    ('technik', 'P577,P571', ('Welche dieser Spielkonsolen von Nintendo erschien zuerst?', 'Which of these Nintendo consoles was released first?'),
     ('Welche dieser Spielkonsolen von Nintendo erschien zuletzt?', 'Which of these Nintendo consoles was released last?'),
     t('Nintendo Entertainment System|Game Boy|Super Nintendo Entertainment System|Nintendo 64|GameCube|Nintendo DS|Wii|Nintendo Switch|Wii U')),
    ('technik', 'P577,P571', ('Welche dieser Spielkonsolen erschien zuerst?', 'Which of these video game consoles was released first?'),
     ('Welche dieser Spielkonsolen erschien zuletzt?', 'Which of these video game consoles was released last?'),
     t('Atari 2600|Sega Genesis|PlayStation (console)|PlayStation 2|Xbox (console)|Xbox 360|PlayStation 4|Dreamcast|PlayStation 5')),
    ('technik', 'P571,P577', ('Welche dieser Programmiersprachen erschien zuerst?', 'Which of these programming languages appeared first?'),
     ('Welche dieser Programmiersprachen erschien zuletzt?', 'Which of these programming languages appeared last?'),
     t('Fortran|COBOL|BASIC|C (programming language)|C++|Python (programming language)|Java (programming language)|JavaScript|'
       'Rust (programming language)|Go (programming language)|Swift (programming language)|Pascal (programming language)')),
    ('technik', 'P571', ('Welcher dieser deutschen Autohersteller wurde zuerst gegründet?', 'Which of these German carmakers was founded first?'),
     None, t('Opel|BMW|Audi|Porsche|Volkswagen|Smart (marque)|Borgward')),
    ('technik', 'P571', ('Welcher dieser japanischen Fahrzeughersteller wurde zuerst gegründet?', 'Which of these Japanese vehicle makers was founded first?'),
     None, t('Toyota|Honda|Mazda|Nissan|Suzuki|Subaru|Lexus|Mitsubishi Motors')),
    ('technik', 'P571', ('Welche dieser Websites wurde zuerst gegründet?', 'Which of these websites was founded first?'),
     ('Welche dieser Websites wurde zuletzt gegründet?', 'Which of these websites was founded last?'),
     t('Amazon (company)|EBay|Google|Wikipedia|Facebook|YouTube|Twitter|Instagram|TikTok|LinkedIn|Reddit')),
    ('technik', 'P571', ('Welches dieser US-Technikunternehmen wurde zuerst gegründet?', 'Which of these US tech companies was founded first?'),
     ('Welches dieser US-Technikunternehmen wurde zuletzt gegründet?', 'Which of these US tech companies was founded last?'),
     t('IBM|Intel|Microsoft|Apple Inc.|Nvidia|Tesla, Inc.|Hewlett-Packard|Uber')),
    ('technik', 'P571', ('Welches dieser Elektronikunternehmen wurde zuerst gegründet?', 'Which of these electronics companies was founded first?'),
     None, t('Siemens|Sony|Samsung Electronics|Philips|Panasonic|Huawei|Xiaomi|Nokia')),
    ('technik', 'P571', ('Welche dieser Fluggesellschaften wurde zuerst gegründet?', 'Which of these airlines was founded first?'),
     None, t('KLM|Qantas|Lufthansa|Emirates (airline)|Ryanair|EasyJet|Air France|Qatar Airways')),

    ('wissenschaft', 'P575', ('Welches dieser Edelgase wurde zuerst entdeckt?', 'Which of these noble gases was discovered first?'),
     None, t('Helium|Neon|Argon|Krypton|Xenon|Radon')),
    ('wissenschaft', 'P575', ('Welches dieser Metalle wurde zuerst entdeckt?', 'Which of these metals was discovered first?'),
     ('Welches dieser Metalle wurde zuletzt entdeckt?', 'Which of these metals was discovered last?'),
     t('Uranium|Titanium|Aluminium|Magnesium|Radium|Cobalt|Nickel|Sodium|Lithium|Rhenium|Francium')),
    ('wissenschaft', 'P575', ('Welcher dieser Himmelskörper wurde zuerst entdeckt?', 'Which of these celestial bodies was discovered first?'),
     ('Welcher dieser Himmelskörper wurde zuletzt entdeckt?', 'Which of these celestial bodies was discovered last?'),
     t('Uranus|Neptune|Pluto|Ceres (dwarf planet)|Eris (dwarf planet)|Titan (moon)|Charon (moon)')),

    ('politik', 'start:Q4970706', ('Wer von diesen wurde zuerst deutscher Bundeskanzler?', 'Who of these became Chancellor of Germany first?'),
     ('Wer von diesen wurde zuletzt deutscher Bundeskanzler?', 'Who of these became Chancellor of Germany last?'),
     t('Konrad Adenauer|Ludwig Erhard|Kurt Georg Kiesinger|Willy Brandt|Helmut Schmidt|Helmut Kohl|Gerhard Schröder|Angela Merkel|Olaf Scholz|Friedrich Merz')),
    ('politik', 'start:Q25223', ('Wer von diesen wurde zuerst deutscher Bundespräsident?', 'Who of these became President of Germany first?'),
     ('Wer von diesen wurde zuletzt deutscher Bundespräsident?', 'Who of these became President of Germany last?'),
     t('Theodor Heuss|Heinrich Lübke|Gustav Heinemann|Walter Scheel|Karl Carstens|Richard von Weizsäcker|Roman Herzog|Johannes Rau|Horst Köhler|Frank-Walter Steinmeier')),
    ('politik', 'start:Q11696', ('Wer von diesen wurde zuerst US-Präsident?', 'Who of these became US president first?'),
     ('Wer von diesen wurde zuletzt US-Präsident?', 'Who of these became US president last?'),
     t('George Washington|Thomas Jefferson|Abraham Lincoln|Ulysses S. Grant|Theodore Roosevelt|Woodrow Wilson|Franklin D. Roosevelt|'
       'Dwight D. Eisenhower|John F. Kennedy|Richard Nixon|Ronald Reagan|Bill Clinton|Barack Obama')),
    ('politik', 'start:Q14211', ('Wer von diesen wurde zuerst britischer Premierminister?', 'Who of these became British prime minister first?'),
     ('Wer von diesen wurde zuletzt britischer Premierminister?', 'Who of these became British prime minister last?'),
     t('Benjamin Disraeli|William Ewart Gladstone|David Lloyd George|Winston Churchill|Clement Attlee|Harold Wilson|Margaret Thatcher|'
       'John Major|Tony Blair|David Cameron|Boris Johnson')),
    ('politik', 'start:Q191954', ('Wer von diesen wurde zuerst französischer Staatspräsident?', 'Who of these became President of France first?'),
     ('Wer von diesen wurde zuletzt französischer Staatspräsident?', 'Who of these became President of France last?'),
     t("Charles de Gaulle|Georges Pompidou|Valéry Giscard d'Estaing|François Mitterrand|Jacques Chirac|Nicolas Sarkozy|François Hollande|Emmanuel Macron")),
    ('politik', 'start:Q81066', ('Wer von diesen wurde zuerst UN-Generalsekretär?', 'Who of these became UN Secretary-General first?'),
     ('Wer von diesen wurde zuletzt UN-Generalsekretär?', 'Who of these became UN Secretary-General last?'),
     t('Trygve Lie|Dag Hammarskjöld|U Thant|Kurt Waldheim|Javier Pérez de Cuéllar|Boutros Boutros-Ghali|Kofi Annan|Ban Ki-moon|António Guterres')),
    ('politik', 'member:Q458', ('Welches dieser Länder trat zuerst der EU oder ihren Vorläufern bei?', 'Which of these countries joined the EU or its predecessors first?'),
     ('Welches dieser Länder trat zuletzt der EU oder ihren Vorläufern bei?', 'Which of these countries joined the EU or its predecessors last?'),
     t('Spain|Austria|Sweden|Poland|Greece|Portugal|Finland|Romania|Croatia|Denmark|Republic of Ireland|Hungary|Bulgaria')),
    ('politik', 'member:Q7184', ('Welches dieser Länder trat zuerst der NATO bei?', 'Which of these countries joined NATO first?'),
     ('Welches dieser Länder trat zuletzt der NATO bei?', 'Which of these countries joined NATO last?'),
     t('Turkey|Greece|Spain|Poland|Hungary|Estonia|Albania|Finland|Sweden|Montenegro|North Macedonia|Norway')),

    ('sport', 'P571', ('Welcher dieser deutschen Fußballvereine wurde zuerst gegründet?', 'Which of these German football clubs was founded first?'),
     ('Welcher dieser deutschen Fußballvereine wurde zuletzt gegründet?', 'Which of these German football clubs was founded last?'),
     t('FC Bayern Munich|Borussia Dortmund|FC Schalke 04|Hamburger SV|SV Werder Bremen|1. FC Köln|RB Leipzig|Bayer 04 Leverkusen|VfB Stuttgart|Eintracht Frankfurt')),
    ('sport', 'P571', ('Welcher dieser englischen Fußballvereine wurde zuerst gegründet?', 'Which of these English football clubs was founded first?'),
     None, t('Arsenal F.C.|Manchester United F.C.|Liverpool F.C.|Chelsea F.C.|Manchester City F.C.|Tottenham Hotspur F.C.|Aston Villa F.C.|Leeds United F.C.')),
    ('sport', 'P571', ('Welcher dieser italienischen Fußballvereine wurde zuerst gegründet?', 'Which of these Italian football clubs was founded first?'),
     None, t('Juventus FC|AC Milan|Inter Milan|AS Roma|SSC Napoli|SS Lazio|ACF Fiorentina|Genoa CFC')),
    ('sport', 'P571', ('Welcher dieser spanischen Fußballvereine wurde zuerst gegründet?', 'Which of these Spanish football clubs was founded first?'),
     None, t('FC Barcelona|Real Madrid CF|Atlético Madrid|Athletic Bilbao|Sevilla FC|Valencia CF|Villarreal CF')),
    ('sport', 'P571', ('Welcher dieser französischen Fußballvereine wurde zuerst gegründet?', 'Which of these French football clubs was founded first?'),
     None, t('Paris Saint-Germain FC|Olympique de Marseille|Olympique Lyonnais|AS Monaco FC|Lille OSC|AS Saint-Étienne|Le Havre AC')),
    ('sport', 'P571', ('Welcher dieser österreichischen Fußballvereine wurde zuerst gegründet?', 'Which of these Austrian football clubs was founded first?'),
     None, t('SK Rapid Wien|FK Austria Wien|FC Red Bull Salzburg|SK Sturm Graz|LASK|First Vienna FC')),
    ('sport', 'P571', ('Welcher dieser Fußballvereine aus Südamerika wurde zuerst gegründet?', 'Which of these South American football clubs was founded first?'),
     None, t('Boca Juniors|Club Atlético River Plate|Santos FC|CR Flamengo|SC Corinthians Paulista|São Paulo FC|SE Palmeiras')),
    ('sport', 'P1619,P571', ('Welche dieser Formel-1-Rennstrecken wurde zuerst eröffnet?', 'Which of these Formula One circuits opened first?'),
     ('Welche dieser Formel-1-Rennstrecken wurde zuletzt eröffnet?', 'Which of these Formula One circuits opened last?'),
     t('Monza Circuit|Silverstone Circuit|Circuit de Spa-Francorchamps|Suzuka Circuit|Hockenheimring|Red Bull Ring|'
       'Bahrain International Circuit|Yas Marina Circuit|Circuit of the Americas|Interlagos Circuit')),
    ('sport', 'P571', ('Welches dieser Sportereignisse gibt es am längsten?', 'Which of these sporting events has existed the longest?'),
     None, t("Tour de France|Giro d'Italia|The Boat Race|UEFA Champions League|Super Bowl|FIFA World Cup|Wimbledon Championships|Ryder Cup")),
    ('sport', 'P571', ('Welcher dieser Sportverbände wurde zuerst gegründet?', 'Which of these sports federations was founded first?'),
     None, t('FIFA|UEFA|International Olympic Committee|The Football Association|German Football Association|National Basketball Association|World Aquatics')),
]

# ---------------------------------------------------------------- Schätzen
# Berge: Titel -> Name im deutschen Satz („Wie hoch ist …“)
MOUNTAINS = [
    ('Zugspitze', 'die Zugspitze', 'the Zugspitze'), ('Matterhorn', 'das Matterhorn', 'the Matterhorn'), ('Mont Blanc', 'der Mont Blanc', 'Mont Blanc'),
    ('K2', 'der K2', 'K2'), ('Mount Kilimanjaro', 'der Kilimandscharo', 'Mount Kilimanjaro'), ('Denali', 'der Denali', 'Denali'),
    ('Aconcagua', 'der Aconcagua', 'Aconcagua'), ('Mount Elbrus', 'der Elbrus', 'Mount Elbrus'), ('Grossglockner', 'der Großglockner', 'the Grossglockner'),
    ('Eiger', 'der Eiger', 'the Eiger'), ('Mount Fuji', 'der Fuji', 'Mount Fuji'), ('Mount Vesuvius', 'der Vesuv', 'Mount Vesuvius'),
    ('Brocken', 'der Brocken', 'the Brocken'), ('Feldberg (Black Forest)', 'der Feldberg im Schwarzwald', 'the Feldberg in the Black Forest'),
    ('Watzmann', 'der Watzmann', 'the Watzmann'), ('Mount Olympus', 'der Olymp', 'Mount Olympus'), ('Table Mountain', 'der Tafelberg in Kapstadt', 'Table Mountain'),
    ('Ben Nevis', 'der Ben Nevis', 'Ben Nevis'), ('Mount Kosciuszko', 'der Mount Kosciuszko', 'Mount Kosciuszko'), ('Aoraki / Mount Cook', 'der Mount Cook', 'Mount Cook'),
    ('Nanga Parbat', 'der Nanga Parbat', 'Nanga Parbat'), ('Teide', 'der Teide auf Teneriffa', 'Mount Teide on Tenerife'),
    ('Mount Ararat', 'der Ararat', 'Mount Ararat'), ('Säntis', 'der Säntis', 'the Säntis'), ('Mount Kenya', 'der Mount Kenya', 'Mount Kenya'),
    ('Popocatépetl', 'der Popocatépetl', 'Popocatépetl'), ('Triglav', 'der Triglav', 'Triglav'), ('Fichtelberg', 'der Fichtelberg', 'the Fichtelberg'),
]
RIVERS = [
    ('Rhine', 'der Rhein', 'the Rhine'), ('Danube', 'die Donau', 'the Danube'), ('Elbe', 'die Elbe', 'the Elbe'), ('Nile', 'der Nil', 'the Nile'),
    ('Mississippi River', 'der Mississippi', 'the Mississippi River'), ('Volga', 'die Wolga', 'the Volga'), ('Yangtze', 'der Jangtse', 'the Yangtze'),
    ('River Thames', 'die Themse', 'the River Thames'), ('Seine', 'die Seine', 'the Seine'), ('Loire', 'die Loire', 'the Loire'),
    ('Weser', 'die Weser', 'the Weser'), ('Po (river)', 'der Po', 'the Po'),
]
# Einwohner 2024: (Titel, Name nach „hatte“ deutsch, englisch)
PEOPLE = [(x, de, en) for x, de, en in [
    ('Iceland', 'Island', 'Iceland'), ('Luxembourg', 'Luxemburg', 'Luxembourg'), ('Malta', 'Malta', 'Malta'), ('Switzerland', 'die Schweiz', 'Switzerland'),
    ('Austria', 'Österreich', 'Austria'), ('Norway', 'Norwegen', 'Norway'), ('Sweden', 'Schweden', 'Sweden'), ('Netherlands', 'die Niederlande', 'the Netherlands'),
    ('Australia', 'Australien', 'Australia'), ('Canada', 'Kanada', 'Canada'), ('Japan', 'Japan', 'Japan'), ('Egypt', 'Ägypten', 'Egypt'),
    ('Mexico', 'Mexiko', 'Mexico'), ('Poland', 'Polen', 'Poland'), ('Germany', 'Deutschland', 'Germany'), ('Berlin', 'Berlin', 'Berlin'),
    ('Hamburg', 'Hamburg', 'Hamburg'), ('Munich', 'München', 'Munich'), ('Cologne', 'Köln', 'Cologne'), ('Vienna', 'Wien', 'Vienna'),
    ('Zurich', 'Zürich', 'Zurich'), ('Estonia', 'Estland', 'Estonia'), ('New Zealand', 'Neuseeland', 'New Zealand'), ('Portugal', 'Portugal', 'Portugal'),
]]
# Fläche: (Titel, Name im deutschen Satz, englisch)
AREAS = [
    ('Germany', 'Deutschland', 'Germany'), ('Iceland', 'Island', 'Iceland'), ('Switzerland', 'die Schweiz', 'Switzerland'),
    ('Australia', 'Australien', 'Australia'), ('Brazil', 'Brasilien', 'Brazil'), ('Lake Constance', 'der Bodensee', 'Lake Constance'),
    ('Sicily', 'Sizilien', 'Sicily'), ('Greenland', 'Grönland', 'Greenland'), ('Mallorca', 'Mallorca', 'Mallorca'), ('Bavaria', 'Bayern', 'Bavaria'),
]
# Bauwerke: (Titel, Name im deutschen Satz, englisch)
TOWERS = [
    ('Eiffel Tower', 'der Eiffelturm', 'the Eiffel Tower'), ('Fernsehturm Berlin', 'der Berliner Fernsehturm', 'the Berlin TV Tower'),
    ('Cologne Cathedral', 'der Kölner Dom', 'Cologne Cathedral'), ('Ulm Minster', 'das Ulmer Münster', 'Ulm Minster'),
    ('CN Tower', 'der CN Tower in Toronto', 'the CN Tower in Toronto'), 
    ('Tokyo Skytree', 'der Tokyo Skytree', 'the Tokyo Skytree'), ('Shanghai Tower', 'der Shanghai Tower', 'the Shanghai Tower'),
    ('Washington Monument', 'das Washington Monument', 'the Washington Monument'), ('Gateway Arch', 'der Gateway Arch in St. Louis', 'the Gateway Arch in St. Louis'),
    ('Space Needle', 'die Space Needle in Seattle', 'the Space Needle in Seattle'), ('Olympiaturm', 'der Münchner Olympiaturm', 'the Olympic Tower in Munich'),
    ('Petronas Towers', 'einer der Petronas Towers', 'one of the Petronas Towers'),
    ('Taipei 101', 'der Taipei 101', 'Taipei 101'), ('Willis Tower', 'der Willis Tower in Chicago', 'the Willis Tower in Chicago'),
    ('Great Pyramid of Giza', 'die Cheops-Pyramide heute', 'the Great Pyramid of Giza today'), ('Fernsehturm Stuttgart', 'der Stuttgarter Fernsehturm', 'the Stuttgart TV Tower'),
    ('Commerzbank Tower', 'der Commerzbank Tower in Frankfurt', 'the Commerzbank Tower in Frankfurt'),
    ('Ostankino Tower', 'der Fernsehturm Ostankino in Moskau', 'the Ostankino Tower in Moscow'), ('Canton Tower', 'der Canton Tower in Guangzhou', 'the Canton Tower in Guangzhou'),
]
# Schmelzpunkte: (Titel, „schmilzt …“ deutsch, englisch)
MELTING = [
    ('Iron', 'Eisen', 'iron'), ('Gold', 'Gold', 'gold'), ('Copper', 'Kupfer', 'copper'), ('Aluminium', 'Aluminium', 'aluminium'),
    ('Lead', 'Blei', 'lead'), ('Silver', 'Silber', 'silver'), ('Titanium', 'Titan', 'titanium'), ('Tungsten', 'Wolfram', 'tungsten'),
    ('Tin', 'Zinn', 'tin'), ('Zinc', 'Zink', 'zinc'), ('Platinum', 'Platin', 'platinum'), ('Nickel', 'Nickel', 'nickel'),
]
PLANETS = [
    ('Mercury (planet)', 'der Merkur', 'Mercury'), ('Venus', 'die Venus', 'Venus'), ('Mars', 'der Mars', 'Mars'), ('Jupiter', 'der Jupiter', 'Jupiter'),
    ('Saturn', 'der Saturn', 'Saturn'), ('Uranus', 'der Uranus', 'Uranus'), ('Neptune', 'der Neptun', 'Neptune'), ('Moon', 'der Mond', 'the Moon'),
]
# Jahre: (Kategorie, Jahres-Eigenschaft, Titel, deutsche Frage, englische Frage)
YEARS = [
    ('geschichte', 'P571', 'Heidelberg University', 'In welchem Jahr wurde die Universität Heidelberg gegründet?', 'In which year was Heidelberg University founded?'),
    ('geschichte', 'P571', 'University of Freiburg', 'In welchem Jahr wurde die Universität Freiburg gegründet?', 'In which year was the University of Freiburg founded?'),
    ('geschichte', 'P571', 'University of Göttingen', 'In welchem Jahr wurde die Universität Göttingen gegründet?', 'In which year was the University of Göttingen founded?'),
    ('geschichte', 'P571', 'University of Vienna', 'In welchem Jahr wurde die Universität Wien gegründet?', 'In which year was the University of Vienna founded?'),
    ('geschichte', 'P571', 'Harvard University', 'In welchem Jahr wurde die Harvard University gegründet?', 'In which year was Harvard University founded?'),
    ('geschichte', 'P571', 'Charles University', 'In welchem Jahr wurde die Karls-Universität in Prag gegründet?', 'In which year was Charles University in Prague founded?'),
    ('geschichte', 'P571', 'University of Basel', 'In welchem Jahr wurde die Universität Basel gegründet?', 'In which year was the University of Basel founded?'),
    ('geschichte', 'P585', 'Battle of Hastings', 'In welchem Jahr fand die Schlacht bei Hastings statt?', 'In which year was the Battle of Hastings fought?'),
    ('geschichte', 'P585', 'Battle of Marathon', 'In welchem Jahr vor Christus fand die Schlacht bei Marathon statt?', 'In which year BC was the Battle of Marathon fought?'),
    ('geschichte', 'P585', 'Battle of Grunwald', 'In welchem Jahr besiegten Polen und Litauen den Deutschen Orden bei Tannenberg?', 'In which year did Poland and Lithuania defeat the Teutonic Order at Grunwald?'),
    ('geschichte', 'P585', 'Battle of Austerlitz', 'In welchem Jahr fand die Schlacht bei Austerlitz statt?', 'In which year was the Battle of Austerlitz fought?'),
    ('geschichte', 'P585', 'Treaty of Verdun', 'In welchem Jahr teilte der Vertrag von Verdun das Frankenreich?', 'In which year did the Treaty of Verdun divide the Frankish Empire?'),
    ('geschichte', 'P585', 'Treaty of Tordesillas', 'In welchem Jahr teilten Spanien und Portugal im Vertrag von Tordesillas die Welt auf?', 'In which year did Spain and Portugal divide the world in the Treaty of Tordesillas?'),
    ('geschichte', 'P585', 'Peace of Augsburg', 'In welchem Jahr wurde der Augsburger Religionsfrieden geschlossen?', 'In which year was the Peace of Augsburg concluded?'),
    ('geschichte', 'P585', 'Diet of Worms', 'In welchem Jahr stand Martin Luther vor dem Reichstag zu Worms?', 'In which year did Martin Luther appear before the Diet of Worms?'),
    ('geschichte', 'P585', 'Defenestrations of Prague', None, None),
    ('geschichte', 'P585,P580', 'Great Fire of London', 'In welchem Jahr zerstörte der Große Brand weite Teile Londons?', 'In which year did the Great Fire destroy much of London?'),
    ('geschichte', 'P585', '1755 Lisbon earthquake', 'In welchem Jahr zerstörte ein großes Erdbeben Lissabon?', 'In which year did a great earthquake destroy Lisbon?'),
    ('geschichte', 'P571', 'Hanseatic League', None, None),
    ('geschichte', 'P585', 'Boston Tea Party', 'In welchem Jahr fand die Boston Tea Party statt?', 'In which year did the Boston Tea Party take place?'),
    ('geschichte', 'P585', 'Storming of the Bastille', 'In welchem Jahr wurde die Bastille gestürmt?', 'In which year was the Bastille stormed?'),
    ('geschichte', 'P585', 'Congress of Berlin', 'In welchem Jahr fand der Berliner Kongress unter Bismarcks Vorsitz statt?', 'In which year did the Congress of Berlin meet under Bismarck?'),

    ('kunst', 'P1619,P571', 'Brandenburg Gate', 'In welchem Jahr wurde das Brandenburger Tor fertiggestellt?', 'In which year was the Brandenburg Gate completed?'),
    ('kunst', 'P1619,P571', 'Statue of Liberty', 'In welchem Jahr wurde die Freiheitsstatue eingeweiht?', 'In which year was the Statue of Liberty dedicated?'),
    ('kunst', 'P1619,P571', 'Sydney Opera House', 'In welchem Jahr wurde das Opernhaus von Sydney eröffnet?', 'In which year was the Sydney Opera House opened?'),
    ('kunst', 'P1619,P571', 'Christ the Redeemer (statue)', 'In welchem Jahr wurde die Christusstatue von Rio de Janeiro eingeweiht?', 'In which year was the Christ the Redeemer statue in Rio de Janeiro inaugurated?'),
    ('kunst', 'P1619', 'Elbphilharmonie', 'In welchem Jahr wurde die Elbphilharmonie in Hamburg eröffnet?', 'In which year did the Elbphilharmonie in Hamburg open?'),
    ('kunst', 'P1619,P571', 'Tower Bridge', 'In welchem Jahr wurde die Tower Bridge in London eröffnet?', 'In which year was Tower Bridge in London opened?'),
    ('kunst', 'P1619,P571', 'Golden Gate Bridge', 'In welchem Jahr wurde die Golden Gate Bridge eröffnet?', 'In which year was the Golden Gate Bridge opened?'),
    ('kunst', 'P571', 'The Night Watch', 'In welchem Jahr vollendete Rembrandt „Die Nachtwache“?', 'In which year did Rembrandt complete "The Night Watch"?'),
    ('kunst', 'P571', 'Guernica (Picasso)', 'In welchem Jahr malte Picasso „Guernica“?', 'In which year did Picasso paint "Guernica"?'),
    ('kunst', 'P571', 'Liberty Leading the People', 'In welchem Jahr malte Delacroix „Die Freiheit führt das Volk“?', 'In which year did Delacroix paint "Liberty Leading the People"?'),
    ('kunst', 'P571', 'The Starry Night', 'In welchem Jahr malte Vincent van Gogh die „Sternennacht“?', 'In which year did Vincent van Gogh paint "The Starry Night"?'),
    ('kunst', 'P571', 'Impression, Sunrise', 'In welchem Jahr malte Monet „Impression, Sonnenaufgang“?', 'In which year did Monet paint "Impression, Sunrise"?'),

    ('sport', 'P571', 'FC Bayern Munich', 'In welchem Jahr wurde der FC Bayern München gegründet?', 'In which year was FC Bayern Munich founded?'),
    ('sport', 'P571', 'Borussia Dortmund', 'In welchem Jahr wurde Borussia Dortmund gegründet?', 'In which year was Borussia Dortmund founded?'),
    ('sport', 'P571', 'FC Schalke 04', 'In welchem Jahr wurde der Vorgängerverein des FC Schalke gegründet?', 'In which year was the predecessor of FC Schalke founded?'),
    ('sport', 'P571', 'Hamburger SV', None, None),
    ('sport', 'P571', '1. FC Köln', 'In welchem Jahr wurde der 1. FC Köln gegründet?', 'In which year was 1. FC Köln founded?'),
    ('sport', 'P571', 'FC Barcelona', 'In welchem Jahr wurde der FC Barcelona gegründet?', 'In which year was FC Barcelona founded?'),
    ('sport', 'P571', 'Real Madrid CF', 'In welchem Jahr wurde Real Madrid gegründet?', 'In which year was Real Madrid founded?'),
    ('sport', 'P571', 'Juventus FC', 'In welchem Jahr wurde Juventus Turin gegründet?', 'In which year was Juventus founded?'),
    ('sport', 'P571', 'Liverpool F.C.', 'In welchem Jahr wurde der FC Liverpool gegründet?', 'In which year was Liverpool FC founded?'),
    ('sport', 'P571', 'FIFA', 'In welchem Jahr wurde die FIFA gegründet?', 'In which year was FIFA founded?'),
    ('sport', 'P571', 'UEFA', 'In welchem Jahr wurde die UEFA gegründet?', 'In which year was UEFA founded?'),
    ('sport', 'P571', 'German Football Association', 'In welchem Jahr wurde der Deutsche Fußball-Bund gegründet?', 'In which year was the German Football Association founded?'),
    ('sport', 'P571', "Tour de France", 'In welchem Jahr fand die erste Tour de France statt?', 'In which year was the first Tour de France held?'),
    ('sport', 'P571', "Giro d'Italia", 'In welchem Jahr fand der erste Giro d’Italia statt?', 'In which year was the first Giro d\'Italia held?'),
    ('sport', 'P1619,P571', 'Monza Circuit', 'In welchem Jahr wurde die Rennstrecke von Monza eröffnet?', 'In which year did the Monza racing circuit open?'),
    ('sport', 'P1619,P571', 'Nürburgring', 'In welchem Jahr wurde der Nürburgring eröffnet?', 'In which year did the Nürburgring open?'),
]

# ---------------------------------------------------------------- höher oder tiefer
EUROPE = t('Russia|Germany|France|United Kingdom|Italy|Spain|Poland|Romania|Netherlands|Belgium|Sweden|Czech Republic|Greece|Portugal|'
           'Hungary|Austria|Switzerland|Bulgaria|Denmark|Finland|Norway|Slovakia|Republic of Ireland|Croatia|Lithuania|Slovenia|Latvia|'
           'Estonia|Luxembourg|Montenegro|Malta|Iceland|Albania|Serbia|Ukraine')
ASIA = t('China|India|Indonesia|Pakistan|Bangladesh|Japan|Philippines|Vietnam|Iran|Turkey|Thailand|South Korea|Iraq|Saudi Arabia|'
         'Uzbekistan|Malaysia|Nepal|Sri Lanka|Kazakhstan|Mongolia|Jordan|Israel|Laos|Cambodia|Bhutan|Qatar|Singapore|Kuwait|Oman')
AFRICA = t('Nigeria|Ethiopia|Egypt|Democratic Republic of the Congo|Tanzania|South Africa|Kenya|Uganda|Sudan|Algeria|Morocco|Angola|'
           'Ghana|Mozambique|Madagascar|Cameroon|Niger|Mali|Chad|Senegal|Namibia|Botswana|Tunisia|Libya|Rwanda|Mauritius|The Gambia')
SOUTH_AMERICA = t('Brazil|Colombia|Argentina|Peru|Venezuela|Chile|Ecuador|Bolivia|Paraguay|Uruguay|Guyana|Suriname')
NORTH_AMERICA = t('United States|Mexico|Canada|Guatemala|Haiti|Cuba|Dominican Republic|Honduras|Nicaragua|El Salvador|Costa Rica|Panama|'
                  'Jamaica|Trinidad and Tobago|Belize|The Bahamas|Barbados')
STATES = t('Bavaria|Lower Saxony|Baden-Württemberg|North Rhine-Westphalia|Brandenburg|Mecklenburg-Vorpommern|Hesse|Saxony-Anhalt|'
           'Rhineland-Palatinate|Saxony|Thuringia|Schleswig-Holstein|Saarland|Berlin|Hamburg|Bremen (state)')
CITIES_DE = t('Berlin|Hamburg|Munich|Cologne|Frankfurt|Stuttgart|Düsseldorf|Leipzig|Dortmund|Essen|Bremen|Dresden|Hanover|Nuremberg|Bonn|Mannheim|Freiburg im Breisgau|Kiel')

# (Kategorie, Größe, kleinstes statt größtes?, deutsche Frage, englische Frage, Titel)
HIGHER = []
for region_de, region_en, titles in [('in Europa', 'European', EUROPE), ('in Asien', 'Asian', ASIA), ('in Afrika', 'African', AFRICA),
                                     ('in Südamerika', 'South American', SOUTH_AMERICA), ('in Nord- und Mittelamerika', 'North or Central American', NORTH_AMERICA)]:
    HIGHER += [
        ('geografie', 'area', False, f'Welches dieser Länder {region_de} hat die größte Fläche?', f'Which of these {region_en} countries is the largest by area?', titles),
        ('geografie', 'area', True, f'Welches dieser Länder {region_de} hat die kleinste Fläche?', f'Which of these {region_en} countries is the smallest by area?', titles),
        ('geografie', 'people', False, f'Welches dieser Länder {region_de} hatte 2024 die meisten Einwohner?', f'Which of these {region_en} countries had the largest population in 2024?', titles),
        ('geografie', 'people', True, f'Welches dieser Länder {region_de} hatte 2024 die wenigsten Einwohner?', f'Which of these {region_en} countries had the smallest population in 2024?', titles),
    ]
HIGHER += [
    ('geografie', 'area', False, 'Welches dieser deutschen Bundesländer hat die größte Fläche?', 'Which of these German states is the largest by area?', STATES),
    ('geografie', 'area', True, 'Welches dieser deutschen Bundesländer hat die kleinste Fläche?', 'Which of these German states is the smallest by area?', STATES),
    ('geografie', 'people', False, 'Welches dieser deutschen Bundesländer hatte 2024 die meisten Einwohner?', 'Which of these German states had the largest population in 2024?', STATES),
    ('geografie', 'people', True, 'Welches dieser deutschen Bundesländer hatte 2024 die wenigsten Einwohner?', 'Which of these German states had the smallest population in 2024?', STATES),
    ('geografie', 'people', False, 'Welche dieser deutschen Städte hatte 2024 die meisten Einwohner?', 'Which of these German cities had the largest population in 2024?', CITIES_DE),
    ('geografie', 'people', True, 'Welche dieser deutschen Städte hatte 2024 die wenigsten Einwohner?', 'Which of these German cities had the smallest population in 2024?', CITIES_DE),
    ('geografie', 'elevation', False, 'Welcher dieser Berge in den Alpen ist der höchste?', 'Which of these Alpine peaks is the highest?',
     t('Mont Blanc|Matterhorn|Zugspitze|Grossglockner|Eiger|Säntis|Watzmann|Triglav|Wildspitze|Ortler')),
    ('geografie', 'elevation', False, 'Welcher dieser Berge in Deutschland ist der höchste?', 'Which of these mountains in Germany is the highest?',
     t('Zugspitze|Watzmann|Brocken|Feldberg (Black Forest)|Großer Arber|Fichtelberg|Wasserkuppe|Großer Feldberg|Schneeberg (Fichtel Mountains)')),
    ('geografie', 'elevation', False, 'Welcher dieser Vulkane ist der höchste?', 'Which of these volcanoes is the highest?',
     t('Mount Kilimanjaro|Mount Elbrus|Mount Fuji|Mount Vesuvius|Teide|Popocatépetl|Mount Ararat|Cotopaxi|Stromboli|Mount St. Helens')),
    ('geografie', 'length', False, 'Welcher dieser Flüsse in Europa ist der längste?', 'Which of these European rivers is the longest?',
     t('Volga|Danube|Rhine|Elbe|Loire|River Thames|Seine|Po (river)|Weser|Tagus|Vistula|Dnieper')),
    ('geografie', 'area', False, 'Welche dieser Inseln im Mittelmeer ist die größte?', 'Which of these Mediterranean islands is the largest?',
     t('Sicily|Sardinia|Cyprus|Corsica|Crete|Mallorca|Malta (island)|Rhodes|Menorca|Ibiza|Elba')),
    ('geografie', 'area', False, 'Welcher dieser Seen hat die größte Fläche?', 'Which of these lakes has the largest area?',
     t('Lake Superior|Lake Victoria|Lake Baikal|Lake Constance|Lake Geneva|Lake Ladoga|Lake Tanganyika|Lake Garda|Lake Balaton|Müritz|Lake Michigan')),

    ('technik', 'height', False, 'Welcher dieser Türme und Bauwerke in Deutschland ist am höchsten?', 'Which of these structures in Germany is the tallest?',
     t('Fernsehturm Berlin|Cologne Cathedral|Ulm Minster|Olympiaturm|Fernsehturm Stuttgart|Commerzbank Tower|Europaturm|Brandenburg Gate')),
    ('technik', 'height', False, 'Welcher dieser Wolkenkratzer war 2024 der höchste?', 'Which of these skyscrapers was the tallest in 2024?',
     t('Burj Khalifa|Shanghai Tower|Taipei 101|Empire State Building|The Shard|Commerzbank Tower|One World Trade Center|Merdeka 118|Chrysler Building')),
    ('technik', 'height', False, 'Welches dieser Wahrzeichen ist am höchsten?', 'Which of these landmarks is the tallest?',
     t('Eiffel Tower|Washington Monument|Great Pyramid of Giza|Big Ben|Leaning Tower of Pisa|Space Needle|Gateway Arch|Statue of Liberty')),
    ('technik', 'height', False, 'Welche dieser Kirchen ist am höchsten?', 'Which of these churches is the tallest?',
     t("Ulm Minster|Cologne Cathedral|St. Peter's Basilica|Frauenkirche, Dresden|St. Stephen's Cathedral, Vienna|St Paul's Cathedral|Florence Cathedral|Notre-Dame de Paris")),

    ('wissenschaft', 'melting', False, 'Welches dieser Metalle hat den höchsten Schmelzpunkt?', 'Which of these metals has the highest melting point?',
     t('Tungsten|Iron|Titanium|Gold|Copper|Aluminium|Lead|Tin|Platinum|Zinc')),
    ('wissenschaft', 'melting', True, 'Welches dieser Metalle hat den niedrigsten Schmelzpunkt?', 'Which of these metals has the lowest melting point?',
     t('Tungsten|Iron|Titanium|Gold|Copper|Aluminium|Lead|Tin|Platinum|Zinc|Mercury (element)|Gallium|Sodium')),
    ('wissenschaft', 'density', False, 'Welches dieser Metalle hat die höchste Dichte?', 'Which of these metals has the highest density?',
     t('Osmium|Gold|Lead|Iron|Aluminium|Copper|Silver|Titanium|Platinum|Magnesium')),
    ('wissenschaft', 'density', True, 'Welches dieser Metalle hat die geringste Dichte?', 'Which of these metals has the lowest density?',
     t('Lithium|Magnesium|Aluminium|Titanium|Iron|Copper|Silver|Lead|Gold|Zinc')),
    ('wissenschaft', 'diameter', False, 'Welcher dieser Monde ist der größte?', 'Which of these moons is the largest?',
     t('Ganymede (moon)|Titan (moon)|Callisto (moon)|Io (moon)|Moon|Europa (moon)|Triton (moon)|Enceladus|Phobos (moon)|Charon (moon)')),

    ('politik', 'tenure:Q4970706', False, 'Wer von diesen war am längsten deutscher Bundeskanzler?', 'Who of these served longest as Chancellor of Germany?',
     t('Konrad Adenauer|Ludwig Erhard|Kurt Georg Kiesinger|Willy Brandt|Helmut Schmidt|Helmut Kohl|Gerhard Schröder|Angela Merkel|Olaf Scholz')),
    ('politik', 'tenure:Q14211', False, 'Wer von diesen war am längsten britischer Premierminister?', 'Who of these served longest as British prime minister?',
     t('Margaret Thatcher|Tony Blair|John Major|David Cameron|Theresa May|Boris Johnson|Gordon Brown|James Callaghan|Edward Heath')),
    ('politik', 'tenure:Q191954', False, 'Wer von diesen war am längsten französischer Staatspräsident?', 'Who of these served longest as President of France?',
     t("François Mitterrand|Jacques Chirac|Charles de Gaulle|Georges Pompidou|Valéry Giscard d'Estaing|Nicolas Sarkozy|François Hollande")),
    ('politik', 'tenure:Q11696', False, 'Wer von diesen war am längsten US-Präsident?', 'Who of these served longest as US president?',
     t('Franklin D. Roosevelt|Barack Obama|John F. Kennedy|Gerald Ford|Jimmy Carter|Harry S. Truman|Lyndon B. Johnson|Warren G. Harding')),
    ('politik', 'tenure:Q81066', False, 'Wer von diesen war am längsten UN-Generalsekretär?', 'Who of these served longest as UN Secretary-General?',
     t('Kofi Annan|Ban Ki-moon|U Thant|Kurt Waldheim|Javier Pérez de Cuéllar|Boutros Boutros-Ghali|Trygve Lie|Dag Hammarskjöld')),
    ('geschichte', 'tenure:Q19546', False, 'Welcher dieser Päpste war am längsten im Amt?', 'Which of these popes reigned the longest?',
     t('Pope John Paul II|Pope Pius IX|Pope Leo XIII|Pope Benedict XVI|Pope John XXIII|Pope Paul VI|Pope Pius X|Pope John Paul I|Pope Pius XII')),
]

# Namen, die in Wikidata sperrig sind: Titel -> (deutsch, englisch)
NAMES = {
    'China': ('China', 'China'),
    'Kingdom of the Netherlands': ('Niederlande', 'Netherlands'),
    'Bremen (state)': ('Bremen', 'Bremen'),
    'The Gambia': ('Gambia', 'The Gambia'),
    'The Bahamas': ('Bahamas', 'The Bahamas'),
    'Amazon (company)': ('Amazon', 'Amazon'),
    'Triton (moon)': ('Triton', 'Triton'),
}

# Werke, die Wikidata auch jemandem zuschreibt, der nur eine Szene beigesteuert hat: (Urheber, deutscher Titel)
NOT_BY = {('Quentin Tarantino', 'Sin City')}
