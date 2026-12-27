import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { localDay } from './scan';

const engine = vi.hoisted(() => ({ loaded: 0, loads: 0, most: 0, reads: 0, finishRead: [] as (() => void)[], failNextLoad: false }));

vi.mock('./ocr', () => ({
	openOcr: async () => {
		if (engine.failNextLoad) {
			engine.failNextLoad = false;
			throw new Error('Out of memory');
		}
		engine.loads++;
		engine.most = Math.max(engine.most, ++engine.loaded);
		return {
			read: () => {
				engine.reads++;
				return new Promise((resolve) => engine.finishRead.push(() => resolve([])));
			},
			close: async () => void engine.loaded--
		};
	}
}));

const PHOTO = new Blob();
const settle = () => vi.advanceTimersByTimeAsync(0);

async function finishRead() {
	await settle();
	engine.finishRead.shift()?.();
	await settle();
}

describe('the OCR in memory', () => {
	let scan: typeof import('./scan');

	beforeEach(async () => {
		vi.useFakeTimers();
		vi.stubGlobal('navigator', { userAgent: 'iPhone AppleWebKit Safari' });
		vi.stubGlobal('createImageBitmap', async () => ({ width: 30, height: 40, close: () => undefined }));
		vi.stubGlobal('document', { createElement: () => ({ getContext: () => ({ drawImage: () => undefined }) }) });
		Object.assign(engine, { loaded: 0, loads: 0, most: 0, reads: 0, finishRead: [], failNextLoad: false });
		vi.resetModules();
		scan = await import('./scan');
	});

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	async function scanOnce() {
		const result = scan.scanReceipt(PHOTO, () => true);
		await finishRead();
		return result;
	}

	it('stays loaded for the next expense', async () => {
		await scanOnce();
		scan.closeOcrWhenIdle();
		await vi.advanceTimersByTimeAsync(60_000);
		await scanOnce();
		expect(engine).toMatchObject({ loads: 1, reads: 2 });
	});

	it('is freed three minutes after the last expense, and loads again', async () => {
		await scanOnce();
		scan.closeOcrWhenIdle();
		await vi.advanceTimersByTimeAsync(179_000);
		expect(engine.loaded).toBe(1);
		await vi.advanceTimersByTimeAsync(2_000);
		expect(engine.loaded).toBe(0);
		expect(await scanOnce()).not.toBeNull();
		expect(engine).toMatchObject({ loads: 2, most: 1 });
	});

	it('is never loaded twice when photos are cancelled quickly, and skips the ones still waiting', async () => {
		let wanted = 0;
		const results = [1, 2, 3, 4].map((n) => {
			wanted = n;
			return scan.scanReceipt(PHOTO, () => wanted === n);
		});
		wanted = 4;
		await finishRead();
		expect(await Promise.all(results)).toEqual([null, null, null, expect.anything()]);
		expect(engine).toMatchObject({ loads: 1, most: 1, reads: 1 });
	});

	it('waits for a cancelled photo that is already being read', async () => {
		let wanted = 1;
		void scan.scanReceipt(PHOTO, () => wanted === 1);
		await settle();
		wanted = 2;
		scan.closeOcrWhenIdle();
		const second = scan.scanReceipt(PHOTO, () => wanted === 2);
		await settle();
		expect(engine.reads).toBe(1);
		await finishRead();
		await finishRead();
		expect(await second).not.toBeNull();
		expect(engine).toMatchObject({ loads: 1, most: 1, reads: 2 });
	});

	it('works again after loading failed', async () => {
		engine.failNextLoad = true;
		await expect(scan.scanReceipt(PHOTO, () => true)).rejects.toThrow('Out of memory');
		expect(await scanOnce()).not.toBeNull();
	});
});

it('uses the local date, also just after midnight', () => {
	expect(localDay(new Date(2026, 2, 5, 0, 10))).toBe('2026-03-05');
	expect(localDay(new Date(2026, 11, 26, 23, 50))).toBe('2026-12-26');
});
