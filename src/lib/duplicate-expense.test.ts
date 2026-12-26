import { describe, expect, it } from 'vitest';
import { findDuplicate } from './duplicate-expense';
import type { Expense } from './types';

const expense = (changes: Partial<Expense> = {}): Expense => ({
	id: 'a', description: 'REWE', amount: 1163, currency: 'EUR', date: Date.UTC(2026, 2, 24, 15), payments: [{ memberId: 'ben', amount: 1163 }],
	splitMode: 'even', splits: [{ memberId: 'ben' }], createdAt: 0, createdBy: 'ben', ...changes
});
const entry = { amount: 1163, currency: 'EUR', day: '2026-03-24', ownId: null };

describe('findDuplicate', () => {
	it('finds the same amount on the same day, whatever the time or name', () => {
		expect(findDuplicate([expense({ description: 'Groceries' })], entry)?.id).toBe('a');
	});

	it.each([
		['another amount', { amount: 1164 }],
		['another day', { date: Date.UTC(2026, 2, 25) }],
		['another currency', { currency: 'USD' }],
		['an income', { amount: -1163 }],
		['a settlement', { isSettlement: true }]
	])('ignores %s', (_, changes) => expect(findDuplicate([expense(changes)], entry)).toBeNull());

	it('ignores the expense itself, when saving it is tried again', () => {
		expect(findDuplicate([expense()], { ...entry, ownId: 'a' })).toBeNull();
	});

	it('says nothing while the amount is empty', () => {
		expect(findDuplicate([expense({ amount: 0 })], { ...entry, amount: 0 })).toBeNull();
	});
});
