/* Made-up receipts for the browser tests, drawn in the page and read by the real OCR. */

import type { Page } from 'playwright';

export const RECEIPT = [
	['REWE Markt GmbH'], ['Musterstraße 12'], ['12345 Musterstadt'], ['', 'EUR'], ['BIO MILCH', '1,19 A'], ['BROT', '2,49 A'],
	['GEMÜSE', '7,95 A'], ['Zwischensumme', '11,63'], ['SUMME', '11,63'], ['Geg. Mastercard', '11,63'], ['Kundenbeleg'],
	['Datum: 24.03.2026', '14:32 Uhr'], ['Karte ************1234'], ['Netto', '10,87'], ['MwSt 7%', '0,76'], ['Vielen Dank']
];

export async function photo(page: Page, receipt: string[][]) {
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

export const readingDone = (page: Page) => page.getByText('Reading receipt…').waitFor({ state: 'detached', timeout: 45_000 });

export async function scan(page: Page, receipt: string[][]): Promise<void> {
	await page.locator('input[capture]').setInputFiles(await photo(page, receipt));
	await page.getByText('Reading receipt…').waitFor();
	await readingDone(page);
}
