import { describe, expect, it } from 'vitest';
import { extract, maskCardNumbers, toLines } from './index';
import { findDates } from './date';
import { findAmounts } from './total';
import { receipt } from './test-helpers';

const TODAY = '2026-12-26';
const read = (rows: string[], options = {}) => extract(receipt(rows, options), TODAY);
const total = (...rows: string[]) => read(rows).totalCents.value;
const date = (...rows: string[]) => read(rows).date.value;
const card = (...rows: string[]) => read(rows).cardDigits.value;
const store = (...rows: string[]) => read(rows).store;

const GERMAN = [
	'REWE Markt GmbH', 'Musterstr. 12', '12345 Musterstadt', 'Tel. 030 1234567', '| EUR', 'BIO MILCH | 1,19 A', 'BROT | 2,49 A',
	'WEIN | 7,99 B', 'Zwischensumme | 11,67', 'SUMME | EUR | 11,67', 'Geg. Mastercard | EUR | 11,67', 'Kundenbeleg',
	'Datum: 24.12.2026 Uhrzeit: 14:32:10', 'Karte ############1234', 'Betrag EUR 11,67', 'Steuer % | Netto | Steuer | Brutto',
	'A= 7,0% | 3,44 | 0,24 | 3,68', 'B= 19,0% | 6,71 | 1,28 | 7,99', 'Gesamtbetrag | 10,15 | 1,52 | 11,67', 'Vielen Dank'
];
const ENGLISH = [
	'THE CORNER CAFE', '14 Harbour Road', 'Date 26/12/26 09:15', 'Flat white | 3.80', 'Scone | 3.20', 'Subtotal | 7.00',
	'VAT 13.5% | 0.83', 'Total | €7.00', 'Visa **** **** **** 9876 | 7.00', 'Change | 0.00'
];

describe('whole receipts', () => {
	for (const tilt of [0, 0.08, -0.12]) {
		it(`reads a German receipt tilted by ${tilt}`, () => {
			expect(read(GERMAN, { tilt })).toEqual({
				totalCents: { value: 1167, certain: true }, date: { value: '2026-12-24', certain: true },
				cardDigits: { value: '1234', certain: true }, store: { value: 'REWE', certain: true }
			});
		});
		it(`reads an English receipt tilted by ${tilt}`, () => {
			expect(read(ENGLISH, { tilt })).toEqual({
				totalCents: { value: 700, certain: true }, date: { value: '2026-12-26', certain: true },
				cardDigits: { value: '9876', certain: true }, store: { value: 'THE CORNER CAFE', certain: false }
			});
		});
	}
	it('leaves everything empty when nothing was read', () => {
		const none = { value: null, certain: false };
		expect(extract([], TODAY)).toEqual({ totalCents: none, date: none, cardDigits: none, store: none });
	});
	it('highlights fields that OCR read with low confidence', () => {
		const result = read(GERMAN, { score: 0.5 });
		expect([result.totalCents.certain, result.date.certain, result.cardDigits.certain]).toEqual([false, false, false]);
	});
});

describe('lines', () => {
	it('joins a keyword with an amount far away on the same row', () => {
		expect(toLines(receipt(['Summe | 23,45', 'Bar | 50,00'])).map((l) => l.text)).toEqual(['Summe 23,45', 'Bar 50,00']);
	});
});

describe('curved receipts', () => {
	// rows rise to the right at the top and fall at the bottom, by up to 6 degrees
	const bend = (rows: string[]) => {
		const height = 20 + rows.length * 36;
		return receipt(rows).map((p) => ({ ...p, poly: p.poly.map(({ x, y }) => ({ x, y: y + (x - 300) * 0.105 * ((2 * y) / height - 1) })) }));
	};
	for (const [name, rows] of [['German', GERMAN], ['English', ENGLISH]] as const) {
		it(`keeps the rows of the ${name} receipt together`, () => {
			expect(toLines(bend(rows)).map((l) => l.text)).toEqual(toLines(receipt(rows)).map((l) => l.text));
			expect(extract(bend(rows), TODAY)).toEqual(read(rows));
		});
	}
});

describe('amounts', () => {
	it.each([
		['1.234,56', [123456]], ['1,234.56', [123456]], ['12,34 €', [1234]], ['EUR 0.99', [99]], ['12, 34', [1234]], ['1O,5O', [1050]],
		['-2,00', [-200]], ['2,00-', [-200]], ['26.12.2026', []], ['26.12.26', []], ['0,536 kg', []], ['19,00%', []], ['14.32 Uhr', []], ['1.234', []]
	])('%s', (text, cents) => expect(findAmounts(text).map((a) => a.cents)).toEqual(cents));
});

