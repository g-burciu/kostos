import { hasKeyword } from './keywords';
import type { Field, Line, Piece } from './types';

// A mask, optionally broken up by spaces or dashes, then the last digits. German receipts may add a
// two-digit card sequence number ("####1234 00"), which OCR can join to the digits ("####123400").
const MASKED = /((?:[*x#]{2,}[\s-]*)+)(?:(\d{4})(0\d)|(\d{3,5}))(?![\d.,:/]*\d)/gi;

// the PaddleOCR models also know Chinese, and can take a row of # signs for Chinese characters
const fixMask = (text: string) =>
	text
		.replace(/[\p{Script=Han}#*]{4,}(?=\s?\d{3})/gu, (run) => '#'.repeat(run.length))
		// the space before the sequence number can be read as a dot; a long mask rules out an amount
		.replace(/(?<=#{8}\d{4})[.,](?=0\d(?!\d))/g, ' ');

// on a blurry photo only one sign of the mask may be left; without the label it could be an order number
const LABELLED = /(?<!\p{L})(?:kartenn(?:umme)?r|karten-nr|card\s?n(?:o|umber)|\bpan\b)[^\d]*[*x#]\s?(\d{4})(?:\s?0\d)?(?!\d)/iu;

export function extractCardDigits(lines: Line[]): Field<string> {
	const candidates = lines.flatMap((line) =>
		hasKeyword(line.text, 'notPaymentCard')
			? []
			: [...fixMask(line.text).matchAll(MASKED)].map((m) => {
					const digits = (m[2] ?? m[4])!;
					// joined digits are only clear if mask and digits add up to a normal 16-digit number
					const clear = m[2] ? m[1]!.replace(/[\s-]/g, '').length === 12 : digits.length === 4;
					return { digits, clear, points: (clear ? 1 : 0) + (hasKeyword(line.text, 'card') ? 1 : 0), score: line.score };
				})
	);
	const best = candidates.sort((a, b) => b.points - a.points)[0];
	if (!best) {
		const labelled = lines.filter((l) => !hasKeyword(l.text, 'notPaymentCard')).map((l) => LABELLED.exec(l.text)?.[1]).find(Boolean);
		return { value: labelled ?? null, certain: false };
	}
	const agreed = new Set(candidates.map((c) => c.digits)).size === 1;
	return { value: best.digits, certain: agreed && best.clear && best.score >= 0.8 };
}

function passesLuhn(digits: string): boolean {
	const sum = [...digits].reverse().reduce((total, char, i) => {
		const n = Number(char) * (i % 2 ? 2 : 1);
		return total + (n > 9 ? n - 9 : n);
	}, 0);
	return sum % 10 === 0;
}

/** Full card numbers must never be shown, stored or exported, so mask them straight after OCR. */
export function maskCardNumbers(pieces: Piece[]): Piece[] {
	return pieces.map((piece) => ({
		...piece,
		text: piece.text.normalize('NFKC').replace(/(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g, (match) => {
			const digits = match.replace(/\D/g, '');
			return passesLuhn(digits) ? '*'.repeat(digits.length - 4) + digits.slice(-4) : match;
		})
	}));
}
