import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import type { SyntaxNode } from '@lezer/common';
import type { Cell } from './model.js';

/** Rendered inline Markdown, as plain data so it can be built from state and tested without a DOM. */
export type InlineNode =
	| { type: 'text'; text: string }
	| { type: 'strong' | 'em' | 'del' | 'code'; children: InlineNode[] }
	| { type: 'link'; href: string | null; children: InlineNode[] };

const ELEMENTS: Record<string, 'strong' | 'em' | 'del' | 'code'> = {
	StrongEmphasis: 'strong',
	Emphasis: 'em',
	Strikethrough: 'del',
	InlineCode: 'code'
};

/** Syntax that has no rendered output. */
const MARKS = new Set([
	'EmphasisMark',
	'StrikethroughMark',
	'CodeMark',
	'LinkMark',
	'LinkTitle',
	'LinkLabel'
]);

const SAFE_SCHEMES = new Set(['http', 'https', 'mailto']);

/**
 * The URL if it is safe to put in an `href`: relative, or http(s) or mailto. Browsers ignore
 * whitespace and control characters inside a scheme, so those are stripped before checking.
 */
export function safeHref(url: string): string | null {
	// eslint-disable-next-line no-control-regex
	const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(url.replace(/[\u0000- ]/g, ''))?.[1];
	return !scheme || SAFE_SCHEMES.has(scheme.toLowerCase()) ? url : null;
}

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

function urlLink(state: EditorState, url: SyntaxNode | null): InlineNode[] {
	if (!url) return [];
	const href = state.sliceDoc(url.from, url.to);
	return [{ type: 'link', href: safeHref(href), children: [text(href)] }];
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
	if (name === 'Link') {
		const url = node.getChild('URL');
		const href = url ? safeHref(state.sliceDoc(url.from, url.to)) : null;
		return [{ type: 'link', href, children: label(state, node) }];
	}
	if (name === 'Image') return label(state, node);
	if (name === 'URL') return urlLink(state, node);
	if (name === 'Autolink') return urlLink(state, node.getChild('URL'));
	if (name === 'Escape') return [text(state.sliceDoc(node.from + 1, node.to))];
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

/** Appends `nodes` to `parent` using DOM APIs only (never `innerHTML`). */
export function renderInline(nodes: InlineNode[], parent: HTMLElement): void {
	for (const node of nodes) {
		if (node.type === 'text') {
			parent.append(node.text);
			continue;
		}
		const element = document.createElement(node.type === 'link' ? 'a' : node.type);
		if (node.type === 'link' && node.href) element.setAttribute('href', node.href);
		renderInline(node.children, element);
		parent.append(element);
	}
}
