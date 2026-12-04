-- Brzmienie gitary w utworze: czyste / crunch / przester (distortion) i siła przesteru 0–100.
-- Backend dodaje te kolumny sam przy starcie, jeśli ich brakuje.
ALTER TABLE `songs`
  ADD COLUMN `tone_type` varchar(16) NOT NULL DEFAULT 'clean',
  ADD COLUMN `tone_gain` tinyint NOT NULL DEFAULT 50;
