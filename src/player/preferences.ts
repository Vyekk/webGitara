import { useEffect, useState } from 'react';
import { LabelMode } from 'components/GuitarNeck/GuitarNeck';
import { ToneType } from 'types';

// Ustawienia widoku gitary zapamiętywane w przeglądarce.
export type PlayerPrefs = {
    showTab: boolean;
    showHighway: boolean;
    labelMode: LabelMode;
    metronome: boolean;
    countIn: boolean;
    // Brzmienie w odtwarzaczu: jak ustawił autor utworu albo wybrane na stałe przez użytkownika.
    toneOverride: 'song' | ToneType;
};

const KEY = 'webgitara:player-prefs';
const DEFAULTS: PlayerPrefs = {
    showTab: false,
    showHighway: true,
    labelMode: 'note',
    metronome: false,
    countIn: true,
    toneOverride: 'song',
};

const read = (): PlayerPrefs => {
    try {
        return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
    } catch {
        return DEFAULTS;
    }
};

export function usePlayerPrefs() {
    const [prefs, setPrefs] = useState<PlayerPrefs>(read);
    useEffect(() => {
        try {
            localStorage.setItem(KEY, JSON.stringify(prefs));
        } catch {
            // brak dostępu do localStorage (np. tryb prywatny): ustawienia działają do odświeżenia strony
        }
    }, [prefs]);
    const update = (patch: Partial<PlayerPrefs>) => setPrefs((p) => ({ ...p, ...patch }));
    return [prefs, update] as const;
}

// Postęp w utworach: na którym kroku i w jakim tempie skończyłeś (do „Graj dalej”).
export type SongProgress = {
    idSong: string;
    title: string;
    author: string;
    step: number;
    steps: number;
    bpm: number;
    at: number;
};
const PROGRESS_KEY = 'webgitara:progress';

const readProgress = (): Record<string, SongProgress> => {
    try {
        return JSON.parse(localStorage.getItem(PROGRESS_KEY) || '{}');
    } catch {
        return {};
    }
};

export const saveProgress = (p: SongProgress) => {
    try {
        const all = readProgress();
        all[p.idSong] = p;
        localStorage.setItem(PROGRESS_KEY, JSON.stringify(all));
    } catch {
        // pomijamy, postęp to tylko udogodnienie
    }
};

export const loadProgress = (idSong: string): SongProgress | undefined => readProgress()[idSong];

export const loadLastProgress = (): SongProgress | undefined =>
    Object.values(readProgress()).sort((a, b) => b.at - a.at)[0];
