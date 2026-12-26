import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import type { RoomHandle } from './doc';
import { addCard, readCards, readStoreNames, removeCard, saveStoreName } from './receipt-memory';

function handle(): RoomHandle {
	const doc = new Y.Doc();
	return { roomId: 'TEST', doc, project: doc.getMap('project'), members: doc.getArray('members'), expenses: doc.getArray('expenses'), activity: doc.getArray('activity'), ready: Promise.resolve(), legacy: false };
}

function sync(from: Y.Doc, to: Y.Doc): void {
	Y.applyUpdate(to, Y.encodeStateAsUpdate(from, Y.encodeStateVector(to)));
}

describe('receipt memory', () => {
	it('keeps the cards that two phones added while offline', () => {
		const [a, b] = [handle(), handle()];
		addCard(a, { digits: '1234', memberId: 'anna' });
		addCard(b, { digits: '1234', memberId: 'ben' });
		addCard(b, { digits: '5678', memberId: 'ben' });
		sync(a.doc, b.doc);
		sync(b.doc, a.doc);
		const all = [{ digits: '1234', memberId: 'anna' }, { digits: '1234', memberId: 'ben' }, { digits: '5678', memberId: 'ben' }];
		expect(readCards(a)).toEqual(all);
		expect(readCards(b)).toEqual(all);
	});

	it('removes a card for everyone', () => {
		const [a, b] = [handle(), handle()];
		addCard(a, { digits: '1234', memberId: 'anna' });
		sync(a.doc, b.doc);
		removeCard(b, { digits: '1234', memberId: 'anna' });
		sync(b.doc, a.doc);
		expect(readCards(a)).toEqual([]);
	});

	it('never stores a full card number', () => {
		const a = handle();
		expect(() => addCard(a, { digits: '4111111111111111', memberId: 'anna' })).toThrow();
		expect(readCards(a)).toEqual([]);
	});

	it('leaves out entries it does not understand', () => {
		const a = handle();
		a.doc.getMap('receipt-cards').set('nonsense', true);
		a.doc.getMap('receipt-stores').set('x', 5);
		expect(readCards(a)).toEqual([]);
		expect(readStoreNames(a).size).toBe(0);
	});

	it('survives a phone that does not know about it, and leaves the rest alone', () => {
		const a = handle();
		addCard(a, { digits: '1234', memberId: 'anna' });
		saveStoreName(a, 'backstube sonne', 'Bakery');
		// the original app: it only ever opens its own collections, then sends everything it has
		const original = new Y.Doc();
		original.getMap('project').set('name', 'Home');
		sync(a.doc, original);
		const b = handle();
		sync(original, b.doc);
		expect(readCards(b)).toEqual([{ digits: '1234', memberId: 'anna' }]);
		expect(readStoreNames(b).get('backstube sonne')).toBe('Bakery');
		expect(b.expenses.length + b.members.length + b.activity.length).toBe(0);
	});
});
