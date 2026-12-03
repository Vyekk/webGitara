import { forwardRef, ReactNode, useContext, useEffect, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faBars, faGear, faXmark } from '@fortawesome/free-solid-svg-icons';
import { ModalContext } from 'components/Modal/ModalContext';
import SongsLibrary from 'components/SongsLibrary/SongsLibrary';
import { Settings } from 'components/Settings/Settings';
import Users from 'components/Users/Users';
import { useAuth } from 'context/AuthContext';
import useRequiredUser from 'utils/useRequiredUser';
import logo from 'assets/webGitaraLogo.png';
import styles from './AppHeader.module.scss';

// Górna nawigacja aplikacji. Na telefonie pozycje chowają się pod przyciskiem menu.
const AppHeader = forwardRef<HTMLElement>((_, ref) => {
    const { openModal, setModal } = useContext(ModalContext);
    const { logout } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const user = useRequiredUser();
    const [menuOpen, setMenuOpen] = useState(false);
    const isAdmin = Array.isArray(user.roles) && user.roles.includes('admin');
    const canModerate = isAdmin || (Array.isArray(user.roles) && user.roles.includes('moderator'));

    useEffect(() => setMenuOpen(false), [location.pathname]);

    const open = (content: ReactNode) => {
        setMenuOpen(false);
        setModal(content);
        openModal();
    };

    const handleLogout = async () => {
        await logout();
        navigate('/login');
    };

    const linkClass = ({ isActive }: { isActive: boolean }) => `${styles.item} ${isActive ? styles.active : ''}`;

    return (
        <header ref={ref} className={styles.header}>
            <NavLink to="/play/dashboard" className={styles.logo} aria-label="webGitara, pulpit">
                <img src={logo} alt="" />
            </NavLink>
            <button
                type="button"
                className={styles.menuButton}
                aria-expanded={menuOpen}
                aria-controls="app-nav"
                aria-label={menuOpen ? 'Zamknij menu' : 'Otwórz menu'}
                onClick={() => setMenuOpen(!menuOpen)}
            >
                <FontAwesomeIcon icon={menuOpen ? faXmark : faBars} />
            </button>
            <nav
                id="app-nav"
                aria-label="Nawigacja aplikacji"
                className={`${styles.nav} ${menuOpen ? styles.navOpen : ''}`}
            >
                <NavLink to="/play/dashboard" className={linkClass}>
                    Pulpit
                </NavLink>
                <button type="button" className={styles.item} onClick={() => open(<SongsLibrary />)}>
                    Biblioteka
                </button>
                <NavLink to="/play/edit" end className={linkClass}>
                    Nowy utwór
                </NavLink>
                {isAdmin && (
                    <button type="button" className={styles.item} onClick={() => open(<Users />)}>
                        Użytkownicy
                    </button>
                )}
                {canModerate && (
                    <button
                        type="button"
                        className={styles.item}
                        onClick={() => open(<SongsLibrary isShowingDeletedSongs />)}
                    >
                        Kosz
                    </button>
                )}
                <span className={styles.spacer} />
                <button
                    type="button"
                    className={`${styles.item} ${styles.settings}`}
                    onClick={() => open(<Settings />)}
                >
                    <FontAwesomeIcon icon={faGear} /> <span>Ustawienia</span>
                </button>
                <button type="button" className={styles.item} onClick={handleLogout}>
                    Wyloguj się
                </button>
                <span className={styles.user} aria-label={`Zalogowano jako ${user.username}`}>
                    {user.username.slice(0, 1).toUpperCase()}
                </span>
            </nav>
        </header>
    );
});

AppHeader.displayName = 'AppHeader';

export default AppHeader;
