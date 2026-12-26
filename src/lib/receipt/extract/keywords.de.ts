import type { Keywords } from './keywords';

export const de: Keywords = {
	strongTotal: ['zu zahlen', 'zahlbetrag', 'gesamtbetrag', 'gesamtsumme', 'endbetrag', 'endsumme', 'rechnungsbetrag'],
	total: ['summe', 'gesamt'],
	weakTotal: ['betrag'],
	ignore: [
		'zwischensumme', 'teilsumme', 'summe mwst', 'mwst', 'mwst.betrag', 'ust', 'mehrwertsteuer', 'umsatzsteuer', 'steuer',
		'steuerbetrag', 'netto', 'nettobetrag', 'nettosumme', 'gegeben', 'bar', 'barzahlung', 'rückgeld', 'zurück', 'wechselgeld',
		'rabatt', 'ersparnis', 'gesamtersparnis', 'gespart', 'pfand', 'trinkgeld', 'punkte', 'coupon'
	],
	includingTax: ['inkl mwst', 'inkl. mwst', 'inkl. ust', 'inklusive mwst', 'inkl. mehrwertsteuer', 'inkl. gesetzl. mwst'],
	card: ['karte', 'kartennr', 'karten-nr', 'kartenzahlung', 'ec-karte', 'ec-cash', 'girocard', 'kreditkarte', 'kontaktlos'],
	dateLabel: ['datum', 'uhr', 'uhrzeit'],
	notPurchaseDate: ['gültig', 'bis', 'mhd', 'geburtsdatum', 'umtausch', 'rückgabe', 'ab'],
	notPaymentCard: ['kundenkarte', 'kundennummer', 'kunden-nr', 'payback', 'deutschlandcard', 'iban', 'mandat', 'bonuskarte'],
	notStore: [
		'willkommen', 'herzlich', 'vielen dank', 'kassenbon', 'kassenbeleg', 'rechnung', 'beleg', 'quittung', 'kundenbeleg',
		'datum', 'tel', 'telefon', 'straße', 'strasse', 'platz', 'ust-id', 'steuernummer', 'steuer-nr', 'filiale', 'bon-nr', 'öffnungszeiten', 'eur'
	]
};
