import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UsersService } from 'services/UsersService';
import { useAuth } from 'context/AuthContext';
import styles from 'components/ChangePasswordForm/ChangePasswordForm.module.scss';
import Button from 'components/Button/Button';

// Usunięcie własnego konta razem z utworami, komentarzami i ocenami.
const DeleteAccountForm = () => {
    const [password, setPassword] = useState('');
    const [message, setMessage] = useState('');
    const { clearSession } = useAuth();
    const navigate = useNavigate();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const confirmed = window.confirm(
            'Na pewno usunąć konto? Twoje utwory, komentarze i oceny zostaną usunięte na stałe. Tego nie da się cofnąć.',
        );
        if (!confirmed) return;
        try {
            await new UsersService().deleteOwnAccount(password);
            clearSession();
            navigate('/');
        } catch (err) {
            setMessage(err instanceof Error ? err.message : 'Wystąpił błąd.');
        }
    };

    return (
        <form onSubmit={handleSubmit} className={styles.form}>
            <p>Usunięcie konta kasuje też Twoje utwory, komentarze i oceny.</p>
            <label>
                Hasło:
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </label>
            <Button type="submit">Usuń konto</Button>
            {message && <p className={styles.message}>{message}</p>}
        </form>
    );
};

export default DeleteAccountForm;
