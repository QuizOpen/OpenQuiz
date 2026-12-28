-- Admins können Reviewer ernennen, unabhängig von Partien und Annahmequote.
ALTER TABLE accounts ADD COLUMN is_reviewer boolean NOT NULL DEFAULT false;
