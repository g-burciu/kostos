import type { Extracted } from './extract';

export type PrefillField = 'amount' | 'date' | 'title' | 'payer';

/** What a scan puts into a new expense. Everything else, such as the group's default split, stays as usual. */
export type Prefill = {
	/** Receipts are always read as euros. */
	currency: 'EUR';
	amountCents: number | null;
	/** YYYY-MM-DD */
	date: string | null;
	title: string;
	/** Null leaves the current member as the payer. */
	payerId: string | null;
	/** Not found or not read clearly, so the form highlights them. */
	unsure: PrefillField[];
};

/** What the group knows from earlier receipts, see $lib/sync/receipt-memory. */
export type ReceiptMemory = {
	cards: { digits: string; memberId: string }[];
	storeNames: Map<string, string>;
	memberIds: string[];
};

export type CardQuestion = { digits: string; isClear: boolean };
export type Reading = {
	prefill: Prefill;
	/** Set if someone has to say whose card this is. */
	question: CardQuestion | null;
	/** Set if a corrected store name should be remembered. A clearly read one shouldn't: changing
	 *  "REWE" to "Birthday cake" describes that one receipt, not the store. */
	storeKey: string | null;
};

/** Text that differs only in case, spaces or punctuation counts as the same store. */
export const storeKey = (text: string) => text.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Null if the photo doesn't seem to show a readable receipt. */
export function toReading({ totalCents, date, store, cardDigits }: Extracted, memory: ReceiptMemory): Reading | null {
	// almost any text can pass for a store name, so that alone isn't a receipt
	if (totalCents.value === null && date.value === null) return null;

	const key = store.value !== null && !store.certain ? storeKey(store.value) || null : null;
	const knownName = key === null ? undefined : memory.storeNames.get(key);

	const digits = cardDigits.value;
	const owners = memory.cards.filter((c) => c.digits === digits && memory.memberIds.includes(c.memberId));
	const isAlone = memory.memberIds.length < 2;
	const payerId = owners.length === 1 ? owners[0].memberId : null;

	const unsure: PrefillField[] = [];
	if (!totalCents.certain) unsure.push('amount');
	if (!date.certain) unsure.push('date');
	if (!store.certain && knownName === undefined) unsure.push('title');
	if (payerId === null && !isAlone) unsure.push('payer');

	return {
		prefill: { currency: 'EUR', amountCents: totalCents.value, date: date.value, title: knownName ?? store.value ?? '', payerId, unsure },
		question: digits !== null && payerId === null && !isAlone ? { digits, isClear: cardDigits.certain } : null,
		storeKey: key
	};
}
