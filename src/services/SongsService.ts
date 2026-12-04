import { Song, SongSummary, Comment } from 'types';
import axios from 'axios';
import API_URL from 'config';

// Komunikat błędu z serwera (pole „error”), w przeciwnym razie ogólny.
const serverError = (error: unknown, fallback: string): Error => {
    const data = axios.isAxiosError(error) ? error.response?.data : undefined;
    const message = typeof data === 'string' ? data : data?.error;
    return new Error(message || fallback);
};

export class SongsService {
    async getSongById(idSong: string): Promise<Song | null> {
        try {
            const response = await axios.get<Song>(`${API_URL}/api/songs/${idSong}`, { withCredentials: true });
            return response.data;
        } catch (error) {
            console.error('Błąd podczas pobierania utworu:', error);
            return null;
        }
    }
    async loadSongs(): Promise<SongSummary[]> {
        try {
            const response = await axios.get<SongSummary[]>(`${API_URL}/api/songs`);
            return response.data;
        } catch (error) {
            console.error('Błąd podczas pobierania piosenek:', error);
            return [];
        }
    }
    async loadDeletedSongs(): Promise<SongSummary[]> {
        try {
            const response = await axios.get<SongSummary[]>(`${API_URL}/api/songs?deleted=true`, {
                withCredentials: true,
            });
            return response.data;
        } catch (error) {
            console.error('Błąd podczas pobierania piosenek:', error);
            return [];
        }
    }

    // Zwraca id nowego utworu.
    async addSong(newSong: any): Promise<string> {
        try {
            const response = await axios.post<{ idSong: string }>(`${API_URL}/api/songs`, newSong, {
                withCredentials: true,
            });
            return response.data.idSong;
        } catch (error) {
            throw serverError(error, 'Nie udało się zapisać utworu.');
        }
    }

    async updateSong(updatedSong: any): Promise<void> {
        try {
            await axios.put(`${API_URL}/api/songs/${updatedSong.idSong}`, updatedSong, { withCredentials: true });
        } catch (error) {
            throw serverError(error, 'Nie udało się zapisać zmian w utworze.');
        }
    }

    async deleteSongById(id: string): Promise<void> {
        try {
            await axios.delete(`${API_URL}/api/songs/${id}`, { withCredentials: true });
        } catch (error) {
            console.error('Błąd podczas usuwania piosenki:', error);
            throw error;
        }
    }

    async addCommentToSong(songId: string, comment: Comment): Promise<void> {
        try {
            await axios.post(
                `${API_URL}/api/songs/${songId}/comments`,
                {
                    idUser: comment.author.idUser,
                    content: comment.content,
                },
                { withCredentials: true },
            );
        } catch (error) {
            console.error('Błąd podczas dodawania komentarza:', error);
            throw error;
        }
    }

    async deleteCommentFromSong(songId: string, commentId: string): Promise<void> {
        try {
            await axios.delete(`${API_URL}/api/songs/${songId}/comments/${commentId}`, { withCredentials: true });
        } catch (error) {
            console.error('Błąd podczas usuwania komentarza:', error);
            throw error;
        }
    }

    async getTopRatedSongs(): Promise<SongSummary[]> {
        try {
            const response = await axios.get<SongSummary[]>(`${API_URL}/api/songs/top-rated`, {
                withCredentials: true,
            });
            return response.data;
        } catch (error) {
            console.error('Błąd podczas pobierania top rated songs:', error);
            return [];
        }
    }

    async saveLastPlayedSong(idUser: string, idSong: string): Promise<void> {
        try {
            await axios.post(
                `${API_URL}/api/songs/last-played`,
                { idUser, idSong },
                {
                    withCredentials: true,
                },
            );
        } catch (error) {
            console.error('Błąd podczas zapisywania ostatnio odtwarzanego utworu:', error);
            throw error;
        }
    }

    async getLastPlayedSongs(idUser: string): Promise<SongSummary[]> {
        try {
            const response = await axios.get<SongSummary[]>(`${API_URL}/api/songs/last-played/${idUser}`, {
                withCredentials: true,
            });
            return response.data;
        } catch (error) {
            console.error('Błąd podczas pobierania ostatnio odtwarzanych utworów:', error);
            return [];
        }
    }

    async rateSong(songId: string, rating: number, idUser: string): Promise<void> {
        try {
            await axios.post(
                `${API_URL}/api/songs/${songId}/ratings`,
                { idUser, rating },
                {
                    withCredentials: true,
                },
            );
        } catch (error) {
            console.error('Błąd podczas oceniania utworu:', error);
            throw error;
        }
    }

    async getSongHistoryVersions(idSong: string): Promise<{ version_number: number; edited_at: string }[]> {
        try {
            const response = await axios.get<{ version_number: number; edited_at: string }[]>(
                `${API_URL}/api/songs/${idSong}/history`,
                { withCredentials: true },
            );
            return response.data;
        } catch (error) {
            console.error('Błąd podczas pobierania wersji historii utworu:', error);
            return [];
        }
    }

    async getSongHistoryVersion(idSong: string, version: string): Promise<{ tablature: any; [key: string]: any }> {
        try {
            const response = await axios.get<{ tablature: any; [key: string]: any }>(
                `${API_URL}/api/songs/${idSong}/history/${version}`,
                { withCredentials: true },
            );
            return response.data;
        } catch (error) {
            console.error('Błąd podczas pobierania konkretnej wersji historii utworu:', error);
            throw error;
        }
    }

    async restoreSong(idSong: string): Promise<void> {
        try {
            await axios.post(`${API_URL}/api/songs/${idSong}/restore`, {}, { withCredentials: true });
        } catch (error) {
            throw serverError(error, 'Nie udało się przywrócić utworu.');
        }
    }

    async dismissSongReports(idSong: string): Promise<void> {
        await axios.delete(`${API_URL}/api/songs/${idSong}/reports`, { withCredentials: true });
    }

    async getAllReportedSongs(): Promise<Array<{ idSong: string }>> {
        try {
            const response = await axios.get(`${API_URL}/api/songs/reported`, {
                withCredentials: true,
            });

            return response.data;
        } catch (error) {
            console.error('Błąd podczas pobierania wszystkich reported:', error);
            return [];
        }
    }
}
