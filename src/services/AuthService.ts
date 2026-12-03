import { AuthData, Credentials } from 'types';
import API_URL from 'config';
import axios from 'axios';

export class AuthService {
    async login(credentials: Credentials): Promise<AuthData> {
        try {
            const response = await axios.post(`${API_URL}/api/users/sessions`, credentials, { withCredentials: true });
            return response.data;
        } catch (err) {
            // Pokazujemy komunikat z serwera (np. „Konto nieaktywne, sprawdź email.”), a nie ogólny błąd.
            const data = axios.isAxiosError(err) ? err.response?.data : undefined;
            // Limiter prób logowania odsyła zwykły tekst, pozostałe błędy mają pole „error”.
            const serverMessage = typeof data === 'string' ? data : data?.error;
            if (axios.isAxiosError(err) && err.response?.status === 400) {
                throw new Error('Nieprawidłowy login lub hasło');
            }
            throw new Error(serverMessage || 'Błąd logowania');
        }
    }

    async logout(): Promise<void> {
        await axios.delete(`${API_URL}/api/users/sessions/current`, {
            withCredentials: true,
        });
    }
}
