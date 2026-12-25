-- Fragen, bei denen neben der richtigen eine zweite Antwort vertretbar war, etwa weil sie Teil der richtigen ist
-- („Futur“ neben „Futur II“). Auf bestehenden Instanzen bekommt die Frage die neue Fassung als weitere Version, die alte
-- bleibt im Verlauf. Von Hand bearbeitete, gesperrte und Fragen mit offenem Korrekturvorschlag bleiben unangetastet. Auf
-- einer neuen Datenbank gibt es nichts zu ändern.
CREATE TEMPORARY TABLE partial_answers (language, text, old_answers, answers, correct_index) AS VALUES
  ('de', 'Wie heißt der Gründer der Firma LEGO?', ARRAY['Kirk Christiansen', 'Ole Kirk Christiansen', 'Ole Kristiansen', 'Christian Christiansen']::text[], ARRAY['Ole Kirk Christiansen', 'Kjeld Kirk Kristiansen', 'Christian Christiansen', 'Godtfred Kirk Christiansen']::text[], 0),
  ('de', 'Welcher Zeitform kann man die Aussage „Ich werde dich gesehen haben“ zuordnen?', ARRAY['Präteritum', 'Futur', 'Futur II', 'Plusquamperfekt']::text[], ARRAY['Präteritum', 'Futur I', 'Futur II', 'Plusquamperfekt']::text[], 2),
  ('de', 'Was bedeutet „Presto“?', ARRAY['Sehr schnell', 'Mäßig', 'Langsam', 'Schnell']::text[], ARRAY['Sehr schnell', 'Sanft', 'Mäßig', 'Langsam']::text[], 0),
  ('de', 'Welches Instrument spielte Sting bei The Police hauptsächlich?', ARRAY['E-Bass', 'Gitarre', 'Keyboard', 'Schlagzeug']::text[], ARRAY['Trompete', 'E-Bass', 'Keyboard', 'Schlagzeug']::text[], 1),
  ('en', 'Sting, the lead vocalist of The Police, primarily plays what instrument?', ARRAY['Keyboards', 'Guitar', 'Bass Guitar', 'Drums']::text[], ARRAY['Keyboards', 'Bass Guitar', 'Drums', 'Trumpet']::text[], 1),
  ('en', 'What does the term “Paleozoic” mean?', ARRAY['Recent life', 'Age of ancient life', 'Ancient life', 'Middle life']::text[], ARRAY['Visible life', 'Recent life', 'Ancient life', 'Middle life']::text[], 2),
  ('en', 'What kind of Galaxy is the Milky Way?', ARRAY['Barred Spiral', 'Elliptical', 'Irregular', 'Spiral']::text[], ARRAY['Barred Spiral', 'Elliptical', 'Lenticular', 'Irregular']::text[], 0),
  ('en', 'What does a caterpillar turn into?', ARRAY['butterfly', 'moth', 'butterfly or moth', 'larva']::text[], ARRAY['beetle', 'butterfly or moth', 'dragonfly', 'larva']::text[], 1),
  ('en', 'Which of the following is a line in Lou Gehrigs famous farewell speach?', ARRAY['I consider myself the luckiest man in the whole world.', 'Today I am the luckiest man on Earth.', 'Today I consider myself the luckiest man on the face of the Earth.', 'But today I consider myself the luckiest man on the face of the Earth.']::text[], ARRAY['I am the greatest, I said that even before I knew I was.', 'It ain’t over till it’s over.', 'Winning isn’t everything, it’s the only thing.', 'Today I consider myself the luckiest man on the face of the Earth.']::text[], 3),
  ('en', 'What is the capital of Monaco?', ARRAY['Monaco', 'Monaco-Ville', 'Saint Michel', 'Monte Carlo']::text[], ARRAY['Fontvieille', 'Monaco', 'Saint Michel', 'Monte Carlo']::text[], 1),
  ('en', 'What is the name of LSUs mascot?', ARRAY['Tiger', 'Mike the Rabbit', 'Mike the Tiger', 'Michael the Lion']::text[], ARRAY['Tony the Tiger', 'Mike the Rabbit', 'Mike the Tiger', 'Michael the Lion']::text[], 2),
  ('en', 'What is Shawn Michaels real name?', ARRAY['Michael Shawn Hickenbottom', 'Michael Shawn Hicks', 'Michael Shawn', 'Michael Shawn Hills']::text[], ARRAY['Michael Shawn Hickenbottom', 'Michael Shawn Higgins', 'Michael Shawn Hicks', 'Michael Shawn Hills']::text[], 0),
  ('en', 'Hitler promoted General Friedrich Paulus in February 1943, in an attempt to lift his spirits. What was his promotion?', ARRAY['Field Marshal', 'Marshal', 'Senior Field Marshal', 'Senior Marshal']::text[], ARRAY['Field Marshal', 'Colonel General', 'Senior Field Marshal', 'Senior Marshal']::text[], 0);

WITH added AS (
  INSERT INTO question_versions (question_id, version, text, answers, correct_index, source, license_note)
  SELECT q.id, (SELECT max(m.version) + 1 FROM question_versions m WHERE m.question_id = q.id),
         v.text, p.answers, p.correct_index, v.source, v.license_note
    FROM partial_answers p
    JOIN question_versions v ON v.text = p.text AND v.answers @> p.old_answers AND v.answers <@ p.old_answers
    JOIN questions q ON q.id = v.question_id AND q.current_version = v.version AND q.language = p.language AND q.status = 'approved'
   WHERE v.authored_by IS NULL
     AND NOT EXISTS (SELECT 1 FROM contributions c WHERE c.question_id = q.id AND c.status = 'pending')
  RETURNING question_id, version
)
UPDATE questions q SET current_version = a.version FROM added a WHERE q.id = a.question_id;

DROP TABLE partial_answers;
