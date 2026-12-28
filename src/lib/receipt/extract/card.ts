import { hasKeyword } from './keywords';
import type { Field, Line, Piece } from './types';

// A mask, optionally broken up by spaces or dashes, then the last digits. German receipts may add a
// two-digit card sequence number ("####1234 00"), which OCR can join to the digits ("####123400").
// Austrian ones may put the date right after them ("XXXX1234/24.12.").
const MASKED = /((?:[*x×#]{2,}[\s-]*)+[*x×#]?)(?:(\d{4})(0\d)|(\d{3,5}))(?!(?!\/\d\d\.\d\d\.)[\d.,:/]*\d)/gi;

// the PaddleOCR models also know Chinese, and can take a row of # signs for Chinese characters
const fixMask = (text: string) =>
	text
		.replace(/[\p{Script=Han}#*]{4,}(?=\s?\d{3})/gu, (run) => '#'.repeat(run.length))
		// the space before the sequence number can be read as a dot; a long mask rules out an amount
		.replace(/(?<=#{8}\d{4})[.,](?=0\d(?!\d))/g, ' ');

// on a blurry photo only one sign of the mask may be left; without the label it could be an order number
const LABELLED = /(?<!\p{L})(?:kartenn(?:umme)?r|karten-nr|card\s?n(?:o|umber)|\bpan\b)[^\d]*[*x#]\s?(\d{4})(?:\s?0\d)?(?!\d)/iu;

// a pale mask can be missed completely, and with it part of the label. Four digits after "PAN" are only
// a card on a receipt that also has a card terminal's slip.
const WITHOUT_MASK = /^[pd]?an(?![\p{Script=Latin}])[^\p{Script=Latin}\d]*(\d{4})(?:\s?0\d)?$/iu;
const CARD_SLIP = /\bemv\b|terminal-?\s?id|\bgirocard\b|\bvu-nr/i;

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
		const texts = lines.map((l) => l.text.trim()).filter((text) => !hasKeyword(text, 'notPaymentCard'));
		const first = (pattern: RegExp) => texts.map((text) => pattern.exec(text)?.[1]).find(Boolean);
		const digits = first(LABELLED) ?? (texts.some((text) => CARD_SLIP.test(text)) ? first(WITHOUT_MASK) : undefined);
		return { value: digits ?? null, certain: false };
	}
	// five digits are more likely a terminal's own number, so they don't cast doubt on a card's four
	const rivals = candidates.filter((c) => c.digits.length <= best.digits.length);
	const agreed = new Set(rivals.map((c) => c.digits)).size === 1;
	return { value: best.digits, certain: agreed && best.clear && best.score >= 0.8 };
}

function passesLuhn(digits: string): boolean {
	const sum = [...digits].reverse().reduce((total, char, i) => {
		const n = Number(char) * (i % 2 ? 2 : 1);
		return total + (n > 9 ? n - 9 : n);
	}, 0);
	return sum % 10 === 0;
}

/** Full card numbers must never be shown, stored or exported, so mask them straight after OCR.
 *  Barcodes of items have up to 13 digits and stay as they are, or they'd look like a masked card. */
export function maskCardNumbers(pieces: Piece[]): Piece[] {
	return pieces.map((piece) => ({
		...piece,
		text: piece.text.normalize('NFKC').replace(/(?<!\d)\d(?:[ -]?\d){13,18}(?!\d)/g, (match) => {
			const digits = match.replace(/\D/g, '');
			return passesLuhn(digits) ? '*'.repeat(digits.length - 4) + digits.slice(-4) : match;
		})
	}));
}
