import { de } from './keywords.de';
import { en } from './keywords.en';

export type Keywords = {
	strongTotal: string[];
	total: string[];
	weakTotal: string[];
	/** amounts after these are never the total */
	ignore: string[];
	/** "incl. VAT" after a total doesn't stop it being the total */
	includingTax: string[];
	card: string[];
	dateLabel: string[];
	notPurchaseDate: string[];
	notPaymentCard: string[];
	notStore: string[];
};

export type KeywordKind = keyof Keywords;
export type Hit = { kind: KeywordKind; start: number; end: number };

const KINDS = Object.keys(de) as KeywordKind[];

/** Accents are optional and spaces flexible, because OCR often loses them. */
function toPattern(word: string): string {
	const loose: Record<string, string> = { ä: '(?:ä|a|ae)', ö: '(?:ö|o|oe)', ü: '(?:ü|u|ue)', ß: '(?:ß|ss|b)', ' ': '\\s*', '.': '\\.?\\s*', '-': '[-\\s]?' };
	return [...word].map((c) => loose[c] ?? c).join('');
}

const patterns = new Map<KeywordKind, RegExp>(
	KINDS.map((kind) => {
		const words = [...de[kind], ...en[kind]].sort((a, b) => b.length - a.length).map(toPattern);
		return [kind, new RegExp(`(?<!\\p{L})(?:${words.join('|')})(?!\\p{L})`, 'giu')];
	})
);

/** Keywords of the given kinds, left to right. Where two overlap, the longer one wins. */
export function findKeywords(text: string, kinds: KeywordKind[]): Hit[] {
	const hits = kinds.flatMap((kind) =>
		[...text.matchAll(patterns.get(kind)!)].map((m) => ({ kind, start: m.index, end: m.index + m[0].length }))
	);
	const kept: Hit[] = [];
	for (const hit of hits.sort((a, b) => b.end - b.start - (a.end - a.start))) {
		if (kept.every((k) => hit.end <= k.start || hit.start >= k.end)) kept.push(hit);
	}
	return kept.sort((a, b) => a.start - b.start);
}

export const hasKeyword = (text: string, ...kinds: KeywordKind[]) => findKeywords(text, kinds).length > 0;
