import { describe, expect, it } from 'vitest';
import { filesForPhone, needsCpuRuntime, type OcrFile } from './offline';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Mobile/15E148 Safari/604.1';
const IPHONE_CHROME = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0.0.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const FIREFOX = 'Mozilla/5.0 (Android 16; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0';

describe('needsCpuRuntime', () => {
	it('is true in every iPhone browser, where the GPU runtime crashes the page', () => {
		expect([IPHONE, IPHONE_CHROME].map(needsCpuRuntime)).toEqual([true, true]);
	});

	it('is false elsewhere', () => {
		expect([ANDROID, FIREFOX].map(needsCpuRuntime)).toEqual([false, false]);
	});
});

describe('filesForPhone', () => {
	const file = (url: string, runtime?: 'cpu' | 'gpu'): OcrFile => ({ url, size: 1, hash: '', runtime });
	const files = [file('/ocr/paddle.js'), file('/ocr/cpu.wasm', 'cpu'), file('/ocr/gpu.wasm', 'gpu')];

	it('leaves out the runtime this phone does not use', () => {
		expect(filesForPhone(files, true).map((f) => f.url)).toEqual(['/ocr/paddle.js', '/ocr/cpu.wasm']);
		expect(filesForPhone(files, false).map((f) => f.url)).toEqual(['/ocr/paddle.js', '/ocr/gpu.wasm']);
	});
});
