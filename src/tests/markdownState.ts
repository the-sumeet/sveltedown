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
	// No time limit: the default (50ms) can run out on a busy machine, leaving a partial tree.
	if (!ensureSyntaxTree(state, state.doc.length, Infinity)) throw new Error('Could not parse');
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
