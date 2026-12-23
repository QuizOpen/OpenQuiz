-- Bilderrätsel: 60 % der Fragen zu Kunstwerken fragen nach dem Titel statt nach dem Urheber
-- (scripts/questions/data/gemaelde.txt). Auf bestehenden Instanzen bekommt die Frage die neue Fassung als weitere Version,
-- die alte bleibt im Verlauf. Gibt es die Titelfrage zu einem Bild schon, wird die Urheberfrage entfernt (Status
-- „removed“). Von Hand bearbeitete, gesperrte und Fragen mit offenem Korrekturvorschlag bleiben unangetastet. Auf einer
-- neuen Datenbank gibt es nichts zu ändern.
CREATE TEMPORARY TABLE painting_titles (language, image, old_text, text, answers, correct_index) AS VALUES
  ('de', '18292a18b12d95cd93ceac4abe949deb.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Ginevra de’ Benci', 'Mona Lisa', 'La Belle Ferronnière', 'Bildnis der Simonetta Vespucci']::text[], 1),
  ('de', '0014594b2fa71971149b07d6773b4d76.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Das Gastmahl des Belsazar', 'Die Hochzeit zu Kana', 'Das Gastmahl im Hause des Levi', 'Das Abendmahl']::text[], 3),
  ('de', 'c1f1aae08e2e197e13584bfb54d5c16e.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Dame mit dem Hermelin', 'Dame mit dem Eichhörnchen', 'Dame mit dem Einhorn', 'Dame mit dem Schoßhund']::text[], 0),
  ('de', '7cb36904ce765a6fb7f89a782050e290.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Die Auferweckung des Lazarus', 'Die Erschaffung Evas', 'Die Erschaffung Adams', 'Der Sündenfall']::text[], 2),
  ('de', 'aeeeb4e5fbca7fc9b67e1975f4642c48.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Die Geburt der Venus', 'Der Triumph der Galatea', 'Venus und Mars', 'Venus von Urbino']::text[], 0),
  ('de', '5eb8adb6630ccffdb4dd44730bdf9384.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Das Urteil des Paris', 'Der Parnass', 'Der Frühling', 'Der Garten der Hesperiden']::text[], 2),
  ('de', '717ddea8ec321905205fd3f1268a9ba7.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Die Disputation über das Sakrament', 'Die Schule von Athen', 'Der Tempelgang Mariens', 'Das Gastmahl des Platon']::text[], 1),
  ('de', 'f4c3553960912b20c86916585a6c42bc.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Madonna della Sedia', 'Madonna von Foligno', 'Madonna im Rosenhag', 'Sixtinische Madonna']::text[], 3),
  ('de', 'd72c84480ae9e7bfc1aa60afcc7df296.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Die Verlobung der Jungfrau', 'Die Arnolfini-Hochzeit', 'Das Ehepaar Portinari', 'Der Geldwechsler und seine Frau']::text[], 1),
  ('de', 'b1f4009c8f5bdce924919cab85083ff8.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Das Weltgericht', 'Die Versuchung des heiligen Antonius', 'Der Heuwagen', 'Der Garten der Lüste']::text[], 3),
  ('de', '3ba17657cc24a9ada3625aa3cfa67987.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Die Heimkehr der Herde', 'Die Jäger im Schnee', 'Die Volkszählung zu Bethlehem', 'Winterlandschaft mit Vogelfalle']::text[], 1),
  ('de', '6ae323863be465b6bd149d729f833026.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Der Turmbau zu Babel', 'Der Bau der Arche Noah', 'Die Zerstörung Jerichos', 'Der Koloss von Rhodos']::text[], 0),
  ('de', '8a105e539f805c79e02e0634bee556c4.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Das Schlaraffenland', 'Die niederländischen Sprichwörter', 'Die Kinderspiele', 'Der Kampf zwischen Karneval und Fasten']::text[], 1),
  ('de', '4197a7c61ce04300463731d2dfd9259f.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Landschaft mit dem Sturz des Ikarus', 'Die Seeschlacht im Golf von Neapel', 'Landschaft mit der Flucht nach Ägypten', 'Die Kornernte']::text[], 0),
  ('de', '0137cc1e8ca9d061d0e23e6661a3d6b7.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Die Gesandten', 'Die Kaufleute des Stalhofs', 'Die Astronomen', 'Die vier Philosophen']::text[], 0),
  ('de', '720ad45940c6b1f5898858add7bacdf3.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Die Nachtwache', 'Die Vorsteher der Tuchmacherzunft', 'Die Übergabe von Breda', 'Das Festmahl der Bürgerwehr']::text[], 0),
  ('de', '39c235ad6f78e60a70b2ad0a7b5a9426.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Die Vorsteher der Chirurgengilde', 'Die Anatomie des Dr. Deyman', 'Die Anatomie des Dr. Tulp', 'Die Klinik Gross']::text[], 2),
  ('de', '39afbbd90ff0c5b594c003a277deb10a.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Das Mädchen mit dem roten Hut', 'Das Mädchen mit der Flöte', 'Die Dame mit dem Perlenhalsband', 'Das Mädchen mit dem Perlenohrring']::text[], 3),
  ('de', '3fd2ab5915d32514ae8bf4c70ec4ebd3.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Die Frau mit der Waage', 'Die Wäscherin', 'Die Spitzenklöpplerin', 'Dienstmagd mit Milchkrug']::text[], 3),
  ('de', '0f9115c71d4e20c536dcd36fd58299d6.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Ansicht von Delft', 'Ansicht von Dordrecht', 'Ansicht von Haarlem', 'Ansicht von Leiden']::text[], 0),
  ('de', '48a7e0f003f46a0c88120a3574fed2d8.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Die Allegorie des Glaubens', 'Die Musikstunde', 'Das Atelier des Künstlers', 'Die Malkunst']::text[], 3),
  ('de', '2e038860ec233d0e9f6b4c483b41b142.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Die Familie des Malers', 'Die Spinnerinnen', 'Die Familie Karls IV.', 'Las Meninas']::text[], 3),
  ('de', '852a4de0b3f9ae32c011d6ae9b3a9c4d.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Der Edelmann mit der Hand auf der Brust', 'Der Mann mit dem Goldhelm', 'Der fröhliche Trinker', 'Der lachende Kavalier']::text[], 3),
  ('de', 'd414c3ac821cc1f8b968832386de1201.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Das Abendmahl in Emmaus', 'Die Falschspieler', 'Die Verleugnung des Petrus', 'Die Berufung des Hl. Matthäus']::text[], 3),
  ('de', 'da8faba51cdc00e55316083503d87757.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Der junge Lord Lambton', 'Der Knabe in Blau', 'Der Prinz von Wales', 'Der Page']::text[], 1),
  ('de', 'fe651bfc30e6fb02414eb71d6d617641.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Der Wanderer über dem Nebelmeer', 'Morgen im Riesengebirge', 'Der Mönch am Meer', 'Der Watzmann']::text[], 0),
  ('de', '41822612a9d5daafd9eca0991b58f8f3.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Die weißen Felsen von Dover', 'Kreidefelsen auf Rügen', 'Die Klippen von Étretat', 'Die Lebensstufen']::text[], 1),
  ('de', 'a47805ed76541eaf256d8ac4a3beb084.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Der Sturm auf die Bastille', 'Die Barrikade', 'Die Freiheit führt das Volk', 'Der Schwur im Ballhaus']::text[], 2),
  ('de', '436292ba5b616463c9b03e75200860b0.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Die gescheiterte Hoffnung', 'Die Dante-Barke', 'Das Floß der Medusa', 'Der Schiffbruch des Don Juan']::text[], 2),
  ('de', '267e4e51baabf45397bed4e1aad8a6bc.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Der arme Poet', 'Der ewige Hochzeiter', 'Der Bücherwurm', 'Der Hypochonder']::text[], 0),
  ('de', '2c8399d694fee4f76bc2094f73977117.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Der Tod des Marat', 'Der Tod des Chatterton', 'Der Tod des Sokrates', 'Der Tod des Seneca']::text[], 0),
  ('de', '9219a5662299f393e5042278cdfc78e2.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Die Erschießung der Aufständischen', 'Der Kampf mit den Mamelucken', 'Die Erschießung Kaiser Maximilians', 'Das Massaker von Chios']::text[], 0),
  ('de', '8138514daf25b16e0e14444d1ce663ed.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Der Schlaf der Vernunft', 'Titanias Erwachen', 'Der Geist eines Flohs', 'Der Nachtmahr']::text[], 3),
  ('de', '7e885521e9d626bbd5eeea6145241e71.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Die Kapitulation von Yorktown', 'Übergang Washingtons über den Delaware', 'Caesars Übergang über den Rubikon', 'Washington in Valley Forge']::text[], 1),
  ('de', 'd0a3c915d06c8407640f673eabdbcb0c.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Das Angelusläuten', 'Die Ährenleserinnen', 'Die Heumacherinnen', 'Die Kartoffelpflanzer']::text[], 1),
  ('de', 'eec188fa8f018b2735d361542071d810.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Die Lebensinsel', 'Die Toteninsel', 'Die Einschiffung nach Kythera', 'Die Insel der Kalypso']::text[], 1),
  ('de', 'c34e0f766968632a0384261d121e8897.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Sternennacht über der Rhône', 'Mondaufgang', 'Straße mit Zypresse und Stern', 'Sternennacht']::text[], 3),
  ('de', 'de004f69cace63b11ff1b1202f33c015.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Weizenfeld mit Zypressen', 'Die Ernte', 'Krähen über Weizenfeld', 'Weizenfeld mit Schnitter']::text[], 2),
  ('de', '05ade77fd33c6dbb5bfeb56129ca28a0.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Die Themse bei Westminster', 'Nocturne in Blau und Gold', 'Der Hafen von Le Havre bei Nacht', 'Impression, Sonnenaufgang']::text[], 3),
  ('de', 'd3ae05d42f89bceab7689528db720bc7.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['La Danse à Bougival', 'Bal au Moulin Rouge', 'La Musique aux Tuileries', 'Bal du moulin de la Galette']::text[], 3),
  ('de', '80109d9c0fd95de6b44f6448131a8ad7.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Sonntag in Argenteuil', 'La Grenouillère', 'Das Frühstück im Grünen', 'Das Frühstück der Ruderer']::text[], 3),
  ('de', '2d19a14c36fedcd250f2d2b8c7cf1bb4.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Nana', 'Im Moulin Rouge', 'Der Absinth', 'Eine Bar in den Folies-Bergère']::text[], 3),
  ('de', 'd046f9b178bb7ff6a7a8b2a9388760e3.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Ein Sonntagnachmittag auf der Insel La Grande Jatte', 'Musik im Tuileriengarten', 'Die Einschiffung nach Kythera', 'Die Badenden bei Asnières']::text[], 0),
  ('de', '10a7d53bfb8b04396036a47fff6607c9.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Verzweiflung', 'Melancholie', 'Angst', 'Der Schrei']::text[], 3),
  ('de', '19893e888f56d6382062873f17988bd1.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Der Kuss', 'Danaë', 'Judith', 'Die Jungfrau']::text[], 0),
  ('de', 'f8931615e39da857f2d95c9da3011108.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Fritza Riedler', 'Emilie Flöge', 'Adele Bloch-Bauer I', 'Sonja Knips']::text[], 2),
  ('de', '6b30033a215e82959743648d9cf39394.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Der Tag der Götter', 'Das Goldene Zeitalter', 'Die Freude zu leben', 'Woher kommen wir? Wer sind wir? Wohin gehen wir?']::text[], 3),
  ('de', 'dfd13cf013490b7b911a0c96a25c0e63.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Straße in Paris an einem regnerischen Tag', 'Boulevard Montmartre bei Nacht', 'Place de la Concorde', 'Die Regenschirme']::text[], 0),
  ('de', '8b7a6f18600cf64f0a9bfcd069c5892a.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Nighthawks', 'Christinas Welt', 'American Gothic', 'Freiheit von Not']::text[], 2),
  ('de', '18a9c19a12cccf71fe43dfc884271e00.webp', 'Von wem stammt dieses Kunstwerk?', 'Wie heißt dieses Kunstwerk?', ARRAY['Plötzlicher Regen über der Ōhashi-Brücke', 'Die Meeresküste bei Satta', 'Die Strudel von Naruto', 'Die große Welle vor Kanagawa']::text[], 3),
  ('en', '18292a18b12d95cd93ceac4abe949deb.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['La Belle Ferronnière', 'Portrait of Simonetta Vespucci', 'Mona Lisa', 'Ginevra de’ Benci']::text[], 2),
  ('en', '0014594b2fa71971149b07d6773b4d76.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Wedding at Cana', 'The Last Supper', 'Belshazzar’s Feast', 'The Feast in the House of Levi']::text[], 1),
  ('en', 'c1f1aae08e2e197e13584bfb54d5c16e.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['Lady with an Ermine', 'Lady with a Lapdog', 'Lady with a Squirrel', 'Young Woman with a Unicorn']::text[], 0),
  ('en', '7cb36904ce765a6fb7f89a782050e290.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Fall of Man', 'The Raising of Lazarus', 'The Creation of Adam', 'The Creation of Eve']::text[], 2),
  ('en', 'aeeeb4e5fbca7fc9b67e1975f4642c48.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['Venus of Urbino', 'The Triumph of Galatea', 'The Birth of Venus', 'Venus and Mars']::text[], 2),
  ('en', '5eb8adb6630ccffdb4dd44730bdf9384.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Judgement of Paris', 'Primavera', 'Parnassus', 'The Garden of the Hesperides']::text[], 1),
  ('en', '717ddea8ec321905205fd3f1268a9ba7.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Presentation of the Virgin', 'The School of Athens', 'The Disputation of the Holy Sacrament', 'Plato’s Symposium']::text[], 1),
  ('en', 'f4c3553960912b20c86916585a6c42bc.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['Madonna of the Rose Bower', 'Madonna of Foligno', 'Madonna della Seggiola', 'Sistine Madonna']::text[], 3),
  ('en', 'd72c84480ae9e7bfc1aa60afcc7df296.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Moneylender and His Wife', 'The Portinari Couple', 'The Betrothal of the Virgin', 'The Arnolfini Portrait']::text[], 3),
  ('en', 'b1f4009c8f5bdce924919cab85083ff8.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Last Judgment', 'The Temptation of Saint Anthony', 'The Haywain', 'The Garden of Earthly Delights']::text[], 3),
  ('en', '3ba17657cc24a9ada3625aa3cfa67987.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Return of the Herd', 'The Census at Bethlehem', 'Winter Landscape with a Bird Trap', 'The Hunters in the Snow']::text[], 3),
  ('en', '6ae323863be465b6bd149d729f833026.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Fall of Jericho', 'The Colossus of Rhodes', 'The Tower of Babel', 'The Building of Noah’s Ark']::text[], 2),
  ('en', '8a105e539f805c79e02e0634bee556c4.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['Netherlandish Proverbs', 'Children’s Games', 'The Fight Between Carnival and Lent', 'The Land of Cockaigne']::text[], 0),
  ('en', '4197a7c61ce04300463731d2dfd9259f.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['Naval Battle in the Gulf of Naples', 'Landscape with the Fall of Icarus', 'Landscape with the Flight into Egypt', 'The Corn Harvest']::text[], 1),
  ('en', '0137cc1e8ca9d061d0e23e6661a3d6b7.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Merchants of the Steelyard', 'The Ambassadors', 'The Astronomers', 'The Four Philosophers']::text[], 1),
  ('en', '720ad45940c6b1f5898858add7bacdf3.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Night Watch', 'The Surrender of Breda', 'The Syndics of the Drapers’ Guild', 'The Banquet of the Civic Guard']::text[], 0),
  ('en', '39c235ad6f78e60a70b2ad0a7b5a9426.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Gross Clinic', 'The Anatomy Lesson of Dr. Deyman', 'The Syndics of the Surgeons’ Guild', 'The Anatomy Lesson of Dr. Nicolaes Tulp']::text[], 3),
  ('en', '39afbbd90ff0c5b594c003a277deb10a.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['Woman with a Pearl Necklace', 'Girl with a Red Hat', 'Girl with a Flute', 'Girl with a Pearl Earring']::text[], 3),
  ('en', '3fd2ab5915d32514ae8bf4c70ec4ebd3.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Laundress', 'Woman Holding a Balance', 'The Milkmaid', 'The Lacemaker']::text[], 2),
  ('en', '0f9115c71d4e20c536dcd36fd58299d6.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['View of Leiden', 'View of Haarlem', 'View of Delft', 'View of Dordrecht']::text[], 2),
  ('en', '48a7e0f003f46a0c88120a3574fed2d8.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Art of Painting', 'The Allegory of Faith', 'The Music Lesson', 'The Artist’s Studio']::text[], 0),
  ('en', '2e038860ec233d0e9f6b4c483b41b142.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['Charles IV of Spain and His Family', 'Las Meninas', 'The Artist’s Family', 'The Spinners']::text[], 1),
  ('en', '852a4de0b3f9ae32c011d6ae9b3a9c4d.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Nobleman with His Hand on His Chest', 'The Laughing Cavalier', 'The Man with the Golden Helmet', 'The Merry Drinker']::text[], 1),
  ('en', 'd414c3ac821cc1f8b968832386de1201.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Denial of Saint Peter', 'Supper at Emmaus', 'The Calling of Saint Matthew', 'The Cardsharps']::text[], 2),
  ('en', 'da8faba51cdc00e55316083503d87757.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Prince of Wales', 'The Blue Boy', 'Master Lambton', 'The Page Boy']::text[], 1),
  ('en', 'fe651bfc30e6fb02414eb71d6d617641.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['Morning in the Giant Mountains', 'The Watzmann', 'Wanderer above the Sea of Fog', 'The Monk by the Sea']::text[], 2),
  ('en', '41822612a9d5daafd9eca0991b58f8f3.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Cliffs at Étretat', 'The Stages of Life', 'The White Cliffs of Dover', 'Chalk Cliffs on Rügen']::text[], 3),
  ('en', 'a47805ed76541eaf256d8ac4a3beb084.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Tennis Court Oath', 'The Barricade', 'Liberty Leading the People', 'The Storming of the Bastille']::text[], 2),
  ('en', '436292ba5b616463c9b03e75200860b0.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Raft of the Medusa', 'The Barque of Dante', 'The Shipwreck of Don Juan', 'The Wreck of Hope']::text[], 0),
  ('en', '267e4e51baabf45397bed4e1aad8a6bc.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Poor Poet', 'The Eternal Suitor', 'The Hypochondriac', 'The Bookworm']::text[], 0),
  ('en', '2c8399d694fee4f76bc2094f73977117.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Death of Marat', 'The Death of Socrates', 'The Death of Seneca', 'The Death of Chatterton']::text[], 0),
  ('en', '9219a5662299f393e5042278cdfc78e2.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Execution of Emperor Maximilian', 'The Third of May 1808', 'The Second of May 1808', 'The Massacre at Chios']::text[], 1),
  ('en', '8138514daf25b16e0e14444d1ce663ed.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['Titania’s Awakening', 'The Sleep of Reason', 'The Ghost of a Flea', 'The Nightmare']::text[], 3),
  ('en', '7e885521e9d626bbd5eeea6145241e71.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['Washington at Valley Forge', 'Washington Crossing the Delaware', 'The Surrender of Yorktown', 'The Passage of the Rubicon']::text[], 1),
  ('en', 'd0a3c915d06c8407640f673eabdbcb0c.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Angelus', 'The Haymakers', 'The Gleaners', 'The Potato Planters']::text[], 2),
  ('en', 'eec188fa8f018b2735d361542071d810.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Embarkation for Cythera', 'Calypso’s Isle', 'Isle of the Dead', 'Isle of Life']::text[], 2),
  ('en', 'c34e0f766968632a0384261d121e8897.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Starry Night', 'Moonrise', 'Starry Night over the Rhône', 'Road with Cypress and Star']::text[], 0),
  ('en', 'de004f69cace63b11ff1b1202f33c015.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['Wheat Field with Cypresses', 'The Harvest', 'Wheat Field with a Reaper', 'Wheatfield with Crows']::text[], 3),
  ('en', '05ade77fd33c6dbb5bfeb56129ca28a0.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Thames below Westminster', 'Impression, Sunrise', 'The Port of Le Havre, Night Effect', 'Nocturne in Blue and Gold']::text[], 1),
  ('en', 'd3ae05d42f89bceab7689528db720bc7.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['At the Moulin Rouge', 'Dance at Le Moulin de la Galette', 'Music in the Tuileries', 'Dance at Bougival']::text[], 1),
  ('en', '80109d9c0fd95de6b44f6448131a8ad7.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['La Grenouillère', 'Sunday at Argenteuil', 'Luncheon of the Boating Party', 'The Luncheon on the Grass']::text[], 2),
  ('en', '2d19a14c36fedcd250f2d2b8c7cf1bb4.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Absinthe Drinker', 'At the Moulin Rouge', 'Nana', 'A Bar at the Folies-Bergère']::text[], 3),
  ('en', 'd046f9b178bb7ff6a7a8b2a9388760e3.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Embarkation for Cythera', 'A Sunday Afternoon on the Island of La Grande Jatte', 'Music in the Tuileries', 'Bathers at Asnières']::text[], 1),
  ('en', '10a7d53bfb8b04396036a47fff6607c9.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['Melancholy', 'Anxiety', 'The Scream', 'Despair']::text[], 2),
  ('en', '19893e888f56d6382062873f17988bd1.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Virgin', 'The Kiss', 'Judith', 'Danaë']::text[], 1),
  ('en', 'f8931615e39da857f2d95c9da3011108.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['Portrait of Sonja Knips', 'Portrait of Adele Bloch-Bauer I', 'Portrait of Fritza Riedler', 'Portrait of Emilie Flöge']::text[], 1),
  ('en', '6b30033a215e82959743648d9cf39394.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['The Joy of Life', 'The Golden Age', 'Day of the God', 'Where Do We Come From? What Are We? Where Are We Going?']::text[], 3),
  ('en', 'dfd13cf013490b7b911a0c96a25c0e63.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['Place de la Concorde', 'The Umbrellas', 'Paris Street; Rainy Day', 'The Boulevard Montmartre at Night']::text[], 2),
  ('en', '8b7a6f18600cf64f0a9bfcd069c5892a.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['Nighthawks', 'Christina’s World', 'Freedom from Want', 'American Gothic']::text[], 3),
  ('en', '18a9c19a12cccf71fe43dfc884271e00.webp', 'Who created this work of art?', 'What is the title of this work of art?', ARRAY['Sudden Shower over Shin-Ōhashi Bridge', 'The Whirlpools of Naruto', 'The Great Wave off Kanagawa', 'The Sea off Satta']::text[], 2);

CREATE TEMPORARY TABLE painting_targets AS
SELECT q.id, t.*, v.source, v.license_note, v.image_alt,
       EXISTS (SELECT 1 FROM questions o JOIN question_versions w ON w.question_id = o.id AND w.version = o.current_version
                WHERE o.language = t.language AND w.image = t.image AND lower(w.text) = lower(t.text)) AS titled
  FROM painting_titles t
  JOIN question_versions v ON v.image = t.image AND v.text = t.old_text
  JOIN questions q ON q.id = v.question_id AND q.current_version = v.version AND q.language = t.language AND q.status = 'approved'
 WHERE v.authored_by IS NULL
   AND NOT EXISTS (SELECT 1 FROM contributions c WHERE c.question_id = q.id AND c.status = 'pending');

WITH added AS (
  INSERT INTO question_versions (question_id, version, text, answers, correct_index, source, license_note, image, image_alt)
  SELECT id, (SELECT max(m.version) + 1 FROM question_versions m WHERE m.question_id = t.id),
         text, answers, correct_index, source, license_note, image, image_alt
    FROM painting_targets t
   WHERE NOT titled
  RETURNING question_id, version
)
UPDATE questions q SET current_version = a.version FROM added a WHERE q.id = a.question_id;

UPDATE questions q SET status = 'removed' FROM painting_targets t WHERE q.id = t.id AND t.titled;

DROP TABLE painting_targets;
DROP TABLE painting_titles;
