/* Receipt scanning in a real browser: the optional download, a made-up receipt, and the same again
 * with the server stopped. Needs `npm run build` first. Set PLAYWRIGHT_CHROMIUM_PATH to use a
 * Chromium other than the one Playwright downloaded. */

import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const PORT = 18_754;
const BASE = `http://127.0.0.1:${PORT}`;
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.2 Mobile/15E148 Safari/604.1';

const RECEIPT = [
	['REWE Markt GmbH'], ['Musterstraße 12'], ['12345 Musterstadt'], ['', 'EUR'], ['BIO MILCH', '1,19 A'], ['BROT', '2,49 A'],
	['GEMÜSE', '7,95 A'], ['Zwischensumme', '11,63'], ['SUMME', '11,63'], ['Geg. Mastercard', '11,63'], ['Kundenbeleg'],
	['Datum: 24.03.2026', '14:32 Uhr'], ['Karte ************1234'], ['Netto', '10,87'], ['MwSt 7%', '0,76'], ['Vielen Dank']
];

// a weak label for the total, no date, and a store that isn't on the list
const UNSURE = [['Backstube Sonne'], ['BROT', '3,68 A'], ['KUCHEN', '7,95 A'], ['Betrag', '11,63'], ['Vielen Dank']];
const SHOTS = join(tmpdir(), 'kostos-scan-shots');

let server: ChildProcess;
let browser: Browser;
let context: BrowserContext;
let requests: string[];

async function startServer(): Promise<void> {
	server = spawn(process.execPath, [fileURLToPath(new URL('../scripts/serve.js', import.meta.url))], {
		env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1' },
		stdio: ['ignore', 'pipe', 'pipe']
	});
	await new Promise<void>((resolve, reject) => {
		server.stdout!.on('data', (chunk: Buffer) => {
			if (/listening/i.test(chunk.toString())) resolve();
		});
		server.once('exit', (code) => reject(new Error(`serve.js exited with ${code}`)));
	});
}

async function stopServer(): Promise<void> {
	const exited = new Promise((resolve) => server.once('exit', resolve));
	server.kill();
	await exited;
	await expect(fetch(BASE)).rejects.toThrow();
}

beforeAll(async () => {
	if (!existsSync(fileURLToPath(new URL('../build/ocr/files.json', import.meta.url)))) {
		throw new Error('no production build; run `npm run build` before `npm run test:e2e`');
	}
	browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });
});

afterAll(() => browser?.close());

beforeEach(startServer);

afterEach(async () => {
	await context?.close();
	server?.kill();
});

async function openContext(userAgent?: string): Promise<void> {
	context = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent });
	requests = [];
	context.on('request', (r) => {
		if (/^https?:/.test(r.url())) requests.push(r.url());
	});
}

/** Opens the settings page the way a returning user does, with the service worker in control. */
async function openScanning(): Promise<Page> {
	const page = await context.newPage();
	await page.goto(`${BASE}/settings/receipt-scanning`);
	await page.evaluate(() => navigator.serviceWorker.ready);
	if (!(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)))) await page.reload();
	return page;
}

