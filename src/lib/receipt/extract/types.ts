export type Point = { x: number; y: number };

/** One piece of text as OCR found it. `poly` runs clockwise from the text's top-left corner. */
export type Piece = { text: string; score: number; poly: Point[] };

/** Pieces that sit next to each other on the receipt, joined left to right. */
export type Line = { text: string; score: number; y: number; height: number };

/** `certain: false` means the form should highlight the field. */
export type Field<T> = { value: T | null; certain: boolean };

export type Extracted = {
	totalCents: Field<number>;
	/** YYYY-MM-DD */
	date: Field<string>;
	cardDigits: Field<string>;
	store: Field<string>;
};
