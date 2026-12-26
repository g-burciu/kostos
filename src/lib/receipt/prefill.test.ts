import { describe, expect, it } from 'vitest';
import type { Extracted } from './extract';
import { toPrefill } from './prefill';

const none = { value: null, certain: false };
const sure = <T>(value: T) => ({ value, certain: true });
const clear: Extracted = { totalCents: sure(1163), date: sure('2026-03-24'), store: sure('REWE'), cardDigits: sure('1234') };

describe('toPrefill', () => {
	it('fills in a clear receipt without anything to check', () => {
		expect(toPrefill(clear)).toEqual({ currency: 'EUR', amountCents: 1163, date: '2026-03-24', title: 'REWE', unsure: [] });
	});

	it('marks fields that are unclear or missing', () => {
		expect(toPrefill({ ...clear, totalCents: { value: 1163, certain: false }, date: none, store: none })).toEqual({
			currency: 'EUR', amountCents: 1163, date: null, title: '', unsure: ['amount', 'date', 'title']
		});
	});

	it('still helps when only the date or only the total was found', () => {
		expect(toPrefill({ ...clear, totalCents: none })?.date).toBe('2026-03-24');
		expect(toPrefill({ ...clear, date: none })?.amountCents).toBe(1163);
	});

	it('is null for a photo that is not a receipt, even if it shows some text', () => {
		expect(toPrefill({ totalCents: none, date: none, store: { value: 'Café Sonne', certain: false }, cardDigits: none })).toBeNull();
	});
});
