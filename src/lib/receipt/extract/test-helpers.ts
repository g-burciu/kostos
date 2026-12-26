import type { Piece } from './types';

/** Builds OCR pieces from rows. `|` splits a row into separate pieces: "Summe | 23,45". */
export function receipt(rows: string[], { tilt = 0, score = 0.95 } = {}): Piece[] {
	const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
	return rows.flatMap((row, i) => {
		const parts = row.split('|').map((p) => p.trim());
		return parts.map((text, j) => {
			const width = text.length * 12;
			const x0 = j === 0 ? 20 : 600 - width - (parts.length - 1 - j) * 150;
			const y0 = 20 + i * 36;
			const corners: [number, number][] = [[x0, y0], [x0 + width, y0], [x0 + width, y0 + 24], [x0, y0 + 24]];
			return { text, score, poly: corners.map(([x, y]) => ({ x: x * cos - y * sin, y: x * sin + y * cos })) };
		});
	}).filter((p) => p.text !== '');
}
