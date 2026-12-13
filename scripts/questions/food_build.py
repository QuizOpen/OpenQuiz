"""Erzeugt de-food.json und en-food.json: Cocktails, Bier und regionale Namen von Speisen (Kategorie essen).

    python3 -I scripts/questions/food_build.py data/questions

Fragen, die es in einer anderen Datei derselben Sprache schon gibt, lässt das Skript weg und nennt sie.
"""
import json
import os
import re
import sys

out = sys.argv[1]
Q = []  # (de, en) = (frage, richtig, [3 falsch]); en None: nur deutsch


def add(de, en=None):
    Q.append((de, en))


# ---------------------------------------------------------------- Cocktail aus Zutaten
COCKTAILS = [  # Zutaten (de, en), Cocktail, drei andere (keiner davon passt auch zu den Zutaten)
    ('weißem Rum, Limette, Minze, Zucker und Sodawasser', 'white rum, lime, mint, sugar and soda water', 'Mojito', ['Daiquiri', 'Caipirinha', 'Cuba Libre']),
    ('Cachaça, Limette und Rohrzucker', 'cachaça, lime and cane sugar', 'Caipirinha', ['Mojito', 'Daiquiri', 'Margarita']),
    ('Tequila, Orangenlikör und Limettensaft', 'tequila, orange liqueur and lime juice', 'Margarita', ['Tequila Sunrise', 'Paloma', 'Daiquiri']),
    ('Rum, Kokosnusscreme und Ananassaft', 'rum, cream of coconut and pineapple juice', 'Piña Colada', ['Mai Tai', 'Zombie', 'Sex on the Beach']),
    ('Gin, Campari und rotem Wermut', 'gin, Campari and sweet vermouth', 'Negroni', ['Americano', 'Martini', 'Singapore Sling']),
    ('Prosecco, Aperol und Sodawasser', 'prosecco, Aperol and soda water', 'Aperol Spritz', ['Hugo', 'Bellini', 'Kir Royal']),
    ('Prosecco, Holunderblütensirup, Minze und Sodawasser', 'prosecco, elderflower syrup, mint and soda water', 'Hugo', ['Aperol Spritz', 'Bellini', 'Mojito']),
    ('Prosecco und Pfirsichpüree', 'prosecco and peach purée', 'Bellini', ['Mimosa', 'Kir Royal', 'Hugo']),
    ('Champagner und Orangensaft', 'champagne and orange juice', 'Mimosa', ['Bellini', 'Kir Royal', 'Tequila Sunrise']),
    ('Champagner und Johannisbeerlikör (Crème de Cassis)', 'champagne and crème de cassis', 'Kir Royal', ['Mimosa', 'Bellini', 'French 75']),
    ('Wodka, Tomatensaft, Tabasco und Worcestershiresauce', 'vodka, tomato juice, Tabasco and Worcestershire sauce', 'Bloody Mary', ['Screwdriver', 'Cosmopolitan', 'Moscow Mule']),
    ('Wodka, Ginger Beer und Limette', 'vodka, ginger beer and lime', 'Moscow Mule', ["Dark ’n’ Stormy", 'Caipiroska', 'Screwdriver']),
    ('Tequila, Orangensaft und Grenadine', 'tequila, orange juice and grenadine', 'Tequila Sunrise', ['Margarita', 'Screwdriver', 'Sex on the Beach']),
    ('Wodka, Kaffeelikör und Sahne', 'vodka, coffee liqueur and cream', 'White Russian', ['Black Russian', 'Irish Coffee', 'Espresso Martini']),
    ('Wodka, Cranberrysaft, Orangenlikör und Limettensaft', 'vodka, cranberry juice, orange liqueur and lime juice', 'Cosmopolitan', ['Sex on the Beach', 'Kamikaze', 'Martini']),
    ('Whiskey, Zucker und Angosturabitter', 'whiskey, sugar and Angostura bitters', 'Old Fashioned', ['Manhattan', 'Whiskey Sour', 'Mint Julep']),
    ('Whiskey, rotem Wermut und Angosturabitter', 'whiskey, sweet vermouth and Angostura bitters', 'Manhattan', ['Old Fashioned', 'Negroni', 'Whiskey Sour']),
    ('Gin und trockenem Wermut, oft mit Olive serviert', 'gin and dry vermouth, often served with an olive', 'Martini', ['Negroni', 'Gimlet', 'Tom Collins']),
]
for de, en, name, others in COCKTAILS:
    add((f'Welcher Cocktail besteht aus {de}?', name, others), (f'Which cocktail is made of {en}?', name, others))

# ---------------------------------------------------------------- Basisspirituose
BASE = [  # Drink, richtig (de, en), falsch (de, en)
    ('Cuba Libre', ('Rum', 'Rum'), (['Wodka', 'Gin', 'Tequila'], ['Vodka', 'Gin', 'Tequila'])),
    ('Mojito', ('Rum', 'Rum'), (['Gin', 'Cachaça', 'Wodka'], ['Gin', 'Cachaça', 'Vodka'])),
    ('Margarita', ('Tequila', 'Tequila'), (['Rum', 'Gin', 'Wodka'], ['Rum', 'Gin', 'Vodka'])),
    ('Caipirinha', ('Cachaça', 'Cachaça'), (['Weißer Rum', 'Pisco', 'Tequila'], ['White rum', 'Pisco', 'Tequila'])),
    ('Moscow Mule', ('Wodka', 'Vodka'), (['Gin', 'Rum', 'Whiskey'], ['Gin', 'Rum', 'Whiskey'])),
    ('Negroni', ('Gin', 'Gin'), (['Wodka', 'Rum', 'Brandy'], ['Vodka', 'Rum', 'Brandy'])),
    ('Mint Julep', ('Bourbon', 'Bourbon'), (['Rum', 'Gin', 'Tequila'], ['Rum', 'Gin', 'Tequila'])),
    ('Singapore Sling', ('Gin', 'Gin'), (['Rum', 'Wodka', 'Whiskey'], ['Rum', 'Vodka', 'Whiskey'])),
    ('Mai Tai', ('Rum', 'Rum'), (['Gin', 'Wodka', 'Tequila'], ['Gin', 'Vodka', 'Tequila'])),
]
for drink, (dr, er), (dw, ew) in BASE:
    add((f'Welche Spirituose ist die Basis des Drinks „{drink}“?', dr, dw), (f'Which spirit is the base of a {drink}?', er, ew))

