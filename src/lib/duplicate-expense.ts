import { dayOf } from './recurring';
import type { Expense } from './types';

/** An expense that may be the same purchase, entered twice. Names are ignored: one person types
 *  "Groceries" where the other has "REWE". `amount` is negative for an income, as it is stored. */
export function findDuplicate(
	expenses: Expense[],
	entry: { amount: number; currency: string; day: string; ownId: string | null }
): Expense | null {
	if (entry.amount === 0) return null;
	return (
		expenses.find(
			(e) =>
				e.id !== entry.ownId &&
				!e.isSettlement &&
				e.amount === entry.amount &&
				e.currency === entry.currency &&
				dayOf(e.date) === entry.day
		) ?? null
	);
}
