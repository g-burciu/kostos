/* The state behind the scan button on a new expense. */

import { isOcrSaved } from './offline';
import type { Expense } from '$lib/types';
import { toReading, type CardQuestion, type Prefill, type ReceiptMemory } from './prefill';
import { closeOcrWhenIdle, preloadOcr, scanReceipt } from './scan';

export class ReceiptScanner {
	/** this phone has the scanning files */
	isAvailable = $state(false);
	isReading = $state(false);
	prefill = $state.raw<Prefill | null>(null);
	error = $state<string | null>(null);
	/** set while someone has to say whose card was used */
	question = $state.raw<CardQuestion | null>(null);
	#answer: { digits: string; memberId: string } | null = null;
	#storeKey: string | null = null;
	#memory: () => ReceiptMemory;
	/** counts up with every photo and cancel, so a late result is dropped */
	#attempt = 0;

	constructor(memory: () => ReceiptMemory) {
		this.#memory = memory;
		isOcrSaved()
			.then((saved) => (this.isAvailable = saved))
			.catch(() => undefined);
	}

	/** Call when the camera opens, to load while the user takes the photo. */
	prepare(): void {
		this.error = null;
		preloadOcr();
	}

	async read(photo: Blob): Promise<void> {
		const attempt = ++this.#attempt;
		this.error = null;
		this.isReading = true;
		try {
			const fields = await scanReceipt(photo, () => attempt === this.#attempt);
			if (attempt !== this.#attempt || !fields) return;
			const reading = toReading(fields, this.#memory());
			if (reading) {
				this.prefill = reading.prefill;
				this.question = reading.question;
				this.#storeKey = reading.storeKey;
				this.#answer = null;
			} else this.error = 'No total or date found. Try again with the whole receipt in the photo, or fill in the form.';
		} catch {
			if (attempt === this.#attempt) this.error = 'Couldn’t read this photo. Try again, or fill in the form.';
		} finally {
			if (attempt === this.#attempt) this.isReading = false;
		}
	}

	/** Null leaves the payer as it is, highlighted. */
	answer(memberId: string | null): void {
		if (this.question && this.prefill && memberId !== null) {
			this.#answer = { digits: this.question.digits, memberId };
			this.prefill = { ...this.prefill, payerId: memberId, unsure: this.prefill.unsure.filter((f) => f !== 'payer') };
		}
		this.question = null;
	}

	/** What the group should remember, going by the expense as it was saved. */
	learnFrom(expense: Expense): { card: { digits: string; memberId: string } | null; store: { key: string; name: string } | null } {
		const paidBy = expense.payments.length === 1 ? expense.payments[0].memberId : null;
		const name = expense.description ?? '';
		return {
			// picking someone else afterwards takes the answer back
			card: this.#answer?.memberId === paidBy ? this.#answer : null,
			store: this.#storeKey !== null && name !== '' && name !== this.prefill?.title ? { key: this.#storeKey, name } : null
		};
	}

	/** Drops the photo being read. The OCR stays loaded for a while, for the next receipt. */
	cancel(): void {
		this.#attempt++;
		closeOcrWhenIdle();
		this.isReading = false;
	}
}