# ---------------------------------------------------------------- Cocktailwissen
add(('Welche dieser Spirituosen gehört nicht in einen klassischen Long Island Iced Tea?', 'Whiskey', ['Wodka', 'Gin', 'Tequila']),
    ('Which of these spirits is not part of a classic Long Island Iced Tea?', 'Whiskey', ['Vodka', 'Gin', 'Tequila']))
add(('Welche Zutat macht aus einem Black Russian einen White Russian?', 'Sahne', ['Kokosmilch', 'Weißer Rum', 'Eiweiß']),
    ('Which ingredient turns a Black Russian into a White Russian?', 'Cream', ['Coconut milk', 'White rum', 'Egg white']))
add(('Womit wird der Wodka in einem „Screwdriver“ gemischt?', 'Orangensaft', ['Tomatensaft', 'Cranberrysaft', 'Tonic Water']),
    ('What is the vodka mixed with in a Screwdriver?', 'Orange juice', ['Tomato juice', 'Cranberry juice', 'Tonic water']))
add(('Welcher Stoff gibt Tonic Water seinen bitteren Geschmack?', 'Chinin', ['Koffein', 'Taurin', 'Menthol']),
    ('Which substance gives tonic water its bitter taste?', 'Quinine', ['Caffeine', 'Taurine', 'Menthol']))
add(('Aus welcher Pflanze wird Tequila hergestellt?', 'Agave', ['Kaktus', 'Zuckerrohr', 'Aloe vera']),
    ('Which plant is tequila made from?', 'Agave', ['Cactus', 'Sugar cane', 'Aloe vera']))
add(('Welche Beere gibt Gin seinen typischen Geschmack?', 'Wacholder', ['Holunder', 'Schlehe', 'Sanddorn']),
    ('Which berry gives gin its typical flavour?', 'Juniper', ['Elderberry', 'Sloe', 'Sea buckthorn']))
add(('Aus welchem Land stammt der Cocktail Caipirinha?', 'Brasilien', ['Kuba', 'Mexiko', 'Peru']),
    ('Which country does the caipirinha come from?', 'Brazil', ['Cuba', 'Mexico', 'Peru']))
add(('Welchen Drink bestellt James Bond bevorzugt „geschüttelt, nicht gerührt“?', 'Wodka Martini', ['Manhattan', 'Gin Tonic', 'Whiskey Sour']),
    ('Which drink does James Bond famously order "shaken, not stirred"?', 'Vodka martini', ['Manhattan', 'Gin and tonic', 'Whiskey sour']))

# ---------------------------------------------------------------- Biermarken und ihre Länder
BEERS = [  # Marke, Land (de, en), falsche Länder (de, en)
    ('Corona', ('Mexiko', 'Mexico'), (['Spanien', 'USA', 'Argentinien'], ['Spain', 'United States', 'Argentina'])),
    ('Heineken', ('Niederlande', 'Netherlands'), (['Belgien', 'Dänemark', 'Deutschland'], ['Belgium', 'Denmark', 'Germany'])),
    ('Carlsberg', ('Dänemark', 'Denmark'), (['Schweden', 'Deutschland', 'Niederlande'], ['Sweden', 'Germany', 'Netherlands'])),
    ('Stella Artois', ('Belgien', 'Belgium'), (['Frankreich', 'Italien', 'Niederlande'], ['France', 'Italy', 'Netherlands'])),
    ('Pilsner Urquell', ('Tschechien', 'Czechia'), (['Österreich', 'Polen', 'Slowakei'], ['Austria', 'Poland', 'Slovakia'])),
    ('Desperados', ('Frankreich', 'France'), (['Mexiko', 'Spanien', 'Kuba'], ['Mexico', 'Spain', 'Cuba'])),
    ('Foster’s', ('Australien', 'Australia'), (['Neuseeland', 'England', 'Südafrika'], ['New Zealand', 'England', 'South Africa'])),
    ('Tsingtao', ('China', 'China'), (['Japan', 'Südkorea', 'Vietnam'], ['Japan', 'South Korea', 'Vietnam'])),
    ('Asahi', ('Japan', 'Japan'), (['China', 'Südkorea', 'Thailand'], ['China', 'South Korea', 'Thailand'])),
    ('Singha', ('Thailand', 'Thailand'), (['Indien', 'Vietnam', 'Indonesien'], ['India', 'Vietnam', 'Indonesia'])),
    ('Peroni', ('Italien', 'Italy'), (['Spanien', 'Griechenland', 'Portugal'], ['Spain', 'Greece', 'Portugal'])),
    ('Super Bock', ('Portugal', 'Portugal'), (['Spanien', 'Österreich', 'Brasilien'], ['Spain', 'Austria', 'Brazil'])),
    ('Efes', ('Türkei', 'Turkey'), (['Griechenland', 'Bulgarien', 'Ägypten'], ['Greece', 'Bulgaria', 'Egypt'])),
    ('Kingfisher', ('Indien', 'India'), (['Sri Lanka', 'Thailand', 'Kenia'], ['Sri Lanka', 'Thailand', 'Kenya'])),
    ('Quilmes', ('Argentinien', 'Argentina'), (['Chile', 'Mexiko', 'Spanien'], ['Chile', 'Mexico', 'Spain'])),
    ('Red Stripe', ('Jamaika', 'Jamaica'), (['Kuba', 'Barbados', 'USA'], ['Cuba', 'Barbados', 'United States'])),
    ('Tusker', ('Kenia', 'Kenya'), (['Südafrika', 'Namibia', 'Nigeria'], ['South Africa', 'Namibia', 'Nigeria'])),
    ('Żywiec', ('Polen', 'Poland'), (['Tschechien', 'Ukraine', 'Litauen'], ['Czechia', 'Ukraine', 'Lithuania'])),
]
for brand, (dl, el), (dw, ew) in BEERS:
    add((f'Aus welchem Land stammt die Biermarke „{brand}“?', dl, dw), (f'Which country does the beer brand "{brand}" come from?', el, ew))

