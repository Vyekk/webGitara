# Podstawowe kroki uruchomienia projektu bez dockera

1. Sklonuj repozytorium:

   ```bash
   git clone <adres_repozytorium>
   ```

2. Przejdź do katalogu projektu:

   ```bash
   cd webGitara
   ```

3. Zainstaluj zależności dla frontendu i backendu:

   ```bash
   npm install
   cd backend
   npm install
   ```

4. Uruchom aplikacje po stronie frontendu i backendu (frontend działa na Vite pod adresem http://localhost:3000):

   ```bash
   npm start
   cd backend
   npm start
   ```
---
# Instrukcja uruchomienia aplikacji przez Dockera

## Wymagania wstępne

- Zainstalowany [Docker](https://www.docker.com/get-started)
- (Opcjonalnie) [Docker Compose](https://docs.docker.com/compose/)

## Szybki start

1. Otwórz terminal w katalogu głównym projektu (`webGitara`).
2. Uruchom polecenie:

   ```powershell
   docker-compose up --build
   ```

   lub jeśli nie masz docker-compose:

   ```powershell
   docker compose up --build
   ```

3. Po zbudowaniu i uruchomieniu kontenerów:
   - Frontend będzie dostępny pod adresem: [http://localhost:3000](http://localhost:3000)
   - Backend (API) będzie dostępny pod adresem: [http://localhost:5000](http://localhost:5000) (lub innym, jeśli zmieniono porty w docker-compose.yml)

4. (Opcjonalnie) Aby zaimportować bazę danych do kontenera MySQL:

   Skopiuj plik bazy danych do kontenera:

   ```powershell
   docker cp m1349_webGitara.sql webgitara-mysql:/import.sql
   ```

   Wejdź do kontenera:

   ```powershell
   docker exec -it webgitara-mysql bash
   ```

   Następnie zaimportuj bazę poleceniem:

   ```bash
   mysql -u root -p mydatabase < /import.sql
   ```

   Po pojawieniu się prośby o hasło wpisz: `rootpassword`

   Wyjdź z kontenera poleceniem:

   ```bash
   exit
   ```

5. Aby zatrzymać kontenery, użyj:

   ```powershell
   docker-compose down
   ```

---

---

# Konfiguracja (`backend/.env`)

Backend wczytuje pierwszy znaleziony plik: `.env.<NODE_ENV>` (np. `.env.development`), a potem `.env`.
Wzór wszystkich zmiennych jest w `backend/.env.example`. Plik `.env` z danymi produkcyjnymi trzymaj tylko na serwerze, nigdy w repozytorium.

| Zmienna | Opis |
| --- | --- |
| `PORT` | Port backendu (domyślnie 5000) |
| `CORS_ORIGIN` | Adres(y) frontendu, które mogą łączyć się z API, rozdzielone przecinkami |
| `APP_URL` | Adres frontendu używany w linkach w mailach (aktywacja konta, reset hasła). Domyślnie pierwszy adres z `CORS_ORIGIN` |
| `NODE_ENV` | `development` albo `production` (na produkcji ciasteczko sesji wymaga https) |
| `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Połączenie z bazą MySQL |
| `JWT_SECRET` | Sekret do podpisywania sesji. **Wymagany**, na produkcji długi losowy ciąg |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_SECURE`, `MAIL_USER`, `MAIL_PASSWORD` | Serwer SMTP do maili |
| `MAIL_FROM` | Adres nadawcy maili (domyślnie `MAIL_USER`) |
| `TRASH_RETENTION_DAYS` | Ile dni usunięty utwór leży w koszu, zanim zostanie trwale usunięty (domyślnie 30) |
| `UNACTIVATED_ACCOUNT_DAYS` | Po ilu dniach usuwać konta, które nie zostały aktywowane (domyślnie 7) |
| `COOKIE_SAMESITE` | `lax`, gdy frontend i API działają pod jedną domeną; `none`, gdy pod różnymi (domyślnie: produkcja `none`, development `lax`) |

Losowy `JWT_SECRET` wygenerujesz poleceniem:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

# Role i uprawnienia

Uprawnienia sprawdza backend, frontend tylko ukrywa niedostępne przyciski.

- **użytkownik**: dodaje, edytuje i usuwa własne utwory, ocenia, komentuje, usuwa własne komentarze, zarządza swoimi ulubionymi
- **moderator**: to co użytkownik oraz usuwanie i edycja dowolnych utworów i komentarzy, kosz, przywracanie z kosza, zgłoszone utwory
- **admin**: to co moderator oraz lista użytkowników, zmiana ról i usuwanie kont

Usunięty utwór trafia do kosza i po `TRASH_RETENTION_DAYS` dniach jest usuwany na stałe.

Hasło musi mieć co najmniej 8 znaków. Adresy e-mail w pliku `m1349_webGitara.sql` są przykładowe (`@example.com`).

# Aktualizacja istniejącej bazy

Zmiany w strukturze bazy są w `backend/migrations/` (pliki uruchamia się po kolei, każdy raz, np. w phpMyAdmin).
Świeża baza utworzona z `m1349_webGitara.sql` ma je już w sobie.

- `001_konta_sesje_email.sql`: wylogowywanie innych urządzeń po zmianie hasła i zmiana adresu e-mail
- `002_prywatne_utwory.sql`: prywatne utwory (import z Rocksmitha); backend dodaje tę kolumnę sam przy starcie
- `003_brzmienie.sql`: brzmienie gitary w utworze (czyste, crunch, przester); backend dodaje kolumny sam przy starcie

# Produkcja w Dockerze

Jeden kontener z backendem, który serwuje też zbudowany frontend, oraz MySQL:

1. Skopiuj `backend/.env.example` do `backend/.env.production` i uzupełnij (m.in. `JWT_SECRET`, `CORS_ORIGIN` i `APP_URL` z publicznym adresem strony, `COOKIE_SAMESITE=lax`, dane SMTP). Dopisz też `MYSQL_ROOT_PASSWORD`, `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD` dla kontenera bazy (te same wartości co `DB_NAME`, `DB_USER`, `DB_PASSWORD`).
2. Uruchom:

   ```bash
   docker compose -f docker-compose.prod.yml up --build -d
   ```

Aplikacja działa na porcie 5000; przed nią postaw serwer z HTTPS (np. reverse proxy w panelu hostingu).

# Sprawdzanie zmian (CI)

Przy każdym Pull Requeście GitHub Actions sprawdza typy i buduje frontend, sprawdza typy backendu oraz buduje obraz produkcyjny Dockera (`.github/workflows/ci.yml`).

