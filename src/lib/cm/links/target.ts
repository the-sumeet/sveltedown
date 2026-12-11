import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import type { SyntaxNode, Tree } from '@lezer/common';
import { decodeDestination } from '../url.js';

export type LinkKind = 'url' | 'wiki';

interface Span {
	from: number;
	to: number;
}

/** A link as the editor shows it: its target, its visible text and the syntax around it. */
export interface LinkParts extends Span {
	kind: LinkKind;
	target: string;
	/** The text shown as the link. */
	text: Span;
	/** Syntax hidden while the cursor is elsewhere. */
	marks: Span[];
}

/** Link definitions (`[label]: url`) by normalised label. */
export type Definitions = ReadonlyMap<string, string>;

/** Nodes that hold inline content (where links live), not link definitions. */
const INLINE_CONTAINERS =
	/^(Paragraph|ATXHeading\d|SetextHeading\d|Table|FencedCode|CodeBlock|HTMLBlock)$/;

/** CommonMark matches reference labels case-insensitively, with whitespace collapsed. */
const normalizeLabel = (label: string) => label.trim().replace(/\s+/g, ' ').toLowerCase();

/** What a bare or auto-linked URL opens: `www.` gets https, an email address gets mailto. */
function autoTarget(url: string): string {
	if (/^www\./i.test(url)) return `https://${url}`;
	if (!/^[a-z][a-z0-9+.-]*:/i.test(url) && url.includes('@')) return `mailto:${url}`;
	return url;
}

const definitionsByTree = new WeakMap<Tree, Definitions>();

/** The document's link definitions, read once per syntax tree. */
export function referenceDefinitions(state: EditorState): Definitions {
	const tree = syntaxTree(state);
	const cached = definitionsByTree.get(tree);
	if (cached) return cached;
	const definitions = readDefinitions(state, tree);
	definitionsByTree.set(tree, definitions);
	return definitions;
}

function readDefinitions(state: EditorState, tree: Tree): Definitions {
	const definitions = new Map<string, string>();
	tree.iterate({
		enter: ({ name, node }) => {
			if (INLINE_CONTAINERS.test(name)) return false;
			if (name !== 'LinkReference') return;
			const label = node.getChild('LinkLabel');
			const url = node.getChild('URL');
			const key = label && normalizeLabel(state.sliceDoc(label.from + 1, label.to - 1));
			// The first definition of a label wins.
			if (key && url && !definitions.has(key)) {
				definitions.set(key, decodeDestination(state.sliceDoc(url.from, url.to)));
			}
		}
	});
	return definitions;
}

const slice = (state: EditorState, { from, to }: Span) => state.sliceDoc(from, to);

/** `[text](url)` or `[text][ref]` / `[ref][]` / `[ref]` with a definition. */
function bracketLink(
	state: EditorState,
	node: SyntaxNode,
	definitions: Definitions
): LinkParts | null {
	const [open, close, paren] = node.getChildren('LinkMark');
	if (!open || !close || close.from === open.to) return null;
	const text = { from: open.to, to: close.from };

	let target: string | undefined;
	if (paren && slice(state, paren) === '(') {
		const url = node.getChild('URL');
		target = url ? decodeDestination(slice(state, url)) : undefined;
	} else {
		const label = node.getChild('LinkLabel');
		const ref =
			label && label.to - label.from > 2
				? state.sliceDoc(label.from + 1, label.to - 1)
				: slice(state, text);
		target = definitions.get(normalizeLabel(ref));
	}
	if (!target) return null;
	return {
		from: node.from,
		to: node.to,
		kind: 'url',
		target,
		text,
		marks: [
			{ from: node.from, to: open.to },
			{ from: close.from, to: node.to }
		]
	};
}

function autolink(state: EditorState, node: SyntaxNode): LinkParts | null {
	const url = node.getChild('URL');
	if (!url) return null;
	return {
		from: node.from,
		to: node.to,
		kind: 'url',
		target: autoTarget(slice(state, url)),
		text: { from: url.from, to: url.to },
		marks: [
			{ from: node.from, to: url.from },
			{ from: url.to, to: node.to }
		]
	};
}

/** A GFM bare URL; URLs inside links, images, autolinks and definitions belong to those. */
function bareUrl(state: EditorState, node: SyntaxNode): LinkParts | null {
	for (let parent = node.parent; parent; parent = parent.parent) {
		if (/^(Link|Image|Autolink|LinkReference)$/.test(parent.name)) return null;
	}
	const span = { from: node.from, to: node.to };
	return { ...span, kind: 'url', target: autoTarget(slice(state, node)), text: span, marks: [] };
}

function wikiLink(state: EditorState, node: SyntaxNode): LinkParts | null {
	const target = node.getChild('WikiLinkTarget');
	if (!target) return null;
	const alias = node.getChild('WikiLinkAlias');
	const text = alias ?? target;
	return {
		from: node.from,
		to: node.to,
		kind: 'wiki',
		target: slice(state, target).trim(),
		text: { from: text.from, to: text.to },
		marks: [
			{ from: node.from, to: target.from },
			...(alias ? [{ from: target.from, to: alias.from }] : []),
			{ from: text.to, to: node.to }
		]
	};
}

/** The link `node` stands for, or null if it isn't (rendered as) a link. */
export function linkParts(
	state: EditorState,
	node: SyntaxNode,
	definitions: Definitions
): LinkParts | null {
	switch (node.name) {
		case 'Link':
			return bracketLink(state, node, definitions);
		case 'Autolink':
			return autolink(state, node);
		case 'URL':
			return bareUrl(state, node);
		case 'WikiLink':
			return wikiLink(state, node);
		default:
			return null;
	}
}

/** The link containing `pos`, if any. */
export function linkAt(state: EditorState, pos: number): LinkParts | null {
	let definitions: Definitions | null = null;
	for (const side of [1, -1] as const) {
		for (
			let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, side);
			node;
			node = node.parent
		) {
			if (!/^(Link|Autolink|URL|WikiLink)$/.test(node.name)) continue;
			definitions ??= referenceDefinitions(state);
			const link = linkParts(state, node, definitions);
			if (link) return link;
		}
	}
	return null;
}