# ---------------------------------------------------------------- Bierwissen
add(('Welche Biersorte ist typisch für die Düsseldorfer Altstadt?', 'Altbier', ['Kölsch', 'Weizenbier', 'Export']),
    ('Which beer style is typical of Düsseldorf?', 'Altbier', ['Kölsch', 'Wheat beer', 'Helles']))
add(('Für welche Bierspezialität ist Bamberg besonders bekannt?', 'Rauchbier', ['Altbier', 'Berliner Weiße', 'Gose']),
    ('Which beer speciality is Bamberg especially known for?', 'Smoked beer', ['Altbier', 'Berliner Weisse', 'Gose']))
add(('Wie viel Bier fasst eine bayerische Maß?', '1 Liter', ['0,5 Liter', '0,75 Liter', '2 Liter']),
    ('How much beer does a Bavarian "Maß" hold?', '1 litre', ['0.5 litres', '0.75 litres', '2 litres']))
add(('Wie heißt das schlanke, zylindrische Glas, aus dem man Kölsch trinkt?', 'Stange', ['Humpen', 'Tulpe', 'Seidel']))
add(('Womit wird eine „Berliner Weiße mit Schuss“ serviert?', 'Himbeer- oder Waldmeistersirup', ['Korn', 'Cola', 'Zitronenlimonade']),
    ('What is added to a Berliner Weisse "with a shot"?', 'Raspberry or woodruff syrup', ['Grain schnapps', 'Cola', 'Lemonade']))
add(('Wie nennt man in Norddeutschland ein Getränk aus Bier und Zitronenlimonade?', 'Alsterwasser', ['Diesel', 'Krefelder', 'Herrengedeck']))
add(('Was ist eine „Russ’n-Maß“ in Bayern?', 'Weißbier mit Zitronenlimonade', ['Helles mit Cola', 'Bier mit Wodka', 'Dunkles mit Orangenlimonade']))
add(('Aus welcher Stadt kommt die Biermarke „Beck’s“?', 'Bremen', ['Hamburg', 'Hannover', 'Dortmund']),
    ('Which German city is the beer brand "Beck\'s" from?', 'Bremen', ['Hamburg', 'Hanover', 'Dortmund']))
add(('In welchem Bundesland wird das „Tannenzäpfle“ der Brauerei Rothaus gebraut?', 'Baden-Württemberg', ['Bayern', 'Thüringen', 'Hessen']))
add(('Welche Pflanze gibt Bier seine typische Bitterkeit?', 'Hopfen', ['Gerste', 'Weizen', 'Wermut']),
    ('Which plant gives beer its typical bitterness?', 'Hops', ['Barley', 'Wheat', 'Wormwood']))

