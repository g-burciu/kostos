/* Puts everything receipt scanning needs into static/ocr/, so phones never load it from another
 * server. Runs before `npm run build`. Kept apart from the app's own bundle, so an app update
 * doesn't make phones download it all again. Models that are already there are not fetched again. */

import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = join(root, 'static/ocr');
const paddle = join(root, 'node_modules/@paddleocr/paddleocr-js/dist');
const runtime = join(root, 'node_modules/onnxruntime-web/dist');

const MODEL_BASE = 'https://paddle-model-ecology.bj.bcebos.com/paddlex/official_inference_model/paddle3.0.0/';
const MODELS = {
	'PP-OCRv6_small_det': 'd218f6fbf0f1c23d2161bd6ac7f5eaa6104fa89955c09290497e31008e2618e4',
	'PP-OCRv6_small_rec': 'd267ab077a44a0eedb1ea8f8c542d263f211de8e9d7a029bf9fcfff7e5a88fb1'
};

/** @param {Uint8Array} bytes */
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** @param {string} name @param {string} expected */
async function fetchModel(name, expected) {
	const target = join(out, `models/${name}.tar`);
	const existing = await readFile(target).catch(() => null);
	if (existing && sha256(existing) === expected) return;
	console.log(`[ocr] downloading ${name}`);
	const response = await fetch(`${MODEL_BASE}${name}_onnx_infer.tar`);
	if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`);
	const bytes = new Uint8Array(await response.arrayBuffer());
	if (sha256(bytes) !== expected) throw new Error(`${name}: the download isn't the expected file`);
	await writeFile(`${target}.part`, bytes);
	await rename(`${target}.part`, target);
}

/** The page's half of PaddleOCR.js. It starts the worker from ./assets/, next to itself. */
async function bundleLibrary() {
	await build({
		entryPoints: [join(paddle, 'index.mjs')],
		outfile: join(out, 'paddle.js'),
		bundle: true,
		minify: true,
		format: 'esm',
		target: 'es2022',
		logLevel: 'error',
		// Node-only branches in OpenCV's and the runtime's loaders
		platform: 'browser',
		plugins: [
			{
				// 10 MB that only the worker uses, and the worker has its own copy
				name: 'no-opencv',
				setup(b) {
					b.onResolve({ filter: /^@techstark\/opencv-js$/ }, () => ({ path: 'opencv', namespace: 'empty' }));
					b.onLoad({ filter: /.*/, namespace: 'empty' }, () => ({ contents: 'export default {}' }));
				}
			}
		]
	});
}

/** The runtime reserves 4 GB of address space each time it loads, and after a few times iOS refuses that
 *  ("RangeError: Out of memory"). A receipt photo needs about 380 MB, so 1 GB leaves plenty of room.
 *  @param {string} path */
async function limitMemory(path) {
	const source = await readFile(path, 'utf8');
	const parts = source.split('initial:256,maximum:65536,shared:');
	if (parts.length !== 2) throw new Error('The runtime no longer reserves its memory the expected way');
	await writeFile(path, parts.join('initial:256,maximum:16384,shared:'));
}

const workerName = /assets\/worker-entry-[\w-]+\.js/.exec(await readFile(join(paddle, 'index.mjs'), 'utf8'))?.[0];
if (!workerName) throw new Error('PaddleOCR.js no longer has the expected worker file');

// jsep can use the GPU, the plain one is CPU only (see src/lib/receipt/ocr.ts). PaddleOCR.js 0.4.2's
// worker was built with onnxruntime-web 1.24.3, so both versions are pinned in package.json.
/** @type {{ path: string, runtime?: 'cpu' | 'gpu' }[]} */
const files = [
	{ path: 'paddle.js' },
	{ path: workerName },
	...Object.keys(MODELS).map((name) => ({ path: `models/${name}.tar` })),
	{ path: 'runtime/ort-wasm-simd-threaded.mjs', runtime: 'cpu' },
	{ path: 'runtime/ort-wasm-simd-threaded.wasm', runtime: 'cpu' },
	{ path: 'runtime/ort-wasm-simd-threaded.jsep.mjs', runtime: 'gpu' },
	{ path: 'runtime/ort-wasm-simd-threaded.jsep.wasm', runtime: 'gpu' }
];

for (const { path } of files) await mkdir(dirname(join(out, path)), { recursive: true });
await Promise.all([
	...Object.entries(MODELS).map(([name, hash]) => fetchModel(name, hash)),
	bundleLibrary(),
	copyFile(join(paddle, workerName), join(out, workerName)),
	...files
		.filter((f) => f.runtime)
		.map((f) => copyFile(join(runtime, f.path.replace('runtime/', '')), join(out, f.path)))
]);

await limitMemory(join(out, 'runtime/ort-wasm-simd-threaded.mjs'));

// the phone downloads what's on this list, and checks every file against it
const list = await Promise.all(
	files.map(async (file) => {
		const bytes = await readFile(join(out, file.path));
		return { url: `/ocr/${file.path}`, size: bytes.length, hash: sha256(bytes), runtime: file.runtime };
	})
);
await writeFile(join(out, 'files.json'), JSON.stringify(list));
console.log(`[ocr] ${list.length} files ready in static/ocr/`);
