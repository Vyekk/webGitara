import { Link } from 'react-router-dom';
import Footer from 'components/Footer/Footer';
import Header from 'components/Header/Header';
import DecorNeck from 'components/DecorNeck/DecorNeck';
import styles from 'views/WebsiteView/WebisteView.module.scss';

const features = [
    {
        title: 'Gryf, który podpowiada',
        text: 'Bieżąca nuta świeci w kolorze swojej struny, a następna czeka obok. Widzisz, gdzie położyć palec, zanim zabrzmi dźwięk.',
        color: 'var(--string-2)',
    },
    {
        title: 'Twoje tempo',
        text: 'Zwolnij utwór nawet do 30 BPM, zapętl trudny fragment i przyspieszaj, kiedy palce zapamiętają drogę.',
        color: 'var(--string-3)',
    },
    {
        title: 'Własne utwory',
        text: 'Zapisz tabulaturę w edytorze, oceniaj i komentuj utwory innych, wracaj do ulubionych.',
        color: 'var(--string-4)',
    },
];

const WebsiteView = () => (
    <div className={styles.page}>
        <Header />
        <main>
            <section className={styles.hero}>
                <div className={styles.heroText}>
                    <h1 className={styles.heroTitle}>Naucz się grać na każdej gitarze</h1>
                    <p className={styles.heroLead}>
                        Wybierz utwór, a wirtualny gryf pokaże, gdzie położyć palec. Ćwicz we własnym tempie i zapisuj
                        swoje tabulatury.
                    </p>
                    <div className={styles.heroActions}>
                        <Link className={styles.primary} to="/play/dashboard">
                            Zacznij grać za darmo
                        </Link>
                        <a className={styles.secondary} href="#demo">
                            Zobacz, jak działa
                        </a>
                    </div>
                </div>
                <DecorNeck className={styles.heroNeck} />
            </section>

            <section id="about" className={styles.section} aria-labelledby="features-title">
                <h2 id="features-title" className={styles.sectionTitle}>
                    Wszystko, czego potrzebujesz do pierwszych akordów
                </h2>
                <div className={styles.features}>
                    {features.map((f) => (
                        <article key={f.title} className={styles.feature}>
                            <span className={styles.featureDot} style={{ background: f.color }} aria-hidden="true" />
                            <h3 className={styles.featureTitle}>{f.title}</h3>
                            <p className={styles.featureText}>{f.text}</p>
                        </article>
                    ))}
                </div>
            </section>

            <section id="demo" className={`${styles.section} ${styles.demo}`} aria-labelledby="demo-title">
                <div className={styles.demoText}>
                    <h2 id="demo-title" className={styles.sectionTitle}>
                        Zobacz webGitarę w akcji
                    </h2>
                    <p className={styles.featureText}>
                        Krótki film pokazuje, jak wybrać utwór, zwolnić tempo i stworzyć własną tabulaturę.
                    </p>
                </div>
                <div className={styles.video}>
                    <iframe
                        src="https://www.youtube-nocookie.com/embed/s8dfh5wmutc"
                        title="webGitara – prezentacja"
                        loading="lazy"
                        allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allowFullScreen
                    />
                </div>
            </section>

            <section className={styles.cta}>
                <h2 className={styles.ctaTitle}>Gitara czeka. Zacznij od wolnego tempa.</h2>
                <Link className={styles.primary} to="/login">
                    Załóż darmowe konto
                </Link>
            </section>
        </main>
        <Footer />
    </div>
);

export default WebsiteView;
