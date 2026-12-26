import { describe, expect, it } from 'vitest';
import type { Extracted } from './extract';
import { storeKey, toReading, type ReceiptMemory } from './prefill';

const none = { value: null, certain: false };
const sure = <T>(value: T) => ({ value, certain: true });
const unsure = <T>(value: T) => ({ value, certain: false });
const clear: Extracted = { totalCents: sure(1163), date: sure('2026-03-24'), store: sure('REWE'), cardDigits: sure('1234') };
const memory: ReceiptMemory = { cards: [{ digits: '1234', memberId: 'ben' }], storeNames: new Map(), memberIds: ['anna', 'ben'] };
const prefill = (fields: Extracted, known = memory) => toReading(fields, known)?.prefill;

describe('fields', () => {
	it('fills in a clear receipt with a known card without anything to check', () => {
		expect(toReading(clear, memory)).toEqual({
			prefill: { currency: 'EUR', amountCents: 1163, date: '2026-03-24', title: 'REWE', payerId: 'ben', unsure: [] },
			question: null,
			storeKey: null
		});
	});

	it('marks fields that are unclear or missing', () => {
		expect(prefill({ totalCents: unsure(1163), date: none, store: none, cardDigits: none })).toEqual({
			currency: 'EUR', amountCents: 1163, date: null, title: '', payerId: null, unsure: ['amount', 'date', 'title', 'payer']
		});
	});

	it('still helps when only the date or only the total was found', () => {
		expect(prefill({ ...clear, totalCents: none })?.date).toBe('2026-03-24');
		expect(prefill({ ...clear, date: none })?.amountCents).toBe(1163);
	});

	it('is null for a photo that is not a receipt, even if it shows some text', () => {
		expect(toReading({ totalCents: none, date: none, store: unsure('Café Sonne'), cardDigits: none }, memory)).toBeNull();
	});
});

describe('payer', () => {
	const ask = (fields: Extracted, known: ReceiptMemory) => toReading(fields, known)!;

	it('asks about an unknown card', () => {
		const reading = ask({ ...clear, cardDigits: unsure('9999') }, memory);
		expect(reading.question).toEqual({ digits: '9999', isClear: false });
		expect(reading.prefill).toMatchObject({ payerId: null, unsure: ['payer'] });
	});

	it('asks when two people have the same digits', () => {
		const reading = ask(clear, { ...memory, cards: [...memory.cards, { digits: '1234', memberId: 'anna' }] });
		expect(reading.question?.digits).toBe('1234');
		expect(reading.prefill.payerId).toBeNull();
	});

	it('asks again when the owner has left the group', () => {
		expect(ask(clear, { ...memory, memberIds: ['anna', 'carla'] }).question?.digits).toBe('1234');
	});

	it('does not ask without a card, but marks the payer', () => {
		const reading = ask({ ...clear, cardDigits: none }, memory);
		expect(reading.question).toBeNull();
		expect(reading.prefill.unsure).toEqual(['payer']);
	});

	it('has nothing to ask in a group of one', () => {
		const reading = ask({ ...clear, cardDigits: sure('9999') }, { ...memory, memberIds: ['anna'] });
		expect(reading.question).toBeNull();
		expect(reading.prefill.unsure).toEqual([]);
	});
});

describe('store names', () => {
	const known = { ...memory, storeNames: new Map([[storeKey('BACKSTUBE  SONNE'), 'Bakery'], ['rewe', 'Wrong']]) };

	it('uses a corrected name, whatever the case and spacing', () => {
		const reading = toReading({ ...clear, store: unsure('Backstube Sonne') }, known)!;
		expect(reading.prefill).toMatchObject({ title: 'Bakery', unsure: [] });
		expect(reading.storeKey).toBe('backstube sonne');
	});

	it('never renames a store that was read clearly', () => {
		const reading = toReading(clear, known)!;
		expect(reading.prefill.title).toBe('REWE');
		expect(reading.storeKey).toBeNull();
	});
});
