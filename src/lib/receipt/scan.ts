/* From a photo to the fields of an expense. The photo never leaves the phone. */

import { rereadCard } from './card-end';
import { extract, type Extracted } from './extract';
import { needsCpuRuntime } from './offline';
import { openOcr, type Ocr } from './ocr';

/** Large enough for small print; more only costs time and memory. */
const LONGEST_SIDE = 1600;

/** How long the OCR stays loaded after an expense, in case there's another receipt. */
const IDLE_MS = 3 * 60_000;

let ocr: Promise<Ocr> | null = null;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
let lastTask: Promise<unknown> = Promise.resolve();

/** Loading, reading and closing happen one after the other. PaddleOCR.js can't stop halfway through a photo,
 *  so a second copy would be loaded next to the busy one, and an iPhone closes the page after a few of those. */
function inTurn<T>(task: () => Promise<T>): Promise<T> {
	const result = lastTask.then(task);
	lastTask = result.catch(() => undefined);
	return result;
}

/** Kept loaded between photos, but never twice, because phones have little memory to spare. */
function loadedOcr(): Promise<Ocr> {
	clearTimeout(idleTimer);
	idleTimer = undefined;
	return (ocr ??= openOcr());
}

/** Frees the memory a while after the user leaves the screen. Not right away: loading it for every
 *  expense takes time, and iOS runs out of memory when that happens often. */
export function closeOcrWhenIdle(): void {
	clearTimeout(idleTimer);
	idleTimer = setTimeout(() => void inTurn(closeOcr), IDLE_MS);
}

/** In the background, the OCR goes right away if its expense is done. Otherwise the app may only be hidden
 *  behind the camera, so it gets the usual while. */
export function closeOcrInBackground(): void {
	if (!ocr || document.visibilityState !== 'hidden') return;
	if (idleTimer === undefined) closeOcrWhenIdle();
	else void inTurn(closeOcr);
}

async function closeOcr(): Promise<void> {
	clearTimeout(idleTimer);
	idleTimer = undefined;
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

/** Loads ahead of the photo. Not on iPhones, which need their memory for the camera. */
export function preloadOcr(): void {
	// a failure shows up when the photo is read
	if (!needsCpuRuntime()) inTurn(loadedOcr).catch(() => undefined);
}

/** Null if the photo is no longer wanted by the time it would be read. */
export function scanReceipt(photo: Blob, isWanted: () => boolean): Promise<Extracted | null> {
	return inTurn(() => (isWanted() ? readReceipt(photo, isWanted) : Promise.resolve(null)));
}

async function readReceipt(photo: Blob, isWanted: () => boolean): Promise<Extracted | null> {
	try {
		const image = await toCanvas(photo);
		const engine = await loadedOcr();
		if (!isWanted()) return null;
		const pieces = await engine.read(image);
		const found = extract(pieces, localDay());
		if (!isWanted()) return null;
		// the rest of the receipt is still good if this fails
		const withCard = await rereadCard(engine, image, pieces, found).catch(() => closeOcr().then(() => null));
		return withCard ? extract(withCard, localDay()) : found;
	} catch (error) {
		// a failed engine isn't worth keeping; the next photo starts a new one
		await closeOcr();
		throw error;
	}
}

if (typeof document !== 'undefined') document.addEventListener?.('visibilitychange', closeOcrInBackground);
