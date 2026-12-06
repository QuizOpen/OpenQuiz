-- Fester Kategorienkatalog (nur Admins ändern ihn).
INSERT INTO categories (id, name, language, position) VALUES
  ('geografie',   'Geografie',        'de', 1),
  ('geschichte',  'Geschichte',       'de', 2),
  ('wissenschaft','Wissenschaft',     'de', 3),
  ('natur',       'Natur & Tiere',    'de', 4),
  ('sport',       'Sport',            'de', 5),
  ('kunst',       'Kunst & Kultur',   'de', 6),
  ('musik',       'Musik',            'de', 7),
  ('film',        'Film & TV',        'de', 8),
  ('literatur',   'Literatur',        'de', 9),
  ('essen',       'Essen & Trinken',  'de', 10),
  ('technik',     'Technik & Computer','de', 11),
  ('politik',     'Politik & Gesellschaft','de', 12)
ON CONFLICT (id) DO NOTHING;
