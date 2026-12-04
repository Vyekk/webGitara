// Symbole wartości rytmicznych w edytorze i ich zapis (Tone.js). „³” oznacza triolę.
const durationSymbolToValueMap: Record<string, string> = {
    '𝅝': '1n',
    '𝅗𝅥': '2n',
    '𝅘𝅥': '4n',
    '♩': '4n',
    '𝅘𝅥𝅮': '8n',
    '♪': '8n',
    '𝅘𝅥𝅯': '16n',
    '𝅘𝅥𝅰': '32n',
    '𝅘𝅥𝅱': '64n',
    '♩³': '4t',
    '♪³': '8t',
    '𝅘𝅥𝅯³': '16t',
};

const durationValueToSymbolMap: Record<string, string> = {
    '1n': '𝅝',
    '2n': '𝅗𝅥',
    '4n': '♩',
    '8n': '♪',
    '16n': '𝅘𝅥𝅯',
    '32n': '𝅘𝅥𝅰',
    '64n': '𝅘𝅥𝅱',
    '4t': '♩³',
    '8t': '♪³',
    '16t': '𝅘𝅥𝅯³',
};

export const getDurationValueFromSymbol = (symbol: string): string => {
    return durationSymbolToValueMap[symbol] || '4n';
};

export const getSymbolFromDurationValue = (value: string): string => {
    return durationValueToSymbolMap[value] || '♩';
};
