import type { Keywords } from './keywords';

export const en: Keywords = {
	strongTotal: ['amount due', 'total due', 'balance due', 'grand total', 'total to pay', 'amount paid'],
	total: ['total'],
	weakTotal: ['amount'],
	ignore: [
		'subtotal', 'sub total', 'sub-total', 'vat', 'vat total', 'total vat', 'tax', 'total tax', 'net', 'net total', 'cash', 'change',
		'change due', 'tendered', 'savings', 'total savings', 'saved', 'discount', 'tip', 'gratuity', 'points', 'total items', 'item total'
	],
	includingTax: ['incl vat', 'incl. vat', 'including vat', 'inc vat', 'inc. vat', 'incl. tax'],
	card: ['card', 'visa', 'mastercard', 'maestro', 'amex', 'american express', 'debit', 'credit', 'contactless', 'apple pay', 'google pay'],
	dateLabel: ['date', 'time'],
	notPurchaseDate: ['valid', 'until', 'expires', 'expiry', 'exp', 'return by', 'birth'],
	notPaymentCard: ['loyalty', 'member', 'membership', 'clubcard', 'customer no', 'rewards'],
	notStore: [
		'welcome', 'thank you', 'receipt', 'invoice', 'customer copy', 'date', 'phone', 'street', 'road', 'vat no', 'vat reg',
		'store no', 'opening hours', 'order', 'table'
	]
};