# ---------------------------------------------------------------- regionale Namen in Deutschland (nur deutsch)
NAMES = [  # Frage, richtig, falsch
    ('Wo heißt der „Berliner“ auch „Krapfen“?', 'Bayern', ['Hamburg', 'Niedersachsen', 'Schleswig-Holstein']),
    ('Wie heißt in Berlin das Gebäck, das anderswo „Berliner“ genannt wird?', 'Pfannkuchen', ['Krapfen', 'Kreppel', 'Windbeutel']),
    ('In welchem Bundesland nennt man den Berliner „Kreppel“?', 'Hessen', ['Sachsen', 'Mecklenburg-Vorpommern', 'Bremen']),
    ('Was sind in Süddeutschland „Wecken“?', 'Brötchen', ['Brezeln', 'Hörnchen', 'Plätzchen']),
    ('In welcher Stadt heißt das Brötchen „Schrippe“?', 'Berlin', ['Hamburg', 'München', 'Stuttgart']),
    ('In welcher Stadt ist „Rundstück“ ein traditionelles Wort für Brötchen?', 'Hamburg', ['Köln', 'Dresden', 'Nürnberg']),
    ('Was bekommt man in Köln, wenn man einen „Halven Hahn“ bestellt?', 'Ein Roggenbrötchen mit Käse', ['Ein halbes Brathähnchen', 'Ein Mettbrötchen', 'Ein kleines Kölsch']),
    ('Was verbirgt sich in Köln hinter „Kölsch Kaviar“?', 'Blutwurst mit Brötchen', ['Fischrogen auf Toast', 'Linsen mit Speck', 'Mett mit Zwiebeln']),
    ('Aus welchen beiden Hauptzutaten besteht das rheinische „Himmel un Ääd“?', 'Äpfel und Kartoffeln', ['Birnen und Bohnen', 'Möhren und Kartoffeln', 'Pflaumen und Klöße']),
    ('Was ist beim hessischen „Handkäs mit Musik“ die „Musik“?', 'Eine Marinade mit Zwiebeln', ['Ein Glas Apfelwein', 'Scharfer Senf', 'Eine Scheibe Wurst']),
    ('Was sind in der Pfalz „Grumbeere“?', 'Kartoffeln', ['Stachelbeeren', 'Brombeeren', 'Johannisbeeren']),
    ('Wie nennt man die Frikadelle in Berlin?', 'Bulette', ['Fleischpflanzerl', 'Fleischküchle', 'Frikandel']),
    ('Was ist in Bayern ein „Fleischpflanzerl“?', 'Eine Frikadelle', ['Eine Roulade', 'Ein Fleischspieß', 'Eine Scheibe Leberkäse']),
    ('Was ist ein „Broiler“, wie man ihn vor allem in Ostdeutschland kennt?', 'Ein Brathähnchen', ['Ein Grillwürstchen', 'Ein Toaster-Sandwich', 'Ein Kotelett']),
    ('Was sind „Reiberdatschi“?', 'Kartoffelpuffer', ['Zwetschgenkuchen', 'Käsespätzle', 'Semmelknödel']),
    ('Was ist im Süden Deutschlands „Blaukraut“?', 'Rotkohl', ['Grünkohl', 'Wirsing', 'Mangold']),
    ('Was ist eine „Stulle“?', 'Eine Scheibe Brot, meist belegt', ['Ein Stück Streuselkuchen', 'Ein Becher Brühe', 'Eine kleine Bratwurst']),
    ('Woraus besteht ein „Strammer Max“ typischerweise?', 'Brot mit Schinken und Spiegelei', ['Brötchen mit Mett und Zwiebeln', 'Toast mit Ananas und Käse', 'Brot mit Leberwurst und Gurke']),
    ('Was ist ein Hamburger „Franzbrötchen“?', 'Ein flaches Zimtgebäck', ['Ein Stück Baguette', 'Ein Käsebrötchen', 'Ein Rosinenbrot']),
    ('Was ist die wichtigste Zutat im bayerischen „Obazda“?', 'Camembert', ['Quark', 'Emmentaler', 'Leberwurst']),
    # Österreich
    ('Was sind in Österreich „Paradeiser“?', 'Tomaten', ['Paprika', 'Granatäpfel', 'Auberginen']),
    ('Welches Obst heißt in Österreich „Marille“?', 'Aprikose', ['Pflaume', 'Pfirsich', 'Mirabelle']),
    ('Was ist in Österreich „Topfen“?', 'Quark', ['Eintopf', 'Frischer Rahm', 'Grießbrei']),
    ('Was ist in Österreich „Kukuruz“?', 'Mais', ['Kürbis', 'Buchweizen', 'Gurke']),
    ('Was kauft man in Österreich, wenn man „Faschiertes“ verlangt?', 'Hackfleisch', ['Gulaschfleisch', 'Aufschnitt', 'Geschnetzeltes']),
    ('Was sind in Österreich „Fisolen“?', 'Grüne Bohnen', ['Linsen', 'Zuckerschoten', 'Radieschen']),
    ('Welcher Salat heißt in Österreich „Vogerlsalat“?', 'Feldsalat', ['Rucola', 'Endivie', 'Kopfsalat']),
    ('Was ist „Kren“?', 'Meerrettich', ['Senf', 'Kresse', 'Knoblauch']),
    ('Was ist in Österreich „Schlagobers“?', 'Schlagsahne', ['Eischnee', 'Vanillesoße', 'Buttercreme']),
    # Schweiz
    ('Was sind in der Schweiz „Rüebli“?', 'Karotten', ['Rübensirup', 'Radieschen', 'Rote Bete']),
    ('Was bekommt man in der Schweiz, wenn man eine „Glace“ bestellt?', 'Speiseeis', ['Kuchenglasur', 'Eiswürfel', 'Götterspeise']),
]
for q in NAMES:
    add(q)


def both(de_q, de_right, de_wrong, en_q, en_right, en_wrong):
    add((de_q, de_right, de_wrong), (en_q, en_right, en_wrong))


# ---------------------------------------------------------------- Käse
CHEESE_ORIGIN = [  # Käse, Land (de, en), falsche Länder (de, en)
    ('Manchego', ('Spanien', 'Spain'), (['Italien', 'Portugal', 'Mexiko'], ['Italy', 'Portugal', 'Mexico'])),
    ('Halloumi', ('Zypern', 'Cyprus'), (['Türkei', 'Libanon', 'Bulgarien'], ['Turkey', 'Lebanon', 'Bulgaria'])),
    ('Cheddar', ('England', 'England'), (['Irland', 'USA', 'Niederlande'], ['Ireland', 'United States', 'Netherlands'])),
    ('Gruyère', ('Schweiz', 'Switzerland'), (['Deutschland', 'Belgien', 'Österreich'], ['Germany', 'Belgium', 'Austria'])),
    ('Havarti', ('Dänemark', 'Denmark'), (['Norwegen', 'Finnland', 'Niederlande'], ['Norway', 'Finland', 'Netherlands'])),
    ('Gorgonzola', ('Italien', 'Italy'), (['Frankreich', 'Spanien', 'Griechenland'], ['France', 'Spain', 'Greece'])),
]
for cheese, (dl, el), (dw, ew) in CHEESE_ORIGIN:
    add((f'Aus welchem Land stammt der Käse „{cheese}“?', dl, dw), (f'Which country does {cheese} cheese come from?', el, ew))