describe('total', () => {
	it.each(['Summe', 'Gesamt', 'zu zahlen', 'Betrag', 'Total', 'Amount due'])('reads the amount next to %s', (word) => {
		expect(total('Kaffee | 3,00', `${word} | 23,45`, 'Tee | 99,00')).toBe(2345);
	});
	it.each(['Zwischensumme', 'MwSt', 'Netto', 'Gegeben', 'Bar', 'Rückgeld', 'Ruckgeld', 'Subtotal', 'VAT', 'Cash', 'Change'])('never uses %s', (word) => {
		expect(total(`${word} | 99,00`)).toBeNull();
		expect(total('Summe | 23,45', `${word} | 99,00`)).toBe(2345);
	});
	it('reads an amount on the line below', () => expect(total('Summe', '23,45 EUR')).toBe(2345));
	it('does not borrow an amount from an item line', () => expect(total('Summe', 'Kaffee | 3,00')).toBeNull());
	it('prefers the amount that was paid by card', () => {
		expect(total('Summe | 25,00', 'Gesamt | 23,00', 'Summe | 24,00', 'Visa | 23,00')).toBe(2300);
	});
	it('takes the gross amount from a tax table row', () => expect(total('Gesamt | 19,71 | 3,74 | 23,45')).toBe(2345));
	it('handles tax on the same line', () => {
		expect(total('Summe 23,45 inkl. MwSt 3,74')).toBe(2345);
		expect(total('Total incl. VAT | 23.45')).toBe(2345);
	});
	it('ignores savings', () => expect(total('Total savings | 5.00', 'Total | 20.00', 'Total savings | 5.00')).toBe(2000));
	it('trusts weaker lines that match the card payment', () => {
		expect(read(['Lu zahlen | 24,80', 'Kreditkarte | 24,80', 'Summe | 1,62 | 23,18 | 24,80', 'Betrag | 24,80 EUR']).totalCents).toEqual({ value: 2480, certain: true });
		expect(read(['Betrag | 24,80']).totalCents).toEqual({ value: 2480, certain: false });
	});
	it('highlights the total when lines disagree', () => {
		expect(read(['Summe | 25,00', 'zu zahlen | 23,00']).totalCents).toEqual({ value: 2300, certain: false });
	});
	it('leaves the total empty without a keyword', () => expect(total('Kaffee | 3,00')).toBeNull());
});

describe('date', () => {
	it.each([
		['26.12.2026', '2026-12-26'], ['26/12/26', '2026-12-26'], ['26-12-2026', '2026-12-26'], ['2026-12-26', '2026-12-26'], ['3.4.2026', '2026-04-03'],
		['26. Dez. 2026', '2026-12-26'], ['5 März 2026', '2026-03-05'], ['26 December 2026', '2026-12-26'], ['Dec 26, 2026', '2026-12-26'],
		['26.12.202614:32', '2026-12-26'], ['26.12.2614:32', '2026-12-26'], ['26.12.2026 14:32', '2026-12-26'], ['2026-12-26T14:32:10', '2026-12-26']
	])('%s', (text, iso) => expect(findDates(text)).toEqual([iso]));
	it('reads day before month', () => expect(date('05/04/2026')).toBe('2026-04-05'));
	it('rejects future and impossible dates', () => {
		expect(date('27.12.2026')).toBeNull();
		expect(date('12/26/2026')).toBeNull();
		expect(date('31.02.2026')).toBeNull();
	});
	it.each(['24.12. 14:32 Uhr', '24.12.14:32', '24.12. 14.32 Uhr', '24. Dez. 14:32', 'Dec 24, 14:32'])('does not take the hour for a year in %s', (text) => {
		expect(date(text)).toBeNull();
		expect(read([`Datum: 24.12.2026`, `AS-Zeit ${text}`]).date).toEqual({ value: '2026-12-24', certain: true });
	});
	it('prefers the purchase date over a validity date', () => {
		expect(date('Coupon gültig bis 01.12.2026', '24.12.2026 14:32')).toBe('2026-12-24');
	});
});

