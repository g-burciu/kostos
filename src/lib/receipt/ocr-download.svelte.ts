/* The one download of the scanning files, shared by the camera button and the settings page. It goes on
 * when the sheet or page that started it is closed. */

import { downloadOcr, isOcrSaved, isOcrSupported } from './offline';

class OcrDownload {
	readonly isSupported = isOcrSupported();
	/** this phone has the scanning files; null until that's checked */
	isSaved = $state<boolean | null>(null);
	progress = $state.raw<{ done: number; total: number } | null>(null);
	error = $state<string | null>(null);

	async check(): Promise<void> {
		this.isSaved = await isOcrSaved().catch(() => false);
	}

	async start(): Promise<void> {
		if (this.progress) return;
		this.error = null;
		this.progress = { done: 0, total: 0 };
		try {
			await downloadOcr((done, total) => (this.progress = { done, total }));
		} catch (err) {
			this.error = navigator.onLine
				? `Download stopped: ${err instanceof Error ? err.message : String(err)}`
				: 'You are offline. Connect to the internet and try again.';
		}
		await this.check();
		this.progress = null;
	}
}

export const ocrDownload = new OcrDownload();
export const megabytes = (bytes: number) => Math.round(bytes / 1e6);