both('Aus welcher Milch wird Roquefort hergestellt?', 'Schafsmilch', ['Kuhmilch', 'Ziegenmilch', 'Büffelmilch'],
     'Which milk is Roquefort made from?', "Sheep's milk", ["Cow's milk", "Goat's milk", "Buffalo milk"])
both('Aus welcher Milch wird italienischer Pecorino hergestellt?', 'Schafsmilch', ['Kuhmilch', 'Ziegenmilch', 'Büffelmilch'],
     'Which milk is Italian pecorino made from?', "Sheep's milk", ["Cow's milk", "Goat's milk", "Buffalo milk"])
both('Von welchem Tier stammt die Milch für einen französischen „Chèvre“?', 'Ziege', ['Schaf', 'Kuh', 'Büffel'],
     'Which animal gives the milk for French "chèvre" cheese?', 'Goat', ['Sheep', 'Cow', 'Buffalo'])
both('Wodurch entstehen die Löcher im Emmentaler?', 'Durch Gas, das Bakterien beim Reifen bilden', ['Durch Einstechen mit Nadeln', 'Durch Mäusefraß im Lagerkeller', 'Durch eingeschlossene Wassertropfen'],
     'What causes the holes in Emmental cheese?', 'Gas produced by bacteria during ripening', ['Piercing with needles', 'Mice in the cellar', 'Trapped drops of water'])
both('Welcher dieser Käse ist ein Blauschimmelkäse?', 'Gorgonzola', ['Camembert', 'Feta', 'Appenzeller'],
     'Which of these is a blue cheese?', 'Gorgonzola', ['Camembert', 'Feta', 'Appenzeller'])
both('Welcher Käse gehört klassisch in ein Tiramisu?', 'Mascarpone', ['Ricotta', 'Mozzarella', 'Frischer Ziegenkäse'],
     'Which cheese is used in a classic tiramisu?', 'Mascarpone', ['Ricotta', 'Mozzarella', 'Fresh goat cheese'])
both('Aus welcher französischen Region stammt der Camembert?', 'Normandie', ['Bretagne', 'Provence', 'Burgund'],
     'Which French region does Camembert come from?', 'Normandy', ['Brittany', 'Provence', 'Burgundy'])
both('Welcher Käse lässt sich grillen oder braten, ohne zu zerlaufen?', 'Halloumi', ['Mozzarella', 'Gouda', 'Raclette'],
     'Which cheese can be grilled or fried without melting away?', 'Halloumi', ['Mozzarella', 'Gouda', 'Raclette'])

# ---------------------------------------------------------------- Wein und Schaumwein
both('Welche dieser Rebsorten ergibt typischerweise Rotwein?', 'Merlot', ['Riesling', 'Chardonnay', 'Silvaner'],
     'Which of these grape varieties is typically used for red wine?', 'Merlot', ['Riesling', 'Chardonnay', 'Silvaner'])
both('Welche dieser Rebsorten ist eine weiße?', 'Riesling', ['Syrah', 'Dornfelder', 'Tempranillo'],
     'Which of these is a white grape variety?', 'Riesling', ['Syrah', 'Dornfelder', 'Tempranillo'])
both('Unter welchem französischen Namen ist der Spätburgunder bekannt?', 'Pinot Noir', ['Merlot', 'Cabernet Franc', 'Gamay'],
     'By which French name is the German "Spätburgunder" grape known?', 'Pinot Noir', ['Merlot', 'Cabernet Franc', 'Gamay'])
both('Welche italienische Bezeichnung trägt der Grauburgunder?', 'Pinot Grigio', ['Pinot Bianco', 'Trebbiano', 'Verdicchio'],
     'What is the Italian name for the Pinot Gris grape?', 'Pinot Grigio', ['Pinot Bianco', 'Trebbiano', 'Verdicchio'])
both('Aus welcher Rebsorte wird Chianti hauptsächlich gekeltert?', 'Sangiovese', ['Nebbiolo', 'Barbera', 'Montepulciano'],
     'Which grape is Chianti mainly made from?', 'Sangiovese', ['Nebbiolo', 'Barbera', 'Montepulciano'])
both('In welcher italienischen Region wird Chianti angebaut?', 'Toskana', ['Piemont', 'Venetien', 'Sizilien'],
     'In which Italian region is Chianti produced?', 'Tuscany', ['Piedmont', 'Veneto', 'Sicily'])
both('Aus welchem Land stammt der Schaumwein Cava?', 'Spanien', ['Frankreich', 'Italien', 'Portugal'],
     'Which country does the sparkling wine cava come from?', 'Spain', ['France', 'Italy', 'Portugal'])
both('Aus welchem Land stammt der Likörwein Sherry?', 'Spanien', ['Portugal', 'England', 'Italien'],
     'Which country does sherry come from?', 'Spain', ['Portugal', 'England', 'Italy'])
both('Aus welcher französischen Region kommt der Weißwein Chablis?', 'Burgund', ['Bordeaux', 'Elsass', 'Loire-Tal'],
     'Which French region does Chablis come from?', 'Burgundy', ['Bordeaux', 'Alsace', 'Loire Valley'])
