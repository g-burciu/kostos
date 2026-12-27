/* Card owners and store names learned from receipts, synced between two phones. Needs
 * `npm run build` first. Set PLAYWRIGHT_CHROMIUM_PATH to use a Chromium other than the one
 * Playwright downloaded. */

import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { RECEIPT, scan } from './receipt-helpers';

const PORT = 18_755;
const BASE = `http://127.0.0.1:${PORT}`;
const BAKERY = [['Backstube Sonne'], ['BROT', '3,68 A'], ['KUCHEN', '7,95 A'], ['SUMME', '11,63'], ['Datum: 24.03.2026', '14:32 Uhr'], ['Vielen Dank']];

const now = Date.now();
const member = (id: string, name: string) => ({ id, name, createdAt: now });
const archive = {
	schemaVersion: 2, app: 'kostos', exportedAt: now,
	project: { name: 'Home', emoji: '🏠', color: 'lime', currency: 'EUR', currencySymbol: '€', defaultSplit: 'even', createdAt: now, categories: [], paymentMethods: [], trips: [] },
	members: [member('anna', 'Anna'), member('ben', 'Ben')],
	expenses: []
};

let server: ChildProcess;
let browser: Browser;
let directory: string;
const contexts: BrowserContext[] = [];

beforeAll(async () => {
	directory = await mkdtemp(join(tmpdir(), 'kostos-cards-e2e-'));
	server = spawn(process.execPath, [fileURLToPath(new URL('../scripts/serve.js', import.meta.url))], {
		env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', KOSTOS_DATA_DIR: directory },
		stdio: ['ignore', 'pipe', 'pipe']
	});
	await new Promise<void>((resolve, reject) => {
		server.stdout!.on('data', (chunk: Buffer) => {
			if (/listening/i.test(chunk.toString())) resolve();
		});
		server.once('exit', (code) => reject(new Error(`serve.js exited with ${code}`)));
	});
	browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });
});

afterEach(async () => {
	for (const context of contexts.splice(0)) await context.close();
});

afterAll(async () => {
	await browser?.close();
	server?.kill();
	await rm(directory, { recursive: true, force: true });
});

const synced = (page: Page) => page.waitForSelector('[data-sync-state="synced"]', { state: 'attached', timeout: 20_000 });
const question = (page: Page) => page.getByRole('dialog', { name: 'Whose card ends in 1234?' });
const payer = (page: Page) => page.locator('.field-button .field-value-static').first();
const note = (page: Page) => page.locator('.check-note');
const title = (page: Page) => page.getByLabel('What for?', { exact: true });

/** A phone with the scanning files, ready to work offline. */
async function phone(): Promise<Page> {
	const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
	contexts.push(context);
	const page = await context.newPage();
	await page.goto(`${BASE}/settings/receipt-scanning`);
	await page.evaluate(() => navigator.serviceWorker.ready);
	await page.reload();
	await page.getByRole('button', { name: /^Download/ }).click();
	await page.getByText('Ready, also offline').waitFor({ timeout: 30_000 });
	return page;
}

