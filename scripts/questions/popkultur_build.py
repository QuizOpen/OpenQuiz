"""Erzeugt de-popkultur.json und en-popkultur.json: Memes, Kultsprüche, Werbung und Trends.

Die Fragen verteilen sich auf die Kategorien Kunst & Kultur, Politik & Gesellschaft und Film & TV.

    python3 -I scripts/questions/popkultur_build.py data/questions

Fragen, die es in einer anderen Datei derselben Sprache schon gibt, lässt das Skript weg und nennt sie.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from own_common import write

out = sys.argv[1]
KUNST, POLITIK, FILM = 'kunst', 'politik', 'film'
Q = []  # (de, en, kategorie); de/en = (frage, richtig, [3 falsch]); None: nur in der anderen Sprache


def de(category, text, right, *wrong):
    """Nur deutsch: deutschsprachige Memes, Fernsehen, Werbung und Jugendwörter."""
    Q.append(((text, right, list(wrong)), None, category))


def en(category, text, right, *wrong):
    """Nur englisch."""
    Q.append((None, (text, right, list(wrong)), category))


def both(category, d, e):
    Q.append((d, e, category))


# ---------------------------------------------------------------- Internet-Memes
both(KUNST, ('Welche Hunderasse ist auf dem „Doge“-Meme zu sehen?', 'Shiba Inu', ['Akita', 'Corgi', 'Chow-Chow']),
     ('Which dog breed appears in the “Doge” meme?', 'Shiba Inu', ['Akita', 'Corgi', 'Chow Chow']))
both(KUNST, ('Welches Gebäck bildet den Körper der „Nyan Cat“?', 'Pop-Tart', ['Waffel', 'Donut', 'Toastbrot']),
     ('Which pastry forms the body of “Nyan Cat”?', 'A Pop-Tart', ['A waffle', 'A donut', 'A slice of toast']))
both(KUNST, ('Wer singt „Never Gonna Give You Up“, das Lied beim „Rickroll“?', 'Rick Astley', ['Rick Springfield', 'Phil Collins', 'George Michael']),
     ('Who sings “Never Gonna Give You Up”, the song behind the Rickroll?', 'Rick Astley', ['Rick Springfield', 'Phil Collins', 'George Michael']))
both(KUNST, ('Wie hieß die als „Grumpy Cat“ berühmte Katze wirklich?', 'Tardar Sauce', ['Lil Bub', 'Maru', 'Smudge']),
     ('What was the real name of the cat known as “Grumpy Cat”?', 'Tardar Sauce', ['Lil Bub', 'Maru', 'Smudge']))
both(KUNST, ('Welches Tier sitzt im Meme „This is fine“ im brennenden Zimmer?', 'Ein Hund', ['Eine Katze', 'Ein Bär', 'Ein Frosch']),
     ('Which animal sits in the burning room in the “This is fine” meme?', 'A dog', ['A cat', 'A bear', 'A frog']))
both(KUNST, ('Wovor sitzt die weiße Katze im Meme „Woman Yelling at a Cat“?', 'Vor einem Teller Salat', ['Vor einem Teller Spaghetti', 'Vor einer Torte', 'Vor einem Goldfischglas']),
     ('What is in front of the white cat in the “Woman Yelling at a Cat” meme?', 'A plate of salad', ['A plate of spaghetti', 'A birthday cake', 'A goldfish bowl']))
both(KUNST, ('Wie heißt das Meme, in dem sich ein Mann nach einer anderen Frau umdreht, während seine Freundin empört schaut?', 'Distracted Boyfriend', ['Bad Luck Brian', 'Overly Attached Girlfriend', 'Side Eye Chloe']),
     ('What is the meme called in which a man turns to look at another woman while his girlfriend looks outraged?', 'Distracted Boyfriend', ['Bad Luck Brian', 'Overly Attached Girlfriend', 'Side Eye Chloe']))
both(KUNST, ('Welcher Rapper wehrt im bekannten zweiteiligen Meme erst ab und zeigt dann zustimmend?', 'Drake', ['Kanye West', 'Snoop Dogg', '50 Cent']),
     ('Which rapper first refuses and then points approvingly in the well-known two-panel meme?', 'Drake', ['Kanye West', 'Snoop Dogg', '50 Cent']))
both(KUNST, ('Welches Pokémon schaut im bekannten Meme überrascht mit offenem Mund?', 'Pikachu', ['Evoli', 'Relaxo', 'Enton']),
     ('Which Pokémon looks surprised with its mouth open in the well-known meme?', 'Pikachu', ['Eevee', 'Snorlax', 'Psyduck']))
both(KUNST, ('Welche Zeichentrickfigur steht hinter dem Spott-Meme mit aBwEcHsElNdEr Groß- und Kleinschreibung?', 'SpongeBob', ['Patrick Star', 'Bart Simpson', 'Eric Cartman']),
     ('Which cartoon character is behind the mocking meme written in aLtErNaTiNg caps?', 'SpongeBob', ['Patrick Star', 'Bart Simpson', 'Eric Cartman']))
both(KUNST, ('Aus welchem Land stammt András Arató, besser bekannt als „Hide the Pain Harold“?', 'Ungarn', ['Polen', 'Tschechien', 'Österreich']),
     ('Which country is András Arató, better known as “Hide the Pain Harold”, from?', 'Hungary', ['Poland', 'Czechia', 'Austria']))
both(KUNST, ('Was hält das Kind im Meme „Success Kid“ in seiner geballten Faust?', 'Sand', ['Ein Bonbon', 'Einen Schlüssel', 'Einen Keks']),
     ('What is the child holding in its clenched fist in the “Success Kid” meme?', 'Sand', ['A piece of candy', 'A key', 'A cookie']))
both(KUNST, ('Was brennt im Hintergrund des Memes „Disaster Girl“?', 'Ein Haus', ['Ein Auto', 'Ein Zelt', 'Ein Weihnachtsbaum']),
     ('What is on fire in the background of the “Disaster Girl” meme?', 'A house', ['A car', 'A tent', 'A Christmas tree']))
both(KUNST, ('Was hält Keanu Reeves in der Hand, während er im Meme „Sad Keanu“ auf einer Bank sitzt?', 'Ein Sandwich', ['Einen Kaffeebecher', 'Ein Handy', 'Eine Zeitung']),
     ('What is Keanu Reeves holding while sitting on a bench in the “Sad Keanu” meme?', 'A sandwich', ['A cup of coffee', 'A phone', 'A newspaper']))
both(KUNST, ('Welche Zeichentrickfigur zeigt das Meme „Big Chungus“ in besonders rundlicher Form?', 'Bugs Bunny', ['Roger Rabbit', 'Garfield', 'Winnie Puuh']),
     ('Which cartoon character appears as a very chubby version in the “Big Chungus” meme?', 'Bugs Bunny', ['Roger Rabbit', 'Garfield', 'Winnie the Pooh']))
both(FILM, ('Über welchen Schauspieler kursieren als „Facts“ Witze über übermenschliche Fähigkeiten?', 'Chuck Norris', ['Steven Seagal', 'Jean-Claude Van Damme', 'Bruce Willis']),
     ('Which actor is the subject of the “facts” jokes about superhuman abilities?', 'Chuck Norris', ['Steven Seagal', 'Jean-Claude Van Damme', 'Bruce Willis']))
both(KUNST, ('Welches Tier ist in dem Meme „It is Wednesday, my dudes“ („Es ist Mittwoch, meine Kerle“) zu sehen?', 'Ein Frosch', ['Eine Ente', 'Ein Otter', 'Ein Faultier']),
     ('Which animal appears in the “It is Wednesday, my dudes” meme?', 'A frog', ['A duck', 'An otter', 'A sloth']))
both(KUNST, ('Welches Tier ist die Meme-Figur „Chill Guy“?', 'Ein Hund', ['Eine Katze', 'Ein Wasserschwein', 'Ein Waschbär']),
     ('What kind of animal is the meme character “Chill Guy”?', 'A dog', ['A cat', 'A capybara', 'A raccoon']))
both(KUNST, ('Was für ein Tier ist Moo Deng, das 2024 aus einem thailändischen Zoo zum Internetstar wurde?', 'Ein Zwergflusspferd', ['Ein Babyelefant', 'Ein Großer Panda', 'Ein Tapir']),
     ('What kind of animal is Moo Deng, who became an internet star from a Thai zoo in 2024?', 'A pygmy hippopotamus', ['A baby elephant', 'A giant panda', 'A tapir']))
both(KUNST, ('Welches Tier mit Turnschuhen ist „Tralalero Tralala“ aus dem „Italian Brainrot“?', 'Ein Hai', ['Ein Krokodil', 'Ein Affe', 'Ein Elefant']),
     ('Which animal wearing sneakers is “Tralalero Tralala” from “Italian brainrot”?', 'A shark', ['A crocodile', 'A monkey', 'An elephant']))
both(KUNST, ('Was schaut in der YouTube-Reihe „Skibidi Toilet“ aus den Toiletten?', 'Menschliche Köpfe', ['Katzen', 'Fische', 'Gummienten']),
     ('What sticks out of the toilets in the YouTube series “Skibidi Toilet”?', 'Human heads', ['Cats', 'Fish', 'Rubber ducks']))

# ---------------------------------------------------------------- Virale Videos, Trends und Challenges
both(KUNST, ('Welches war das erste YouTube-Video mit einer Milliarde Aufrufen?', '„Gangnam Style“', ['„Despacito“', '„Baby“', '„Charlie Bit My Finger“']),
     ('Which was the first YouTube video to reach one billion views?', '“Gangnam Style”', ['“Despacito”', '“Baby”', '“Charlie Bit My Finger”']))
both(POLITIK, ('Auf welche Krankheit machte die „Ice Bucket Challenge“ 2014 aufmerksam?', 'ALS', ['Multiple Sklerose', 'Parkinson', 'Mukoviszidose']),
     ('Which disease did the 2014 Ice Bucket Challenge raise awareness of?', 'ALS', ['Multiple sclerosis', "Parkinson's disease", 'Cystic fibrosis']))
both(POLITIK, ('Was tut man bei der „Mannequin Challenge“?', 'Reglos erstarren, während gefilmt wird', ['Sich wie ein Model umziehen', 'Rückwärts über einen Laufsteg gehen', 'Eine Schaufensterpuppe einkleiden']),
     ('What do you do in the “Mannequin Challenge”?', 'Freeze in place while being filmed', ['Change outfits like a model', 'Walk a catwalk backwards', 'Dress up a shop dummy']))
both(POLITIK, ('Was tut man beim „Planking“?', 'Sich steif wie ein Brett hinlegen', ['Auf einem Bein balancieren', 'Im Handstand posieren', 'Sich in eine Kiste zwängen']),
     ('What do you do when “planking”?', 'Lie down stiff as a board', ['Balance on one leg', 'Pose in a handstand', 'Squeeze into a box']))
both(KUNST, ('Bei dem viralen Kleid von 2015 stritt das Netz: Ist es blau-schwarz oder …?', 'weiß-gold', ['rot-grün', 'pink-grau', 'lila-gelb']),
     ('With the viral dress of 2015, the internet argued: is it blue and black or …?', 'white and gold', ['red and green', 'pink and grey', 'purple and yellow']))
both(KUNST, ('Welche zwei Namen hörten Menschen 2018 in derselben viralen Tonaufnahme?', 'Yanny und Laurel', ['Jenny und Lauren', 'Manny und Carol', 'Danny und Loren']),
     ('Which two names did people hear in the same viral audio clip in 2018?', 'Yanny and Laurel', ['Jenny and Lauren', 'Manny and Carol', 'Danny and Loren']))
both(KUNST, ('Aus welchem Land stammen die tanzenden Sargträger des „Coffin Dance“-Memes?', 'Ghana', ['Nigeria', 'Jamaika', 'Brasilien']),
     ('Which country are the dancing pallbearers of the “Coffin Dance” meme from?', 'Ghana', ['Nigeria', 'Jamaica', 'Brazil']))
both(KUNST, ('Welches Lied unterlegt meist das „Coffin Dance“-Meme?', '„Astronomia“', ['„Sandstorm“', '„Kernkraft 400“', '„Levels“']),
     ('Which track usually accompanies the “Coffin Dance” meme?', '“Astronomia”', ['“Sandstorm”', '“Kernkraft 400”', '“Levels”']))
both(POLITIK, ('Welcher Laufstil wurde 2019 durch den Aufruf zum „Sturm auf Area 51“ zum Meme?', 'Der Naruto-Lauf', ['Der Moonwalk', 'Der Krabbengang', 'Der Entengang']),
     ('Which running style became a meme through the 2019 call to “storm Area 51”?', 'The Naruto run', ['The moonwalk', 'The crab walk', 'The duck walk']))
both(POLITIK, ('Was trug Bernie Sanders auf dem Foto von Joe Bidens Amtseinführung, das zum Meme wurde?', 'Große Strickfäustlinge', ['Eine Pelzmütze', 'Ohrenschützer', 'Eine Sonnenbrille']),
     ("What was Bernie Sanders wearing in the photo from Joe Biden's inauguration that became a meme?", 'Large knitted mittens', ['A fur hat', 'Earmuffs', 'Sunglasses']))
both(FILM, ('Unter welchem Spitznamen wurde der Hai-Tänzer aus Katy Perrys Super-Bowl-Show 2015 zum Meme?', '„Left Shark“', ['„Right Shark“', '„Baby Shark“', '„Dancing Shark“']),
     ("What was the nickname of the out-of-step shark dancer at Katy Perry's 2015 Super Bowl show?", 'Left Shark', ['Right Shark', 'Baby Shark', 'Clumsy Shark']))
both(FILM, ('Das Internet-Phänomen „Barbenheimer“ von 2023 vereinte den Kinostart von „Barbie“ mit welchem Film?', '„Oppenheimer“', ['„Dunkirk“', '„Tenet“', '„Napoleon“']),
     ('The 2023 “Barbenheimer” phenomenon paired the release of “Barbie” with which film?', '“Oppenheimer”', ['“Dunkirk”', '“Tenet”', '“Napoleon”']))
both(KUNST, ('Womit ist die als „Dubai-Schokolade“ bekannte Tafel klassisch gefüllt?', 'Pistaziencreme mit Kadayif', ['Marzipan mit Datteln', 'Nougat mit Mandeln', 'Karamell mit Kamelmilch']),
     ('What is the classic filling of the viral “Dubai chocolate” bar?', 'Pistachio cream with kadayif', ['Marzipan with dates', 'Nougat with almonds', 'Camel-milk caramel']))
both(KUNST, ('Welche Firma verkauft die Sammelfiguren „Labubu“?', 'Pop Mart', ['Funko', 'Sanrio', 'Bandai']),
     ('Which company sells the “Labubu” collectible figures?', 'Pop Mart', ['Funko', 'Sanrio', 'Bandai']))

# ---------------------------------------------------------------- Games
both(KUNST, ('Aus welchem Spiel stammt der Spruch „The cake is a lie“?', 'Portal', ['Half-Life 2', 'BioShock', 'Minecraft']),
     ('Which game is the line “The cake is a lie” from?', 'Portal', ['Half-Life 2', 'BioShock', 'Minecraft']))
both(KUNST, ('Durch welches Spiel wurde der Ausruf „Leeroy Jenkins!“ berühmt?', 'World of Warcraft', ['EverQuest', 'Counter-Strike', 'League of Legends']),
     ('Which game made the battle cry “Leeroy Jenkins!” famous?', 'World of Warcraft', ['EverQuest', 'Counter-Strike', 'League of Legends']))
both(KUNST, ('Aus welchem Spiel stammt der Meme-Satz „All your base are belong to us“?', 'Zero Wing', ['R-Type', 'Galaga', 'Contra']),
     ('Which game does the meme line “All your base are belong to us” come from?', 'Zero Wing', ['R-Type', 'Galaga', 'Contra']))
both(KUNST, ('Aus welcher Spielereihe stammt „Press F to pay respects“?', 'Call of Duty', ['Battlefield', 'Medal of Honor', 'Halo']),
     ('Which game series does “Press F to pay respects” come from?', 'Call of Duty', ['Battlefield', 'Medal of Honor', 'Halo']))
both(KUNST, ('In welchem Spiel erzählen Wachen, ihnen habe ein Pfeil ins Knie dem Abenteurerleben ein Ende gesetzt?', 'Skyrim', ['The Witcher 3', 'Dark Souls', 'Dragon Age']),
     ('In which game do guards say an arrow in the knee ended their adventuring days?', 'Skyrim', ['The Witcher 3', 'Dark Souls', 'Dragon Age']))
both(KUNST, ('Durch welches Spiel wurde „sus“ (verdächtig) besonders verbreitet?', 'Among Us', ['Fall Guys', 'Fortnite', 'Roblox']),
     ('Which game made the slang word “sus” especially widespread?', 'Among Us', ['Fall Guys', 'Fortnite', 'Roblox']))

# ---------------------------------------------------------------- Film und Serien
both(FILM, ('Welche Figur sagt in „Der Herr der Ringe“, dass man nicht einfach nach Mordor hineinspazieren könne?', 'Boromir', ['Aragorn', 'Gandalf', 'Faramir']),
     ('Which character in “The Lord of the Rings” says that one does not simply walk into Mordor?', 'Boromir', ['Aragorn', 'Gandalf', 'Faramir']))
both(FILM, ('Aus welcher Serie stammt der Ausruf „It’s over 9000!“?', 'Dragon Ball Z', ['Naruto', 'One Piece', 'Pokémon']),
     ('Which series does the line “It’s over 9000!” come from?', 'Dragon Ball Z', ['Naruto', 'One Piece', 'Pokémon']))
both(FILM, ('Welches Wort ruft Sheldon Cooper in „The Big Bang Theory“, wenn er jemanden hereingelegt hat?', 'Bazinga', ['Booyah', 'Kawumm', 'Tadaa']),
     ('What does Sheldon Cooper say in “The Big Bang Theory” after pranking someone?', 'Bazinga', ['Booyah', 'Kapow', 'Ta-da']))
both(FILM, ('Zu welchem Song der Cramps tanzt Wednesday Addams in der Netflix-Serie „Wednesday“?', '„Goo Goo Muck“', ['„Human Fly“', '„TV Set“', '„Garbageman“']),
     ('To which song by The Cramps does Wednesday Addams dance in the Netflix series “Wednesday”?', '“Goo Goo Muck”', ['“Human Fly”', '“TV Set”', '“Garbageman”']))
both(FILM, ('Welches Lied von Kate Bush stürmte 2022 durch „Stranger Things“ erneut die Charts?', '„Running Up That Hill“', ['„Wuthering Heights“', '„Babooshka“', '„Cloudbusting“']),
     ('Which Kate Bush song returned to the charts in 2022 thanks to “Stranger Things”?', '“Running Up That Hill”', ['“Wuthering Heights”', '“Babooshka”', '“Cloudbusting”']))
both(FILM, ('Wie heißt das erste Kinderspiel in der Serie „Squid Game“?', 'Rotes Licht, grünes Licht', ['Tauziehen', 'Murmelspiel', 'Reise nach Jerusalem']),
     ('What is the first children’s game played in the series “Squid Game”?', 'Red Light, Green Light', ['Tug of war', 'Marbles', 'Musical chairs']))
both(FILM, ('Wie lautet der richtige Name der als „Baby Yoda“ bekannten Figur aus „The Mandalorian“?', 'Grogu', ['Yaddle', 'Din Djarin', 'Porg']),
     ('What is the real name of the character known as “Baby Yoda” in “The Mandalorian”?', 'Grogu', ['Yaddle', 'Din Djarin', 'Porg']))
both(FILM, ('Welches Lied von Smash Mouth ist durch den Film „Shrek“ zum Meme geworden?', '„All Star“', ['„Walkin’ on the Sun“', '„Accidentally in Love“', '„Bad Reputation“']),
     ('Which Smash Mouth song became a meme thanks to the film “Shrek”?', '“All Star”', ['“Walkin’ on the Sun”', '“Accidentally in Love”', '“Bad Reputation”']))
both(FILM, ('Welche Zeichentrickfigur ist im Meme „Shut up and take my money!“ zu sehen?', 'Fry aus „Futurama“', ['Homer aus „Die Simpsons“', 'Peter aus „Family Guy“', 'Stan aus „South Park“']),
     ('Which cartoon character is shown in the “Shut up and take my money!” meme?', 'Fry from “Futurama”', ['Homer from “The Simpsons”', 'Peter from “Family Guy”', 'Stan from “South Park”']))
both(FILM, ('Wie heißt der Butler in „Dinner for One“?', 'James', ['Alfred', 'John', 'Charles']),
     ('What is the butler called in the sketch “Dinner for One”?', 'James', ['Alfred', 'John', 'Charles']))

# ---------------------------------------------------------------- Netzsprache
both(POLITIK, ('Wofür steht die Abkürzung „YOLO“?', 'You only live once', ['You only love once', 'Young only lives online', 'Your own life online']),
     ('What does “YOLO” stand for?', 'You only live once', ['You only love once', 'Young only lives online', 'Your own life online']))
both(POLITIK, ('Wofür steht „FOMO“?', 'Fear of missing out', ['Fear of moving on', 'Friends of my own', 'Full of mixed opinions']),
     ('What does “FOMO” stand for?', 'Fear of missing out', ['Fear of moving on', 'Friends of my own', 'Full of mixed opinions']))
both(POLITIK, ('Wofür steht „GOAT“, wenn Fans so ihr Idol nennen?', 'Greatest of all time', ['Genius of all trades', 'God of all teams', 'Good old-fashioned talent']),
     ('What does “GOAT” stand for when fans call their idol that?', 'Greatest of all time', ['Genius of all trades', 'God of all teams', 'Good old-fashioned talent']))
both(POLITIK, ('Was bedeutet die Abkürzung „NPC“, mit der im Netz auch unselbstständig wirkende Menschen verspottet werden?', 'Non-Player Character', ['No Personal Comment', 'New Profile Content', 'Non-Public Chat']),
     ('What does “NPC”, also used online to mock people who seem to act on autopilot, stand for?', 'Non-player character', ['No personal comment', 'New profile content', 'Non-public chat']))
both(POLITIK, ('Was bezeichnet der Netzausdruck „Rizz“?', 'Charme beim Flirten', ['Schlechte Laune', 'Chronische Geldnot', 'Ständige Müdigkeit']),
     ('What does the slang word “rizz” describe?', 'Charm when flirting', ['A bad mood', 'Being broke', 'Constant tiredness']))

# ---------------------------------------------------------------- Deutsche Kultsprüche und Fernsehen
de(KUNST, 'Was müssen Kranplätze laut einem bekannten Internet-Kultspruch sein?', 'Verdichtet', 'Befestigt', 'Vermessen', 'Eingerichtet')
de(KUNST, 'Was stellt die MCR Vertrieb her?', 'Geldschränke', 'Kuchenbleche', 'Brechstangen', 'Bademäntel')
de(POLITIK, 'Wofür steht „I bims“ in der Vong-Sprache?', 'Ich bin’s', 'Ich komme', 'Ich bleibe', 'Ich bringe es')
de(FILM, 'Welcher Trainer beendete 1998 seine Wutrede mit „Ich habe fertig!“?', 'Giovanni Trapattoni', 'Louis van Gaal', 'Otto Rehhagel', 'Carlo Ancelotti')
de(FILM, 'Welcher Teamchef warf Waldemar Hartmann 2003 live im Fernsehen vor, drei Weizenbier getrunken zu haben?', 'Rudi Völler', 'Berti Vogts', 'Jürgen Klinsmann', 'Erich Ribbeck')
de(FILM, 'Wer warb mit dem Satz „Da werden Sie geholfen“?', 'Verona Feldbusch', 'Heidi Klum', 'Sonya Kraus', 'Barbara Schöneberger')
de(POLITIK, 'Welche Politikerin nannte 2013 das Internet „Neuland“?', 'Angela Merkel', 'Ursula von der Leyen', 'Andrea Nahles', 'Ilse Aigner')
de(POLITIK, 'Welche Stadt gibt es laut einer alten Internet-Verschwörungstheorie gar nicht?', 'Bielefeld', 'Paderborn', 'Gütersloh', 'Herford')
de(FILM, 'Bei welcher Versicherung arbeitet Bernd Stromberg?', 'Capitol', 'Atlas', 'Fortuna', 'Globus')
de(FILM, 'Welche Kunstfigur von Hape Kerkeling ist der schnoddrige Lokaljournalist aus Grevenbroich?', 'Horst Schlämmer', 'Siegfried Schwäbli', 'Uschi Blum', 'Hannilein')
de(FILM, 'Wer beklagt in Loriots Sketch: „Früher war mehr Lametta!“?', 'Opa Hoppenstedt', 'Herr Müller-Lüdenscheidt', 'Dr. Klöbner', 'Herr Lohse')
de(FILM, 'Wie heißt der Apachenhäuptling, den Michael Herbig in „Der Schuh des Manitu“ spielt?', 'Abahachi', 'Winnetouch', 'Santa Maria', 'Ranger')
de(FILM, 'Wie heißt der Captain in „(T)Raumschiff Surprise“?', 'Kork', 'Kirk', 'Spucky', 'Schrotty')
de(FILM, 'Wie heißt der Aushilfslehrer, den Elyas M’Barek in „Fack ju Göhte“ spielt?', 'Zeki Müller', 'Danger', 'Ploppi Schmidt', 'Cem Öztürk')
de(FILM, 'Was für ein Gebäck ist der schlecht gelaunte KiKA-Star Bernd?', 'Ein Kastenbrot', 'Ein Baguette', 'Ein Brötchen', 'Eine Brezel')
de(KUNST, 'Welches Tier ist Schnappi, dessen Lied 2005 die Charts anführte?', 'Ein Krokodil', 'Ein Frosch', 'Ein Biber', 'Ein Seehund')
de(FILM, 'Welches Wort machte Stefan Raab 1999 mit einem Lied zum Kult?', 'Maschendrahtzaun', 'Jägerzaun', 'Gartenzwerg', 'Heckenschere')
de(FILM, 'Mit welchem Lied trat Stefan Raab 2000 beim Eurovision Song Contest an?', '„Wadde hadde dudde da?“', '„Guildo hat euch lieb“', '„Maschendrahtzaun“', '„Ho Mir Ma Ne Flasche Bier“')
de(KUNST, 'Welcher Sänger wurde mit seinem Lied „Egal“ zum Meme?', 'Michael Wendler', 'Wolfgang Petry', 'Matthias Reim', 'Jürgen Drews')
de(FILM, 'Für welche Supermarktkette sang Friedrich Liechtenstein im Werbevideo „Supergeil“?', 'Edeka', 'Rewe', 'Penny', 'Lidl')
de(FILM, 'Welche Händlerkette warb mit „Geiz ist geil“?', 'Saturn', 'Media Markt', 'Medimax', 'ProMarkt')
de(FILM, 'Welche Händlerkette warb mit „Ich bin doch nicht blöd“?', 'Media Markt', 'Saturn', 'Expert', 'Conrad')
de(FILM, 'Welches alkoholfreie Bier warb mit „Nicht immer, aber immer öfter“?', 'Clausthaler', 'Jever Fun', 'Bitburger Drive', 'Kelts')
de(FILM, 'Welche Schokoladenmarke wirbt mit „Quadratisch. Praktisch. Gut.“?', 'Ritter Sport', 'Milka', 'Sarotti', 'Alpia')
de(FILM, 'Welches Möbelhaus fragte in der Werbung, ob man noch wohnt oder schon lebt?', 'IKEA', 'Roller', 'Poco', 'XXXLutz')
de(FILM, 'Mit welchem Satz verabschiedet Heidi Klum Kandidatinnen in „Germany’s Next Topmodel“?', '„Ich habe heute leider kein Foto für dich.“', '„Du bist der schwächste Link.“', '„Das war’s für heute, Baby.“', '„Deine Reise endet hier.“')
de(FILM, 'In welchem Land wird „Ich bin ein Star – Holt mich hier raus!“ meist gedreht?', 'Australien', 'Brasilien', 'Südafrika', 'Thailand')
de(FILM, 'Wohin schickte die „Super Nanny“ Kinder zur Auszeit?', 'Auf die stille Treppe', 'In die ruhige Ecke', 'Auf den Denkstuhl', 'In die Kuschelhöhle')
de(FILM, 'Mit welchem Startgebot ist Händler Waldi aus „Bares für Rares“ berühmt geworden?', '80 Euro', '50 Euro', '100 Euro', '150 Euro')

# ---------------------------------------------------------------- Jugendwörter (Langenscheidt)
for year, word, wrong in [
    (2017, 'I bims', ['Fly sein', 'Smombie', 'Läuft bei dir']),
    (2018, 'Ehrenmann/Ehrenfrau', ['Verbuggt', 'Glucose-haltig', 'Lindnern']),
    (2020, 'Lost', ['Cringe', 'Wyld', 'Mittwoch']),
    (2021, 'Cringe', ['Sus', 'Sheesh', 'Wild']),
    (2022, 'Smash', ['Bodenlos', 'Macher', 'Sus']),
    (2023, 'Goofy', ['Side Eye', 'NPC', 'Rizz']),
    (2024, 'Aura', ['Talahon', 'Schere', 'Akh']),
]:
    de(POLITIK, f'Welches Wort wurde zum Jugendwort des Jahres {year} gekürt?', word, *wrong)

# ---------------------------------------------------------------- nur englisch
en(KUNST, 'In the viral video “Damn, Daniel”, what item of Daniel’s gets all the attention?', 'His white Vans', 'His red cap', 'His backpack', 'His skateboard')
en(FILM, 'Which Muppet appears next to a hooded double of himself in a popular meme?', 'Kermit', 'Fozzie Bear', 'Gonzo', 'Elmo')
en(KUNST, 'What amazed the man filming the viral video in Yosemite in 2010?', 'A double rainbow', 'A meteor shower', 'A bear family', 'A frozen waterfall')
en(FILM, 'Which catchphrase made Sweet Brown famous after a 2012 TV interview?', '“Ain’t nobody got time for that”', '“Hide your kids, hide your wife”', '“How bow dah”', '“That escalated quickly”')
en(FILM, 'Which film gave us the meme line “That escalated quickly”?', '“Anchorman”', '“Zoolander”', '“Step Brothers”', '“Superbad”')
en(FILM, 'Which series does the meme of two identical superheroes pointing at each other come from?', 'Spider-Man', 'Batman', 'The Flash', 'Iron Man')
en(KUNST, 'What is the name of the gorilla from Cincinnati Zoo who became a meme in 2016?', 'Harambe', 'Koko', 'Bokito', 'Shabani')

write(out, Q, 'popkultur', KUNST, (
    'OpenQuiz-Projekt (eigene Fragen zu Memes und Popkultur)',
    'OpenQuiz project (own meme and pop culture questions)',
))
