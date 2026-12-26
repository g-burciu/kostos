import { findKeywords, type KeywordKind } from './keywords';
import type { Field, Line } from './types';

export type Amount = { cents: number; start: number; end: number };

// two decimals are required, so dates (26.12.2026), weights (0,536 kg) and tax rates don't match
const MONEY = /(?<![\d.,])(-\s?)?(\d{1,3}(?:([.,'])\d{3})(?:\3\d{3})*|\d{1,6})\s?([.,])\s?(\d{2})(?![.,]?\d)(?!\s?%)(?!\s?uhr)(\s?-(?!\s?\d))?/gi;

export function findAmounts(text: string): Amount[] {
	// a letter O inside a number is a misread zero
	const fixed = text.replace(/(?<=\d[.,]?)o(?=[\d.,]|\b)/gi, '0');
	return [...fixed.matchAll(MONEY)].flatMap((m) => {
		if (m[3] && m[3] === m[4]) return [];
		const cents = Number(m[2]!.replace(/\D/g, '')) * 100 + Number(m[5]);
		return [{ cents: m[1] || m[6] ? -cents : cents, start: m.index, end: m.index + m[0].length }];
	});
}

const STRENGTH: Partial<Record<KeywordKind, number>> = { strongTotal: 3, total: 2, weakTotal: 1 };
const LABELS: KeywordKind[] = ['strongTotal', 'total', 'weakTotal', 'ignore', 'includingTax', 'card'];

type Candidate = { cents: number; points: number; line: number };

/** An amount belongs to the last keyword before it: "Summe 23,45 inkl. MwSt 3,74" is 23,45. */
function readLine(text: string) {
	const amounts = findAmounts(text);
	const events = [...findKeywords(text, LABELS), ...amounts.map((a) => ({ ...a, kind: 'amount' as const }))].sort((a, b) => a.start - b.start);
	let label: KeywordKind | null = null;
	let used = false;
	const labelled: { kind: KeywordKind; cents: number }[] = [];
	for (const event of events) {
		if (event.kind === 'amount') {
			if (label) labelled.push({ kind: label, cents: (event as Amount).cents });
			used = true;
		} else if (event.kind === 'includingTax') {
			if (used || !label) label = 'ignore';
		} else {
			// "Betrag Karte 23,45" is a card line, but "Bar Betrag" stays ignored
			if (!(label === 'ignore' && !used && event.kind === 'weakTotal')) label = event.kind;
			used = false;
		}
	}
	return { amounts, labelled, open: used ? null : label };
}

const onlyAmount = (text: string) => /^[\s€*:=\d.,-]*$/.test(text.replace(/\b(?:eur|euro)\b/gi, ''));

export function extractTotal(lines: Line[]): Field<number> {
	const read = lines.map((l) => readLine(l.text));
	const candidates: Candidate[] = [];
	const onCard = new Set<number>();

	read.forEach(({ labelled, open }, i) => {
		for (const l of labelled) if (l.kind === 'card') onCard.add(l.cents);

		// the total row of a tax table lists net, tax and gross: gross is the largest
		const totals = labelled.filter((l) => STRENGTH[l.kind] && l.cents > 0).sort((a, b) => b.cents - a.cents);
		if (totals[0]) candidates.push({ cents: totals[0].cents, points: STRENGTH[totals[0].kind]! - (totals.length > 1 ? 1 : 0), line: i });

		if (open && (STRENGTH[open] || open === 'card')) {
			for (const j of [i + 1, i - 1]) {
				const other = lines[j];
				const amount = read[j]?.amounts[0];
				if (!other || !amount || amount.cents <= 0 || !onlyAmount(other.text)) continue;
				if (Math.abs(other.y - lines[i]!.y) > 2.5 * Math.max(other.height, lines[i]!.height)) continue;
				if (open === 'card') onCard.add(amount.cents);
				else candidates.push({ cents: amount.cents, points: STRENGTH[open]! - 0.5, line: j });
				break;
			}
		}
	});

	const points = (c: Candidate) => c.points + (onCard.has(c.cents) ? 3 : 0);
	const best = candidates.sort((a, b) => points(b) - points(a) || b.line - a.line)[0];
	if (!best) return { value: null, certain: false };

	const agreed = onCard.has(best.cents) || new Set(candidates.map((c) => c.cents)).size === 1;
	// two weaker lines that match the card payment are as good as one clear "zu zahlen"
	const confirmed = onCard.has(best.cents) && new Set(candidates.filter((c) => c.cents === best.cents).map((c) => c.line)).size > 1;
	return { value: best.cents, certain: agreed && (best.points >= 1.5 || confirmed) && lines[best.line]!.score >= 0.8 };
}