async function createGroup(page: Page, expenses: object[] = []): Promise<{ roomId: string; secret: string }> {
	await page.goto(`${BASE}/restore`);
	await page.setInputFiles('input[type=file]', { name: 'home.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...archive, expenses })) });
	await page.getByRole('button', { name: 'Restore on this device' }).click();
	await page.waitForURL(/\/p\/[0-9a-f]{32}/);
	await synced(page);
	const group = await page.evaluate(() => JSON.parse(localStorage.getItem('kostos:projects')!)[0]);
	await setMember(page, group.roomId, 'anna');
	return group;
}

const setMember = (page: Page, roomId: string, id: string) =>
	page.evaluate(([key, value]) => localStorage.setItem(key, value), [`kostos:member_for:${roomId}`, id]);

async function joinAsBen(page: Page, group: { secret: string }): Promise<void> {
	await page.goto(`${BASE}/join#${group.secret}`);
	await page.getByRole('button', { name: /Continue as/ }).waitFor();
	await page.getByRole('radio', { name: 'Ben' }).click();
	await page.getByRole('button', { name: /Continue as Ben/ }).click();
	await page.waitForURL(/\/p\/[0-9a-f]{32}/);
	await synced(page);
}

async function openForm(page: Page, roomId: string): Promise<void> {
	await page.goto(`${BASE}/p/${roomId}/add`);
	await page.locator('.scan-btn').waitFor();
}

async function save(page: Page, roomId: string): Promise<void> {
	await page.click('.save-btn');
	await page.waitForURL(`${BASE}/p/${roomId}`);
}

describe('cards and stores learned from receipts', () => {
	it('asks once, then knows the card on the other phone, also offline', async () => {
		const [a, b] = await Promise.all([phone(), phone()]);
		const group = await createGroup(a);
		await joinAsBen(b, group);

		// not saved, not remembered
		await openForm(a, group.roomId);
		await scan(a, RECEIPT);
		await question(a).waitFor();
		await a.waitForTimeout(300);
		await a.screenshot({ path: join(tmpdir(), 'kostos-scan-shots', 'question.png') });
		await question(a).getByRole('button', { name: 'Anna (you)' }).click();
		await openForm(a, group.roomId);

		await scan(a, RECEIPT);
		await question(a).getByRole('button', { name: 'Ben' }).click();
		await expect.poll(() => payer(a).textContent()).toBe('Ben');
		expect(await note(a).count()).toBe(0);
		await save(a, group.roomId);
		await synced(a);
		await b.goto(`${BASE}/p/${group.roomId}/settings/cards`);
		await b.getByRole('button', { name: /1234.*Ben/ }).waitFor();

		await b.context().setOffline(true);
		await openForm(b, group.roomId);
		await scan(b, RECEIPT);
		await expect.poll(() => payer(b).textContent()).toBe('Ben (you)');
		expect(await question(b).count()).toBe(0);
		expect(await note(b).count()).toBe(0);
	});

	it('takes the answer back when someone else is picked as the payer', async () => {
		const a = await phone();
		const group = await createGroup(a);
		await openForm(a, group.roomId);
		await scan(a, RECEIPT);
		await question(a).getByRole('button', { name: 'Ben' }).click();
		await a.locator('.field-button').first().click();
		await a.getByRole('dialog', { name: 'Who paid?' }).getByRole('button', { name: /Anna/ }).click();
		await save(a, group.roomId);
		await a.goto(`${BASE}/p/${group.roomId}/settings`);
		expect(await a.getByRole('link', { name: /^Cards/ }).locator('.row-value').textContent()).toBe('0');
	});

	it('remembers a corrected store name', async () => {
		const a = await phone();
		const group = await createGroup(a);
		await openForm(a, group.roomId);
		await scan(a, BAKERY);
		expect(await title(a).inputValue()).toBe('Backstube Sonne');
		// no card on this receipt, so nobody is asked, but the payer is worth a look
		await a.getByText('Please check: store, payer').waitFor();
		await title(a).fill('Bakery');
		await save(a, group.roomId);

		await openForm(a, group.roomId);
		await scan(a, BAKERY);
		await expect.poll(() => title(a).inputValue()).toBe('Bakery');
		await a.getByText('Please check: payer').waitFor();
	});

	it('adds, changes and removes cards by hand', async () => {
		const a = await phone();
		const group = await createGroup(a);
		await a.goto(`${BASE}/p/${group.roomId}/settings`);
		await a.getByRole('link', { name: /^Cards/ }).click();
		await a.getByRole('button', { name: 'Add card' }).click();
		await a.getByLabel('Last 4 digits on the receipt').fill('5678');
		await a.getByRole('button', { name: 'Next' }).click();
		await a.getByRole('dialog').getByRole('button', { name: /Anna/ }).click();
		await a.getByRole('button', { name: /5678.*Anna/ }).click();
		await a.getByRole('dialog').getByRole('button', { name: 'Ben' }).click();
		await a.getByRole('button', { name: /5678.*Ben/ }).waitFor();
		await a.screenshot({ path: join(tmpdir(), 'kostos-scan-shots', 'cards.png') });
		expect(await a.getByRole('button', { name: /5678/ }).count()).toBe(1);
		await a.getByRole('button', { name: /5678.*Ben/ }).click();
		await a.getByRole('button', { name: 'Remove card' }).click();
		await a.getByRole('button', { name: /5678/ }).waitFor({ state: 'detached' });
	});

	it('fits two people on one screen, before and after a scan', async () => {
		const a = await phone();
		const group = await createGroup(a);
		// how much of an iPhone 15 Pro, an Android phone and a small iPhone is left for the app
		for (const [width, height] of [[393, 759], [412, 800], [375, 667]]) {
			await a.setViewportSize({ width, height });
			await openForm(a, group.roomId);
			const hidden = () => a.locator('.form-body .scroll').evaluate((e) => e.scrollHeight - e.clientHeight);
			expect(await hidden()).toBe(0);
			await a.locator('.split-tab', { hasText: 'Shares' }).click();
			expect(await hidden()).toBe(0);
			await a.locator('.split-tab', { hasText: 'Evenly' }).click();
			await scan(a, RECEIPT);
			await question(a).getByRole('button', { name: 'Not now' }).click();
			await note(a).waitFor();
			expect(await hidden()).toBe(0);
			await a.screenshot({ path: join(tmpdir(), 'kostos-scan-shots', `fits-${width}.png`) });
		}
	});

	it('keeps a note that an expense already has', async () => {
		const a = await phone();
		const group = await createGroup(a, [{
			id: 'old', description: 'Old expense', notes: 'Paid at the door', amount: 2000, currency: 'EUR', date: now, createdAt: now, createdBy: 'anna',
			payments: [{ memberId: 'anna', amount: 2000 }], splitMode: 'even', splits: [{ memberId: 'anna' }, { memberId: 'ben' }]
		}]);
		await a.goto(`${BASE}/p/${group.roomId}/expenses`);
		await a.getByText('Old expense', { exact: true }).click();
		await a.waitForURL(/\/expenses\/[^/]+$/);
		const details = a.url();
		await a.goto(`${details}/edit`);
		await a.getByRole('button', { name: 'Note: Paid at the door' }).waitFor();
		await a.locator('[aria-label="Amount, accepts math expressions"]').fill('21');
		await a.locator('.save-btn').click();
		await a.goto(details);
		await a.getByText('Paid at the door').waitFor();
	});

	it('warns about an expense that may already be there, but still saves it', async () => {
		const a = await phone();
		const group = await createGroup(a);
		const warning = a.getByText(/^Already added\?/);
		await openForm(a, group.roomId);
		await scan(a, RECEIPT);
		await question(a).getByRole('button', { name: 'Ben' }).click();
		await a.waitForTimeout(500);
		expect(await warning.count()).toBe(0);
		await save(a, group.roomId);

		await openForm(a, group.roomId);
		await scan(a, RECEIPT);
		await expect.poll(() => warning.textContent()).toMatch(/^Already added\? REWE, €11\.63, .*24.*, paid by Ben$/);
		await a.screenshot({ path: join(tmpdir(), 'kostos-scan-shots', 'duplicate.png') });
		await a.locator('[aria-label="Amount, accepts math expressions"]').fill('11.64');
		await warning.waitFor({ state: 'detached' });
		await a.locator('[aria-label="Amount, accepts math expressions"]').fill('11.63');
		await warning.waitFor();
		await save(a, group.roomId);
		await a.goto(`${BASE}/p/${group.roomId}/expenses`);
		await expect.poll(() => a.getByText('REWE', { exact: true }).count()).toBe(2);

		await a.getByText('REWE', { exact: true }).first().click();
		await a.waitForURL(/\/expenses\/[^/]+$/);
		await a.goto(`${a.url()}/edit`);
		await a.locator('.save-btn').waitFor();
		expect(await warning.count()).toBe(0);
	});

	it('settles the same group again after new expenses', async () => {
		const a = await phone();
		const group = await createGroup(a);
		for (const month of ['October', 'November']) {
			await a.goto(`${BASE}/p/${group.roomId}/add`);
			await a.locator('[aria-label="Amount, accepts math expressions"]').fill('20');
			await title(a).fill(month);
			await save(a, group.roomId);
			await a.locator('button.line').click();
			await a.getByRole('button', { name: 'Mark paid' }).click();
			await a.locator('button.line').waitFor({ state: 'detached' });
		}
	});
});
