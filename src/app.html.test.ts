import { readFile } from 'node:fs/promises';
import { expect, it } from 'vitest';

// "black-translucent" draws the app underneath the status bar. On an iPhone's Home Screen that put the
// buttons over the battery and left a gap at the bottom.
it('keeps the Home Screen app on iPhones clear of the status bar', async () => {
	const html = await readFile(new URL('./app.html', import.meta.url), 'utf8');
	expect(html).toContain('<meta name="apple-mobile-web-app-status-bar-style" content="default" />');
});
