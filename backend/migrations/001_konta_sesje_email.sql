-- Migracja do PR „Poprawki cz. 2”. Uruchom raz na istniejącej bazie (np. w phpMyAdmin) przed wdrożeniem backendu.
-- Świeża baza z m1349_webGitara.sql ma te zmiany już w sobie.

-- Numer wersji sesji: zmiana albo reset hasła podbija go i wylogowuje pozostałe urządzenia.
-- Adres e-mail czekający na potwierdzenie przy zmianie e-maila.
ALTER TABLE `users`
  ADD COLUMN `token_version` int NOT NULL DEFAULT 0,
  ADD COLUMN `pending_email` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci DEFAULT NULL;

-- Nowy typ tokenu: potwierdzenie zmiany adresu e-mail.
INSERT INTO `tokens_types` (`idTokenType`, `name`) VALUES
('c3d4e5f6-a7b8-4c9d-8e0f-1a2b3c4d5e6f', 'email_change');
