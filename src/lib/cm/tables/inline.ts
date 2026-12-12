import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import { linkParts, referenceDefinitions, type LinkKind } from '../links/target.js';
import { TAG_CLASS } from '../tags/index.js';
import { decodeMarkdownText, safeHref } from '../url.js';
import type { Cell } from './model.js';

/** Rendered inline Markdown, as plain data so it can be built from state and tested without a DOM. */
export type InlineNode =
	| { type: 'text'; text: string }
	| { type: 'strong' | 'em' | 'del' | 'code' | 'mark'; children: InlineNode[] }
	/** A `#tag`, by name (without `#`). */
	| { type: 'tag'; name: string }
	/** Inline `$…$` math, by its TeX. */
	| { type: 'math'; tex: string }
	| {
			type: 'link';
			/** For the `<a>`: set only for safe URLs. */
			href: string | null;
			/** What opening the link passes to the app, as for links outside tables. */
			target: string;
			kind: LinkKind;
			children: InlineNode[];
	  };

const ELEMENTS: Record<string, 'strong' | 'em' | 'del' | 'code' | 'mark'> = {
	StrongEmphasis: 'strong',
	Emphasis: 'em',
	Strikethrough: 'del',
	Highlight: 'mark',
	InlineCode: 'code'
};

/** Syntax that has no rendered output. */
const MARKS = new Set([
	'EmphasisMark',
	'StrikethroughMark',
	'HighlightMark',
	'CodeMark',
	'LinkMark',
	'LinkTitle',
	'LinkLabel'
]);

const text = (value: string): InlineNode => ({ type: 'text', text: value });

/** Children of `parent` within `[from, to)`, with the text between them kept. */
function nodesIn(state: EditorState, parent: SyntaxNode, from: number, to: number): InlineNode[] {
	const nodes: InlineNode[] = [];
	let pos = from;
	for (let child = parent.firstChild; child; child = child.nextSibling) {
		if (child.to <= from || child.from >= to) continue;
		if (child.from > pos) nodes.push(text(state.sliceDoc(pos, child.from)));
		nodes.push(...convert(state, child));
		pos = child.to;
	}
	if (pos < to) nodes.push(text(state.sliceDoc(pos, to)));
	return nodes;
}

const LINK_NODES = /^(Link|Autolink|URL|WikiLink)$/;

/** A link, read the same way as outside tables; text that only looks like one stays text. */
function linkNode(state: EditorState, node: SyntaxNode): InlineNode[] {
	const link = linkParts(state, node, referenceDefinitions(state));
	if (!link) return [text(state.sliceDoc(node.from, node.to))];
	const { target, kind } = link;
	return [
		{
			type: 'link',
			href: kind === 'url' ? safeHref(target) : null,
			target,
			kind,
			children: nodesIn(state, node, link.text.from, link.text.to)
		}
	];
}

/** The label between `[` and `]` of a link or image. */
function label(state: EditorState, node: SyntaxNode): InlineNode[] {
	const [open, close] = node.getChildren('LinkMark');
	return nodesIn(state, node, open?.to ?? node.from, close?.from ?? node.to);
}

function convert(state: EditorState, node: SyntaxNode): InlineNode[] {
	const { name } = node;
	if (MARKS.has(name)) return [];
	if (name in ELEMENTS) {
		return [{ type: ELEMENTS[name], children: nodesIn(state, node, node.from, node.to) }];
	}
	if (LINK_NODES.test(name)) return linkNode(state, node);
	if (name === 'Hashtag') return [{ type: 'tag', name: state.sliceDoc(node.from + 1, node.to) }];
	if (name === 'InlineMath') {
		const [open, close] = node.getChildren('InlineMathMark');
		return [{ type: 'math', tex: state.sliceDoc(open.to, close.from) }];
	}
	if (name === 'Image') return label(state, node);
	if (name === 'Escape' || name === 'Entity') {
		return [text(decodeMarkdownText(state.sliceDoc(node.from, node.to)))];
	}
	return node.firstChild
		? nodesIn(state, node, node.from, node.to)
		: [text(state.sliceDoc(node.from, node.to))];
}

/** The rendered inline content of a table cell. */
export function cellContent(state: EditorState, cell: Cell): InlineNode[] {
	if (cell.from === cell.to) return [];
	let node: SyntaxNode | null = syntaxTree(state).resolveInner(cell.from, 1);
	while (node && node.name !== 'TableCell') node = node.parent;
	return node ? nodesIn(state, node, cell.from, cell.to) : [text(cell.text)];
}

/**
 * Appends `nodes` to `parent` using DOM APIs (`innerHTML` only for KaTeX's own output, via
 * `renderMath`). Without `renderMath`, math shows as its source.
 */
export function renderInline(
	nodes: InlineNode[],
	parent: HTMLElement,
	renderMath?: (element: HTMLElement, tex: string) => void
): void {
	for (const node of nodes) {
		if (node.type === 'text') {
			parent.append(node.text);
			continue;
		}
		if (node.type === 'math') {
			const element = document.createElement('span');
			if (renderMath) renderMath(element, node.tex);
			else element.textContent = `$${node.tex}$`;
			parent.append(element);
			continue;
		}
		if (node.type === 'tag') {
			const tag = document.createElement('span');
			tag.className = TAG_CLASS;
			tag.dataset.tag = node.name;
			tag.textContent = `#${node.name}`;
			parent.append(tag);
			continue;
		}
		const element = document.createElement(node.type === 'link' ? 'a' : node.type);
		if (node.type === 'link' && node.href) element.setAttribute('href', node.href);
		if (node.type === 'link')
			Object.assign(element.dataset, { target: node.target, kind: node.kind });
		renderInline(node.children, element, renderMath);
		parent.append(element);
	}
}
