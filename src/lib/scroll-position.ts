import type { Snapshot } from '@sveltejs/kit';

/** Every screen scrolls inside its own .scroll element, which the browser doesn't restore on the way back.
 *  Export this as `snapshot` from a page to return to the same place. Rows need their real height for that:
 *  with `content-visibility: auto` it's a guess, and Safari doesn't correct the position afterwards. */
export const scrollPosition: Snapshot<number> = {
	capture: () => document.querySelector('.scroll')?.scrollTop ?? 0,
	restore: (top) => document.querySelector('.scroll')?.scrollTo(0, top)
};
