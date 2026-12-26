import type { Extracted } from './extract';

export type PrefillField = 'amount' | 'date' | 'title';

/** What a scan puts into a new expense. Everything else, such as the group's default split, stays as usual. */
export type Prefill = {
	/** Receipts are always read as euros. */
	currency: 'EUR';
	amountCents: number | null;
	/** YYYY-MM-DD */
	date: string | null;
	title: string;
	/** Not found or not read clearly, so the form highlights them. */
	unsure: PrefillField[];
};

/** Null if the photo doesn't seem to show a readable receipt. */
export function toPrefill({ totalCents, date, store }: Extracted): Prefill | null {
	// almost any text can pass for a store name, so that alone isn't a receipt
	if (totalCents.value === null && date.value === null) return null;
	const unsure: PrefillField[] = [];
	if (!totalCents.certain) unsure.push('amount');
	if (!date.certain) unsure.push('date');
	if (!store.certain) unsure.push('title');
	return { currency: 'EUR', amountCents: totalCents.value, date: date.value, title: store.value ?? '', unsure };
}
