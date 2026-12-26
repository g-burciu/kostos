import type { Line, Piece, Point } from './types';

/** Full-width characters (the PaddleOCR models also read Chinese) become ordinary ones. */
export function cleanText(text: string): string {
	return text.normalize('NFKC').replace(/[★☆※•●∗]/g, '*').replace(/\s+/g, ' ').trim();
}

type Tilt = { base: number; perY: number; midY: number };

/**
 * How much rows slope, depending on their height in the photo. A curved receipt, or one photographed at an angle,
 * can slope one way at the top and the other way at the bottom. Wide pieces show the slope best, so they count more.
 */
function tiltOf(pieces: Piece[]): Tilt {
	const samples = pieces.flatMap(({ poly }) => {
		const [a, b, c, d] = poly as [Point, Point, Point, Point];
		const width = (b.x - a.x + c.x - d.x) / 2;
		if (width <= 0) return [];
		return [{ y: (a.y + b.y + c.y + d.y) / 4, slope: (b.y - a.y + c.y - d.y) / 2 / width, weight: width ** 2 }];
	});
	const total = samples.reduce((sum, s) => sum + s.weight, 0);
	if (total === 0) return { base: 0, perY: 0, midY: 0 };
	const midY = samples.reduce((sum, s) => sum + s.weight * s.y, 0) / total;
	const spread = samples.reduce((sum, s) => sum + s.weight * (s.y - midY) ** 2, 0) / total;

	let tilt: Tilt = { base: 0, perY: 0, midY };
	for (let round = 0; round < 5; round++) {
		let [w, wy, wyy, ws, wys] = [0, 0, 0, 0, 0];
		for (const { y, slope, weight } of samples) {
			const dy = y - midY;
			// pieces that don't fit the rest, such as a logo, count less each round
			const off = round === 0 ? 0 : slope - tilt.base - tilt.perY * dy;
			const k = weight / (1 + (off / 0.03) ** 2);
			w += k;
			wy += k * dy;
			wyy += k * dy * dy;
			ws += k * slope;
			wys += k * dy * slope;
		}
		// a slight pull towards an even tilt, for receipts with only a few lines
		wyy += 0.05 * w * (spread + 1);
		const determinant = w * wyy - wy * wy;
		tilt = { base: (ws * wyy - wys * wy) / determinant, perY: (w * wys - wy * ws) / determinant, midY };
	}
	return tilt;
}

/** Joins pieces that share a row, following a tilted or curved receipt. Top to bottom. */
export function toLines(pieces: Piece[]): Line[] {
	const usable = pieces.filter((p) => p.poly.length >= 4 && cleanText(p.text) !== '');
	const tilt = tiltOf(usable);
	const middle = usable.reduce((sum, p) => sum + p.poly[0]!.x, 0) / (usable.length || 1);

	const boxes = usable
		.map((p) => {
			const [a, b, c, d] = p.poly as [Point, Point, Point, Point];
			const [x, y] = [(a.x + b.x + c.x + d.x) / 4, (a.y + b.y + c.y + d.y) / 4];
			// where this piece's row crosses the middle of the receipt; the slope belongs to that height, so repeat
			let rowY = y;
			for (let i = 0; i < 3; i++) rowY = y - (tilt.base + tilt.perY * (rowY - tilt.midY)) * (x - middle);
			const height = (Math.hypot(d.x - a.x, d.y - a.y) + Math.hypot(c.x - b.x, c.y - b.y)) / 2;
			return { text: cleanText(p.text), score: p.score, x0: Math.min(a.x, d.x), x1: Math.max(b.x, c.x), y: rowY, height };
		})
		.sort((a, b) => a.y - b.y);

	const rows: (typeof boxes)[] = [];
	for (const box of boxes) {
		const fits = (row: typeof boxes) => {
			const nearest = row.reduce((a, b) => (gap(a, box) <= gap(b, box) ? a : b));
			const overlaps = row.some((b) => Math.min(b.x1, box.x1) - Math.max(b.x0, box.x0) > 0.3 * Math.min(b.x1 - b.x0, box.x1 - box.x0));
			return !overlaps && Math.abs(nearest.y - box.y) < 0.5 * Math.min(nearest.height, box.height);
		};
		const row = rows.slice(-4).findLast(fits);
		if (row) row.push(box);
		else rows.push([box]);
	}

	return rows
		.map((row) => {
			row.sort((a, b) => a.x0 - b.x0);
			return {
				text: row.map((b) => b.text).join(' '),
				score: Math.min(...row.map((b) => b.score)),
				y: row.reduce((sum, b) => sum + b.y, 0) / row.length,
				height: Math.max(...row.map((b) => b.height))
			};
		})
		.sort((a, b) => a.y - b.y);
}

const gap = (a: { x0: number; x1: number }, b: { x0: number; x1: number }) => Math.max(0, a.x0 - b.x1, b.x0 - a.x1);
