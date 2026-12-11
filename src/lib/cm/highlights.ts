import { Tag } from '@lezer/highlight';
import type { MarkdownConfig } from '@lezer/markdown';

/** The highlight style tag (styled in highlight.ts). */
export const highlightTag = Tag.define();

const EQUALS = 61; // =
const PUNCTUATION = /[\p{P}\p{S}]/u;
const HighlightDelimiter = { resolve: 'Highlight', mark: 'HighlightMark' };

/**
 * `==highlighted==` text, as in Obsidian, Bear and Typora. Parsed like GFM strikethrough: the
 * marks must touch the text (`== x ==` isn't a highlight), and `===` is never one.
 */
export const Highlight: MarkdownConfig = {
	defineNodes: [
		{ name: 'Highlight', style: { 'Highlight/...': highlightTag } },
		{ name: 'HighlightMark', style: { HighlightMark: highlightTag } }
	],
	parseInline: [
		{
			name: 'Highlight',
			after: 'Emphasis',
			parse(cx, next, pos) {
				if (next !== EQUALS || cx.char(pos + 1) !== EQUALS || cx.char(pos + 2) === EQUALS)
					return -1;
				if (cx.char(pos - 1) === EQUALS) return -1;
				const before = cx.slice(pos - 1, pos);
				const after = cx.slice(pos + 2, pos + 3);
				const isSpaceBefore = /\s|^$/.test(before);
				const isSpaceAfter = /\s|^$/.test(after);
				const isPunctBefore = PUNCTUATION.test(before);
				const isPunctAfter = PUNCTUATION.test(after);
				return cx.addDelimiter(
					HighlightDelimiter,
					pos,
					pos + 2,
					!isSpaceAfter && (!isPunctAfter || isSpaceBefore || isPunctBefore),
					!isSpaceBefore && (!isPunctBefore || isSpaceAfter || isPunctAfter)
				);
			}
		}
	]
};
