import { hasKeyword } from './keywords';
import type { Field, Line } from './types';

const MONTHS = ['jan', 'feb', 'm(?:a|ä|ae)r', 'apr', 'ma[iy]', 'jun', 'jul', 'aug', 'sep', 'o[ck]t', 'nov', 'de[cz]'];
const MONTH = `(${MONTHS.join('|')})\\p{L}*`;
// the year may run straight into the time ("26.12.2614:32")
// but in "26.12. 14:32" the 14 is an hour, not a year
const YEAR = '(\\d{2}(?=\\d{2}:\\d{2})|20\\d{2}(?!\\d(?!\\d:\\d{2}))|\\d{2}(?!\\d|:\\d{2}|\\.\\d{2}\\s*[Uu]hr))';

const FORMATS: { pattern: RegExp; order: 'dmy' | 'ymd' | 'mdy' }[] = [
	{ pattern: /(?<!\d)(20\d{2})\s?[-./]\s?(\d{1,2})\s?[-./]\s?(\d{1,2})(?!\d(?!\d?:\d{2}))/gu, order: 'ymd' },
	{ pattern: new RegExp(`(?<![\\d.,])(\\d{1,2})\\s?([./-])\\s?(\\d{1,2})\\s?\\2\\s?${YEAR}`, 'gu'), order: 'dmy' },
	{ pattern: new RegExp(`(?<!\\d)(\\d{1,2})\\.?[\\s-]*${MONTH}\\.?,?[\\s-]*${YEAR}`, 'giu'), order: 'dmy' },
	{ pattern: new RegExp(`(?<!\\p{L})${MONTH}\\.?\\s*(\\d{1,2}),?\\s+${YEAR}`, 'giu'), order: 'mdy' }
];

const monthNumber = (text: string) =>
	/^\d+$/.test(text) ? Number(text) : MONTHS.findIndex((m) => new RegExp(`^${m}`, 'iu').test(text)) + 1;

function toIso(year: string, month: string, day: string): string | null {
	const y = Number(year.length === 2 ? `20${year}` : year);
	const [m, d] = [monthNumber(month), Number(day)];
	const date = new Date(Date.UTC(y, m - 1, d));
	if (m < 1 || m > 12 || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
	return date.toISOString().slice(0, 10);
}

export function findDates(text: string): string[] {
	return FORMATS.flatMap(({ pattern, order }) =>
		[...text.matchAll(pattern)].map((m) => {
			const parts = m.slice(1).filter((p) => !/^[./-]$/.test(p));
			const [a, b, c] = parts as [string, string, string];
			if (order === 'ymd') return toIso(a, b, c);
			return order === 'dmy' ? toIso(c, b, a) : toIso(c, a, b);
		})
	).filter((d) => d !== null);
}

/** Day before month always. `today` is the phone's local date as YYYY-MM-DD. */
export function extractDate(lines: Line[], today: string): Field<string> {
	const candidates = lines.flatMap((line, i) =>
		findDates(line.text)
			.filter((date) => date <= today)
			.map((date) => {
				let points = 0;
				if (/\d{1,2}:\d{2}/.test(line.text)) points += 2;
				if (hasKeyword(line.text, 'dateLabel')) points += 2;
				if (hasKeyword(line.text, 'notPurchaseDate')) points -= 4;
				return { date, points, line: i };
			})
	);
	const best = candidates.sort((a, b) => b.points - a.points || a.line - b.line)[0];
	if (!best) return { value: null, certain: false };
	const age = (Date.parse(today) - Date.parse(best.date)) / 86_400_000;
	const agreed = best.points > 0 || new Set(candidates.map((c) => c.date)).size === 1;
	return { value: best.date, certain: agreed && best.points >= 0 && age <= 365 && lines[best.line]!.score >= 0.8 };
}
