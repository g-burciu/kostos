/* A second look at the card number. A long row of # signs can make the OCR lose the digits after it
 * ("####…####1234" comes back as "##"), but a short piece of the same row is read well. */

import type { Extracted, Piece, Point } from './extract';
import type { Ocr } from './ocr';

/** Nothing but a mask, maybe with its label. Often a single sign is all that is left of a long row, and
 *  PaddleOCR can take the signs for Chinese characters. */
const ONLY_MASK = /^(?:pan\b)?[\s:.#*x×\p{Script=Han}]+$/iu;
/** Exactly four digits, maybe with a card sequence number. With three, the first one was lost. */
const MASKED_END = /[#*x×]\s?\d{4}(?:\s0\d)?$/i;

/** In text heights. A masked card number is longer than a decoration such as "*******". */
const SHORTEST_ROW = 7;
/** Room for the digits and a few signs. With many signs, the digits get lost again. */
const END_LENGTH = 4;
const MARGIN = 0.6;
/** The text height the OCR works with, so the crop isn't enlarged more than needed. */
const TEXT_HEIGHT = 48;
const MOST_ROWS = 2;
const LABEL = /^pan\W*$/iu;
/** How far above and below a label to look for the slip's right edge, in text heights. */
const NEARBY = 5;

/** Also turns full-width signs (＃) into normal ones. */
const clean = (text: string) => text.normalize('NFKC').trim();
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

/** Rows that may have lost their digits. Receipts also have rows of stars as separators, so # goes first. */
export function rowsWithoutDigits(pieces: Piece[]): Piece[] {
	return pieces
		.filter(({ text, poly }) => {
			const [topLeft, topRight, , bottomLeft] = poly;
			if (!bottomLeft || !ONLY_MASK.test(clean(text))) return false;
			return distance(topLeft!, topRight!) >= SHORTEST_ROW * distance(topLeft!, bottomLeft);
		})
		.sort((a, b) => Number(clean(b.text).includes('#')) - Number(clean(a.text).includes('#')))
		.slice(0, MOST_ROWS);
}

/** Sometimes nothing of the row is left but its label. It ends where the lines around it end. */
export function rowAfterLabel(pieces: Piece[]): Piece | null {
	const label = pieces.find(({ text, poly }) => LABEL.test(text.trim()) && poly.length === 4);
	if (!label) return null;
	const boxes = pieces.filter(({ poly }) => poly.length === 4);
	// a short label's own box is too rough to tell how much the photo is tilted
	const slopes = [...boxes]
		.sort((a, b) => distance(b.poly[0]!, b.poly[1]!) - distance(a.poly[0]!, a.poly[1]!))
		.slice(0, 5)
		.map(({ poly: [left, right] }) => (right!.y - left!.y) / (right!.x - left!.x))
		.sort((a, b) => a - b);
	const slope = slopes[Math.floor(slopes.length / 2)]!;
	const [, start, , bottomLeft] = label.poly as [Point, Point, Point, Point];
	const height = distance(label.poly[0]!, bottomLeft);
	// where a point would be if the photo were straight, seen from the label
	const down = (point: Point) => point.y - start.y - slope * (point.x - start.x);
	const others = boxes.filter((piece) => piece !== label && piece.poly[1]!.x > start.x);
	if (others.some(({ poly }) => Math.abs(down(poly[1]!)) < height / 2)) return null;
	const right = Math.max(...others.filter(({ poly }) => Math.abs(down(poly[1]!)) < NEARBY * height).map(({ poly }) => poly[1]!.x));
	if (right - start.x < SHORTEST_ROW * height) return null;
	const end = { x: right, y: start.y + slope * (right - start.x) };
	return {
		text: '',
		score: 0,
		poly: [start, end, { x: end.x, y: end.y + height }, { x: start.x, y: start.y + height }]
	};
}

/** Cuts out the right end of a row, upright even if the photo is tilted. */
function cropEnd(image: HTMLCanvasElement, { poly }: Piece): HTMLCanvasElement {
	const [topLeft, topRight, , bottomLeft] = poly as [Point, Point, Point, Point];
	const scale = TEXT_HEIGHT / distance(topLeft, bottomLeft);
	const canvas = document.createElement('canvas');
	canvas.width = Math.round((END_LENGTH + 2 * MARGIN) * TEXT_HEIGHT);
	canvas.height = Math.round((1 + 2 * MARGIN) * TEXT_HEIGHT);
	const context = canvas.getContext('2d')!;
	context.imageSmoothingQuality = 'high';
	context.translate((END_LENGTH + MARGIN) * TEXT_HEIGHT, MARGIN * TEXT_HEIGHT);
	context.rotate(-Math.atan2(topRight.y - topLeft.y, topRight.x - topLeft.x));
	context.scale(scale, scale);
	context.drawImage(image, -topRight.x, -topRight.y);
	return canvas;
}

/** The pieces with the card's digits put back in, or null if there was nothing to find. */
export async function rereadCard(ocr: Ocr, image: HTMLCanvasElement, pieces: Piece[], found: Extracted): Promise<Piece[] | null> {
	if (found.cardDigits.value !== null) return null;
	const lost = rowAfterLabel(pieces);
	for (const row of [...(lost ? [lost] : []), ...rowsWithoutDigits(pieces)].slice(0, MOST_ROWS)) {
		const end = (await ocr.read(cropEnd(image, row))).find(({ text }) => MASKED_END.test(clean(text)));
		if (end) return [...pieces.filter((piece) => piece !== row), { ...row, text: end.text, score: end.score }];
	}
	return null;
}
