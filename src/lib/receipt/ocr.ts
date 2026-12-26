/* Reads the text on a photo with PaddleOCR, on the phone itself. */

import type { Piece } from './extract';
import { needsCpuRuntime } from './offline';

export type Ocr = { read(image: HTMLCanvasElement): Promise<Piece[]>; close(): Promise<void> };

const fileUrl = (path: string) => new URL(`/ocr/${path}`, location.origin).href;

export async function openOcr(): Promise<Ocr> {
	const cpuOnly = needsCpuRuntime();
	// built by scripts/build-ocr.js, not part of the app's own bundle
	const library = fileUrl('paddle.js');
	const { PaddleOCR }: typeof import('@paddleocr/paddleocr-js') = await import(/* @vite-ignore */ library);

	const model = (part: 'det' | 'rec') => {
		const name = `PP-OCRv6_small_${part}`;
		return { name, asset: { url: fileUrl(`models/${name}.tar`) } };
	};
	const [det, rec] = [model('det'), model('rec')];
	const runtime = `runtime/ort-wasm-simd-threaded${cpuOnly ? '' : '.jsep'}`;
	const wasmPaths = { mjs: fileUrl(`${runtime}.mjs`), wasm: fileUrl(`${runtime}.wasm`) };

	const ocr = await PaddleOCR.create({
		textDetectionModelName: det.name,
		textDetectionModelAsset: det.asset,
		textRecognitionModelName: rec.name,
		textRecognitionModelAsset: rec.asset,
		worker: true,
		ortOptions: {
			backend: cpuOnly ? 'wasm' : 'auto',
			// the runtime also accepts exact files, which PaddleOCR.js passes on but doesn't list in its types
			wasmPaths: wasmPaths as unknown as string,
			numThreads: crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1
		}
	});
	// the first read prepares the GPU and takes seconds longer, so do that as part of loading
	if (!cpuOnly) await ocr.predict(sampleText());

	return {
		async read(image) {
			const [result] = await ocr.predict(image);
			if (!result) throw new Error('PaddleOCR returned no result');
			return result.items.map((i) => ({ text: i.text, score: i.score, poly: i.poly.map(toPoint) }));
		},
		close: async () => void (await ocr.dispose())
	};
}

function sampleText(): HTMLCanvasElement {
	const canvas = document.createElement('canvas');
	[canvas.width, canvas.height] = [900, 1200];
	const context = canvas.getContext('2d')!;
	context.fillStyle = '#fff';
	context.fillRect(0, 0, canvas.width, canvas.height);
	context.fillStyle = '#000';
	context.font = '32px monospace';
	for (let y = 60; y < canvas.height; y += 60) context.fillText('Summe EUR 12,34', 40, y);
	return canvas;
}

const toPoint = (p: unknown) =>
	Array.isArray(p) ? { x: Number(p[0]), y: Number(p[1]) } : (p as { x: number; y: number });
