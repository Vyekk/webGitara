import styles from 'components/Settings/Settings.module.scss';
import { useContext, useEffect, useState } from 'react';
import { Context } from 'views/PlayView/PlayView';
import { UsersService } from 'services/UsersService';
import { useAuth } from 'context/AuthContext';
import useRequiredUser from 'utils/useRequiredUser';
import ChangePasswordForm from 'components/ChangePasswordForm/ChangePasswordForm';
import ChangeEmailForm from 'components/ChangeEmailForm/ChangeEmailForm';
import DeleteAccountForm from 'components/DeleteAccountForm/DeleteAccountForm';
import { usePlayerPrefs } from 'player/preferences';
import { LabelMode } from 'components/GuitarNeck/GuitarNeck';

type Tab = 'account' | 'play';

const Settings = () => {
    const [tab, setTab] = useState<Tab>('account');
    const { thinStringOnTop, setThinStringOnTop } = useContext(Context);
    const [prefs, updatePrefs] = usePlayerPrefs();
    const user = useRequiredUser();
    const { refreshUser } = useAuth();

    useEffect(() => {
        new UsersService().updateUserStats(user.idUser).finally(() => refreshUser());
    }, []);

    const createdAt = new Date(user.created_at).toLocaleDateString('pl-PL', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
    });

    return (
        <div className={styles.wrapper}>
            <h1 className={styles.title}>Ustawienia</h1>
            <div className={styles.tabs} role="tablist" aria-label="Sekcje ustawień">
                <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'account'}
                    className={tab === 'account' ? styles.tabActive : styles.tab}
                    onClick={() => setTab('account')}
                >
                    Konto
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={tab === 'play'}
                    className={tab === 'play' ? styles.tabActive : styles.tab}
                    onClick={() => setTab('play')}
                >
                    Gra i gryf
                </button>
            </div>

            {tab === 'account' ? (
                <div className={styles.grid}>
                    <section className={styles.card}>
                        <h2 className={styles.cardTitle}>Twoje konto</h2>
                        <dl className={styles.facts}>
                            <div>
                                <dt>Nazwa</dt>
                                <dd>{user.username}</dd>
                            </div>
                            <div>
                                <dt>E-mail</dt>
                                <dd>{user.email}</dd>
                            </div>
                            <div>
                                <dt>Konto od</dt>
                                <dd>{createdAt}</dd>
                            </div>
                            <div>
                                <dt>Średnia ocena Twoich utworów</dt>
                                <dd>{Number(user.average_published_song_rating ?? 0).toFixed(2)}</dd>
                            </div>
                            <div>
                                <dt>Liczba ocen</dt>
                                <dd>{user.number_of_ratings_received ?? 0}</dd>
                            </div>
                        </dl>
                    </section>
                    <section className={styles.card}>
                        <h2 className={styles.cardTitle}>Zmień hasło</h2>
                        <ChangePasswordForm />
                    </section>
                    <section className={styles.card}>
                        <h2 className={styles.cardTitle}>Zmień e-mail</h2>
                        <ChangeEmailForm />
                    </section>
                    <section className={`${styles.card} ${styles.danger}`}>
                        <h2 className={styles.cardTitle}>Usuń konto</h2>
                        <DeleteAccountForm />
                    </section>
                </div>
            ) : (
                <div className={styles.grid}>
                    <section className={styles.card}>
                        <h2 className={styles.cardTitle}>Gryf</h2>
                        <fieldset className={styles.layout}>
                            <legend className={styles.switchLabel}>Układ strun</legend>
                            <p className={styles.switchHint}>
                                Dotyczy gryfu, tabulatury i edytora. Kolory strun są zawsze te same: gruba E czerwona,
                                cienka e fioletowa.
                            </p>
                            <label className={styles.layoutOption}>
                                <input
                                    type="radio"
                                    name="stringsLayout"
                                    checked={thinStringOnTop}
                                    onChange={() => setThinStringOnTop(true)}
                                />
                                <span>
                                    <span className={styles.optionName}>Cienka struna (e) na górze</span>
                                    <span className={styles.switchHint}>Jak w klasycznej tabulaturze.</span>
                                </span>
                            </label>
                            <label className={styles.layoutOption}>
                                <input
                                    type="radio"
                                    name="stringsLayout"
                                    checked={!thinStringOnTop}
                                    onChange={() => setThinStringOnTop(false)}
                                />
                                <span>
                                    <span className={styles.optionName}>Gruba struna (E) na górze</span>
                                    <span className={styles.switchHint}>
                                        Jak widzisz gryf, kiedy patrzysz z góry na swoją gitarę.
                                    </span>
                                </span>
                            </label>
                        </fieldset>
                        <label className={styles.selectRow}>
                            <span className={styles.switchLabel}>Opisy na nutach</span>
                            <select
                                className={styles.select}
                                value={prefs.labelMode}
                                onChange={(e) => updatePrefs({ labelMode: e.target.value as LabelMode })}
                            >
                                <option value="note">Nazwa dźwięku</option>
                                <option value="fret">Numer progu</option>
                                <option value="none">Bez opisu</option>
                            </select>
                        </label>
                    </section>
                    <section className={styles.card}>
                        <h2 className={styles.cardTitle}>Odtwarzacz</h2>
                        <label className={styles.switchRow}>
                            <span>
                                <span className={styles.switchLabel}>Nadchodzące nuty</span>
                                <span className={styles.switchHint}>
                                    Nuty spadają nad gryfem w kolumny swoich progów. Gdy dojdą do gryfu, graj.
                                </span>
                            </span>
                            <input
                                type="checkbox"
                                className={styles.switch}
                                checked={prefs.showHighway}
                                onChange={(e) => updatePrefs({ showHighway: e.target.checked })}
                            />
                        </label>
                        <label className={styles.switchRow}>
                            <span>
                                <span className={styles.switchLabel}>Pokazuj tabulaturę</span>
                                <span className={styles.switchHint}>Pasek z tabulaturą pod gryfem.</span>
                            </span>
                            <input
                                type="checkbox"
                                className={styles.switch}
                                checked={prefs.showTab}
                                onChange={(e) => updatePrefs({ showTab: e.target.checked })}
                            />
                        </label>
                        <label className={styles.switchRow}>
                            <span>
                                <span className={styles.switchLabel}>Metronom</span>
                                <span className={styles.switchHint}>Klik na każdą ćwierćnutę.</span>
                            </span>
                            <input
                                type="checkbox"
                                className={styles.switch}
                                checked={prefs.metronome}
                                onChange={(e) => updatePrefs({ metronome: e.target.checked })}
                            />
                        </label>
                        <label className={styles.switchRow}>
                            <span>
                                <span className={styles.switchLabel}>Odliczanie przed startem</span>
                                <span className={styles.switchHint}>Cztery uderzenia, zanim ruszy utwór.</span>
                            </span>
                            <input
                                type="checkbox"
                                className={styles.switch}
                                checked={prefs.countIn}
                                onChange={(e) => updatePrefs({ countIn: e.target.checked })}
                            />
                        </label>
                        <p className={styles.saved}>Zmiany zapisują się od razu.</p>
                    </section>
                </div>
            )}
        </div>
    );
};

export { Settings };
