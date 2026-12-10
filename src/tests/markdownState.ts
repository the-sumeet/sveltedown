import { EditorState, type Extension } from '@codemirror/state';
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import type { SyntaxNode } from '@lezer/common';
import { createExtensions } from '../lib/cm/setup.js';

/** An editor state with the editor's Markdown setup and a fully parsed tree. */
export function markdownState(doc: string, cursor = 0, extensions: Extension[] = []): EditorState {
	const state = EditorState.create({
		doc,
		selection: { anchor: cursor },
		extensions: [createExtensions(), extensions]
	});
	ensureSyntaxTree(state, state.doc.length);
	return state;
}

/** The first syntax node named `name`, searching the whole tree. */
export function findNode(state: EditorState, name: string): SyntaxNode {
	let found: SyntaxNode | null = null;
	syntaxTree(state).iterate({
		enter: (node) => {
			if (found) return false;
			if (node.name === name) found = node.node;
		}
	});
	if (!found) throw new Error(`No ${name} node in the document`);
	return found;
}
