import { useState } from 'react';
import Title from 'components/Title/Title';
import styles from 'components/Form/AuthForm.module.scss';
import Input from 'components/Input/Input';
import Button from 'components/Button/Button';
import { UsersService } from 'services/UsersService';
import { useAuth } from 'context/AuthContext';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

const PASSWORD_MIN = 8;

type StatusMessage = { text: string; isError: boolean };

const activationMessages: Record<string, StatusMessage> = {
    ok: { text: 'Konto zostało aktywowane. Możesz się zalogować.', isError: false },
    error: {
        text: 'Link aktywacyjny jest nieprawidłowy, wygasł albo został już użyty. Wpisz nick i wyślij nowy link poniżej.',
        isError: true,
    },
};

const emailMessages: Record<string, StatusMessage> = {
    ok: { text: 'Adres e-mail został zmieniony.', isError: false },
    error: { text: 'Link potwierdzający e-mail jest nieprawidłowy, wygasł albo został już użyty.', isError: true },
};

const types = {
    login: 'logowanie',
    register: 'rejestracja',
};

const AuthForm = () => {
    const [activeOption, setActiveOption] = useState(types.login);
    const [isRegistered, setIsRegistered] = useState(false);
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [email, setEmail] = useState('');
    const [repeatPassword, setRepeatPassword] = useState('');
    const [statuteAccepted, setStatuteAccepted] = useState(false);
    const [privacyPolicyAccepted, setPrivacyPolicyAccepted] = useState(false);
    const [searchParams] = useSearchParams();
    const activationMessage =
        activationMessages[searchParams.get('activation') || ''] || emailMessages[searchParams.get('email') || ''];
    const [canResendActivation, setCanResendActivation] = useState(searchParams.get('activation') === 'error');
    const [error, setError] = useState<string | null>(activationMessage?.isError ? activationMessage.text : null);
    const [info, setInfo] = useState<string | null>(
        activationMessage && !activationMessage.isError ? activationMessage.text : null,
    );
    const usersService = new UsersService();
    const { login } = useAuth();
    const navigate = useNavigate();

    const handleRegister = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setError(null);
        if (username.length < 4) {
            setError('Nick jest za krótki, musi mieć co najmniej 4 litery');
            return;
        }
        if (password.length < PASSWORD_MIN) {
            setError(`Hasło musi mieć co najmniej ${PASSWORD_MIN} znaków`);
            return;
        }
        if (password !== repeatPassword) {
            setError('Hasła nie są takie same');
            return;
        }
        if (!username || !password || !email) {
            setError('Wypełnij wszystkie pola');
            return;
        }
        if (!statuteAccepted || !privacyPolicyAccepted) {
            setError('Musisz zaakceptować regulamin i politykę prywatności');
            return;
        }
        try {
            const newUser = { username, password, email };
            await usersService.registerUser(newUser);
            setIsRegistered(true);
        } catch (err: any) {
            setError(err?.message || 'Błąd rejestracji');
        }
    };

    const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setError(null);
        setInfo(null);
        try {
            await login(username, password);
            navigate('/play');
        } catch (error: any) {
            const message = error?.error || error?.message || 'Nieprawidłowe dane logowania';
            setError(message);
            setCanResendActivation(message.toLowerCase().includes('nieaktywne'));
        }
    };

    const handleResendActivation = async () => {
        setError(null);
        setInfo(null);
        if (!username.trim()) {
            setError('Wpisz nick albo e-mail w polu logowania, a potem kliknij ponownie.');
            return;
        }
        try {
            setInfo(await usersService.resendActivation(username));
            setCanResendActivation(false);
        } catch (err: any) {
            setError(err?.message || 'Nie udało się wysłać linku');
        }
    };

    return (
        <div className={styles.wrapper}>
            {isRegistered ? (
                <>
                    <p className={styles.info}>
                        Konto założono pomyślnie, sprawdź swoją skrzynkę <br /> email, aby aktywować konto.
                    </p>
                    <Button
                        onClick={() => {
                            setIsRegistered(false);
                            setActiveOption(types.login);
                        }}
                    >
                        Wróć do logowania
                    </Button>
                </>
            ) : (
                <>
                    {activeOption === types.login ? (
                        <Title tag="h1">Witaj z powrotem</Title>
                    ) : (
                        <Title tag="h1">Załóż konto</Title>
                    )}
                    <p className={styles.lead}>
                        {activeOption === types.login
                            ? 'Zaloguj się i wróć do ćwiczeń.'
                            : 'Konto jest darmowe. Potrzebujesz tylko e-maila.'}
                    </p>
                    <form className={styles.form} onSubmit={activeOption == types.login ? handleLogin : handleRegister}>
                        <div className={styles.switcher} role="tablist" aria-label="Logowanie lub rejestracja">
                            <button
                                type="button"
                                role="tab"
                                aria-selected={activeOption === types.login}
                                className={activeOption === types.login ? styles.switchActive : styles.switchButton}
                                onClick={() => setActiveOption(types.login)}
                            >
                                Logowanie
                            </button>
                            <button
                                type="button"
                                role="tab"
                                aria-selected={activeOption === types.register}
                                className={activeOption === types.register ? styles.switchActive : styles.switchButton}
                                onClick={() => setActiveOption(types.register)}
                            >
                                Rejestracja
                            </button>
                        </div>
                        <div className={styles.inputWrapper}>
                            <div className={styles.loginPasswordWrapper}>
                                <Input id="login" onChange={(e) => setUsername(e.target.value)}>
                                    Nick lub e-mail
                                </Input>
                                <Input id="password" type="password" onChange={(e) => setPassword(e.target.value)}>
                                    Hasło
                                </Input>
                                {activeOption !== types.login ? (
                                    <>
                                        <Input
                                            id="rePassword"
                                            type="password"
                                            onChange={(e) => setRepeatPassword(e.target.value)}
                                        >
                                            Powtórz hasło
                                        </Input>
                                        <Input id="email" type="email" onChange={(e) => setEmail(e.target.value)}>
                                            E-mail
                                        </Input>
                                    </>
                                ) : null}
                            </div>
                            {activeOption !== types.login ? (
                                <div className={styles.approvalWrapper}>
                                    <div className={styles.agreement}>
                                        <input
                                            id="statute"
                                            type="checkbox"
                                            checked={statuteAccepted}
                                            onChange={(e) => setStatuteAccepted(e.target.checked)}
                                        />
                                        <label htmlFor="statute">
                                            Akceptuję <Link to="../termsandprivacyview">regulamin platformy</Link> i
                                            zobowiązuje się do jego przestrzegania
                                        </label>
                                    </div>
                                    <div className={styles.agreement}>
                                        <input
                                            id="privacyPolicy"
                                            type="checkbox"
                                            checked={privacyPolicyAccepted}
                                            onChange={(e) => setPrivacyPolicyAccepted(e.target.checked)}
                                        />
                                        <label htmlFor="privacyPolicy">
                                            Akceptuję <Link to="../termsandprivacyview">politykę prywatności</Link>{' '}
                                            platformy i wyrażam zgodę na przetwarzanie moich danych osobowych zgodnie z
                                            jej postanowieniami.
                                        </label>
                                    </div>
                                </div>
                            ) : null}
                        </div>
                        <Button type="submit" className={styles.submit}>
                            {activeOption === types.login ? 'Zaloguj' : 'Zarejestruj'}
                        </Button>
                        {info && <div className={styles.info}>{info}</div>}
                        {error && <div className={styles.error}>{error}</div>}
                        {activeOption === types.login && canResendActivation && (
                            <Button type="button" transparent onClick={handleResendActivation}>
                                Wyślij link aktywacyjny ponownie
                            </Button>
                        )}
                        {activeOption === types.login && (
                            <div className={styles.resetPasswordLinkWrapper}>
                                <Link to="/reset-password" className={styles.resetPasswordLink}>
                                    Nie pamiętasz hasła?
                                </Link>
                            </div>
                        )}
                    </form>
                </>
            )}
        </div>
    );
};

export default AuthForm;
