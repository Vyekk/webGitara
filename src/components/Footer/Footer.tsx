import { Link } from 'react-router-dom';
import styles from 'components/Footer/Footer.module.scss';

const Footer = () => (
    <footer className={styles.wrapper}>
        <div className={styles.inner}>
            <p className={styles.about}>
                webGitara – aplikacja do nauki gry na gitarze. Projekt inżynierski Konrada Kolucha.
            </p>
            <nav className={styles.links} aria-label="Stopka">
                <a href="https://github.com/Vyekk/webGitara" target="_blank" rel="noopener noreferrer">
                    Kod na GitHubie
                </a>
                <a href="https://www.linkedin.com/in/konradkoluch/" target="_blank" rel="noopener noreferrer">
                    LinkedIn
                </a>
                <Link to="/termsandprivacyview">Regulamin i prywatność</Link>
            </nav>
            <p className={styles.copy}>© {new Date().getFullYear()} Konrad Koluch</p>
        </div>
    </footer>
);

export default Footer;
