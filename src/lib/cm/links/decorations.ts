import { syntaxTree } from '@codemirror/language';
import type { EditorState, Range } from '@codemirror/state';
import { Decoration, type DecorationSet } from '@codemirror/view';
import { hidden, isOnOneLine, revealed } from '../livePreview.js';
import { previewPlugin } from '../previewPlugin.js';
import { touches } from '../selection.js';
import { LINK_CLASS, MOD_KEY_LABEL } from './open.js';
import { linkParts, referenceDefinitions, type LinkParts } from './target.js';

interface Span {
	from: number;
	to: number;
}

const LINK_NODES = /^(Link|Autolink|URL|WikiLink)$/;

const linkText = ({ target }: LinkParts) =>
	Decoration.mark({
		class: LINK_CLASS,
		attributes: { title: `${target} · ${MOD_KEY_LABEL}-click to open` }
	});

/**
 * Link text is styled as a link with a tooltip naming its target. The syntax around it is
 * hidden unless the focused selection touches the link.
 */
export function buildLinkDecorations(
	state: EditorState,
	ranges: readonly Span[],
	isFocused: boolean
): DecorationSet {
	const decorations: Range<Decoration>[] = [];
	const definitions = referenceDefinitions(state);
	for (const { from, to } of ranges) {
		syntaxTree(state).iterate({
			from,
			to,
			enter: ({ name, node }) => {
				// Top-level tables render their own cells.
				if (name === 'Table' && node.parent?.name === 'Document') return false;
				const link = LINK_NODES.test(name) ? linkParts(state, node, definitions) : null;
				if (!link) return;

				decorations.push(linkText(link).range(link.text.from, link.text.to));
				const isRevealed = isFocused && touches(state, link.from, link.to);
				for (const mark of link.marks) {
					if (isRevealed) decorations.push(revealed.range(mark.from, mark.to));
					else if (isOnOneLine(state, mark.from, mark.to))
						decorations.push(...hidden(mark.from, mark.to));
				}
			}
		});
	}
	return Decoration.set(decorations, true);
}

export const linkPreview = previewPlugin((view) =>
	buildLinkDecorations(view.state, view.visibleRanges, view.hasFocus)
);
