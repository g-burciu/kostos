import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rereadCard, rowAfterLabel, rowsWithoutDigits } from './card-end';
import { extract, type Piece } from './extract';

const TODAY = '2026-12-26';

/** `width` in text heights */
function piece(text: string, y: number, { x = 400, width = 4 } = {}): Piece {
	const [right, bottom] = [x + width * 24, y + 24];
	return { text, score: 0.95, poly: [{ x, y }, { x: right, y }, { x: right, y: bottom }, { x, y: bottom }] };
}

const slip = (row: string, width = 14): Piece[] => [
	piece('Summe EUR 12,34', 20, { x: 20, width: 8 }),
	piece('Terminal-ID 555', 60, { x: 20, width: 8 }),
	piece('PAN', 100, { x: 20, width: 2 }),
	piece(row, 100, { width })
];

describe('a card number that lost its digits', () => {
	const reads = vi.fn<(image: unknown) => Promise<Piece[]>>();
	const ocr = { read: reads, close: async () => undefined };
	const image = {} as HTMLCanvasElement;
	const reread = (pieces: Piece[]) => rereadCard(ocr, image, pieces, extract(pieces, TODAY));

	beforeEach(() => {
		reads.mockReset();
		const context = { translate: () => undefined, rotate: () => undefined, scale: () => undefined, drawImage: () => undefined };
		vi.stubGlobal('document', { createElement: () => ({ getContext: () => context }) });
	});
	afterEach(() => vi.unstubAllGlobals());

	it.each(['##', '#', '***', 'XXXX', '冰冰#', '＃#＃'])('is read again if only "%s" is left', async (row) => {
		reads.mockResolvedValue([{ ...piece('######1234', 0), score: 0.97 }]);
		const pieces = await reread(slip(row));
		expect(extract(pieces!, TODAY).cardDigits).toEqual({ value: '1234', certain: true });
		expect(extract(pieces!, TODAY).totalCents.value).toBe(1234);
	});

	it('is read again if only the label is left, up to the edge of the slip', async () => {
		reads.mockResolvedValue([piece('######1234', 0)]);
		const pieces = [...slip('').slice(0, 3), piece('A0000000000000', 140, { x: 600, width: 6 }), piece('Kasse 1', 700, { x: 800, width: 6 })];
		expect(rowAfterLabel(pieces)!.poly[1]).toEqual({ x: 744, y: 100 });
		expect(extract((await reread(pieces))!, TODAY).cardDigits.value).toBe('1234');
	});

	it('is not looked for next to a label that has its number', () => {
		expect(rowAfterLabel(slip('##'))).toBeNull();
		expect(rowAfterLabel([piece('PAN', 100, { x: 20, width: 2 })])).toBeNull();
	});

	it('stays unknown if a digit is missing or there is no mask', async () => {
		for (const text of ['#######234', '1234', '##/##', '#####12345']) {
			reads.mockResolvedValue([piece(text, 0)]);
			expect(await reread(slip('##')), text).toBeNull();
		}
	});

	it('is not looked for if the card was found', async () => {
		expect(await reread([...slip('##'), piece('########1234', 140)])).toBeNull();
		expect(reads).not.toHaveBeenCalled();
	});

	it('is not taken from a loyalty card', async () => {
		reads.mockResolvedValue([piece('######1234', 0)]);
		const pieces = await reread([piece('PAYBACK Kartennr.', 100, { x: 20, width: 8 }), piece('##', 100, { width: 14 })]);
		expect(extract(pieces!, TODAY).cardDigits.value).toBeNull();
	});

	it('is not confused with short decorations or other text', () => {
		const pieces = [piece('*******', 0), piece('##/##', 40, { width: 14 }), piece('*** Danke ***', 80, { width: 14 }), piece('Extra', 120, { width: 14 })];
		expect(rowsWithoutDigits(pieces)).toEqual([]);
	});

	it('is looked for in at most two rows, # signs first', () => {
		const pieces = [piece('***', 0, { width: 20 }), piece('**', 40, { width: 20 }), piece('#', 80, { width: 14 })];
		expect(rowsWithoutDigits(pieces).map((p) => p.text)).toEqual(['#', '***']);
	});
});
