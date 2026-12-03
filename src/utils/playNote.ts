import { Frequency, Sampler, Volume } from 'tone';

const tuning: Record<number, number> = {
    1: 64, // E4
    2: 59, // B3
    3: 55, // G3
    4: 50, // D3
    5: 45, // A2
    6: 40, // E2
};

const baseUrls: Record<number, string> = {
    1: '/samples/e1.mp3',
    2: '/samples/b2.mp3',
    3: '/samples/g3.mp3',
    4: '/samples/d4.mp3',
    5: '/samples/a5.mp3',
    6: '/samples/e6.mp3',
};

let samplers: Record<number, Sampler> = {};

// Tworzy samplery dla 6 strun i czeka, aż wszystkie próbki się wczytają.
// Wcześniej funkcja kończyła się od razu, więc pierwsze kliknięcie „Odtwórz” mogło nie zagrać.
export async function setupSamplePlayer(volume: Volume): Promise<void> {
    disposeSamplePlayer();
    const created: Record<number, Sampler> = {};
    samplers = created;

    const loads = Object.entries(baseUrls).map(
        ([stringNumber, url]) =>
            new Promise<void>((resolve, reject) => {
                const note = Frequency(tuning[Number(stringNumber)], 'midi').toNote();
                created[Number(stringNumber)] = new Sampler({
                    urls: { [note]: url },
                    release: 1,
                    onload: () => resolve(),
                    onerror: (error) => reject(error),
                }).connect(volume);
            }),
    );

    await Promise.all(loads);
}

// Zwalnia samplery (wywoływane przy wyjściu z widoku gitary), żeby nie zostawały w pamięci.
export function disposeSamplePlayer(): void {
    Object.values(samplers).forEach((sampler) => sampler.dispose());
    samplers = {};
}

export function playNote(stringNumber: number, fret: number, durationSec: number) {
    const baseMidi = tuning[stringNumber];
    if (baseMidi === undefined) return;

    const sampler = samplers[stringNumber];
    if (!sampler || !sampler.loaded) return;

    const note = Frequency(baseMidi + fret, 'midi').toNote();
    sampler.triggerAttackRelease(note, durationSec);
}