both('Womit wird der griechische Wein Retsina aromatisiert?', 'Mit Kiefernharz', ['Mit Anis', 'Mit Honig', 'Mit Feigen'],
     'What is the Greek wine retsina flavoured with?', 'Pine resin', ['Anise', 'Honey', 'Figs'])
both('Für welche Rotweinrebe ist Argentinien besonders bekannt?', 'Malbec', ['Pinotage', 'Nebbiolo', 'Zweigelt'],
     'Which red grape is Argentina especially known for?', 'Malbec', ['Pinotage', 'Nebbiolo', 'Zweigelt'])
both('Wie viele normale Weinflaschen (0,75 Liter) passen in eine Magnumflasche?', '2', ['3', '4', '6'],
     'How many standard 0.75-litre bottles does a magnum hold?', '2', ['3', '4', '6'])
add(('Was ist „Federweißer“?', 'Gärender, junger Traubenmost', ['Ein besonders leichter Sekt', 'Ein Obstbrand aus Birnen', 'Ein lange gereifter Weißwein']))

# ---------------------------------------------------------------- Kaffee
both('Was wird bei einem „Affogato“ mit heißem Espresso übergossen?', 'Eine Kugel Vanilleeis', ['Ein Stück Schokolade', 'Geschlagene Sahne', 'Ein Amaretto-Keks'],
     'What is hot espresso poured over in an "affogato"?', 'A scoop of vanilla ice cream', ['A piece of chocolate', 'Whipped cream', 'An amaretti biscuit'])
both('Wie heißt ein Espresso, der mit heißem Wasser aufgefüllt wird?', 'Americano', ['Ristretto', 'Cortado', 'Macchiato'],
     'What is an espresso topped up with hot water called?', 'Americano', ['Ristretto', 'Cortado', 'Macchiato'])
both('Was kommt bei einem klassischen Latte macchiato zuerst ins Glas?', 'Die Milch', ['Der Espresso', 'Der Sirup', 'Das Kakaopulver'],
     'What goes into the glass first for a classic latte macchiato?', 'The milk', ['The espresso', 'The syrup', 'The cocoa powder'])
both('Wie nennt man einen besonders konzentrierten Espresso, der mit weniger Wasser zubereitet wird?', 'Ristretto', ['Lungo', 'Doppio', 'Americano'],
     'What is a very concentrated espresso made with less water called?', 'Ristretto', ['Lungo', 'Doppio', 'Americano'])
both('Welche Kaffeeart enthält deutlich mehr Koffein als Arabica?', 'Robusta', ['Maragogype', 'Bourbon', 'Typica'],
     'Which coffee species contains considerably more caffeine than arabica?', 'Robusta', ['Maragogype', 'Bourbon', 'Typica'])
both('Woran soll der Name „Cappuccino“ erinnern?', 'An die braune Kutte der Kapuzinermönche', ['An die Insel Capri', 'An einen italienischen Barbesitzer', 'An eine Mütze aus Milchschaum'],
     'What is the name "cappuccino" said to refer to?', 'The brown habit of the Capuchin friars', ['The island of Capri', 'An Italian bar owner', 'A bonnet of milk foam'])
add(('Welche Spirituose steckt im nordfriesischen „Pharisäer“?', 'Rum', ['Korn', 'Whiskey', 'Weinbrand']))
add(('Was ist in Wien ein „Einspänner“?', 'Mokka im Glas mit Schlagobers', ['Ein doppelter Espresso ohne alles', 'Kaffee mit Eierlikör', 'Milchkaffee in der großen Schale']))

# ---------------------------------------------------------------- Küchenbegriffe (Begriff -> Bedeutung)
TERMS = [  # Begriff (de, en), Bedeutung (de, en), falsche (de, en)
    (('blanchieren', 'blanching'), ('Kurz in kochendem Wasser garen und kalt abschrecken', 'Briefly boiling, then cooling in cold water'),
     (['In heißem Fett goldbraun backen', 'Über Dampf langsam garen', 'Mit Mehl bestäuben und anbraten'], ['Frying in hot fat until golden', 'Slowly cooking over steam', 'Dusting with flour and searing'])),
    (('flambieren', 'flambéing'), ('Mit Alkohol übergießen und anzünden', 'Pouring alcohol over food and setting it alight'),
     (['Unter dem Grill überbacken', 'Über offenem Holzfeuer räuchern', 'Mit dem Gasbrenner Haut abziehen'], ['Browning under the grill', 'Smoking over a wood fire', 'Peeling skin with a blowtorch'])),
    (('pochieren', 'poaching'), ('In Flüssigkeit knapp unter dem Siedepunkt garen', 'Cooking in liquid just below boiling point'),
     (['In wenig Fett scharf anbraten', 'Im Ofen mit Kruste backen', 'In Salz einlegen'], ['Searing in a little fat', 'Baking with a crust in the oven', 'Curing in salt'])),
    (('parieren (bei Fleisch)', 'trimming meat'), ('Sehnen und Fett wegschneiden', 'Cutting away sinew and fat'),
     (['Dünn klopfen', 'Mit Speckstreifen spicken', 'Vor dem Braten salzen'], ['Pounding it thin', 'Larding it with bacon', 'Salting it before frying'])),
]
for (dn, en_), (dr, er), (dw, ew) in TERMS[:3]:
    add((f'Was bedeutet in der Küche „{dn}“?', dr, dw), (f'What does "{en_}" mean in cooking?', er, ew))
add(('Was macht man, wenn man in der Küche Fleisch „pariert“?', TERMS[3][1][0], TERMS[3][2][0]),
    ('What do you do when you trim a piece of meat for cooking?', TERMS[3][1][1], TERMS[3][2][1]))
