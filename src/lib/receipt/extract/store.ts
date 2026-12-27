import { hasKeyword } from './keywords';
import { findAmounts } from './total';
import type { Field, Line } from './types';

export const KNOWN_STORES = [
	'REWE', 'EDEKA', 'ALDI', 'Lidl', 'Kaufland', 'PENNY', 'Netto', 'Norma', 'tegut', 'Globus', 'HIT', 'Marktkauf', 'nahkauf',
	'Alnatura', 'denns', 'Bio Company', 'dm', 'Rossmann', 'Müller', 'IKEA', 'Bauhaus', 'OBI', 'Hornbach', 'toom', 'Hagebau',
	'MediaMarkt', 'Saturn', 'Decathlon', 'H&M', 'C&A', 'Primark', 'TK Maxx', 'Woolworth', 'Action', 'TEDi', 'KiK', 'Tchibo', 'Thalia',
	'Hugendubel', 'Fressnapf', 'Shell', 'Aral', 'Esso', 'TotalEnergies', 'JET', 'Starbucks', "McDonald's", 'Burger King', 'KFC',
	'Subway', 'Nordsee', 'BackWerk', 'Vapiano', 'Tesco', 'SPAR', 'Dunnes Stores', 'SuperValu', 'Centra', 'Boots'
];

const TOP_LINES = 8;
const words = (text: string) => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/['’&.]/g, '').split(/[^\p{L}\d]+/u).filter(Boolean);

/** True if the texts differ by at most one inserted, missing or wrong character. */
function almostEqual(a: string, b: string): boolean {
	if (Math.abs(a.length - b.length) > 1) return false;
	let start = 0;
	while (start < a.length && a[start] === b[start]) start++;
	let end = 0;
	while (end < Math.min(a.length, b.length) - start && a.at(-1 - end) === b.at(-1 - end)) end++;
	return Math.max(a.length, b.length) - start - end <= 1;
}

function matches(line: string[], store: string[]): 'exact' | 'close' | null {
	let close = false;
	for (let i = 0; i + store.length <= line.length; i++) {
		const part = line.slice(i, i + store.length).join('');
		const name = store.join('');
		if (part === name) return 'exact';
		// short names are easily mistaken for other words, so they must be alone on the line, as a logo is
		const logo = name.length === 4 && part.length >= 3 && line.length === store.length;
		if ((name.length >= 5 || logo) && almostEqual(part, name)) close = true;
	}
	return close ? 'close' : null;
}

function isPlausible(text: string): boolean {
	const letters = text.replace(/[^\p{L}]/gu, '').length;
	return letters >= 3 && letters / text.replace(/\s/g, '').length > 0.6 && !/\d{5}|www|http|@|str\./i.test(text) && !hasKeyword(text, 'notStore');
}

// "Netto" is a supermarket, but also a column in the tax table
const isTaxTable = (text: string) => /brutto|mwst|steuer|\bvat\b/i.test(text);

// the OCR model also knows Chinese, and sometimes sees it in a logo
const withoutForeignLetters = (line: Line): Line => ({ ...line, text: line.text.replace(/(?!\p{Script=Latin})\p{L}+/gu, '').trim() });

export function extractStore(allLines: Line[]): Field<string> {
	const lines = allLines.map(withoutForeignLetters);
	// lines with a price are items or totals, never the store
	const named = lines.filter((l) => !isTaxTable(l.text) && findAmounts(l.text).length === 0);
	const top = named.filter((l) => lines.indexOf(l) < TOP_LINES);
	for (const wanted of ['exact', 'close'] as const) {
		for (const line of top) {
			const lineWords = words(line.text);
			const store = KNOWN_STORES.find((s) => matches(lineWords, words(s)) === wanted);
			if (store) return { value: store, certain: wanted === 'exact' };
		}
	}
	const firstLine = top.find((l) => isPlausible(l.text))?.text;
	if (firstLine) return { value: firstLine, certain: false };

	// the logo wasn't read, but the store may be named further down ("Lidl Plus App", "REWE Markt GmbH")
	const mentioned = KNOWN_STORES.find((s) => named.some((l) => matches(words(l.text), words(s)) === 'exact'));
	return { value: mentioned ?? null, certain: false };
}
