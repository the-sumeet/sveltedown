import { tags } from '@lezer/highlight';
import type { Element, InlineContext, MarkdownConfig } from '@lezer/markdown';

const OPEN_BRACKET = 91; // [
const CLOSE = ']]';
const ALIAS_SEPARATOR = '|';

/** `[[target]]` / `[[target|alias]]` starting at `pos`, or null. Single line, non-empty target. */
function wikiLink(cx: InlineContext, pos: number): Element | null {
	const contentFrom = pos + 2;
	const closeAt = cx.slice(contentFrom, cx.end).indexOf(CLOSE);
	if (closeAt < 0) return null;
	const contentTo = contentFrom + closeAt;
	const content = cx.slice(contentFrom, contentTo);
	if (content.includes('\n') || content.includes('[')) return null;

	const pipeAt = content.indexOf(ALIAS_SEPARATOR);
	// In a table the pipe must be escaped (`[[note\|alias]]`); the backslash isn't the target's.
	const separatorFrom = pipeAt > 0 && content[pipeAt - 1] === '\\' ? pipeAt - 1 : pipeAt;
	const targetTo = pipeAt < 0 ? contentTo : contentFrom + separatorFrom;
	const aliasFrom = contentFrom + pipeAt + 1;
	if (cx.slice(contentFrom, targetTo).trim() === '') return null;

	// An empty alias is no alias: `[[note|]]` shows `note`.
	const hasAlias = pipeAt >= 0 && cx.slice(aliasFrom, contentTo).trim() !== '';
	const children = [
		cx.elt('WikiLinkMark', pos, contentFrom),
		cx.elt('WikiLinkTarget', contentFrom, targetTo)
	];
	if (hasAlias) {
		children.push(
			cx.elt('WikiLinkMark', targetTo, aliasFrom),
			cx.elt('WikiLinkAlias', aliasFrom, contentTo)
		);
	}
	const closeFrom = hasAlias ? contentTo : targetTo;
	children.push(cx.elt('WikiLinkMark', closeFrom, contentTo + CLOSE.length));
	return cx.elt('WikiLink', pos, contentTo + CLOSE.length, children);
}

/** Obsidian-style wiki links: `[[note]]`, `[[note#heading]]`, `[[note|shown text]]`. */
export const WikiLink: MarkdownConfig = {
	defineNodes: [
		{ name: 'WikiLink', style: tags.link },
		{ name: 'WikiLinkMark', style: tags.processingInstruction },
		'WikiLinkTarget',
		'WikiLinkAlias'
	],
	parseInline: [
		{
			name: 'WikiLink',
			before: 'Link',
			parse(cx, next, pos) {
				if (next !== OPEN_BRACKET || cx.char(pos + 1) !== OPEN_BRACKET) return -1;
				const link = wikiLink(cx, pos);
				return link ? cx.addElement(link) : -1;
			}
		}
	]
};
