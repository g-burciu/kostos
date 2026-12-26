import { expect, it } from 'vitest';
import { localDay } from './scan';

it('uses the local date, also just after midnight', () => {
	expect(localDay(new Date(2026, 2, 5, 0, 10))).toBe('2026-03-05');
	expect(localDay(new Date(2026, 11, 26, 23, 50))).toBe('2026-12-26');
});
