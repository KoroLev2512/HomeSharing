/**
 * Преобразование числа в сумму прописью на русском языке.
 * Пример: 65000 -> "шестьдесят пять тысяч"
 */

const ONES_MASC = ['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
const ONES_FEM  = ['', 'одна', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
const TEENS     = [
    'десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать',
    'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать',
];
const TENS      = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
const HUNDREDS  = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];

interface UnitForms {
    one: string;
    few: string;
    many: string;
    isFemale?: boolean;
}

const UNITS: UnitForms[] = [
    { one: 'рубль', few: 'рубля', many: 'рублей' },
    { one: 'тысяча', few: 'тысячи', many: 'тысяч', isFemale: true },
    { one: 'миллион', few: 'миллиона', many: 'миллионов' },
    { one: 'миллиард', few: 'миллиарда', many: 'миллиардов' },
];

function getCase(n: number, one: string, few: string, many: string): string {
    const mod100 = Math.abs(n) % 100;
    const mod10 = Math.abs(n) % 10;
    if (mod100 >= 11 && mod100 <= 19) return many;
    if (mod10 === 1) return one;
    if (mod10 >= 2 && mod10 <= 4) return few;
    return many;
}

function tripletToWords(num: number, isFemale = false): string {
    const parts: string[] = [];
    const h = Math.floor(num / 100);
    const rem = num % 100;
    const t = Math.floor(rem / 10);
    const o = rem % 10;

    if (h > 0) parts.push(HUNDREDS[h]);

    if (t === 1) {
        parts.push(TEENS[o]);
    } else {
        if (t > 1) parts.push(TENS[t]);
        if (o > 0) {
            parts.push(isFemale ? ONES_FEM[o] : ONES_MASC[o]);
        }
    }

    return parts.join(' ');
}

export function numberToWordsRu(n: number): string {
    if (n === 0) return 'ноль';

    let integerPart = Math.floor(Math.abs(n));
    if (integerPart === 0) return 'ноль';

    const triplets: number[] = [];
    while (integerPart > 0) {
        triplets.push(integerPart % 1000);
        integerPart = Math.floor(integerPart / 1000);
    }

    const words: string[] = [];

    for (let i = triplets.length - 1; i >= 0; i--) {
        const val = triplets[i];
        if (val === 0) continue;

        const unit = UNITS[i];
        const isFemale = Boolean(unit?.isFemale);
        const str = tripletToWords(val, isFemale);

        if (i === 0) {
            words.push(str);
        } else if (unit) {
            const declension = getCase(val, unit.one, unit.few, unit.many);
            words.push(`${str} ${declension}`);
        } else {
            words.push(str);
        }
    }

    return words.join(' ').trim();
}

/**
 * Форматирует денежную сумму с прописью:
 * 65000 -> "65 000 (шестьдесят пять тысяч) рублей 00 копеек"
 */
export function formatMoneyWithWords(amount: number): string {
    const formattedNum = Math.floor(amount).toLocaleString('ru-RU');
    const words = numberToWordsRu(amount);
    const rubCase = getCase(amount, 'рубль', 'рубля', 'рублей');
    return `${formattedNum} (${words}) ${rubCase} 00 копеек`;
}
