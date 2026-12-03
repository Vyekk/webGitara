import { useState } from 'react';
import { Link } from 'react-router-dom';
import styles from 'components/Header/Header.module.scss';
import logo from 'assets/webGitaraLogo.png';
import { useAuth } from 'context/AuthContext';

const Header = () => {
    const [isOpen, setIsOpen] = useState(false);
    const { user } = useAuth();

    return (
        <header className={styles.wrapper}>
            <div className={styles.inner}>
                <Link to="/" className={styles.brand} aria-label="webGitara – strona główna">
                    <img src={logo} alt="" />
                    <span>webGitara</span>
                </Link>
                <button
                    type="button"
                    className={styles.menuButton}
                    aria-expanded={isOpen}
                    aria-controls="site-nav"
                    onClick={() => setIsOpen((v) => !v)}
                >
                    Menu
                </button>
                <nav id="site-nav" className={`${styles.nav} ${isOpen ? styles.navOpen : ''}`}>
                    <a href="/#about" onClick={() => setIsOpen(false)}>
                        Jak to działa
                    </a>
                    <a href="/#demo" onClick={() => setIsOpen(false)}>
                        Demo
                    </a>
                    <Link to="/termsandprivacyview">Regulamin</Link>
                    <Link className={styles.login} to={user ? '/play/dashboard' : '/login'}>
                        {user ? 'Przejdź do aplikacji' : 'Zaloguj się'}
                    </Link>
                </nav>
            </div>
        </header>
    );
};

export default Header;
