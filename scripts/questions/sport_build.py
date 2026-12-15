"""Erzeugt de-sport.json und en-sport.json: Regeln, Maße, Begriffe, Geräte, Sportler, Stadien und Trophäen.

    python3 -I scripts/questions/sport_build.py data/questions

Bewusst ohne Austragungsorte Olympischer Spiele und ohne Sieger und Gastgeber der Fußball-WM der Männer; davon
gibt es schon genug. Ebenso ohne Weltrekorde und andere Angaben, die sich bald ändern können.
Fragen, die es in einer anderen Datei derselben Sprache schon gibt, lässt das Skript weg und nennt sie.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from own_common import write

out = sys.argv[1]
Q = []  # (de, en) = (frage, richtig, [3 falsch]); None: nur in der anderen Sprache


def both(de_q, de_right, de_wrong, en_q, en_right, en_wrong):
    Q.append(((de_q, de_right, de_wrong), (en_q, en_right, en_wrong)))


def only_de(q, right, wrong):
    Q.append(((q, right, wrong), None))


def only_en(q, right, wrong):
    Q.append((None, (q, right, wrong)))


# ---------------------------------------------------------------- Mannschaftsgrößen
TEAMS = [  # Frage (de nach „Wie viele Spieler“, en), richtig, [falsch]
    ('einer Wasserballmannschaft sind gleichzeitig im Wasser (inklusive Torwart)', 'How many players of a water polo team are in the water at once, including the goalkeeper?', '7', ['5', '6', '9']),
    ('stehen beim Beachvolleyball pro Team auf dem Feld', 'How many players per team are on court in beach volleyball?', '2', ['3', '4', '6']),
    ('einer Basketballmannschaft stehen gleichzeitig auf dem Feld', 'How many players of a basketball team are on the court at once?', '5', ['6', '7', '4']),
    ('einer Feldhockeymannschaft stehen gleichzeitig auf dem Platz', 'How many players of a field hockey team are on the pitch at once?', '11', ['9', '10', '7']),
    ('einer Mannschaft stehen beim Rugby League auf dem Feld', 'How many players per team are on the field in rugby league?', '13', ['11', '15', '12']),
    ('bilden beim Polo eine Mannschaft', 'How many players make up a polo team?', '4', ['6', '5', '8']),
    ('bilden beim Curling ein Team auf dem Eis (ohne Mixed-Doubles)', 'How many players make up a curling team, not counting mixed doubles?', '4', ['3', '5', '6']),
    ('einer Netball-Mannschaft stehen gleichzeitig auf dem Feld', 'How many players of a netball team are on court at once?', '7', ['5', '6', '9']),
]
for de, en, right, wrong in TEAMS:
    both(f'Wie viele Spieler {de}?', right, wrong, en, right, wrong)

# ---------------------------------------------------------------- Zählweise und Punkte
both('Bis zu wie vielen Punkten wird ein Satz im Tischtennis gespielt?', '11', ['15', '21', '9'],
     'Up to how many points is a game of table tennis played?', '11', ['15', '21', '9'])
both('Nach wie vielen Punkten wechselt beim Tischtennis normalerweise der Aufschlag?', '2', ['1', '3', '5'],
     'After how many points does the serve usually change in table tennis?', '2', ['1', '3', '5'])
both('Bis zu wie vielen Punkten geht im Hallenvolleyball der entscheidende fünfte Satz?', '15', ['25', '21', '11'],
     'Up to how many points is the deciding fifth set in indoor volleyball played?', '15', ['25', '21', '11'])
both('Wie viele Punkte braucht man beim Tennis mindestens, um einen normalen Tiebreak zu gewinnen?', '7', ['5', '6', '10'],
     'What is the minimum number of points needed to win a standard tennis tiebreak?', '7', ['5', '6', '10'])
both('Wie hoch ist das höchstmögliche Break beim Snooker ohne Fouls des Gegners?', '147', ['155', '180', '137'],
     'What is the highest possible break in snooker without any fouls by the opponent?', '147', ['155', '180', '137'])
both('Wie viele Punkte sind beim Bowling in einem Spiel höchstens möglich?', '300', ['200', '360', '250'],
     'What is the maximum score in a single game of ten-pin bowling?', '300', ['200', '360', '250'])
both('Was ist beim Darts das höchste Finish, das sich mit drei Pfeilen und einem Doppel als letztem Wurf erzielen lässt?', '170', ['180', '160', '167'],
     'What is the highest checkout in darts with three darts, finishing on a double?', '170', ['180', '160', '167'])
both('Wie viele Punkte zählt beim Darts das rote Zentrum (Bullseye)?', '50', ['25', '60', '100'],
     'How many points is the bullseye worth in darts?', '50', ['25', '60', '100'])
both('Wie viele Punkte bringt ein Versuch (Try) im Rugby Union?', '5', ['3', '4', '7'],
     'How many points is a try worth in rugby union?', '5', ['3', '4', '7'])
both('Wie viele Punkte bringt ein Field Goal im American Football?', '3', ['1', '2', '6'],
     'How many points is a field goal worth in American football?', '3', ['1', '2', '6'])
both('Wie viele Punkte zählt ein verwandelter Freiwurf im Basketball?', '1', ['2', '3', '0,5'],
     'How many points is a made free throw worth in basketball?', '1', ['2', '3', '0.5'])
both('Wie viele Punkte ist beim Snooker eine rote Kugel wert?', '1', ['2', '5', '7'],
     'How many points is a red ball worth in snooker?', '1', ['2', '5', '7'])
both('Welche Farbe hat beim Snooker die Kugel, die 6 Punkte zählt?', 'Pink', ['Blau', 'Braun', 'Gelb'],
     'Which colour is the snooker ball worth 6 points?', 'Pink', ['Blue', 'Brown', 'Yellow'])
both('Wie viele Punkte erhält der Sieger eines Formel-1-Grand-Prix für die Weltmeisterschaft?', '25', ['10', '20', '30'],
     'How many championship points does the winner of a Formula 1 Grand Prix receive?', '25', ['10', '20', '30'])

# ---------------------------------------------------------------- Spielzeiten
both('Wie lange dauert ein Viertel beim Basketball nach den Regeln des Weltverbands FIBA?', '10 Minuten', ['12 Minuten', '15 Minuten', '8 Minuten'],
     'How long is a quarter in basketball under FIBA rules?', '10 minutes', ['12 minutes', '15 minutes', '8 minutes'])
both('Wie lange dauert ein Viertel in der nordamerikanischen Basketballliga NBA?', '12 Minuten', ['10 Minuten', '15 Minuten', '20 Minuten'],
     'How long is a quarter in the NBA?', '12 minutes', ['10 minutes', '15 minutes', '20 minutes'])
both('Wie lange dauert eine Runde beim Profiboxen der Männer?', '3 Minuten', ['2 Minuten', '4 Minuten', '5 Minuten'],
     'How long is a round in men\'s professional boxing?', '3 minutes', ['2 minutes', '4 minutes', '5 minutes'])
both('Wie lange dauert ein Spiel im Rugby Union (reguläre Spielzeit)?', '80 Minuten', ['60 Minuten', '90 Minuten', '70 Minuten'],
     'What is the regular playing time of a rugby union match?', '80 minutes', ['60 minutes', '90 minutes', '70 minutes'])

# ---------------------------------------------------------------- Maße, Gewichte, Strecken
both('Aus welcher Entfernung wird ein Strafwurf im Handball geworfen?', '7 Meter', ['6 Meter', '9 Meter', '11 Meter'],
     'From what distance is a penalty throw taken in handball?', '7 metres', ['6 metres', '9 metres', '11 metres'])
both('Wie hoch ist das Netz im Hallenvolleyball der Männer?', '2,43 m', ['2,24 m', '2,60 m', '3,05 m'],
     'How high is the net in men\'s indoor volleyball?', '2.43 m', ['2.24 m', '2.60 m', '3.05 m'])
both('Wie breit ist der Schwebebalken im Turnen?', '10 cm', ['5 cm', '16 cm', '20 cm'],
     'How wide is the balance beam in gymnastics?', '10 cm', ['5 cm', '16 cm', '20 cm'])
both('Wie lang ist eine Runde in einem Leichtathletikstadion auf der Innenbahn?', '400 Meter', ['200 Meter', '300 Meter', '500 Meter'],
     'How long is one lap of a standard outdoor athletics track?', '400 metres', ['200 metres', '300 metres', '500 metres'])
both('Wie lang ist die Hürdenstrecke der Männer im olympischen Sprint?', '110 Meter', ['100 Meter', '120 Meter', '150 Meter'],
     'Over what distance do men run the Olympic sprint hurdles?', '110 metres', ['100 metres', '120 metres', '150 metres'])
both('Über welche Distanz führt der klassische Hindernislauf in der Leichtathletik?', '3000 Meter', ['1500 Meter', '5000 Meter', '2000 Meter'],
     'What is the standard distance of the steeplechase in athletics?', '3000 metres', ['1500 metres', '5000 metres', '2000 metres'])
both('Wie schwer ist der Speer der Männer in der Leichtathletik?', '800 Gramm', ['600 Gramm', '1000 Gramm', '1200 Gramm'],
     'How heavy is the men\'s javelin in athletics?', '800 grams', ['600 grams', '1000 grams', '1200 grams'])
both('Wie schwer ist der Diskus der Männer?', '2 kg', ['1 kg', '1,5 kg', '3 kg'],
     'How heavy is the men\'s discus?', '2 kg', ['1 kg', '1.5 kg', '3 kg'])
both('Wie schwer ist die Kugel beim Kugelstoßen der Frauen?', '4 kg', ['3 kg', '5 kg', '6 kg'],
     'How heavy is the shot in women\'s shot put?', '4 kg', ['3 kg', '5 kg', '6 kg'])
both('Wie weit schwimmt man beim Ironman-Triathlon ungefähr?', '3,8 km', ['1,5 km', '2,5 km', '5 km'],
     'Roughly how far is the swim in an Ironman triathlon?', '3.8 km', ['1.5 km', '2.5 km', '5 km'])
both('Wie weit wird beim olympischen Triathlon geschwommen?', '1,5 km', ['750 m', '3,8 km', '2,5 km'],
     'How far is the swim in the Olympic-distance triathlon?', '1.5 km', ['750 m', '3.8 km', '2.5 km'])
both('In welcher Reihenfolge werden die Disziplinen beim Triathlon absolviert?', 'Schwimmen, Radfahren, Laufen', ['Laufen, Radfahren, Schwimmen', 'Schwimmen, Laufen, Radfahren', 'Radfahren, Schwimmen, Laufen'],
     'In which order are the disciplines of a triathlon completed?', 'Swim, bike, run', ['Run, bike, swim', 'Swim, run, bike', 'Bike, swim, run'])

# ---------------------------------------------------------------- Mehrkämpfe
both('Mit welcher Disziplin beginnt der Zehnkampf der Männer?', '100-Meter-Lauf', ['Weitsprung', 'Kugelstoßen', '400-Meter-Lauf'],
     'Which event opens the men\'s decathlon?', '100 metres', ['Long jump', 'Shot put', '400 metres'])
both('Welche Disziplin ersetzt nach den Spielen von Paris 2024 im Modernen Fünfkampf das Springreiten?', 'Hindernislauf', ['Radfahren', 'Bogenschießen', 'Klettern'],
     'Which discipline replaces show jumping in modern pentathlon after the 2024 Paris Games?', 'Obstacle course racing', ['Cycling', 'Archery', 'Climbing'])

# ---------------------------------------------------------------- Begriffe -> Sportart
SPORT_TERMS = [  # Begriff (de, en), Sportart (de, en), falsche (de, en)
    (('Eskimorolle', 'Eskimo roll'), ('Kanusport', 'Kayaking'), (['Schwimmen', 'Turnen', 'Rudern'], ['Swimming', 'Gymnastics', 'Rowing'])),
    (('Riposte', 'riposte'), ('Fechten', 'Fencing'), (['Boxen', 'Judo', 'Tennis'], ['Boxing', 'Judo', 'Tennis'])),
    (('Rochade', 'castling'), ('Schach', 'Chess'), (['Dame', 'Go', 'Backgammon'], ['Draughts', 'Go', 'Backgammon'])),
    (('Scrum (Gedränge)', 'scrum'), ('Rugby', 'Rugby'), (['Handball', 'Lacrosse', 'Wasserball'], ['Handball', 'Lacrosse', 'Water polo'])),
    (('Icing', 'icing'), ('Eishockey', 'Ice hockey'), (['Curling', 'Eiskunstlauf', 'Eisschnelllauf'], ['Curling', 'Figure skating', 'Speed skating'])),
    (('Dohyō', 'dohyō'), ('Sumo', 'Sumo'), (['Judo', 'Kendo', 'Karate'], ['Judo', 'Kendo', 'Karate'])),
    (('Chukka', 'chukka'), ('Polo', 'Polo'), (['Cricket', 'Rudern', 'Curling'], ['Cricket', 'Rowing', 'Curling'])),
    (('Ollie', 'ollie'), ('Skateboarding', 'Skateboarding'), (['Surfen', 'Klettern', 'Turnen'], ['Surfing', 'Climbing', 'Gymnastics'])),
    (('Flickflack', 'flic-flac'), ('Turnen', 'Gymnastics'), (['Tanzen', 'Fechten', 'Gewichtheben'], ['Ballroom dancing', 'Fencing', 'Weightlifting'])),
    (('Pritschen', 'setting with the fingertips (overhand pass)'), ('Volleyball', 'Volleyball'), (['Basketball', 'Handball', 'Faustball'], ['Basketball', 'Handball', 'Water polo'])),
    (('Dunking', 'slam dunk'), ('Basketball', 'Basketball'), (['Volleyball', 'Handball', 'Wasserball'], ['Volleyball', 'Handball', 'Water polo'])),
    (('Wicket', 'wicket'), ('Cricket', 'Cricket'), (['Baseball', 'Golf', 'Polo'], ['Baseball', 'Golf', 'Polo'])),
    (('Homerun', 'home run'), ('Baseball', 'Baseball'), (['Cricket', 'American Football', 'Golf'], ['Cricket', 'American football', 'Golf'])),
    (('Butterfly', 'butterfly stroke'), ('Schwimmen', 'Swimming'), (['Rudern', 'Turnen', 'Eiskunstlauf'], ['Rowing', 'Gymnastics', 'Figure skating'])),
    (('Toeloop', 'toe loop'), ('Eiskunstlauf', 'Figure skating'), (['Turnen', 'Skispringen', 'Snowboard'], ['Gymnastics', 'Ski jumping', 'Snowboarding'])),
    (('Waza-ari', 'waza-ari'), ('Judo', 'Judo'), (['Ringen', 'Boxen', 'Fechten'], ['Wrestling', 'Boxing', 'Fencing'])),
    (('Tsukahara', 'Tsukahara'), ('Turnen', 'Gymnastics'), (['Eiskunstlauf', 'Wasserspringen', 'Skispringen'], ['Figure skating', 'Diving', 'Ski jumping'])),
    (('Bodycheck', 'body check'), ('Eishockey', 'Ice hockey'), (['Tennis', 'Golf', 'Rudern'], ['Tennis', 'Golf', 'Rowing'])),
    (('Quarterback', 'quarterback'), ('American Football', 'American football'), (['Baseball', 'Basketball', 'Cricket'], ['Baseball', 'Basketball', 'Cricket'])),
    (('Pick and Roll', 'pick and roll'), ('Basketball', 'Basketball'), (['Volleyball', 'Baseball', 'Tennis'], ['Volleyball', 'Baseball', 'Tennis'])),
    (('Buzzer Beater', 'buzzer beater'), ('Basketball', 'Basketball'), (['Golf', 'Schach', 'Segeln'], ['Golf', 'Chess', 'Sailing'])),
    (('Spare', 'spare'), ('Bowling', 'Ten-pin bowling'), (['Darts', 'Billard', 'Golf'], ['Darts', 'Billiards', 'Golf'])),
    (('Checkout', 'checkout'), ('Darts', 'Darts'), (['Billard', 'Bowling', 'Golf'], ['Billiards', 'Bowling', 'Golf'])),
    (('Mulligan', 'mulligan'), ('Golf', 'Golf'), (['Curling', 'Bowling', 'Polo'], ['Curling', 'Bowling', 'Polo'])),
    (('Stableford', 'Stableford'), ('Golf', 'Golf'), (['Pferderennen', 'Cricket', 'Rudern'], ['Horse racing', 'Cricket', 'Rowing'])),
    (('Karambolage', 'carom'), ('Billard', 'Billiards'), (['Bowling', 'Darts', 'Schach'], ['Bowling', 'Darts', 'Chess'])),
    (('Gambit', 'gambit'), ('Schach', 'Chess'), (['Fechten', 'Golf', 'Darts'], ['Fencing', 'Golf', 'Darts'])),
    (('Halse', 'jibe'), ('Segeln', 'Sailing'), (['Rudern', 'Schwimmen', 'Reiten'], ['Rowing', 'Swimming', 'Equestrian sport'])),
    (('Skullboot', 'sculling boat'), ('Rudern', 'Rowing'), (['Segeln', 'Rodeln', 'Surfen'], ['Sailing', 'Luge', 'Surfing'])),
    (('Peloton', 'peloton'), ('Radsport', 'Road cycling'), (['Rudern', 'Skispringen', 'Fechten'], ['Rowing', 'Ski jumping', 'Fencing'])),
    (('Besenwagen', 'broom wagon'), ('Radsport', 'Road cycling'), (['Curling', 'Reiten', 'Golf'], ['Curling', 'Equestrian sport', 'Golf'])),
    (('Uppercut', 'uppercut'), ('Boxen', 'Boxing'), (['Fechten', 'Judo', 'Ringen'], ['Fencing', 'Judo', 'Wrestling'])),
    (('Suplex', 'suplex'), ('Ringen', 'Wrestling'), (['Boxen', 'Fechten', 'Taekwondo'], ['Boxing', 'Fencing', 'Taekwondo'])),
    (('Reißen und Stoßen', 'snatch and clean and jerk'), ('Gewichtheben', 'Weightlifting'), (['Kugelstoßen', 'Ringen', 'Rudern'], ['Shot put', 'Wrestling', 'Rowing'])),
    (('Oxer', 'oxer'), ('Springreiten', 'Show jumping'), (['Hürdenlauf', 'Skispringen', 'Turnen'], ['Hurdling', 'Ski jumping', 'Gymnastics'])),
    (('Kata', 'kata'), ('Karate', 'Karate'), (['Boxen', 'Ringen', 'Fechten'], ['Boxing', 'Wrestling', 'Fencing'])),
    (('Strafecke', 'penalty corner'), ('Feldhockey', 'Field hockey'), (['Fußball', 'Handball', 'Lacrosse'], ['Football', 'Handball', 'Lacrosse'])),
    (('Bunt', 'bunt'), ('Baseball', 'Baseball'), (['Golf', 'Tennis', 'Polo'], ['Golf', 'Tennis', 'Polo'])),
    (('Googly', 'googly'), ('Cricket', 'Cricket'), (['Baseball', 'Tischtennis', 'Polo'], ['Baseball', 'Table tennis', 'Polo'])),
    (('Rollwende', 'tumble turn'), ('Schwimmen', 'Swimming'), (['Turnen', 'Segeln', 'Eiskunstlauf'], ['Gymnastics', 'Sailing', 'Figure skating'])),
    (('Loipe', 'cross-country ski trail'), ('Skilanglauf', 'Cross-country skiing'), (['Rodeln', 'Bobsport', 'Eisschnelllauf'], ['Luge', 'Bobsleigh', 'Speed skating'])),
    (('Hillsize', 'hill size'), ('Skispringen', 'Ski jumping'), (['Klettern', 'Radsport', 'Golf'], ['Climbing', 'Road cycling', 'Golf'])),
    (('Toprope', 'top rope'), ('Klettern', 'Climbing'), (['Segeln', 'Turnen', 'Wasserski'], ['Sailing', 'Gymnastics', 'Water skiing'])),
    (('Köcher', 'quiver'), ('Bogenschießen', 'Archery'), (['Fechten', 'Curling', 'Polo'], ['Fencing', 'Curling', 'Polo'])),
]
for (de_t, en_t), (de_r, en_r), (de_w, en_w) in SPORT_TERMS:
    both(f'In welcher Sportart gibt es den Begriff „{de_t}“?', de_r, de_w,
         f'In which sport would you hear the term "{en_t}"?', en_r, en_w)
both('In welcher Sportart heißt das Spielgerät „Shuttlecock“?', 'Badminton', ['Tischtennis', 'Squash', 'Tennis'],
     'In which sport is the object you hit called a shuttlecock?', 'Badminton', ['Table tennis', 'Squash', 'Tennis'])

# ---------------------------------------------------------------- Begriffe -> Bedeutung
both('Was ist beim Skispringen ein „Telemark“?', 'Eine Landung mit Ausfallschritt', ['Der Absprung am Schanzentisch', 'Die Flughaltung mit gekreuzten Ski', 'Der Anlauf in der Hocke'],
     'What is a "telemark" in ski jumping?', 'A landing with one foot ahead of the other', ['The take-off from the table', 'Flying with crossed skis', 'The crouched in-run'])
both('Was bezeichnet man im Golf als „Bogey“?', 'Einen Schlag über Par', ['Einen Schlag unter Par', 'Genau Par', 'Zwei Schläge unter Par'],
     'What is a "bogey" in golf?', 'One stroke over par', ['One stroke under par', 'Exactly par', 'Two strokes under par'])
both('Wie nennt man im Tennis einen direkten Punkt durch einen Aufschlag, den der Gegner nicht berührt?', 'Ass', ['Lob', 'Volley', 'Slice'],
     'What is a serve that the opponent cannot touch called in tennis?', 'Ace', ['Lob', 'Volley', 'Slice'])
both('Wie nennt man im Fußball drei Tore eines Spielers in einem Spiel?', 'Hattrick', ['Triple', 'Grand Slam', 'Treble'],
     'What is it called when a footballer scores three goals in one match?', 'Hat-trick', ['Triple', 'Grand slam', 'Treble'])
both('Was muss ein Biathlet im Sprintrennen nach einem Fehlschuss tun?', 'Eine Strafrunde laufen', ['Das Rennen beenden', 'Eine Minute am Schießstand warten', 'Den Schuss wiederholen'],
     'What does a biathlete have to do after missing a target in a sprint race?', 'Ski a penalty loop', ['Leave the race', 'Sit out for a minute', 'Shoot again'])
both('Was bedeutet beim Boxen die Abkürzung „K. o.“?', 'Knockout', ['Kampfordnung', 'Kick-off', 'Körpertreffer oben'],
     'What does "KO" stand for in boxing?', 'Knockout', ['Keep out', 'Kick-off', 'Knock over'])

both('Was bezeichnet man im Golf als „Par“?', 'Die vorgesehene Zahl an Schlägen', ['Den ersten Abschlag', 'Die Länge des Platzes', 'Den Gleichstand im Stechen'],
     'What does "par" mean in golf?', 'The expected number of strokes', ['The first tee shot', 'The length of the course', 'A tie in a play-off'])
both('Was drückt beim Golf das „Handicap“ aus?', 'Die Spielstärke', ['Die Zahl der Schläger', 'Die Schwierigkeit des Wetters', 'Eine Strafe wegen Zeitspiels'],
     'What does a golf "handicap" express?', "A player's level of ability", ['The number of clubs carried', 'How bad the weather is', 'A penalty for slow play'])
both('Was ist beim Schach ein „Patt“?', 'Kein gültiger Zug, aber kein Schach', ['Ein Matt in zwei Zügen', 'Der Verlust der Dame', 'Eine Niederlage nach Zeit'],
     'What is a "stalemate" in chess?', 'No legal move, but not in check', ['A mate in two moves', 'Losing the queen', 'A loss on time'])
both('Welche Figur kann im Schach „en passant“ geschlagen werden?', 'Ein Bauer', ['Ein Turm', 'Ein Springer', 'Die Dame'],
     'Which chess piece can be captured "en passant"?', 'A pawn', ['A rook', 'A knight', 'The queen'])
both('Was bedeutet „Powerplay“ im Eishockey?', 'Spiel in Überzahl', ['Spiel ohne Torwart', 'Die Verlängerung', 'Ein Schuss mit voller Kraft'],
     'What is a "power play" in ice hockey?', 'Playing with more skaters than the opponent', ['Playing without a goalkeeper', 'Overtime', 'A shot at full power'])
both('Was bedeutet im Basketball ein „Triple-Double“?', 'Zweistellige Werte in drei Statistiken', ['Drei Dreier in Folge', 'Sechs Punkte in einem Angriff', 'Drei Spiele in zwei Tagen'],
     'What is a "triple-double" in basketball?', 'Double figures in three statistical categories', ['Three three-pointers in a row', 'Six points in one possession', 'Three games in two days'])
both('Was ist im Basketball ein „Alley-oop“?', 'Hohes Zuspiel, im Sprung direkt verwertet', ['Wurf von der Mittellinie', 'Dribbling hinter dem Rücken', 'Block am höchsten Punkt'],
     'What is an "alley-oop" in basketball?', 'A lob finished by a teammate in mid-air', ['A shot from half court', 'A behind-the-back dribble', 'A block at the highest point'])
both('Was ist im Baseball ein „Grand Slam“?', 'Homerun bei voll besetzten Bases', ['Vier Strikeouts in Folge', 'Sieg in allen Spielen einer Serie', 'Homerun beim ersten Schlag der Partie'],
     'What is a "grand slam" in baseball?', 'A home run with the bases loaded', ['Four strikeouts in a row', 'Winning every game of a series', 'A home run on the first pitch'])
both('Was ist im Tennis ein „Bagel“?', 'Ein Satzgewinn mit 6:0', ['Ein Aufschlag ins Netz', 'Ein Sieg im Tiebreak', 'Ein Schlag zwischen den Beinen'],
     'What is a "bagel" in tennis?', 'A set won 6-0', ['A serve into the net', 'A tiebreak win', 'A shot between the legs'])
both('Wer ist bei einem Tennisturnier ein „Lucky Loser“?', 'Ein Nachrücker aus der Qualifikation', ['Der Verlierer des Finales', 'Ein Spieler mit Wildcard', 'Der bestplatzierte Ungesetzte'],
     'Who is a "lucky loser" at a tennis tournament?', 'A qualifying loser who gets into the main draw', ['The losing finalist', 'A wild card entrant', 'The best unseeded player'])
both('Was ist im Boxen ein „Rechtsausleger“?', 'Ein Boxer mit rechter Hand vorn', ['Ein Boxer mit starker Rechter', 'Ein Schlag von rechts außen', 'Der rechte Eckpfosten'],
     'What is a "southpaw" in boxing?', 'A boxer who leads with the right hand', ['A boxer with a weak left hand', 'A punch thrown from below', "The referee's assistant"])
both('Was ist im Radsport ein „Wasserträger“?', 'Ein Helfer für den Kapitän', ['Der Fahrer auf dem letzten Platz', 'Ein Betreuer am Straßenrand', 'Der Sieger der Sprintwertung'],
     'What is a "domestique" in road cycling?', 'A rider who works for the team leader', ['The rider in last place', 'A helper at the roadside', 'The winner of the sprint classification'])
both('Wen bezeichnet bei der Tour de France die „Rote Laterne“?', 'Den Letzten der Gesamtwertung', ['Den Führenden der Bergwertung', 'Den ältesten Fahrer', 'Den Sieger der Schlussetappe'],
     'Who is the "lanterne rouge" of the Tour de France?', 'The last rider in the overall standings', ['The leader of the mountains classification', 'The oldest rider', 'The winner of the final stage'])
both('Was bedeutet es beim Rudern, „einen Krebs zu fangen“?', 'Das Ruderblatt bleibt im Wasser hängen', ['Das Boot läuft auf Grund', 'Ein Frühstart', 'Ein Überholen auf der Innenbahn'],
     'What does "catching a crab" mean in rowing?', 'The oar blade gets stuck in the water', ['The boat runs aground', 'A false start', 'Overtaking on the inside lane'])
both('Was ist beim Curling ein „End“?', 'Ein Spielabschnitt', ['Der letzte Stein', 'Die Zielzone', 'Eine Strafe'],
     'What is an "end" in curling?', 'A period of play', ['The last stone', 'The target area', 'A penalty'])
both('Was bedeutet beim alpinen Slalom „Einfädeln“?', 'Eine Torstange gerät zwischen die Ski', ['Ein Ski löst sich am Start', 'Ein Tor wird von oben angefahren', 'Zwei Läufer sind gleichzeitig im Kurs'],
     'What happens when a skier "straddles" a gate in slalom?', 'The pole passes between the skis', ['A ski comes off at the start', 'The gate is taken from above', 'Two racers are on the course at once'])
both('Was versteht man in der Formel 1 unter einem „Undercut“?', 'Früher Boxenstopp, um so zu überholen', ['Abkürzen einer Kurve', 'Ein Unterboden ohne Spoiler', 'Fahren im Windschatten'],
     'What is an "undercut" in Formula 1?', 'Pitting early to get ahead of a rival', ['Cutting a corner', 'A floor without a spoiler', 'Driving in the slipstream'])
both('Was ist im Motorsport die „Pole-Position“?', 'Der erste Startplatz', ['Die schnellste Rennrunde', 'Der Platz des Sicherheitswagens', 'Die Führung bei Rennhälfte'],
     'What is "pole position" in motor racing?', 'The first place on the starting grid', ['The fastest lap of the race', "The safety car's spot", 'The lead at half distance'])
both('Was ist beim Klettern eine „Onsight“-Begehung?', 'Im ersten Versuch ohne Vorwissen', ['Klettern ohne Seil', 'Klettern bei Nacht', 'Aufstieg mit künstlichen Hilfen'],
     'What does an "onsight" ascent mean in climbing?', 'First try, with no prior information', ['Climbing without a rope', 'Climbing at night', 'Climbing with artificial aids'])
both('Was passiert beim Segeln bei einer „Halse“?', 'Das Heck dreht durch den Wind', ['Der Bug dreht durch den Wind', 'Das Segel wird eingeholt', 'Das Boot ankert'],
     'What happens when a sailing boat jibes?', 'The stern turns through the wind', ['The bow turns through the wind', 'The sail is taken down', 'The boat drops anchor'])
both('Was ist im Fußball ein „Panenka“?', 'Ein Elfmeter, sanft in die Mitte gelupft', ['Ein Freistoß unter der Mauer hindurch', 'Ein Einwurf mit Salto', 'Ein Eckball direkt ins Tor'],
     'What is a "Panenka" in football?', 'A penalty softly chipped down the middle', ['A free kick under the wall', 'A somersault throw-in', 'A corner scored directly'])
both('Was ist im Fußball eine „Rabona“?', 'Ein Schuss hinter dem Standbein vorbei', ['Ein Fallrückzieher', 'Ein Kopfball im Flug', 'Ein Pass mit der Hacke'],
     'What is a "rabona" in football?', 'Kicking with one leg wrapped behind the other', ['An overhead kick', 'A diving header', 'A back-heel pass'])
both('Was ist beim Handball ein „Kempa-Trick“?', 'Fangen und Werfen im Sprung in den Torraum', ['Ein Wurf zwischen den Beinen des Torwarts', 'Ein Dribbling hinter dem Rücken', 'Ein angetäuschter Siebenmeter'],
     'What is a "Kempa trick" in handball?', 'Catching and shooting while airborne over the goal area', ["A shot through the keeper's legs", 'A behind-the-back dribble', 'A faked penalty throw'])
both('Wofür steht beim Skispringen der „K-Punkt“?', 'Konstruktionspunkt', ['Kampfrichterpunkt', 'Kurvenpunkt', 'Kontrollpunkt'],
     'What is the "K-point" of a ski jumping hill?', 'The construction point used to score distance', ['The spot where the judges sit', 'The end of the outrun', 'The take-off point'])
both('Was ist beim Marathon der sprichwörtliche „Mann mit dem Hammer“?', 'Ein plötzlicher Leistungseinbruch', ['Der Starter', 'Ein Muskelkrampf vor dem Start', 'Der letzte Läufer im Feld'],
     'What do marathon runners mean by "hitting the wall"?', 'A sudden loss of energy', ['Colliding with a barrier', 'A cramp before the start', 'Finishing last'])
both('Was ist beim Snowboarden eine „goofy“ Fahrweise?', 'Mit dem rechten Fuß vorn', ['Mit dem linken Fuß vorn', 'Rückwärts den Hang hinab', 'Ohne befestigte Bindung'],
     'What does riding "goofy" mean in snowboarding?', 'With the right foot forward', ['With the left foot forward', 'Riding backwards', 'Riding without bindings'])
only_de('Was ist im Fußball ein „Abstauber“?', 'Ein Tor aus kurzer Distanz nach Abpraller', ['Ein Schuss aus der eigenen Hälfte', 'Ein Tor direkt vom Anstoß', 'Ein Foul im Strafraum'])
only_de('Was ist im Fußball eine „Bananenflanke“?', 'Eine stark angeschnittene Flanke', ['Eine flache Flanke ins Aus', 'Eine Flanke mit dem Kopf', 'Eine Flanke von der Mittellinie'])
only_de('Was nennt man im Fußball „Tunnel“?', 'Den Ball durch die Beine des Gegners spielen', ['Den Ball unter der Latte versenken', 'Eine Mauer beim Freistoß', 'Ein Pass durch die ganze Abwehrreihe'])

# ---------------------------------------------------------------- Flaggen und Karten
both('Welche Flagge zeigt im Motorsport das Ende eines Rennens an?', 'Die schwarz-weiß karierte', ['Die rote', 'Die blaue', 'Die grüne'],
     'Which flag signals the end of a motor race?', 'The chequered flag', ['The red flag', 'The blue flag', 'The green flag'])
both('Was bedeutet die blaue Flagge in der Formel 1 für einen Fahrer?', 'Ein schnellerer Wagen will überrunden', ['Das Rennen wird abgebrochen', 'Auf der Strecke liegt Öl', 'Er ist disqualifiziert'],
     'What does a blue flag tell a Formula 1 driver?', 'A faster car is about to lap them', ['The race is stopped', 'There is oil on the track', 'They are disqualified'])
both('Welche Flagge bedeutet in der Formel 1, dass das Rennen oder Training unterbrochen ist?', 'Die rote', ['Die gelbe', 'Die blaue', 'Die schwarze'],
     'Which flag means a Formula 1 session has been stopped?', 'Red', ['Yellow', 'Blue', 'Black'])
both('Welche Kartenfarbe führte der Handball 2016 zusätzlich zu Gelb und Rot ein?', 'Blau', ['Grün', 'Weiß', 'Schwarz'],
     'Which extra card colour did handball introduce in 2016, besides yellow and red?', 'Blue', ['Green', 'White', 'Black'])

# ---------------------------------------------------------------- Radsport
both('Welche Trikotfarbe trägt bei der Tour de France der Führende der Punktewertung?', 'Grün', ['Weiß', 'Rot', 'Rosa'],
     'Which colour is the jersey of the points classification leader in the Tour de France?', 'Green', ['White', 'Red', 'Pink'])
both('Welche Fahrer tragen bei der Tour de France das Weiße Trikot?', 'Den besten Nachwuchsfahrer', ['Den besten Bergfahrer', 'Den kämpferischsten Fahrer', 'Den amtierenden Weltmeister'],
     'Who wears the white jersey in the Tour de France?', 'The best young rider', ['The best climber', 'The most combative rider', 'The reigning world champion'])
both('Welche Farbe hat das Trikot des Gesamtführenden beim Giro d\'Italia?', 'Rosa', ['Gelb', 'Rot', 'Blau'],
     'What colour is the leader\'s jersey in the Giro d\'Italia?', 'Pink', ['Yellow', 'Red', 'Blue'])
both('Welche Farbe hat das Führungstrikot der Spanien-Rundfahrt Vuelta?', 'Rot', ['Gelb', 'Rosa', 'Grün'],
     'What colour is the leader\'s jersey in the Vuelta a España?', 'Red', ['Yellow', 'Pink', 'Green'])

# ---------------------------------------------------------------- Ursprung und Erfinder
ORIGINS = [  # Sportart (de, en), Land (de, en), falsche (de, en)
    (('Capoeira', 'capoeira'), ('Brasilien', 'Brazil'), (['Kuba', 'Angola', 'Portugal'], ['Cuba', 'Angola', 'Portugal'])),
    (('Judo', 'judo'), ('Japan', 'Japan'), (['China', 'Südkorea', 'Thailand'], ['China', 'South Korea', 'Thailand'])),
    (('Taekwondo', 'taekwondo'), ('Korea', 'Korea'), (['Japan', 'China', 'Vietnam'], ['Japan', 'China', 'Vietnam'])),
    (('Muay Thai', 'Muay Thai'), ('Thailand', 'Thailand'), (['Myanmar', 'Kambodscha', 'Indonesien'], ['Myanmar', 'Cambodia', 'Indonesia'])),
    (('Hurling', 'hurling'), ('Irland', 'Ireland'), (['Schottland', 'Wales', 'Island'], ['Scotland', 'Wales', 'Iceland'])),
    (('Korfball', 'korfball'), ('Niederlande', 'Netherlands'), (['Belgien', 'Dänemark', 'Schweden'], ['Belgium', 'Denmark', 'Sweden'])),
    (('Padel', 'padel'), ('Mexiko', 'Mexico'), (['Spanien', 'Argentinien', 'Portugal'], ['Spain', 'Argentina', 'Portugal'])),
]
for (de_s, en_s), (de_r, en_r), (de_w, en_w) in ORIGINS:
    both(f'Aus welchem Land stammt die Sportart {de_s}?', de_r, de_w,
         f'Which country does the sport of {en_s} come from?', en_r, en_w)

both('Wer gilt als Begründer des Judo?', 'Kanō Jigorō', ['Funakoshi Gichin', 'Ueshiba Morihei', 'Mas Oyama'],
     'Who is regarded as the founder of judo?', 'Kanō Jigorō', ['Gichin Funakoshi', 'Morihei Ueshiba', 'Mas Oyama'])
both('Nach welchem englischen Landsitz ist die Sportart Badminton benannt?', 'Badminton House', ['Balmoral Castle', 'Blenheim Palace', 'Highclere Castle'],
     'Which English country house gave badminton its name?', 'Badminton House', ['Balmoral Castle', 'Blenheim Palace', 'Highclere Castle'])
both('Nach welcher englischen Stadt mit berühmter Schule ist eine Ballsportart benannt?', 'Rugby', ['Eton', 'Harrow', 'Winchester'],
     'Which English town with a famous school gave its name to a ball game?', 'Rugby', ['Eton', 'Harrow', 'Winchester'])
both('Wer erfand 1895 das Volleyballspiel?', 'William G. Morgan', ['James Naismith', 'Walter Camp', 'Abner Doubleday'],
     'Who invented volleyball in 1895?', 'William G. Morgan', ['James Naismith', 'Walter Camp', 'Abner Doubleday'])
both('Wer gilt als Begründer der Olympischen Spiele der Neuzeit?', 'Pierre de Coubertin', ['Avery Brundage', 'Henri de Baillet-Latour', 'Jules Rimet'],
     'Who is considered the founder of the modern Olympic Games?', 'Pierre de Coubertin', ['Avery Brundage', 'Henri de Baillet-Latour', 'Jules Rimet'])
both('Welcher deutsch-britische Neurologe begründete in Stoke Mandeville den Vorläufer der Paralympics?', 'Ludwig Guttmann', ['Carl Diem', 'Ferdinand Sauerbruch', 'Theodor Lewald'],
     'Which German-born neurologist started the forerunner of the Paralympics at Stoke Mandeville?', 'Ludwig Guttmann', ['Carl Diem', 'Ferdinand Sauerbruch', 'Theodor Lewald'])
only_de('Wer ist in Deutschland als „Turnvater“ bekannt?', 'Friedrich Ludwig Jahn', ['Carl Diem', 'Johann GutsMuths', 'Adolf Spieß'])

# ---------------------------------------------------------------- Eiskunstlauf und Turnen
both('Welcher Eiskunstlaufsprung heißt im Englischen „Loop“?', 'Rittberger', ['Salchow', 'Lutz', 'Axel'],
     'Which figure skating jump is called the "Rittberger" in German?', 'Loop', ['Salchow', 'Lutz', 'Axel'])
both('Welcher Eiskunstlaufsprung ist nach einem Schweden benannt?', 'Salchow', ['Lutz', 'Axel', 'Toeloop'],
     'Which figure skating jump is named after a Swedish skater?', 'Salchow', ['Lutz', 'Axel', 'Toe loop'])
both('Welches dieser Turngeräte gehört nur zum Wettkampf der Frauen?', 'Stufenbarren', ['Reck', 'Ringe', 'Pauschenpferd'],
     'Which of these apparatus is used only in women\'s gymnastics?', 'Uneven bars', ['Horizontal bar', 'Rings', 'Pommel horse'])
both('Welches dieser Turngeräte gehört nur zum Wettkampf der Männer?', 'Pauschenpferd', ['Schwebebalken', 'Sprungtisch', 'Boden'],
     'Which of these apparatus is used only in men\'s gymnastics?', 'Pommel horse', ['Balance beam', 'Vault', 'Floor'])

# ---------------------------------------------------------------- Trophäen
TROPHIES = [  # Trophäe (de, en), Sportart oder Wettbewerb (de, en), falsche (de, en)
    ('Um welche Trophäe spielen die Golfprofis Europas gegen die der USA bei den Männern?', 'Ryder Cup', ['Davis Cup', 'Presidents Cup', 'Walker Cup'],
     'Which trophy do the men\'s golf teams of Europe and the USA play for?', 'Ryder Cup', ['Davis Cup', 'Presidents Cup', 'Walker Cup']),
    ('Wie heißt der wichtigste Mannschaftswettbewerb im Herrentennis?', 'Davis Cup', ['Ryder Cup', 'Thomas Cup', 'America\'s Cup'],
     'What is the premier international team competition in men\'s tennis called?', 'Davis Cup', ['Ryder Cup', 'Thomas Cup', 'America\'s Cup']),
    ('In welcher Sportart wird der America\'s Cup ausgetragen?', 'Segeln', ['Rudern', 'Polo', 'Golf'],
     'In which sport is the America\'s Cup contested?', 'Sailing', ['Rowing', 'Polo', 'Golf']),
    ('Zwischen welchen beiden Ländern wird im Cricket um „The Ashes“ gespielt?', 'England und Australien', ['Indien und Pakistan', 'Australien und Neuseeland', 'England und Südafrika'],
     'Which two countries play cricket for "The Ashes"?', 'England and Australia', ['India and Pakistan', 'Australia and New Zealand', 'England and South Africa']),
    ('In welcher Sportart wird der Webb Ellis Cup vergeben?', 'Rugby', ['Cricket', 'Polo', 'Netball'],
     'In which sport is the Webb Ellis Cup awarded?', 'Rugby union', ['Cricket', 'Polo', 'Netball']),
    ('Welches Kleidungsstück bekommt der Sieger des Masters-Golfturniers in Augusta?', 'Ein grünes Jackett', ['Eine rote Weste', 'Ein gelbes Trikot', 'Einen blauen Umhang'],
     'What item of clothing is given to the winner of the Masters golf tournament?', 'A green jacket', ['A red waistcoat', 'A yellow jersey', 'A blue cape']),
    ('Wie heißt die Siegertrophäe der British Open im Golf?', 'Claret Jug', ['Wanamaker Trophy', 'Vardon Trophy', 'Borg-Warner Trophy'],
     'What is the trophy of golf\'s Open Championship called?', 'Claret Jug', ['Wanamaker Trophy', 'Vardon Trophy', 'Borg-Warner Trophy']),
    ('Um welche Trophäe wird im Super Bowl gespielt?', 'Vince Lombardi Trophy', ['Larry O\'Brien Trophy', 'Commissioner\'s Trophy', 'Heisman Trophy'],
     'Which trophy is awarded to the winner of the Super Bowl?', 'Vince Lombardi Trophy', ['Larry O\'Brien Trophy', 'Commissioner\'s Trophy', 'Heisman Trophy']),
]
for de_q, de_r, de_w, en_q, en_r, en_w in TROPHIES:
    both(de_q, de_r, de_w, en_q, en_r, en_w)
only_de('Wie wird die Meisterschale der Fußball-Bundesliga scherzhaft genannt?', 'Salatschüssel', ['Suppenterrine', 'Bratpfanne', 'Kuchenplatte'])
only_de('In welcher Stadt findet seit 1985 das Finale des DFB-Pokals statt?', 'Berlin', ['Frankfurt am Main', 'Dortmund', 'München'])

# ---------------------------------------------------------------- Fußball-Europameisterschaften und Frauen
both('Welches Land gewann die im Jahr 2021 ausgetragene Fußball-Europameisterschaft der Männer?', 'Italien', ['England', 'Spanien', 'Frankreich'],
     'Which country won the men\'s European Football Championship played in 2021?', 'Italy', ['England', 'Spain', 'France'])
both('Welches Land gewann 2024 die Fußball-Europameisterschaft der Männer?', 'Spanien', ['England', 'Deutschland', 'Niederlande'],
     'Which country won the men\'s European Football Championship in 2024?', 'Spain', ['England', 'Germany', 'Netherlands'])
both('Welches Land wurde 1988 in München Fußball-Europameister der Männer?', 'Niederlande', ['Sowjetunion', 'Italien', 'BR Deutschland'],
     'Which country won the 1988 men\'s European Championship final in Munich?', 'Netherlands', ['Soviet Union', 'Italy', 'West Germany'])
both('Welches Land gewann 2022 die Fußball-Europameisterschaft der Frauen?', 'England', ['Deutschland', 'Spanien', 'Schweden'],
     'Which country won the Women\'s Euro in 2022?', 'England', ['Germany', 'Spain', 'Sweden'])
both('Welches Land gewann 2023 die Fußball-Weltmeisterschaft der Frauen?', 'Spanien', ['England', 'USA', 'Schweden'],
     'Which country won the 2023 FIFA Women\'s World Cup?', 'Spain', ['England', 'United States', 'Sweden'])

# ---------------------------------------------------------------- Stadien
STADIUMS = [  # Stadion, Stadt (de, en), falsche (de, en)
    ('Anfield', ('Liverpool', 'Liverpool'), (['Manchester', 'Leeds', 'Birmingham'], ['Manchester', 'Leeds', 'Birmingham'])),
    ('Camp Nou', ('Barcelona', 'Barcelona'), (['Madrid', 'Valencia', 'Sevilla'], ['Madrid', 'Valencia', 'Seville'])),
    ('San Siro', ('Mailand', 'Milan'), (['Turin', 'Rom', 'Genua'], ['Turin', 'Rome', 'Genoa'])),
    ('Maracanã', ('Rio de Janeiro', 'Rio de Janeiro'), (['São Paulo', 'Brasília', 'Buenos Aires'], ['São Paulo', 'Brasília', 'Buenos Aires'])),
    ('La Bombonera', ('Buenos Aires', 'Buenos Aires'), (['Montevideo', 'Santiago de Chile', 'Madrid'], ['Montevideo', 'Santiago', 'Madrid'])),
    ('Parc des Princes', ('Paris', 'Paris'), (['Lyon', 'Marseille', 'Brüssel'], ['Lyon', 'Marseille', 'Brussels'])),
    ('Celtic Park', ('Glasgow', 'Glasgow'), (['Edinburgh', 'Dublin', 'Belfast'], ['Edinburgh', 'Dublin', 'Belfast'])),
]
for stadium, (de_r, en_r), (de_w, en_w) in STADIUMS:
    both(f'In welcher Stadt steht das Stadion „{stadium}“?', de_r, de_w,
         f'In which city is the {stadium} stadium?', en_r, en_w)
only_de('In welcher Stadt steht die Veltins-Arena, die Heimat des FC Schalke 04?', 'Gelsenkirchen', ['Bochum', 'Essen', 'Duisburg'])
only_de('In welcher Stadt steht das Millerntor-Stadion?', 'Hamburg', ['Bremen', 'Lübeck', 'Kiel'])
only_de('In welcher Stadt steht das Stadion auf dem Betzenberg?', 'Kaiserslautern', ['Saarbrücken', 'Mainz', 'Karlsruhe'])

# ---------------------------------------------------------------- Rennstrecken und Austragungsorte von Turnieren
TRACKS = [  # Strecke, Land (de, en), falsche (de, en)
    ('Monza', ('Italien', 'Italy'), (['Monaco', 'Spanien', 'Frankreich'], ['Monaco', 'Spain', 'France'])),
    ('Silverstone', ('Großbritannien', 'United Kingdom'), (['Australien', 'USA', 'Irland'], ['Australia', 'United States', 'Ireland'])),
    ('Spa-Francorchamps', ('Belgien', 'Belgium'), (['Frankreich', 'Niederlande', 'Luxemburg'], ['France', 'Netherlands', 'Luxembourg'])),
    ('Suzuka', ('Japan', 'Japan'), (['China', 'Südkorea', 'Malaysia'], ['China', 'South Korea', 'Malaysia'])),
    ('Zandvoort', ('Niederlande', 'Netherlands'), (['Belgien', 'Dänemark', 'Südafrika'], ['Belgium', 'Denmark', 'South Africa'])),
]
for track, (de_r, en_r), (de_w, en_w) in TRACKS:
    both(f'In welchem Land liegt die Rennstrecke von {track}?', de_r, de_w,
         f'In which country is the {track} race circuit?', en_r, en_w)
both('In welcher Stadt liegt die Formel-1-Rennstrecke Interlagos?', 'São Paulo', ['Rio de Janeiro', 'Buenos Aires', 'Mexiko-Stadt'],
     'In which city is the Interlagos race circuit?', 'São Paulo', ['Rio de Janeiro', 'Buenos Aires', 'Mexico City'])
both('Welches Grand-Slam-Tennisturnier wird in Flushing Meadows ausgetragen?', 'US Open', ['French Open', 'Wimbledon', 'Australian Open'],
     'Which Grand Slam tennis tournament is played at Flushing Meadows?', 'US Open', ['French Open', 'Wimbledon', 'Australian Open'])
both('In welcher Stadt werden die Australian Open im Tennis ausgetragen?', 'Melbourne', ['Sydney', 'Brisbane', 'Perth'],
     'In which city is the Australian Open tennis tournament held?', 'Melbourne', ['Sydney', 'Brisbane', 'Perth'])
both('In welchem Schweizer Ort findet das Lauberhornrennen statt?', 'Wengen', ['Adelboden', 'St. Moritz', 'Zermatt'],
     'In which Swiss village is the Lauberhorn downhill race held?', 'Wengen', ['Adelboden', 'St. Moritz', 'Zermatt'])

# ---------------------------------------------------------------- Spitznamen von Vereinen
CLUBS_DE = [  # Spitzname, Verein, falsche
    ('Die Fohlen', 'Borussia Mönchengladbach', ['VfB Stuttgart', 'Hannover 96', 'Werder Bremen']),
    ('Die Werkself', 'Bayer 04 Leverkusen', ['VfL Wolfsburg', 'FC Ingolstadt 04', 'TSG Hoffenheim']),
    ('Die Lilien', 'SV Darmstadt 98', ['Fortuna Düsseldorf', 'VfL Bochum', 'SC Paderborn']),
    ('Die Störche', 'Holstein Kiel', ['Hansa Rostock', 'VfB Lübeck', 'Werder Bremen']),
    ('Die Kiezkicker', 'FC St. Pauli', ['Union Berlin', 'Altona 93', 'Hamburger SV']),
    ('Die Eisernen', '1. FC Union Berlin', ['Energie Cottbus', 'Rot-Weiss Essen', 'Erzgebirge Aue']),
]
for nick, club, wrong in CLUBS_DE:
    only_de(f'Welcher Fußballverein trägt den Spitznamen „{nick}“?', club, wrong)
only_de('Wie heißt das Maskottchen des 1. FC Köln, ein Geißbock?', 'Hennes', ['Erwin', 'Fritzle', 'Emma'])
only_de('Welcher Handballverein trägt den Beinamen „Die Zebras“?', 'THW Kiel', ['SG Flensburg-Handewitt', 'Füchse Berlin', 'SC Magdeburg'])
both('Welcher italienische Fußballverein wird „Die alte Dame“ genannt?', 'Juventus Turin', ['AC Mailand', 'AS Rom', 'SSC Neapel'],
     'Which Italian football club is nicknamed "The Old Lady"?', 'Juventus', ['AC Milan', 'Roma', 'Napoli'])
both('Welcher Londoner Fußballverein wird „The Gunners“ genannt?', 'FC Arsenal', ['FC Chelsea', 'Tottenham Hotspur', 'FC Fulham'],
     'Which London football club is nicknamed "The Gunners"?', 'Arsenal', ['Chelsea', 'Tottenham Hotspur', 'Fulham'])

# ---------------------------------------------------------------- Sportlerinnen und Sportler -> Sportart
ATHLETES = [  # Name, Sportart (de, en), falsche (de, en); in beiden Sprachen
    ('Magnus Carlsen', ('Schach', 'Chess'), (['Darts', 'Biathlon', 'Golf'], ['Darts', 'Biathlon', 'Golf'])),
    ('Simone Biles', ('Turnen', 'Gymnastics'), (['Leichtathletik', 'Schwimmen', 'Eiskunstlauf'], ['Athletics', 'Swimming', 'Figure skating'])),
    ('Eliud Kipchoge', ('Marathonlauf', 'Marathon running'), (['Radsport', 'Boxen', 'Fußball'], ['Cycling', 'Boxing', 'Football'])),
    ('Katie Ledecky', ('Schwimmen', 'Swimming'), (['Turnen', 'Tennis', 'Leichtathletik'], ['Gymnastics', 'Tennis', 'Athletics'])),
    ('Armand Duplantis', ('Stabhochsprung', 'Pole vault'), (['Hochsprung', 'Speerwurf', 'Zehnkampf'], ['High jump', 'Javelin', 'Decathlon'])),
    ('Ronnie O’Sullivan', ('Snooker', 'Snooker'), (['Darts', 'Golf', 'Cricket'], ['Darts', 'Golf', 'Cricket'])),
    ('Valentino Rossi', ('Motorradrennsport', 'Motorcycle racing'), (['Radsport', 'Ski alpin', 'Segeln'], ['Road cycling', 'Alpine skiing', 'Sailing'])),
    ('Kelly Slater', ('Surfen', 'Surfing'), (['Skateboarding', 'Snowboarding', 'Segeln'], ['Skateboarding', 'Snowboarding', 'Sailing'])),
    ('Tony Hawk', ('Skateboarding', 'Skateboarding'), (['Surfen', 'BMX', 'Snowboarding'], ['Surfing', 'BMX', 'Snowboarding'])),
    ('Wayne Gretzky', ('Eishockey', 'Ice hockey'), (['Baseball', 'American Football', 'Basketball'], ['Baseball', 'American football', 'Basketball'])),
    ('Sachin Tendulkar', ('Cricket', 'Cricket'), (['Feldhockey', 'Badminton', 'Polo'], ['Field hockey', 'Badminton', 'Polo'])),
    ('Jonah Lomu', ('Rugby', 'Rugby'), (['Boxen', 'Cricket', 'Basketball'], ['Boxing', 'Cricket', 'Basketball'])),
    ('Mikaela Shiffrin', ('Ski alpin', 'Alpine skiing'), (['Biathlon', 'Eiskunstlauf', 'Snowboard'], ['Biathlon', 'Figure skating', 'Snowboarding'])),
    ('Usain Bolt', ('Sprint', 'Sprinting'), (['Weitsprung', 'Boxen', 'Basketball'], ['Long jump', 'Boxing', 'Basketball'])),
    ('Serena Williams', ('Tennis', 'Tennis'), (['Golf', 'Turnen', 'Basketball'], ['Golf', 'Gymnastics', 'Basketball'])),
    ('Michael Jordan', ('Basketball', 'Basketball'), (['American Football', 'Boxen', 'Leichtathletik'], ['American football', 'Boxing', 'Athletics'])),
    ('Tiger Woods', ('Golf', 'Golf'), (['Tennis', 'Cricket', 'Baseball'], ['Tennis', 'Cricket', 'Baseball'])),
    ('Tadej Pogačar', ('Radsport', 'Road cycling'), (['Ski alpin', 'Fußball', 'Tennis'], ['Alpine skiing', 'Football', 'Tennis'])),
    ('Ian Thorpe', ('Schwimmen', 'Swimming'), (['Rudern', 'Rugby', 'Surfen'], ['Rowing', 'Rugby', 'Surfing'])),
    ('Michael van Gerwen', ('Darts', 'Darts'), (['Snooker', 'Eisschnelllauf', 'Radsport'], ['Snooker', 'Speed skating', 'Road cycling'])),
    ('Lindsey Vonn', ('Ski alpin', 'Alpine skiing'), (['Snowboard', 'Eiskunstlauf', 'Turnen'], ['Snowboarding', 'Figure skating', 'Gymnastics'])),
    ('Marcel Hirscher', ('Ski alpin', 'Alpine skiing'), (['Skispringen', 'Biathlon', 'Rodeln'], ['Ski jumping', 'Biathlon', 'Luge'])),
    ('Ole Einar Bjørndalen', ('Biathlon', 'Biathlon'), (['Skispringen', 'Eisschnelllauf', 'Curling'], ['Ski jumping', 'Speed skating', 'Curling'])),
    ('Marit Bjørgen', ('Skilanglauf', 'Cross-country skiing'), (['Eisschnelllauf', 'Handball', 'Skispringen'], ['Speed skating', 'Handball', 'Ski jumping'])),
    ('Yuzuru Hanyu', ('Eiskunstlauf', 'Figure skating'), (['Turnen', 'Judo', 'Skispringen'], ['Gymnastics', 'Judo', 'Ski jumping'])),
    ('Shaun White', ('Snowboard', 'Snowboarding'), (['Surfen', 'Ski alpin', 'BMX'], ['Surfing', 'Alpine skiing', 'BMX'])),
    ('Marc Márquez', ('Motorradrennsport', 'Motorcycle racing'), (['Fußball', 'Tennis', 'Radsport'], ['Football', 'Tennis', 'Road cycling'])),
    ('Haile Gebrselassie', ('Langstreckenlauf', 'Long-distance running'), (['Sprint', 'Boxen', 'Radsport'], ['Sprinting', 'Boxing', 'Road cycling'])),
    ('Allyson Felix', ('Sprint', 'Sprinting'), (['Turnen', 'Tennis', 'Schwimmen'], ['Gymnastics', 'Tennis', 'Swimming'])),
    ('Manny Pacquiao', ('Boxen', 'Boxing'), (['Snooker', 'Judo', 'Ringen'], ['Snooker', 'Judo', 'Wrestling'])),
    ('Rory McIlroy', ('Golf', 'Golf'), (['Snooker', 'Rugby', 'Fußball'], ['Snooker', 'Rugby', 'Football'])),
    ('Annika Sörenstam', ('Golf', 'Golf'), (['Tennis', 'Skilanglauf', 'Schwimmen'], ['Tennis', 'Cross-country skiing', 'Swimming'])),
    ('Jan-Ove Waldner', ('Tischtennis', 'Table tennis'), (['Tennis', 'Eishockey', 'Badminton'], ['Tennis', 'Ice hockey', 'Badminton'])),
    ('Lin Dan', ('Badminton', 'Badminton'), (['Tischtennis', 'Turnen', 'Wasserspringen'], ['Table tennis', 'Gymnastics', 'Diving'])),
    ('Teddy Riner', ('Judo', 'Judo'), (['Ringen', 'Boxen', 'Gewichtheben'], ['Wrestling', 'Boxing', 'Weightlifting'])),
    ('Alexander Karelin', ('Ringen', 'Wrestling'), (['Gewichtheben', 'Boxen', 'Eishockey'], ['Weightlifting', 'Boxing', 'Ice hockey'])),
    ('Jelena Issinbajewa', ('Stabhochsprung', 'Pole vault'), (['Turnen', 'Hochsprung', 'Tennis'], ['Gymnastics', 'High jump', 'Tennis'])),
    ('Javier Sotomayor', ('Hochsprung', 'High jump'), (['Weitsprung', 'Boxen', 'Baseball'], ['Long jump', 'Boxing', 'Baseball'])),
    ('Jan Železný', ('Speerwurf', 'Javelin'), (['Diskuswurf', 'Eishockey', 'Tennis'], ['Discus', 'Ice hockey', 'Tennis'])),
    ('Tom Brady', ('American Football', 'American football'), (['Baseball', 'Basketball', 'Eishockey'], ['Baseball', 'Basketball', 'Ice hockey'])),
    ('Babe Ruth', ('Baseball', 'Baseball'), (['American Football', 'Boxen', 'Golf'], ['American football', 'Boxing', 'Golf'])),
    ('Shane Warne', ('Cricket', 'Cricket'), (['Rugby', 'Tennis', 'Surfen'], ['Rugby', 'Tennis', 'Surfing'])),
    ('Kōhei Uchimura', ('Turnen', 'Gymnastics'), (['Judo', 'Tischtennis', 'Schwimmen'], ['Judo', 'Table tennis', 'Swimming'])),
    ('Adam Peaty', ('Schwimmen', 'Swimming'), (['Rudern', 'Boxen', 'Radsport'], ['Rowing', 'Boxing', 'Road cycling'])),
    ('Alberto Tomba', ('Ski alpin', 'Alpine skiing'), (['Bobsport', 'Fußball', 'Radsport'], ['Bobsleigh', 'Football', 'Road cycling'])),
    ('Adam Ondra', ('Klettern', 'Climbing'), (['Skispringen', 'Kanuslalom', 'Eishockey'], ['Ski jumping', 'Canoe slalom', 'Ice hockey'])),
    ('Judit Polgár', ('Schach', 'Chess'), (['Fechten', 'Schwimmen', 'Tennis'], ['Fencing', 'Swimming', 'Tennis'])),
]
EN_NAMES = {'Jelena Issinbajewa': 'Yelena Isinbayeva'}
for name, (de_r, en_r), (de_w, en_w) in ATHLETES:
    both(f'In welcher Sportart wurde {name} bekannt?', de_r, de_w,
         f'In which sport did {EN_NAMES.get(name, name)} become famous?', en_r, en_w)

ATHLETES_DE = [
    ('Timo Boll', 'Tischtennis', ['Tennis', 'Badminton', 'Squash']),
    ('Jan Frodeno', 'Triathlon', ['Radsport', 'Schwimmen', 'Biathlon']),
    ('Fabian Hambüchen', 'Turnen', ['Ringen', 'Leichtathletik', 'Gewichtheben']),
    ('Isabell Werth', 'Dressurreiten', ['Springreiten', 'Sportschießen', 'Segeln']),
    ('Natalie Geisenberger', 'Rennrodeln', ['Bobfahren', 'Skeleton', 'Eisschnelllauf']),
    ('Francesco Friedrich', 'Bobsport', ['Rennrodeln', 'Skispringen', 'Nordische Kombination']),
    ('Kristina Vogel', 'Bahnradsport', ['Mountainbike', 'Eisschnelllauf', 'Rudern']),
    ('Birgit Fischer', 'Kanurennsport', ['Rudern', 'Schwimmen', 'Segeln']),
    ('Oliver Zeidler', 'Rudern', ['Kanu', 'Schwimmen', 'Segeln']),
    ('Malaika Mihambo', 'Weitsprung', ['Hochsprung', 'Sprint', 'Hürdenlauf']),
    ('Niklas Kaul', 'Zehnkampf', ['Speerwurf', 'Stabhochsprung', 'Marathon']),
    ('Matthias Steiner', 'Gewichtheben', ['Ringen', 'Kugelstoßen', 'Judo']),
    ('Britta Heidemann', 'Fechten', ['Judo', 'Taekwondo', 'Sportschießen']),
    ('Henry Maske', 'Boxen', ['Ringen', 'Judo', 'Handball']),
    ('Franziska van Almsick', 'Schwimmen', ['Leichtathletik', 'Eiskunstlauf', 'Tennis']),
    ('Leon Draisaitl', 'Eishockey', ['Handball', 'Basketball', 'Feldhockey']),
    ('Stefan Kretzschmar', 'Handball', ['Volleyball', 'Eishockey', 'Basketball']),
    ('Anni Friesinger', 'Eisschnelllauf', ['Eiskunstlauf', 'Ski alpin', 'Nordische Kombination']),
    ('Martin Kaymer', 'Golf', ['Tennis', 'Darts', 'Segeln']),
    ('Laura Dahlmeier', 'Biathlon', ['Rennrodeln', 'Eiskunstlauf', 'Skispringen']),
    ('Felix Neureuther', 'Ski alpin', ['Skispringen', 'Snowboard', 'Biathlon']),
    ('Maria Höfl-Riesch', 'Ski alpin', ['Biathlon', 'Rennrodeln', 'Eisschnelllauf']),
    ('Katja Seizinger', 'Ski alpin', ['Skilanglauf', 'Schwimmen', 'Tennis']),
    ('Jens Weißflog', 'Skispringen', ['Bobsport', 'Ski alpin', 'Biathlon']),
    ('Martin Schmitt', 'Skispringen', ['Ski alpin', 'Eishockey', 'Radsport']),
    ('Eric Frenzel', 'Nordische Kombination', ['Ski alpin', 'Bobsport', 'Eisschnelllauf']),
    ('Gunda Niemann-Stirnemann', 'Eisschnelllauf', ['Eiskunstlauf', 'Skilanglauf', 'Schwimmen']),
    ('Claudia Pechstein', 'Eisschnelllauf', ['Eiskunstlauf', 'Rennrodeln', 'Biathlon']),
    ('Aljona Savchenko', 'Eiskunstlauf', ['Turnen', 'Eisschnelllauf', 'Tennis']),
    ('Felix Loch', 'Rennrodeln', ['Bobsport', 'Ski alpin', 'Skispringen']),
    ('André Lange', 'Bobsport', ['Skispringen', 'Gewichtheben', 'Biathlon']),
    ('Michael Groß', 'Schwimmen', ['Rudern', 'Leichtathletik', 'Handball']),
    ('Britta Steffen', 'Schwimmen', ['Rudern', 'Turnen', 'Leichtathletik']),
    ('Florian Wellbrock', 'Schwimmen', ['Triathlon', 'Rudern', 'Kanu']),
    ('Ulrike Meyfarth', 'Hochsprung', ['Weitsprung', 'Turnen', 'Speerwurf']),
    ('Heike Drechsler', 'Weitsprung', ['Hochsprung', 'Kugelstoßen', 'Schwimmen']),
    ('Armin Hary', 'Sprint', ['Boxen', 'Radsport', 'Skispringen']),
    ('Gina Lückenkemper', 'Sprint', ['Hochsprung', 'Speerwurf', 'Schwimmen']),
    ('Robert Harting', 'Diskuswurf', ['Speerwurf', 'Ringen', 'Gewichtheben']),
    ('Thomas Röhler', 'Speerwurf', ['Diskuswurf', 'Kugelstoßen', 'Stabhochsprung']),
    ('David Storl', 'Kugelstoßen', ['Speerwurf', 'Gewichtheben', 'Ringen']),
    ('Betty Heidler', 'Hammerwurf', ['Speerwurf', 'Gewichtheben', 'Fechten']),
    ('Jürgen Hingsen', 'Zehnkampf', ['Schwimmen', 'Boxen', 'Radsport']),
    ('Ralf Schumann', 'Sportschießen', ['Bogenschießen', 'Fechten', 'Motorsport']),
    ('Michael Jung', 'Vielseitigkeitsreiten', ['Radsport', 'Rudern', 'Fechten']),
    ('Ludger Beerbaum', 'Springreiten', ['Segeln', 'Golf', 'Radsport']),
    ('Anja Fichtel', 'Fechten', ['Turnen', 'Judo', 'Tennis']),
    ('Sebastian Brendel', 'Kanurennsport', ['Segeln', 'Schwimmen', 'Triathlon']),
    ('Ricarda Funk', 'Kanuslalom', ['Ski alpin', 'Segeln', 'Surfen']),
    ('Erik Zabel', 'Radsport', ['Fußball', 'Tennis', 'Motorsport']),
    ('Sabine Spitz', 'Mountainbike', ['Skilanglauf', 'Klettern', 'Triathlon']),
    ('Regina Halmich', 'Boxen', ['Judo', 'Turnen', 'Gewichtheben']),
    ('Sven Ottke', 'Boxen', ['Ringen', 'Handball', 'Radsport']),
    ('Dimitrij Ovtcharov', 'Tischtennis', ['Tennis', 'Schach', 'Turnen']),
    ('Marc Zwiebler', 'Badminton', ['Tischtennis', 'Tennis', 'Squash']),
    ('Alexander Zverev', 'Tennis', ['Eishockey', 'Golf', 'Basketball']),
    ('Stefan Bradl', 'Motorradrennsport', ['Radsport', 'Ski alpin', 'Skispringen']),
    ('Jutta Kleinschmidt', 'Rallyesport', ['Segeln', 'Reiten', 'Skilanglauf']),
    ('Boris Herrmann', 'Segeln', ['Rudern', 'Schwimmen', 'Klettern']),
    ('Alexander Megos', 'Klettern', ['Turnen', 'Snowboard', 'Ringen']),
    ('Moritz Fürste', 'Feldhockey', ['Eishockey', 'Handball', 'Polo']),
    ('Heiner Brand', 'Handball', ['Eishockey', 'Volleyball', 'Ringen']),
    ('Uwe Gensheimer', 'Handball', ['Basketball', 'Volleyball', 'Eishockey']),
    ('Detlef Schrempf', 'Basketball', ['Handball', 'Volleyball', 'American Football']),
    ('Dennis Schröder', 'Basketball', ['Leichtathletik', 'Handball', 'Boxen']),
    ('Georg Grozer', 'Volleyball', ['Handball', 'Basketball', 'Wasserball']),
    ('Laura Ludwig', 'Beachvolleyball', ['Tennis', 'Handball', 'Leichtathletik']),
    ('Gabriel Clemens', 'Darts', ['Snooker', 'Golf', 'Handball']),
    ('Vincent Keymer', 'Schach', ['Darts', 'Tennis', 'Golf']),
    ('Darja Varfolomeev', 'Rhythmische Sportgymnastik', ['Eiskunstlauf', 'Wasserspringen', 'Fechten']),
    ('Yemisi Ogunleye', 'Kugelstoßen', ['Judo', 'Sprint', 'Boxen']),
    ('Markus Rehm', 'Para-Weitsprung', ['Para-Schwimmen', 'Rollstuhlbasketball', 'Para-Tischtennis']),
]
for name, right, wrong in ATHLETES_DE:
    only_de(f'In welcher Sportart wurde {name} bekannt?', right, wrong)

only_en('In which sport did Sir Steve Redgrave win five Olympic gold medals?', 'Rowing', ['Sailing', 'Cycling', 'Swimming'])
only_en('In which sport did Sir Chris Hoy become a multiple Olympic champion?', 'Track cycling', ['Rowing', 'Athletics', 'Sailing'])
only_en('In which sport did Tom Daley win Olympic gold?', 'Diving', ['Swimming', 'Gymnastics', 'Trampoline'])

# ---------------------------------------------------------------- Allerlei
both('Aus welchem Metall bestehen olympische Goldmedaillen überwiegend?', 'Silber', ['Gold', 'Bronze', 'Kupfer'],
     'What are Olympic gold medals mostly made of?', 'Silver', ['Gold', 'Bronze', 'Copper'])
both('Wie lautete das ursprüngliche olympische Motto „Citius, altius, fortius“ auf Deutsch?', 'Schneller, höher, stärker', ['Weiter, höher, schneller', 'Dabei sein ist alles', 'Kraft, Mut und Ehre'],
     'What does the Olympic motto "Citius, altius, fortius" mean?', 'Faster, higher, stronger', ['Further, higher, faster', 'Taking part is everything', 'Strength, courage and honour'])
both('Wie viele Figuren hat jeder Spieler zu Beginn einer Schachpartie?', '16', ['12', '14', '20'],
     'How many pieces does each player have at the start of a game of chess?', '16', ['12', '14', '20'])
both('Welche Schachfigur darf über andere Figuren springen?', 'Springer', ['Läufer', 'Turm', 'Dame'],
     'Which chess piece can jump over other pieces?', 'Knight', ['Bishop', 'Rook', 'Queen'])
both('Welche Angriffsfläche zählt beim Florettfechten?', 'Nur der Rumpf', ['Der ganze Körper', 'Alles oberhalb der Hüfte', 'Nur die Arme'],
     'What is the valid target area in foil fencing?', 'The torso only', ['The whole body', 'Everything above the waist', 'The arms only'])
both('Welches Alpin-Ski-Rennen erreicht die höchsten Geschwindigkeiten?', 'Abfahrt', ['Slalom', 'Riesenslalom', 'Super-G'],
     'Which alpine skiing event reaches the highest speeds?', 'Downhill', ['Slalom', 'Giant slalom', 'Super-G'])
both('Wie heißt das Spielgerät beim Eishockey?', 'Puck', ['Jack', 'Pin', 'Disc'],
     'What is the disc used in ice hockey called?', 'Puck', ['Jack', 'Pin', 'Discus'])
both('Wie heißt beim Boule die kleine Zielkugel?', 'Schweinchen', ['Mäuschen', 'Küken', 'Häschen'],
     'What is the small target ball in lawn bowls called?', 'The jack', ['The queen', 'The pin', 'The puck'])
both('Womit „wischen“ die Spieler beim Curling vor dem gleitenden Stein?', 'Mit Besen', ['Mit Handschuhen', 'Mit Schiebern', 'Mit Tüchern'],
     'What do curlers use to sweep the ice in front of the stone?', 'Brooms', ['Gloves', 'Squeegees', 'Towels'])
both('Welche Sportart wird auf einer „Planche“ ausgetragen?', 'Fechten', ['Gewichtheben', 'Ringen', 'Bogenschießen'],
     'Which sport takes place on a "piste" that is 14 metres long?', 'Fencing', ['Weightlifting', 'Wrestling', 'Archery'])

assert not [t for de, en in Q for t in (de[0] if de else '', en[0] if en else '')
            if ('Olympischen Sommerspiele' in t or 'Olympischen Winterspiele' in t) and 'statt' in t]

# Inhaltlich schon vorhanden, nur anders gefragt (das erkennt der Wortvergleich nicht)
COVERED = {
    'What does the Olympic motto "Citius, altius, fortius" mean?',
}
assert COVERED <= {q[0] for pair in Q for q in pair if q}, COVERED

# Gleiche Antwort und ähnliche Wörter, aber eine andere Frage
DISTINCT = {
    'In welcher Sportart gibt es den Begriff „Mulligan“?',
    'In welcher Sportart gibt es den Begriff „Stableford“?',
    'Wie viele Spieler einer Feldhockeymannschaft stehen gleichzeitig auf dem Platz?',
    'Welches Land gewann 2024 die Fußball-Europameisterschaft der Männer?',
    'Welches Land gewann 2023 die Fußball-Weltmeisterschaft der Frauen?',
    'How many players of a water polo team are in the water at once, including the goalkeeper?',
    'How many players of a netball team are on court at once?',
    'How many points is a red ball worth in snooker?',
    'What colour is the leader\'s jersey in the Vuelta a España?',
    'Which country does the sport of Muay Thai come from?',
    'Which country won the 2023 FIFA Women\'s World Cup?',
    'Which Grand Slam tennis tournament is played at Flushing Meadows?',
}
assert DISTINCT <= {q[0] for pair in Q for q in pair if q}, DISTINCT - {q[0] for pair in Q for q in pair if q}

write(out, Q, 'sport', 'sport', ('OpenQuiz-Projekt (eigene Sportfragen)', 'OpenQuiz project (original sports questions)'), COVERED, DISTINCT)
