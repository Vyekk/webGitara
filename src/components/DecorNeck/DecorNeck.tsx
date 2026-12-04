import styles from 'components/DecorNeck/DecorNeck.module.scss';
import { STRINGS, stringColor } from 'player/music';

// Ozdobny fragment gryfu: sześć strun w swoich kolorach i kilka zapalonych nut (akord C).
const LIT = [
    { string: 2, fret: 1 },
    { string: 4, fret: 2 },
    { string: 5, fret: 3 },
];
const FRETS = 4;

const DecorNeck = ({ className }: { className?: string }) => (
    <div className={`${styles.neck} ${className ?? ''}`} aria-hidden="true">
        <span className={styles.nut} />
        {Array.from({ length: FRETS }, (_, i) => (
            <span key={i} className={styles.fret} style={{ left: `${((i + 1) / FRETS) * 100}%` }} />
        ))}
        {STRINGS.map((s, i) => (
            <span
                key={s.number}
                className={styles.string}
                style={{ top: `${10 + i * 16}%`, background: stringColor(s.number), height: `${1 + i * 0.4}px` }}
            />
        ))}
        {LIT.map((n, i) => (
            <span
                key={`${n.string}-${n.fret}`}
                className={styles.note}
                style={{
                    top: `${10 + (n.string - 1) * 16}%`,
                    left: `${((n.fret - 0.5) / FRETS) * 100}%`,
                    background: stringColor(n.string),
                    color: stringColor(n.string),
                    animationDelay: `${i * 0.25}s`,
                }}
            />
        ))}
    </div>
);

export default DecorNeck;
