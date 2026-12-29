/* The phone's back button after finishing a screen: it should return to where the user came
 * from, not to a second copy of the page or to a form that's already done. Needs `npm run build`
 * first. Set PLAYWRIGHT_CHROMIUM_PATH to use a Chromium other than the one Playwright downloaded. */

import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, devices, webkit, type Browser, type Page } from 'playwright';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const PORT = 18_746;
const BASE = `http://127.0.0.1:${PORT}`;

let server: ChildProcess;
let browser: Browser;
let page: Page;

beforeAll(async () => {
	if (!existsSync(fileURLToPath(new URL('../build/200.html', import.meta.url)))) {
		throw new Error('no production build; run `npm run build` before `npm run test:e2e`');
	}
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
	browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined });
});

afterAll(async () => {
	await browser?.close();
	server?.kill();
});

beforeEach(async () => {
	const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
	page = await context.newPage();
	await page.goto(`${BASE}/`);
	await page.getByRole('button', { name: /live demo/ }).click();
	await page.waitForURL(/\/p\/DEMO$/);
});

afterEach(async () => {
	await page.context().close();
});

const path = () => new URL(page.url()).pathname;

async function openFirstExpense(): Promise<string> {
	await page.goto(`${BASE}/p/DEMO/expenses`);
	await page.locator('.expense-row').first().click();
	await page.waitForURL(/\/expenses\/[^/]+$/);
	return path();
}

async function openEditForm(): Promise<void> {
	await page.getByRole('button', { name: 'Edit' }).first().click();
	await page.waitForURL(/\/edit$/);
	await page.getByLabel('Amount, accepts math expressions').waitFor();
}

describe('back after finishing a screen', () => {
	it('leaves an edited expense in one step', async () => {
		const detail = await openFirstExpense();
		await openEditForm();
		await page.click('.save-btn');
		await expect.poll(path).toBe(detail);

		await page.goBack();
		await expect.poll(path).toBe('/p/DEMO/expenses');
	});

	it('leaves an expense in one step after cancelling its edit', async () => {
		const detail = await openFirstExpense();
		await openEditForm();
		await page.getByRole('button', { name: 'Cancel' }).click();
		await expect.poll(path).toBe(detail);

		await page.goBack();
		await expect.poll(path).toBe('/p/DEMO/expenses');
	});

	it('returns to the list after a delete, and back never reaches the deleted expense', async () => {
		await openFirstExpense();
		await page.getByRole('button', { name: 'Delete' }).click();
		await expect.poll(path).toBe('/p/DEMO/expenses');

		await page.goBack();
		await expect.poll(path).toBe('/p/DEMO');
	});

	it('stays in the app when an expense opened in a new tab is edited, then deleted', async () => {
		const detail = await openFirstExpense();
		page = await page.context().newPage();
		await page.goto(`${BASE}${detail}`);
		await openEditForm();
		await page.click('.save-btn');
		await expect.poll(path).toBe(detail);

		await page.getByRole('button', { name: 'Delete' }).click();
		await expect.poll(path).toBe('/p/DEMO/expenses');
	});

	it('goes back past the new group form once the group exists', async () => {
		await page.goto(`${BASE}/`);
		await page.getByRole('link', { name: 'Create a group' }).first().click();
		await page.waitForURL(`${BASE}/new`);
		await page.fill('input[placeholder="Group name"]', 'Weekend');
		await page.fill('input[placeholder="Your name"]', 'Alice');
		await page.getByRole('button', { name: 'Create group', exact: true }).click();
		await page.waitForURL(/\/p\/[0-9a-f]{32}$/);

		await page.goBack();
		await expect.poll(path).toBe('/');
	});

	it('goes back past the new group form after cancelling it', async () => {
		await page.goto(`${BASE}/`);
		await page.getByRole('link', { name: 'Create a group' }).first().click();
		await page.waitForURL(`${BASE}/new`);
		await page.getByRole('button', { name: 'Cancel' }).click();
		await expect.poll(path).toBe('/');

		await page.goBack();
		await expect.poll(path).toBe('/p/DEMO');
	});
});

