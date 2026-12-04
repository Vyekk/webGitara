const THIN_ON_TOP_KEY = 'webgitara:thin-string-on-top';

export class SettingsService {
    // Układ strun w całej aplikacji (gryf, tabulatura, edytor).
    // true = cienka struna e na górze, jak w klasycznej tabulaturze (domyślnie).
    loadThinStringOnTop(): boolean {
        try {
            return localStorage.getItem(THIN_ON_TOP_KEY) !== 'false';
        } catch {
            return true;
        }
    }

    saveThinStringOnTop(value: boolean): void {
        try {
            localStorage.setItem(THIN_ON_TOP_KEY, String(value));
        } catch {
            // brak dostępu do localStorage: ustawienie działa do odświeżenia strony
        }
    }
}
