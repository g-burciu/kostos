/* The optional download that receipt scanning needs. The files live in their own cache, apart from
 * the app's offline cache, and the service worker answers /ocr/ requests from it (vite.config.ts). */

/** vite.config.ts repeats this name, because the service worker can't import it. */
const CACHE = 'receipt-scanning';
/** Saved last, so its presence means that every file is there. */
const LIST = '/ocr/files.json';
const HASH_HEADER = 'X-File-Hash';

export type OcrFile = { url: string; size: number; hash: string; runtime?: 'cpu' | 'gpu' };
export type OcrStatus = { state: 'unsupported' | 'missing' | 'outdated' | 'ready'; bytes: number };

/**
 * iPhone and iPad (every browser there) and Safari on the Mac. In iOS 26, the GPU-capable runtime makes
 * Safari's memory use run away seconds after reading, until iOS kills the page. The CPU one avoids that.
 * https://github.com/microsoft/onnxruntime/issues/26827, https://bugs.webkit.org/show_bug.cgi?id=304810
 */
export const needsCpuRuntime = (userAgent = navigator.userAgent) =>
	/AppleWebKit/.test(userAgent) && !/Chrome\//.test(userAgent);

/** Only one of the two runtimes is ever used on a phone, so the other isn't downloaded. */
export function filesForPhone(files: OcrFile[], cpuOnly: boolean): OcrFile[] {
	return files.filter((f) => !f.runtime || f.runtime === (cpuOnly ? 'cpu' : 'gpu'));
}

const sizeOf = (files: OcrFile[]) => files.reduce((sum, f) => sum + f.size, 0);
export const isOcrSupported = () => 'caches' in globalThis && 'serviceWorker' in navigator;

async function savedList(): Promise<OcrFile[] | null> {
	if (!(await caches.has(CACHE))) return null;
	const response = await (await caches.open(CACHE)).match(LIST);
	return response ? response.json() : null;
}

async function wantedList(): Promise<OcrFile[]> {
	const response = await fetch(LIST, { cache: 'no-store' });
	// a server without these files answers with the app's own page
	if (!response.ok || !response.headers.get('Content-Type')?.includes('json')) {
		throw new Error('This server has no receipt scanning files.');
	}
	return filesForPhone(await response.json(), needsCpuRuntime());
}

/** Whether this phone can scan. Works offline and asks the server nothing. */
export async function isOcrSaved(): Promise<boolean> {
	return isOcrSupported() && (await savedList()) !== null;
}

/** Whether scanning can be used on this phone, and how large the download is or would be. */
export async function ocrStatus(): Promise<OcrStatus> {
	if (!isOcrSupported()) return { state: 'unsupported', bytes: 0 };
	const saved = await savedList();
	const wanted = await wantedList().catch(() => null);
	if (!saved) return { state: 'missing', bytes: sizeOf(wanted ?? []) };
	const current = !wanted || JSON.stringify(saved) === JSON.stringify(wanted);
	return { state: current ? 'ready' : 'outdated', bytes: sizeOf(saved) };
}

/** Downloads a file and checks that it's the right one: a server can answer with an error page or a newer version. */
async function download(file: OcrFile): Promise<Response> {
	const response = await fetch(file.url, { cache: 'reload' });
	if (!response.ok) throw new Error(`The server answered with an error (${response.status}).`);
	const bytes = await response.arrayBuffer();
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
	const hash = [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
	if (hash !== file.hash) throw new Error('A downloaded file was damaged or out of date. Try again.');
	return new Response(bytes, {
		headers: {
			'Content-Type': response.headers.get('Content-Type') ?? 'application/octet-stream',
			// without this, an isolated page may not start a worker from the saved file
			'Cross-Origin-Embedder-Policy': 'require-corp',
			[HASH_HEADER]: file.hash
		}
	});
}

/** Saves the files on this phone. Files that are already saved are kept, so a stopped download can go on. */
export async function downloadOcr(onProgress: (doneBytes: number, totalBytes: number) => void): Promise<void> {
	const files = await wantedList();
	const total = sizeOf(files);
	// asks the browser not to clear the files when space runs low
	void navigator.storage?.persist?.();

	const cache = await caches.open(CACHE);
	let done = 0;
	onProgress(done, total);
	// one at a time, because each file is held in memory while it's checked
	for (const file of files) {
		const saved = await cache.match(file.url);
		if (saved?.headers.get(HASH_HEADER) !== file.hash) {
			const response = await download(file);
			// from here on, the saved files are a mix of two versions until the new list is saved
			await cache.delete(LIST);
			await cache.put(file.url, response);
		}
		onProgress((done += file.size), total);
	}

	const wanted = new Set(files.map((f) => new URL(f.url, location.origin).href));
	for (const request of await cache.keys()) if (!wanted.has(request.url)) await cache.delete(request);
	await cache.put(LIST, new Response(JSON.stringify(files), { headers: { 'Content-Type': 'application/json' } }));
}

export async function removeOcr(): Promise<void> {
	await caches.delete(CACHE);
}