describe('back to a list', () => {
	/** The row at the top of the screen and where it is. */
	const topRow = () =>
		page.locator('.scroll').first().evaluate((e) => {
			const top = e.getBoundingClientRect().top;
			const row = [...e.querySelectorAll('a[href*="/expenses/"]')].find((a) => a.getBoundingClientRect().top >= top);
			return row ? `${row.getAttribute('href')} at ${Math.round(row.getBoundingClientRect().top - top)}` : 'none';
		});

	/** A group with an expense a day, added through the app's own restore page. */
	async function openLongGroup(): Promise<string> {
		const day = 86_400_000;
		const now = Date.now();
		const member = (id: string, name: string) => ({ id, name, createdAt: now });
		const archive = {
			schemaVersion: 2, app: 'kostos', exportedAt: now,
			project: { name: 'Long', emoji: '🏠', color: 'lime', currency: 'EUR', currencySymbol: '€', defaultSplit: 'even', createdAt: now, categories: [], paymentMethods: [], trips: [] },
			members: [member('anna', 'Anna'), member('ben', 'Ben')],
			expenses: Array.from({ length: 60 }, (_, i) => ({
				id: `e${i}`, description: `Expense ${i}`, amount: 1000 + i, currency: 'EUR', date: now - i * day, createdAt: now - i * day, createdBy: 'anna',
				payments: [{ memberId: 'anna', amount: 1000 + i }], splitMode: 'even', splits: [{ memberId: 'anna' }, { memberId: 'ben' }]
			}))
		};
		await page.goto(`${BASE}/restore`);
		await page.setInputFiles('input[type=file]', { name: 'long.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(archive)) });
		await page.getByRole('button', { name: 'Restore on this device' }).click();
		await page.waitForURL(/\/p\/[0-9a-f]{32}/);
		await page.waitForTimeout(500);
		return new URL(page.url()).pathname;
	}

	async function openAfterScrolling(): Promise<string> {
		for (let i = 0; i < 4; i++) {
			await page.locator('.scroll').first().evaluate((e) => e.scrollBy(0, 500));
			await page.waitForTimeout(120);
		}
		const row = await topRow();
		// a click by script, because Playwright's own would scroll first
		await page.locator(`.scroll a[href="${row.split(' ')[0]}"]`).evaluate((e: HTMLElement) => e.click());
		await page.waitForURL(/\/expenses\/[^/]+$/);
		return row;
	}

	async function returnsToTheSameExpense(): Promise<void> {
		const group = await openLongGroup();
		await page.goto(`${BASE}${group}/expenses`);
		await page.locator('.expense-row').first().waitFor();
		const scrollTop = () => page.locator('.scroll').first().evaluate((e) => Math.round(e.scrollTop));

		for (const goBack of [() => page.goBack(), () => page.getByRole('link', { name: 'Back' }).click()]) {
			const row = await openAfterScrolling();
			expect(row).toMatch(/e[1-5]\d at/);
			await goBack();
			await expect.poll(path).toBe(`${group}/expenses`);
			await expect.poll(topRow).toBe(row);
			// nothing may move it afterwards, nor the next bit of scrolling
			await page.waitForTimeout(400);
			expect(await topRow()).toBe(row);
			const top = await scrollTop();
			await page.locator('.scroll').first().evaluate((e) => e.scrollBy(0, -150));
			await page.waitForTimeout(200);
			expect(await scrollTop()).toBe(top - 150);
			expect(await topRow()).not.toBe(row);
			await page.locator('.scroll').first().evaluate((e) => e.scrollTo(0, 0));
		}
	}

	it('returns to the same expense, with the gesture and the button', returnsToTheSameExpense);

	// Safari's engine, which doesn't correct a scroll position by itself: `npx playwright install webkit`
	it.skipIf(!existsSync(webkit.executablePath()))('returns to the same expense in WebKit', async () => {
		const safari = await webkit.launch();
		try {
			await page.context().close();
			page = await (await safari.newContext({ ...devices['iPhone 15 Pro'] })).newPage();
			await returnsToTheSameExpense();
		} finally {
			await safari.close();
		}
	});

	it('keeps the search', async () => {
		await page.goto(`${BASE}/p/DEMO/expenses`);
		await page.getByRole('searchbox').fill('a');
		await page.locator('.expense-row').first().click();
		await page.waitForURL(/\/expenses\/[^/]+$/);
		await page.goBack();
		await expect.poll(() => page.getByRole('searchbox').inputValue()).toBe('a');
	});

	it('returns to the activity it came from, at the same place', async () => {
		await page.setViewportSize({ width: 390, height: 480 });
		for (let i = 0; i < 12; i++) {
			await page.goto(`${BASE}/p/DEMO/add`);
			await page.getByLabel('Amount, accepts math expressions').fill('5');
			await page.getByLabel('What for?', { exact: true }).fill(`Coffee ${i}`);
			await page.click('.save-btn');
			await page.waitForURL(/\/p\/DEMO$/);
		}
		await page.goto(`${BASE}/p/DEMO/activity`);
		await page.locator('.scroll a[href*="/expenses/"]').first().waitFor();
		await page.locator('.scroll').first().evaluate((e) => e.scrollTo(0, 250));
		const row = await topRow();
		await page.locator(`.scroll a[href="${row.split(' ')[0]}"]`).evaluate((e: HTMLElement) => e.click());
		await page.waitForURL(/\/expenses\/[^/]+$/);
		await page.getByRole('link', { name: 'Back' }).click();
		await expect.poll(path).toBe('/p/DEMO/activity');
		await expect.poll(topRow).toBe(row);
		expect(await page.locator('.scroll').first().evaluate((e) => e.scrollTop)).toBeGreaterThan(200);
	});

	it('opens the expenses from an expense that was opened directly', async () => {
		const detail = await openFirstExpense();
		await page.goto('about:blank');
		await page.goto(`${BASE}${detail}`);
		await page.getByRole('link', { name: 'Back' }).click();
		await expect.poll(path).toBe('/p/DEMO/expenses');
	});
});
