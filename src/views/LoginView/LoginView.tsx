import { Link } from 'react-router-dom';
import styles from 'views/LoginView/LoginView.module.scss';
import AuthForm from 'components/Form/AuthForm';
import logo from 'assets/webGitaraLogo.png';
import DecorNeck from 'components/DecorNeck/DecorNeck';

const LoginView = () => (
    <div className={styles.wrapper}>
        <div className={styles.formSide}>
            <Link to="/" className={styles.brand} aria-label="webGitara – strona główna">
                <img src={logo} alt="" />
                <span>webGitara</span>
            </Link>
            <div className={styles.formBox}>
                <AuthForm />
            </div>
            <Link to="/" className={styles.back}>
                Wróć na stronę główną
            </Link>
        </div>
        <div className={styles.stage} aria-hidden="true">
            <DecorNeck />
            <p className={styles.quote}>Ćwicz wolno. Graj czysto. Tempo przyjdzie samo.</p>
        </div>
    </div>
);

export default LoginView;