both('Wie ist Gemüse geschnitten, das „à la julienne“ zubereitet wird?', 'In feine Streifen', ['In grobe Würfel', 'In dicke Scheiben', 'In Kugeln'],
     'How are vegetables cut when they are cut "julienne"?', 'Into thin strips', ['Into large cubes', 'Into thick slices', 'Into balls'])
both('Wie nennt man in der Küche sehr feine Gemüsewürfel?', 'Brunoise', ['Julienne', 'Chiffonade', 'Tournage'],
     'What is the culinary term for very fine vegetable dice?', 'Brunoise', ['Julienne', 'Chiffonade', 'Tourné'])
both('Was bedeutet „al dente“ wörtlich?', 'Für den Zahn', ['Aus dem Topf', 'Mit Biss und Salz', 'Nach Art des Hauses'],
     'What does "al dente" literally mean?', 'To the tooth', ['From the pot', 'With a pinch of salt', 'House style'])
both('Was passiert beim „Ablöschen“ in der Pfanne?', 'Der Bratensatz wird mit Flüssigkeit gelöst', ['Die Flamme wird mit einem Deckel erstickt', 'Das Fett wird abgegossen', 'Das Fleisch wird in Eiswasser gelegt'],
     'What happens when you "deglaze" a pan?', 'Liquid is added to loosen the browned bits', ['The flame is smothered with a lid', 'The fat is poured off', 'The meat is put into iced water'])
both('Wie nennt man das Garen von vakuumierten Lebensmitteln im Wasserbad bei niedriger Temperatur?', 'Sous-vide', ['Bain-marie', 'Confieren', 'Dämpfen'],
     'What is cooking vacuum-sealed food in a low-temperature water bath called?', 'Sous vide', ['Bain-marie', 'Confit', 'Steaming'])
both('Was bedeutet die Küchenregel „Mise en place“?', 'Alle Zutaten vor dem Kochen vorbereitet bereitstellen', ['Den Teller dekorativ anrichten', 'Nach dem Kochen sofort aufräumen', 'Die Gäste nach Rang platzieren'],
     'What does the kitchen principle "mise en place" mean?', 'Having all ingredients prepared before cooking', ['Arranging the plate decoratively', 'Tidying up right after cooking', 'Seating guests by rank'])
both('Was geschieht mit einem Gericht, wenn man es „gratiniert“?', 'Es wird bei starker Oberhitze überbacken', ['Es wird mit Gelee überzogen', 'Es wird in Eiswasser abgeschreckt', 'Es wird durch ein Sieb gestrichen'],
     'What happens to a dish that is "gratinated"?', 'It is browned under strong top heat', ['It is coated in jelly', 'It is chilled in iced water', 'It is pressed through a sieve'])

# ---------------------------------------------------------------- Saucen, Pasten und ihre Zutaten
both('Welche Kerne gehören ins klassische Pesto alla genovese?', 'Pinienkerne', ['Kürbiskerne', 'Sonnenblumenkerne', 'Pistazien'],
     'Which nuts go into a classic pesto alla genovese?', 'Pine nuts', ['Pumpkin seeds', 'Sunflower seeds', 'Pistachios'])
both('Welche Zutat gibt Aioli den charakteristischen Geschmack?', 'Knoblauch', ['Safran', 'Senf', 'Kapern'],
     'Which ingredient gives aioli its characteristic taste?', 'Garlic', ['Saffron', 'Mustard', 'Capers'])
both('Welches Gemüse gehört in klassisches Tzatziki?', 'Gurke', ['Zucchini', 'Paprika', 'Aubergine'],
     'Which vegetable goes into classic tzatziki?', 'Cucumber', ['Courgette', 'Bell pepper', 'Aubergine'])
both('Woraus besteht eine klassische Béchamelsauce?', 'Butter, Mehl und Milch', ['Eigelb, Öl und Senf', 'Sahne, Käse und Weißwein', 'Butter, Eigelb und Zitrone'],
     'What is a classic béchamel sauce made of?', 'Butter, flour and milk', ['Egg yolk, oil and mustard', 'Cream, cheese and white wine', 'Butter, egg yolk and lemon'])
both('Welche beiden Zutaten bilden die Grundlage einer Sauce hollandaise?', 'Eigelb und Butter', ['Sahne und Mehl', 'Eiweiß und Öl', 'Milch und Senf'],
     'Which two ingredients form the base of hollandaise sauce?', 'Egg yolk and butter', ['Cream and flour', 'Egg white and oil', 'Milk and mustard'])
both('Welches Kraut prägt eine Sauce béarnaise?', 'Estragon', ['Dill', 'Salbei', 'Majoran'],
     'Which herb is characteristic of béarnaise sauce?', 'Tarragon', ['Dill', 'Sage', 'Marjoram'])
both('Welche Frucht ist die Grundlage einer Tapenade?', 'Olive', ['Dattel', 'Feige', 'Tomate'],
     'Which fruit is the basis of tapenade?', 'Olive', ['Date', 'Fig', 'Tomato'])
both('Woraus wird die Paste Tahin hergestellt?', 'Sesam', ['Kichererbsen', 'Erdnüsse', 'Mandeln'],
     'What is tahini made from?', 'Sesame', ['Chickpeas', 'Peanuts', 'Almonds'])
both('Welcher Fisch steckt in der Worcestershiresauce?', 'Sardelle', ['Thunfisch', 'Lachs', 'Kabeljau'],
     'Which fish is an ingredient of Worcestershire sauce?', 'Anchovy', ['Tuna', 'Salmon', 'Cod'])
