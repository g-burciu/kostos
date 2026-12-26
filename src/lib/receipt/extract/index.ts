import { extractCardDigits, maskCardNumbers } from './card';
import { extractDate } from './date';
import { toLines } from './lines';
import { extractStore } from './store';
import { extractTotal } from './total';
import type { Extracted, Piece } from './types';

export { maskCardNumbers, toLines };
export type * from './types';

/** Reads the fields from the OCR text. Nothing in this folder uses the browser or the rest of the app. */
export function extract(pieces: Piece[], today: string): Extracted {
	const lines = toLines(maskCardNumbers(pieces));
	return {
		totalCents: extractTotal(lines),
		date: extractDate(lines, today),
		cardDigits: extractCardDigits(lines),
		store: extractStore(lines)
	};
}