async function photo(page: Page, receipt: string[][]) {
	const base64 = await page.evaluate((rows) => {
		const canvas = document.createElement('canvas');
		[canvas.width, canvas.height] = [1200, 1600];
		const c = canvas.getContext('2d')!;
		c.fillStyle = '#777';
		c.fillRect(0, 0, 1200, 1600);
		c.translate(600, 800);
		c.rotate(0.03);
		c.fillStyle = '#f7f5f0';
		c.fillRect(-430, -700, 860, 1400);
		c.fillStyle = '#222';
		c.font = '38px "Courier New", monospace';
		rows.forEach(([left, right], i) => {
			c.textAlign = 'left';
			c.fillText(left, -390, -600 + i * 78);
			c.textAlign = 'right';
			if (right) c.fillText(right, 390, -600 + i * 78);
		});
		return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
	}, receipt);
	return { name: 'receipt.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(base64, 'base64') };
}

const amount = (page: Page) => page.locator('[aria-label="Amount, accepts math expressions"]');
const title = (page: Page) => page.getByLabel('What for?', { exact: true });
const scanButton = (page: Page) => page.locator('.scan-btn');
const readingDone = (page: Page) => page.getByText('Reading receipt…').waitFor({ state: 'detached', timeout: 45_000 });

async function openForm(page: Page): Promise<void> {
	await page.goto(`${BASE}/p/DEMO/add`);
	await amount(page).waitFor();
}

async function scan(page: Page, receipt: string[][]): Promise<void> {
	await page.locator('input[capture]').setInputFiles(await photo(page, receipt));
	await page.getByText('Reading receipt…').waitFor();
	await readingDone(page);
}

async function expectClearScan(page: Page): Promise<void> {
	await expect.poll(() => amount(page).inputValue()).toBe('11.63');
	expect(await title(page).inputValue()).toBe('REWE');
	expect(await page.locator('.detail-cell').first().getAttribute('aria-label')).toMatch(/24|Mar/);
	expect(await page.locator('.check-note').count()).toBe(0);
}

async function openDemo(): Promise<Page> {
	const page = await context.newPage();
	await page.goto(`${BASE}/`);
	await page.getByRole('button', { name: /live demo/ }).click();
	await page.waitForURL(/\/p\/DEMO$/);
	return page;
}

async function downloadFiles(): Promise<Page> {
	const page = await openScanning();
	await downloadButton(page).click();
	await page.getByText('Ready, also offline').waitFor({ timeout: 30_000 });
	return page;
}

const savedFiles = (page: Page) =>
	page.evaluate(async () => (await (await caches.open('receipt-scanning')).keys()).map((r) => new URL(r.url).pathname));
const downloadButton = (page: Page) => page.getByRole('button', { name: /^Download \(\d+ MB\)$/ });

describe('receipt scanning', () => {
	for (const [name, userAgent, wasm] of [
		['most phones', undefined, 'jsep.wasm'],
		['an iPhone', IPHONE, 'threaded.wasm']
	] as const) {
		it(`downloads once and then reads a receipt without a server, as on ${name}`, async () => {
			await openContext(userAgent);
			await (await openDemo()).close();
			let page = await downloadFiles();
			expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
			const runtimes = (await savedFiles(page)).filter((f) => f.endsWith('.wasm'));
			expect(runtimes).toHaveLength(1);
			expect(runtimes[0].endsWith(wasm)).toBe(true);
			await page.close();

			await stopServer();
			page = await context.newPage();
			await openForm(page);
			expect(await page.evaluate(() => crossOriginIsolated)).toBe(true);
			await scan(page, RECEIPT);
			await expectClearScan(page);
			expect(requests.filter((url) => !url.startsWith(BASE))).toEqual([]);
		});
	}

	it('downloads nothing for people who do not scan', async () => {
		await openContext();
		const page = await openScanning();
		await downloadButton(page).waitFor();
		const demo = await openDemo();
		await openForm(demo);
		await demo.waitForTimeout(500);
		expect(await scanButton(demo).count()).toBe(0);
		const cached = await page.evaluate(async () => {
			const names = await caches.keys();
			const all = await Promise.all(names.map(async (n) => (await (await caches.open(n)).keys()).map((r) => r.url)));
			return all.flat();
		});
		expect(cached.length).toBeGreaterThan(20);
		expect(cached.filter((url) => url.includes('/ocr/'))).toEqual([]);
		expect(requests.filter((url) => url.includes('/ocr/') && !url.endsWith('/ocr/files.json'))).toEqual([]);
	});

	it('refuses a wrong file, continues the download later, and removes everything', async () => {
		await openContext();
		const page = await openScanning();
		await context.route('**/ocr/models/*rec.tar', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
		await downloadButton(page).click();
		await page.getByRole('alert').getByText(/damaged or out of date/).waitFor({ timeout: 30_000 });
		const partly = await savedFiles(page);
		expect(partly).toContain('/ocr/paddle.js');
		expect(partly).not.toContain('/ocr/files.json');

		await context.unroute('**/ocr/models/*rec.tar');
		requests = [];
		await downloadButton(page).click();
		await page.getByText('Ready, also offline').waitFor({ timeout: 30_000 });
		expect(requests.filter((url) => url.endsWith('/ocr/paddle.js'))).toEqual([]);

		await page.getByRole('button', { name: 'Remove from this phone' }).click();
		await downloadButton(page).waitFor();
		expect(await page.evaluate(() => caches.has('receipt-scanning'))).toBe(false);
	});

	it('keeps the group\'s 2:1 split and saves only after a tap on Save', async () => {
		await openContext();
		await (await downloadFiles()).close();
		const page = await openDemo();
		await page.goto(`${BASE}/p/DEMO/settings`);
		await page.getByRole('button', { name: /^Default split/ }).click();
		await page.getByRole('radio', { name: /Fixed ratio/ }).click();
		await page.getByRole('button', { name: /^Increase .*share$/ }).first().click();
		await page.waitForTimeout(500);

		await openForm(page);
		await scan(page, RECEIPT);
		await expectClearScan(page);
		expect(await page.locator('.split-tab.on .split-tab-label').textContent()).toBe('Shares');
		const shares = await page.locator('.stepper .share-value').evaluateAll((fields) => fields.map((f) => (f as HTMLInputElement).value));
		expect(shares.slice(0, 2)).toEqual(['2', '1']);
		await page.screenshot({ path: `${SHOTS}/clear.png` });

		await page.click('.save-btn');
		await page.waitForURL(/\/p\/DEMO$/);
		await page.goto(`${BASE}/p/DEMO/expenses`);
		await page.getByText('REWE').first().click();
		await page.getByText('11.63').first().waitFor();
	});

	it('highlights what it is unsure about, and never replaces typed text', async () => {
		await openContext();
		await (await downloadFiles()).close();
		const page = await openDemo();
		await openForm(page);
		await scanButton(page).waitFor();
		await page.screenshot({ path: `${SHOTS}/start.png` });
		await title(page).fill('Typed');
		await scanButton(page).waitFor({ state: 'detached' });
		await title(page).fill('');
		await scanButton(page).waitFor();

		await scan(page, UNSURE);
		await page.getByText('Please check: amount, date, store').waitFor();
		expect(await amount(page).inputValue()).toBe('11.63');
		await page.screenshot({ path: `${SHOTS}/unsure.png` });
		await title(page).fill('Bakery');
		await page.getByText(/^Please check: amount, date$/).waitFor();
		expect(await scanButton(page).textContent()).toContain('Scan again');

		await scan(page, RECEIPT);
		await expectClearScan(page);
	});

	it('leaves the form empty and usable when a photo cannot be read or reading is cancelled', async () => {
		await openContext();
		await (await downloadFiles()).close();
		const page = await openDemo();
		await openForm(page);
		await scan(page, []);
		await page.getByRole('alert').getByText(/No total or date found/).waitFor();

		await page.locator('input[capture]').setInputFiles({ name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not a photo') });
		await page.getByRole('alert').getByText(/read this photo/).waitFor();

		await page.locator('.choose input').setInputFiles(await photo(page, RECEIPT));
		await page.getByRole('button', { name: 'Cancel' }).last().click();
		await readingDone(page);
		await page.waitForTimeout(4_000);
		expect(await amount(page).inputValue()).toBe('');
		await amount(page).fill('5');
		await title(page).fill('By hand');
		await page.click('.save-btn');
		await page.waitForURL(/\/p\/DEMO$/);
	});
});
