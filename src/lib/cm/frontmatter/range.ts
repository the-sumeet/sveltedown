import type { Text } from '@codemirror/state';

export interface FrontMatterRange {
	/** Always 0: front matter is only ever at the very top. */
	from: number;
	/** The end of the closing `---` (or `...`) line. */
	to: number;
	/** The YAML between the fences (empty when there is none). */
	content: { from: number; to: number };
}

/** How much of the note is searched for a closing fence (the parser reads no further). */
export const SCAN_LIMIT = 100_000;

export const OPEN_FENCE = /^---[ \t]*$/;
export const CLOSE_FENCE = /^(---|\.\.\.)[ \t]*$/;

/**
 * The YAML front matter at the top of a note: a `---` line, then YAML, then a `---` (or `...`)
 * line, as Jekyll, Hugo, Obsidian and others write it. Null when the note has none. For apps
 * that want the properties: parse `text.slice(content.from, content.to)` with a YAML library.
 */
export function frontMatterRange(text: string): FrontMatterRange | null {
	let lineEnd = text.indexOf('\n');
	const firstLine = text.slice(0, lineEnd < 0 ? text.length : lineEnd).replace(/\r$/, '');
	if (lineEnd < 0 || !OPEN_FENCE.test(firstLine)) return null;

	const contentFrom = lineEnd + 1;
	for (let lineStart = contentFrom; lineStart <= text.length; lineStart = lineEnd + 1) {
		lineEnd = text.indexOf('\n', lineStart);
		const end = lineEnd < 0 ? text.length : lineEnd;
		const line = text.slice(lineStart, end).replace(/\r$/, '');
		if (CLOSE_FENCE.test(line)) {
			const contentTo = Math.max(contentFrom, lineStart - 1);
			// Without the \r of a Windows line ending before the closing fence.
			const content = {
				from: contentFrom,
				to: text[contentTo - 1] === '\r' ? contentTo - 1 : contentTo
			};
			return { from: 0, to: end - (text[end - 1] === '\r' ? 1 : 0), content };
		}
		if (lineEnd < 0) break;
	}
	return null;
}

/**
 * Where the front matter of `doc` ends, or -1: the same rules (and scan limit) as the parser,
 * walking lines from the top so it costs a few line lookups rather than a copy of the note.
 */
export function frontMatterEnd(doc: Text): number {
	if (doc.lines < 2 || !OPEN_FENCE.test(doc.line(1).text)) return -1;
	for (let n = 2; n <= doc.lines; n++) {
		const line = doc.line(n);
		if (line.to > SCAN_LIMIT) return -1;
		if (CLOSE_FENCE.test(line.text)) return line.to;
	}
	return -1;
}
