/* From a photo to the fields of an expense. The photo never leaves the phone. */

import { extract, maskCardNumbers, toLines, type Extracted } from './extract';
import { openOcr, type Ocr } from './ocr';

/** Large enough for small print; more only costs time and memory. */
const LONGEST_SIDE = 1600;

export type Scan = {
	fields: Extracted;
	/** What was read, row by row, with card numbers masked. */
	text: string[];
	loadMs: number;
	readMs: number;
};

let ocr: Promise<Ocr> | null = null;

/** Kept loaded between photos, but never twice, because phones have little memory to spare. */
function loadedOcr(): Promise<Ocr> {
	return (ocr ??= openOcr());
}

/** Frees the memory. Call this when the user leaves the screen. */
export async function closeOcr(): Promise<void> {
	const open = ocr;
	ocr = null;
	await open?.then((o) => o.close()).catch(() => undefined);
}

async function toCanvas(photo: Blob): Promise<HTMLCanvasElement> {
	const bitmap = await createImageBitmap(photo, { imageOrientation: 'from-image' });
	const scale = Math.min(1, LONGEST_SIDE / Math.max(bitmap.width, bitmap.height));
	const canvas = document.createElement('canvas');
	canvas.width = Math.round(bitmap.width * scale);
	canvas.height = Math.round(bitmap.height * scale);
	const context = canvas.getContext('2d')!;
	context.imageSmoothingQuality = 'high';
	context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
	bitmap.close();
	return canvas;
}

/** The phone's own date. `todayDay()` counts in UTC, so after midnight today's receipt would seem to be from the future. */
export function localDay(now = new Date()): string {
	return [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

export async function scanReceipt(photo: Blob): Promise<Scan> {
	const image = await toCanvas(photo);
	const start = performance.now();
	try {
		const engine = await loadedOcr();
		const loaded = performance.now();
		const pieces = maskCardNumbers(await engine.read(image));
		const readMs = performance.now() - loaded;
		return { fields: extract(pieces, localDay()), text: toLines(pieces).map((l) => l.text), loadMs: loaded - start, readMs };
	} catch (error) {
		// a failed engine isn't worth keeping; the next photo starts a new one
		await closeOcr();
		throw error;
	}
}
