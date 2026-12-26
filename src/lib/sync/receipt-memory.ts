import type * as Y from 'yjs';
import type { RoomHandle } from './doc';

/* What the group has learned from scanned receipts: whose card has which last digits, and
 * corrected store names.
 *
 * Like repeating rules, both live in their own top-level maps, so clients that don't know
 * them (including the original Kostos) never see or touch them. Only last digits are ever
 * stored. Backups leave both out, because a backup file isn't encrypted.
 */

export type ReceiptCard = { digits: string; memberId: string };

const CARD_KEY = /^(\d{3,5}):(.+)$/;

/** One key per card and person, so two phones adding cards at once keep both, and two people can share the same digits. */
function cardsMap(handle: RoomHandle): Y.Map<true> {
	return handle.doc.getMap<true>('receipt-cards');
}

function storesMap(handle: RoomHandle): Y.Map<unknown> {
	return handle.doc.getMap('receipt-stores');
}

export function readCards(handle: RoomHandle): ReceiptCard[] {
	const cards: ReceiptCard[] = [];
	for (const key of cardsMap(handle).keys()) {
		const match = CARD_KEY.exec(key);
		if (match) cards.push({ digits: match[1], memberId: match[2] });
	}
	return cards.sort((a, b) => a.digits.localeCompare(b.digits) || a.memberId.localeCompare(b.memberId));
}

export function addCard(handle: RoomHandle, { digits, memberId }: ReceiptCard): void {
	const key = `${digits}:${memberId}`;
	if (!CARD_KEY.test(key)) throw new Error('Only the last digits of a card may be stored');
	if (!cardsMap(handle).has(key)) cardsMap(handle).set(key, true);
}

export function removeCard(handle: RoomHandle, { digits, memberId }: ReceiptCard): void {
	cardsMap(handle).delete(`${digits}:${memberId}`);
}

/** Corrected store names by `storeKey` of the text on the receipt. */
export function readStoreNames(handle: RoomHandle): Map<string, string> {
	const names = new Map<string, string>();
	for (const [key, name] of storesMap(handle).entries()) if (typeof name === 'string' && name) names.set(key, name);
	return names;
}

export function saveStoreName(handle: RoomHandle, key: string, name: string): void {
	if (storesMap(handle).get(key) !== name) storesMap(handle).set(key, name);
}