both('Woraus wird die japanische Würzpaste Miso hauptsächlich hergestellt?', 'Aus fermentierten Sojabohnen', ['Aus getrocknetem Fisch', 'Aus eingelegtem Rettich', 'Aus gerösteten Algen'],
     'What is the Japanese seasoning paste miso mainly made from?', 'Fermented soybeans', ['Dried fish', 'Pickled radish', 'Roasted seaweed'])
both('Aus welchem Land stammt die Kräutersauce Chimichurri?', 'Argentinien', ['Mexiko', 'Spanien', 'Peru'],
     'Which country does chimichurri sauce come from?', 'Argentina', ['Mexico', 'Spain', 'Peru'])
add(('Wie viele Kräuter gehören traditionell in die Frankfurter Grüne Soße?', '7', ['5', '9', '12']))


# Deutsch schon inhaltlich vorhanden, nur anders gefragt (das erkennt der Wortvergleich unten nicht)
COVERED = {
    'Welcher Cocktail besteht aus Champagner und Johannisbeerlikör (Crème de Cassis)?',
    'Welche Beere gibt Gin seinen typischen Geschmack?',
    'Für welche Bierspezialität ist Bamberg besonders bekannt?',
    'Wie heißt das schlanke, zylindrische Glas, aus dem man Kölsch trinkt?',
    'In welcher Stadt heißt das Brötchen „Schrippe“?',
    'Was sind in Österreich „Paradeiser“?',
    'Was ist „Kren“?',
    'Welcher Käse gehört klassisch in ein Tiramisu?',
    'Aus welchem Land stammt der Käse „Gorgonzola“?',
    'Aus welchem Land stammt der Likörwein Sherry?',
    'Wie nennt man einen besonders konzentrierten Espresso, der mit weniger Wasser zubereitet wird?',
    'Welche Kaffeeart enthält deutlich mehr Koffein als Arabica?',
    'Was bedeutet in der Küche „blanchieren“?',
    'Was bedeutet die Küchenregel „Mise en place“?',
    'Welche beiden Zutaten bilden die Grundlage einer Sauce hollandaise?',
}
assert COVERED <= {de[0] for de, _ in Q}, COVERED - {de[0] for de, _ in Q}


# ---------------------------------------------------------------- schreiben
def check(q):
    text, right, wrong = q
    assert 10 <= len(text) <= 300 and text[-1] in '?.:…', text
    assert len(wrong) == 3 and len({right.lower(), *[w.lower() for w in wrong]}) == 4, (text, right, wrong)
    assert all(1 <= len(a) <= 100 for a in [right, *wrong]), text


# Dubletten wie in quiz_build.py: gleiche richtige Antwort und gleicher Titel in Anführungszeichen
# oder (nach Abzug von Füllwörtern) mindestens die Hälfte der seltenen Fragewörter gemeinsam.
STOP = set('''der die das ein eine einer eines welche welcher welches wie wer was wo wann in im auf von zu mit und oder ist hat sind
heißt nennt man wird den dem des für als nicht aus am an bei nach stammt land stadt welchem welchen bundesland französischen region
the a an of is are was which who what where when to and or for from by with not this that does do country come'''.split())


def norm(s):
    return ' '.join(re.findall(r'\w+', s.lower()))


def toks(s):
    return {w for w in norm(s).split() if w not in STOP and len(w) > 2}


def quoted(s):
    return {norm(m) for m in re.findall(r'[„"“]([^“"”]+)[“"”]', s)}


def load_existing(lang):
    pool, df = {}, {}
    for f in sorted(os.listdir(out)):
        if f.startswith(lang + '-') and f.endswith('.json') and f != f'{lang}-food.json':
            for q in json.load(open(os.path.join(out, f), encoding='utf-8'))['questions']:
                pool.setdefault(q['correct'].lower(), []).append(q['text'])
                for w in toks(q['text']):
                    df[w] = df.get(w, 0) + 1
    return pool, df


def duplicate_of(text, right, pool, df):
    rare = lambda t: {w for w in t if df.get(w, 0) <= 60}
    tq, qq = rare(toks(text)), quoted(text)
    for other in pool.get(right.lower(), []):
        if qq & quoted(other):
            return other
        to = rare(toks(other))
        if tq and to and len(tq & to) / min(len(tq), len(to)) >= 0.5:
            return other
    return next((t for ts in pool.values() for t in ts if norm(t) == norm(text)), None)


for lang, idx, src in (('de', 0, 'OpenQuiz-Projekt (eigene Fragen zu Essen und Trinken)'), ('en', 1, 'OpenQuiz project (original questions on food and drink)')):
    qs, seen = [], set()
    pool, df = load_existing(lang)
    for item in Q:
        q = item[idx]
        if not q or q[0] in COVERED:
            continue
        check(q)
        if norm(q[0]) in seen:
            raise SystemExit(f'Doppelte Frage: {q[0]}')
        seen.add(norm(q[0]))
        dup = duplicate_of(q[0], q[1], pool, df)
        if dup:
            print(f'  [{lang}] entfernt: {q[0]}  (schon vorhanden: {dup})')
            continue
        qs.append({'category': 'essen', 'text': q[0], 'correct': q[1], 'wrong': list(q[2])})
    with open(os.path.join(out, f'{lang}-food.json'), 'w', encoding='utf-8') as f:
        json.dump({'language': lang, 'source': src, 'license': 'CC BY-SA 4.0', 'questions': qs}, f, ensure_ascii=False, indent=1)
        f.write('\n')
    print(lang, len(qs))
