import { syntaxTree } from '@codemirror/language';
import type { EditorState, Line } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import { calloutKind, calloutLabel, type CalloutKind } from './callouts.js';

export interface Span {
	from: number;
	to: number;
}

export interface QuoteLine {
	/** Start of the line. */
	from: number;
	/** How many quotes the line's text is inside (lazy lines included). */
	depth: number;
	/** The leading `>` marks with their spacing, up to the text. Empty on lazy lines. */
	prefix: Span;
	/** One per `>` on the line: the mark and the spacing after it (leading spaces join the first). */
	slots: Span[];
}

export interface Callout {
	/** Start of the callout's quote. */
	start: number;
	/** How deeply the callout's quote is nested (1 at the top level). */
	depth: number;
	/** The callout's first line. */
	titleLine: Span;
	/** `[!type]` with its fold sign. */
	marker: Span;
	kind: CalloutKind;
	/** The type as written, title-cased: shown when there's no custom title. */
	label: string;
	title: string | null;
	fold: '+' | '-' | null;
	/** The lines after the title, or null if there are none. */
	body: Span | null;
}

/** `[!type]`, a fold sign, then an optional title: the start of a callout's first line. */
const CALLOUT_MARKER = /^([ \t]*)\[!([^\]\s]+)\]([+-]?)(?:[ \t]+(.*?))?[ \t]*$/;
const SPACE = /^[ \t]*$/;

/**
 * The quotes around `node` that aren't inside a list item, innermost first. A quote in a list
 * item stays raw, like a list in a quote; quotes around the list still count.
 */
function quotesAround(node: SyntaxNode | null): SyntaxNode[] {
	let quotes: SyntaxNode[] = [];
	for (; node; node = node.parent) {
		if (node.name === 'Blockquote') quotes.push(node);
		else if (node.name === 'ListItem') quotes = [];
	}
	return quotes;
}

function isInListItem(node: SyntaxNode): boolean {
	for (let parent = node.parent; parent; parent = parent.parent) {
		if (parent.name === 'ListItem') return true;
	}
	return false;
}

/** Block nodes a quote can be inside; calloutsIn skips everything else (paragraphs, inline). */
const QUOTE_CONTAINERS = /^(Document|Blockquote|BulletList|OrderedList|ListItem)$/;

/** The `>` marks the line starts with, in order. */
function leadingMarks(state: EditorState, line: Line): Span[] {
	const marks: Span[] = [];
	syntaxTree(state).iterate({
		from: line.from,
		to: line.to,
		enter: (node) => {
			if (node.name === 'QuoteMark' && node.from >= line.from && node.to <= line.to) {
				marks.push({ from: node.from, to: node.to });
			}
		}
	});
	const leading: Span[] = [];
	let at = line.from;
	for (const mark of marks.sort((a, b) => a.from - b.from)) {
		if (!SPACE.test(state.doc.sliceString(at, mark.from))) break;
		leading.push(mark);
		at = mark.to;
	}
	return leading;
}

/** Where the text starts after `marks`: one space after the last `>` belongs to it (CommonMark). */
function prefixEnd(state: EditorState, line: Line, marks: readonly Span[]): number {
	const end = marks.at(-1)?.to ?? line.from;
	return end < line.to && /[ \t]/.test(state.doc.sliceString(end, end + 1)) ? end + 1 : end;
}

/** The quote line at `line`, or null if the line isn't in a quote (or the quote is in a list). */
export function quoteLineAt(state: EditorState, line: Line): QuoteLine | null {
	const allMarks = leadingMarks(state, line);
	const quotes = quotesAround(syntaxTree(state).resolveInner(prefixEnd(state, line, allMarks), -1));
	if (quotes.length === 0) return null;
	// Marks of quotes inside a list item are that item's text, shown as written.
	const marks = allMarks.slice(0, quotes.length);
	const end = prefixEnd(state, line, marks);

	const starts = [line.from, ...marks.slice(1).map((mark) => mark.from)];
	const slots = marks.map((_, i) => ({ from: starts[i], to: starts[i + 1] ?? end }));
	return { from: line.from, depth: quotes.length, prefix: { from: line.from, to: end }, slots };
}

/** Every quote line from `from` to `to`. */
export function quoteLines(state: EditorState, from: number, to: number): QuoteLine[] {
	const lines: QuoteLine[] = [];
	for (let pos = from; pos <= to;) {
		const line = state.doc.lineAt(pos);
		const quoteLine = quoteLineAt(state, line);
		if (quoteLine) lines.push(quoteLine);
		if (line.to >= to) break;
		pos = line.to + 1;
	}
	return lines;
}

/** The callout a quote is, if its first line starts with `[!type]`. */
function calloutOf(state: EditorState, quote: SyntaxNode): Callout | null {
	const titleLine = state.doc.lineAt(quote.from);
	const line = quoteLineAt(state, titleLine);
	if (isInListItem(quote)) return null;
	const quotes = quotesAround(quote);
	// The marker must be this quote's text, not a deeper quote's.
	if (!line || line.depth !== quotes.length) return null;

	const match = CALLOUT_MARKER.exec(state.doc.sliceString(line.prefix.to, titleLine.to));
	if (!match) return null;
	const [, spaces, type, fold, title] = match;
	const markerFrom = line.prefix.to + spaces.length;
	const markerEnd = markerFrom + type.length + 3 + fold.length;
	return {
		start: quote.from,
		depth: quotes.length,
		titleLine: { from: titleLine.from, to: titleLine.to },
		marker: { from: markerFrom, to: markerEnd },
		kind: calloutKind(type),
		label: calloutLabel(type),
		title: title?.trim() || null,
		fold: fold === '+' || fold === '-' ? fold : null,
		body: quote.to > titleLine.to ? { from: titleLine.to + 1, to: quote.to } : null
	};
}

/** Every callout whose quote overlaps `from` to `to`. */
export function calloutsIn(state: EditorState, from: number, to: number): Callout[] {
	const callouts: Callout[] = [];
	syntaxTree(state).iterate({
		from,
		to,
		enter: (node) => {
			if (!QUOTE_CONTAINERS.test(node.name)) return false;
			if (node.name !== 'Blockquote') return;
			const callout = calloutOf(state, node.node);
			if (callout) callouts.push(callout);
		}
	});
	return callouts;
}
