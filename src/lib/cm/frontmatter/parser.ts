import { tags } from '@lezer/highlight';
import type { Input } from '@lezer/common';
import type { BlockContext, MarkdownConfig } from '@lezer/markdown';
import { frontMatterRange } from './range.js';

/** Enough of the document to find any front matter a note would have. */
const SCAN_LIMIT = 100_000;

/**
 * The document being parsed. Block parsers only get lookahead of one line (`peekLine`), but
 * front matter must be known to close before any line is taken, or an unclosed `---` would
 * swallow the note. lezer keeps the input on the context without typing it; if that ever
 * changes, front matter just isn't recognised (and tests say so).
 */
const inputOf = (cx: BlockContext): Input | null =>
	(cx as unknown as { input?: Input }).input ?? null;

/**
 * YAML front matter as one block at the top of the document (`FrontMatter`, with its fences as
 * `FrontMatterMark` and the YAML as `FrontMatterContent`), so nothing inside it is read as
 * Markdown: its `---` isn't a rule or a heading underline, and `#` isn't a tag.
 */
export const FrontMatter: MarkdownConfig = {
	defineNodes: [
		{ name: 'FrontMatter', block: true },
		{ name: 'FrontMatterMark', style: tags.processingInstruction },
		'FrontMatterContent'
	],
	parseBlock: [
		{
			name: 'FrontMatter',
			before: 'LinkReference',
			parse(cx, line) {
				const input = inputOf(cx);
				if (cx.lineStart !== 0 || !input) return false;
				const range = frontMatterRange(input.read(0, Math.min(input.length, SCAN_LIMIT)));
				if (!range) return false;

				const closeFrom = input.read(0, range.to).lastIndexOf('\n') + 1;
				const children = [cx.elt('FrontMatterMark', 0, line.text.trimEnd().length)];
				if (range.content.from < range.content.to) {
					children.push(cx.elt('FrontMatterContent', range.content.from, range.content.to));
				}
				children.push(cx.elt('FrontMatterMark', closeFrom, range.to));
				while (cx.lineStart < closeFrom && cx.nextLine()) {
					// Skip the YAML and closing fence lines; they belong to this block.
				}
				cx.addElement(cx.elt('FrontMatter', 0, range.to, children));
				cx.nextLine();
				return true;
			}
		}
	]
};
