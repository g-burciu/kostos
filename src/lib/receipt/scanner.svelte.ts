/* The state behind the scan button on a new expense. */

import { isOcrSaved } from './offline';
import { toPrefill, type Prefill } from './prefill';
import { closeOcr, preloadOcr, scanReceipt } from './scan';

export class ReceiptScanner {
	/** this phone has the scanning files */
	isAvailable = $state(false);
	isReading = $state(false);
	prefill = $state.raw<Prefill | null>(null);
	error = $state<string | null>(null);
	/** counts up with every photo and cancel, so a late result is dropped */
	#attempt = 0;

	constructor() {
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
			const prefill = toPrefill(await scanReceipt(photo));
			if (attempt !== this.#attempt) return;
			if (prefill) this.prefill = prefill;
			else this.error = 'No total or date found. Try again with the whole receipt in the photo, or fill in the form.';
		} catch {
			if (attempt === this.#attempt) this.error = 'Couldn’t read this photo. Try again, or fill in the form.';
		} finally {
			if (attempt === this.#attempt) this.isReading = false;
		}
	}

	/** Stops reading and frees the memory. */
	cancel(): void {
		this.#attempt++;
		this.isReading = false;
		void closeOcr();
	}
}