describe('card digits', () => {
	it.each(['**** 1234', 'XXXX1234', '**** **** **** 1234', '############1234', '＊＊＊＊ 1234', 'xxxx-xxxx-xxxx-1234', 'Visa ****1234 Kontaktlos'])('%s', (text) =>
		expect(card(text)).toBe('1234')
	);
	it('drops a card sequence number after the digits', () => {
		expect(read(['Kartennr. | ############1234 00']).cardDigits).toEqual({ value: '1234', certain: true });
		expect(read(['Kartennr. | ############123400']).cardDigits).toEqual({ value: '1234', certain: true });
		expect(read(['Kartennr. | ####123400']).cardDigits).toEqual({ value: '1234', certain: false });
	});
	it('reads a mask that OCR took for Chinese characters', () => {
		expect(read(['格林排格林排格林排格林排123400'], { score: 0.64 }).cardDigits).toEqual({ value: '1234', certain: false });
		expect(card('排林格排林格排林##1234.00')).toBe('1234');
		expect(card('**** 1234.00')).toBeNull();
	});
	it('accepts what is left of a blurry mask only next to a card number label', () => {
		expect(read(['Kartennr. | #123400']).cardDigits).toEqual({ value: '1234', certain: false });
		expect(read(['PAN | #1234']).cardDigits).toEqual({ value: '1234', certain: false });
		expect(card('Order #1234')).toBeNull();
		expect(card('Kundenkartennr. #1234')).toBeNull();
		expect(card('Kartennr. 1234')).toBeNull();
	});
	it.each(['PAN1234', 'PAN 1234', 'DAN1234', 'AN1234', 'PAN计1234', 'PAN1234 00'])('accepts "%s", without its pale mask, on a card slip', (text) => {
		expect(read(['girocard', text, 'EMV-AID']).cardDigits).toEqual({ value: '1234', certain: false });
		expect(card(text)).toBeNull();
	});
	it('takes no other number on a card slip for the card', () => {
		expect(card('girocard', 'TA-Nr 123456', 'BNr 1234', 'AN12345', 'Pfand 1234', 'Mann 1234')).toBeNull();
	});
	it('ignores loyalty cards and plain numbers', () => {
		expect(card('PAYBACK Karte ****9999')).toBeNull();
		expect(card('Bon-Nr. 1234')).toBeNull();
		expect(card('**** 1234,56')).toBeNull();
	});
	it("doesn't take an item's barcode for a card", () => {
		// 4000000000006 also passes the check for card numbers
		expect(maskCardNumbers(receipt(['4000000000006 SOAP']))[0]!.text).toBe('4000000000006 SOAP');
		const rows = ['4000000000006 SOAP | 2,65', 'Kurz-BLZ ##### | Konto ######1234', 'IBAN | DE0012############1234'];
		expect(read(rows).cardDigits).toEqual({ value: '1234', certain: true });
	});
	it("prefers the card to a fuel terminal's own number", () => {
		const rows = ['1/1/0**************55667', 'Visa Debit Contactless', '#XXXXXXXXXXXX1234/24.12.', '2026/14:32:10/12345678*5', '5667/123456/00123456789#'];
		expect(read(rows).cardDigits).toEqual({ value: '1234', certain: true });
		expect(card('XXXX1234/56')).toBeNull();
		// a gap in the mask, and an X read as a multiplication sign
		expect(card('1/1/0**************55667', '#XXXXXX×XX X1234/24.12.')).toBe('1234');
	});
	it('keeps only the last digits of a full card number', () => {
		const [piece] = maskCardNumbers(receipt(['Visa 4111 1111 1111 1111']));
		expect(piece!.text).toBe('Visa ************1111');
		expect(card('Visa 4111 1111 1111 1111')).toBe('1111');
	});
});

describe('store', () => {
	it('finds a known store below a greeting', () => expect(store('Herzlich willkommen', 'dm-drogerie markt')).toEqual({ value: 'dm', certain: true }));
	it('tells the shop Netto from the tax table', () => {
		expect(store('Netto Marken-Discount')).toEqual({ value: 'Netto', certain: true });
		expect(store('Backstube', '12345', 'MWST + Netto = Brutto').value).toBe('Backstube');
	});
	it('allows one misread letter, highlighted', () => expect(store('KAUFIAND')).toEqual({ value: 'Kaufland', certain: false }));
	it('allows one misread letter in a short name only if it stands alone', () => {
		expect(store('LéDL', 'Lange-Muster-Straße 12')).toEqual({ value: 'Lidl', certain: false });
		expect(store('L4DL')).toEqual({ value: 'Lidl', certain: false });
		expect(store('LDL')).toEqual({ value: 'Lidl', certain: false });
		expect(store('Café Oral').value).toBe('Café Oral');
		expect(store('回创 LDL')).toEqual({ value: 'Lidl', certain: false });
		expect(store('回 Café Sonne').value).toBe('Café Sonne');
	});
	it('never takes an item for the store', () => {
		expect(store('12345 Musterstadt', 'Blumentopf | 12,40 x | 24,80 A').value).toBeNull();
		expect(store('Müller Milch | 0,99 A').value).toBeNull();
	});
	it('finds the store further down if the logo was not read', () => {
		const rows = ['Lange-Muster-Straße 12-14', '12345 Musterstadt', 'Blumentopf | 24,80 A', 'Zu zahlen | 24,80', 'Kreditkarte | 24,80',
			'MWST | Netto | Brutto', '1,62 | 23,18 | 24,80', 'Summe | 1,62 | 23,18 | 24,80', 'Mehr sparen mit Lidl Plus'];
		expect(store(...rows)).toEqual({ value: 'Lidl', certain: false });
		expect(store('Café Sonne', ...rows).value).toBe('Café Sonne');
	});
	it('falls back to the first plausible line', () => expect(store('12345', 'Kassenbon', 'Café Sonne', 'Kuchen')).toEqual({ value: 'Café Sonne', certain: false }));
});
