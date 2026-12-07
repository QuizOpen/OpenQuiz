-- Ein Admin, der seine eigene Einreichung zurückzieht, handelt als Autor, nicht als Prüfer (ADR 0001).
-- Bisher stand das nur in der Notiz eines 'rejected'-Beitrags; jetzt hat es einen eigenen Status.
-- Der neue Wert ist erst nach dieser Transaktion nutzbar, daher die Nachträge in 0013.
ALTER TYPE contribution_status ADD VALUE IF NOT EXISTS 'withdrawn';
