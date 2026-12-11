import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import { Tag } from '@lezer/highlight';
import type { MarkdownConfig } from '@lezer/markdown';

/** The tag style tag (styled by the tags theme). */
export const hashtagTag = Tag.define();

const HASH = 35; // #
/** Obsidian's tag characters: letters and digits in any script, `_`, `-`, and `/` for nesting. */
const TAG_BODY = /^[\p{L}\p{N}_\-/]+/u;
const HAS_NON_DIGIT = /[^\p{N}]/u;

/**
 * `#tag`, as in Obsidian and Bear: a `#` at the start or after a space, then letters, digits,
 * `_`, `-` or `/` (nested tags), with at least one that isn't a digit (so `#123` is not a tag).
 */
export const Hashtag: MarkdownConfig = {
	defineNodes: [{ name: 'Hashtag', style: hashtagTag }],
	parseInline: [
		{
			name: 'Hashtag',
			before: 'Emphasis',
			parse(cx, next, pos) {
				if (next !== HASH) return -1;
				if (pos > cx.offset && !/\s/.test(cx.slice(pos - 1, pos))) return -1;
				const body = TAG_BODY.exec(cx.slice(pos + 1, cx.end))?.[0];
				if (!body || !HAS_NON_DIGIT.test(body)) return -1;
				return cx.addElement(cx.elt('Hashtag', pos, pos + 1 + body.length));
			}
		}
	]
};

export interface TagSpan {
	from: number;
	to: number;
	/** The tag without its `#`, e.g. `project/dotmd`. */
	name: string;
}

/** The tag at `pos`, if any. */
export function tagAt(state: EditorState, pos: number): TagSpan | null {
	for (const side of [1, -1] as const) {
		const node = syntaxTree(state).resolveInner(pos, side);
		if (node.name === 'Hashtag') {
			return { from: node.from, to: node.to, name: state.sliceDoc(node.from + 1, node.to) };
		}
	}
	return null;
}
