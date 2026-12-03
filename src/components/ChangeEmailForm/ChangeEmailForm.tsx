import { useState } from 'react';
import { UsersService } from 'services/UsersService';
import styles from 'components/ChangePasswordForm/ChangePasswordForm.module.scss';
import Button from 'components/Button/Button';

const ChangeEmailForm = () => {
    const [newEmail, setNewEmail] = useState('');
    const [password, setPassword] = useState('');
    const [message, setMessage] = useState('');
    const [isSending, setIsSending] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSending(true);
        try {
            const info = await new UsersService().requestEmailChange(newEmail, password);
            setMessage(info);
            setNewEmail('');
            setPassword('');
        } catch (err) {
            setMessage(err instanceof Error ? err.message : 'Wystąpił błąd.');
        } finally {
            setIsSending(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className={styles.form}>
            <label>
                Nowy e-mail:
                <input type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required />
            </label>
            <label>
                Hasło:
                <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </label>
            <Button type="submit" disabled={isSending}>
                Zmień e-mail
            </Button>
            {message && <p className={styles.message}>{message}</p>}
        </form>
    );
};

export default ChangeEmailForm;
