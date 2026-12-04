-- Prywatne utwory (np. zaimportowane z Rocksmitha): widzi je tylko właściciel, nie trafiają do biblioteki.
-- Backend przy starcie sam dodaje tę kolumnę, jeśli jej brakuje; ten plik jest dla porządku i dla baz
-- zarządzanych ręcznie (np. w phpMyAdmin na hostingu).
ALTER TABLE `songs`
  ADD COLUMN `is_private` tinyint(1) NOT NULL DEFAULT 0;
