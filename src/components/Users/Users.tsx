import styles from './Users.module.scss';
import Input from 'components/Input/Input';
import { useEffect, useState } from 'react';
import UsersList from 'components/UsersList/UsersList';
import Button from 'components/Button/Button';
import { User } from 'types';
import useAdminUsers from 'utils/admin';

type AccountRole = 'user' | 'moderator' | 'admin';

const Users = () => {
    const [searchTerm, setSearchTerm] = useState('');
    const [selectedUser, setSelectedUser] = useState<User | null>(null);
    const [accountType, setAccountType] = useState<AccountRole>('user');
    const [message, setMessage] = useState<string | null>(null);
    const { changeUserRole, deleteUser, users } = useAdminUsers();

    const handleSearch = (event: React.ChangeEvent<HTMLInputElement>) => {
        setSearchTerm(event.target.value);
    };

    useEffect(() => {
        if (message) {
            const timeout = setTimeout(() => setMessage(null), 3000); // Komunikat znika po 3 sekundach
            return () => clearTimeout(timeout);
        }
    }, [message]);

    useEffect(() => {
        if (!selectedUser) {
            setAccountType('user');
            return;
        }
        // Ustal typ konta na podstawie ról
        if (Array.isArray(selectedUser.roles)) {
            if (selectedUser.roles.includes('admin')) {
                setAccountType('admin');
            } else if (selectedUser.roles.includes('moderator')) {
                setAccountType('moderator');
            } else {
                setAccountType('user');
            }
        } else {
            setAccountType('user');
        }
    }, [selectedUser]);

    const handleAccountTypeChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        setAccountType(event.target.value as AccountRole);
    };

    const handleSaveChanges = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!selectedUser) return;

        // Komunikat dopiero po odpowiedzi serwera, wcześniej sukces pokazywał się także przy błędzie.
        const ok = await changeUserRole(selectedUser.idUser, accountType);
        if (ok) {
            setSelectedUser({ ...selectedUser, roles: [accountType] });
        }
        setMessage(ok ? 'Zapisano typ konta.' : 'Nie udało się zmienić typu konta.');
    };

    const handleDeleteUser = async () => {
        if (!selectedUser) return;

        if (window.confirm(`Czy na pewno chcesz usunąć konto użytkownika ${selectedUser.username}?`)) {
            const ok = await deleteUser(selectedUser.idUser);
            setMessage(ok ? 'Konto zostało usunięte.' : 'Nie udało się usunąć konta.');
            if (ok) setSelectedUser(null);
        }
    };

    const formatDate = (value?: string | Date) =>
        value
            ? new Date(value).toLocaleDateString('pl-PL', { day: 'numeric', month: 'long', year: 'numeric' })
            : 'brak';

    return (
        <div className={styles.wrapper}>
            <h1 className={styles.title}>Użytkownicy</h1>
            <div className={styles.layout}>
                <section className={styles.card}>
                    <label className={styles.searchLabel} htmlFor="search">
                        Szukaj po nazwie
                    </label>
                    <Input id="search" value={searchTerm} onChange={handleSearch}>
                        np. konrad
                    </Input>
                    <UsersList users={users} searchingTerm={searchTerm} setSelectedUser={setSelectedUser} />
                </section>
                <section className={styles.card}>
                    {!selectedUser ? (
                        <p className={styles.placeholder}>Wybierz osobę z listy, żeby zobaczyć szczegóły.</p>
                    ) : (
                        <>
                            <h2 className={styles.cardTitle}>{selectedUser.username}</h2>
                            <dl className={styles.facts}>
                                <div>
                                    <dt>E-mail</dt>
                                    <dd>{selectedUser.email || 'brak'}</dd>
                                </div>
                                <div>
                                    <dt>Konto od</dt>
                                    <dd>{formatDate(selectedUser.created_at)}</dd>
                                </div>
                                <div>
                                    <dt>Średnia ocena utworów</dt>
                                    <dd>{Number(selectedUser.average_published_song_rating ?? 0).toFixed(2)}</dd>
                                </div>
                                <div>
                                    <dt>Liczba ocen</dt>
                                    <dd>{selectedUser.number_of_ratings_received ?? 0}</dd>
                                </div>
                            </dl>
                            <form onSubmit={handleSaveChanges} className={styles.form}>
                                <fieldset className={styles.roles}>
                                    <legend className={styles.legend}>Typ konta</legend>
                                    <label className={styles.role}>
                                        <input
                                            type="radio"
                                            name="accountType"
                                            value="user"
                                            checked={accountType === 'user'}
                                            onChange={handleAccountTypeChange}
                                        />
                                        <span>
                                            <span className={styles.roleName}>Użytkownik</span>
                                            <span className={styles.roleHint}>
                                                Gra, dodaje utwory, ocenia i komentuje.
                                            </span>
                                        </span>
                                    </label>
                                    <label className={styles.role}>
                                        <input
                                            type="radio"
                                            name="accountType"
                                            value="moderator"
                                            checked={accountType === 'moderator'}
                                            onChange={handleAccountTypeChange}
                                        />
                                        <span>
                                            <span className={styles.roleName}>Moderator</span>
                                            <span className={styles.roleHint}>
                                                Dodatkowo usuwa utwory i komentarze, obsługuje zgłoszenia.
                                            </span>
                                        </span>
                                    </label>
                                    <label className={styles.role}>
                                        <input
                                            type="radio"
                                            name="accountType"
                                            value="admin"
                                            checked={accountType === 'admin'}
                                            onChange={handleAccountTypeChange}
                                        />
                                        <span>
                                            <span className={styles.roleName}>Administrator</span>
                                            <span className={styles.roleHint}>
                                                Pełny dostęp, w tym zarządzanie kontami.
                                            </span>
                                        </span>
                                    </label>
                                </fieldset>
                                <div className={styles.buttons}>
                                    <Button type="submit">Zapisz typ konta</Button>
                                    <Button type="button" isDark onClick={handleDeleteUser}>
                                        Usuń konto
                                    </Button>
                                </div>
                                {message && (
                                    <p className={styles.message} role="status">
                                        {message}
                                    </p>
                                )}
                            </form>
                        </>
                    )}
                </section>
            </div>
        </div>
    );
};

export default Users;
