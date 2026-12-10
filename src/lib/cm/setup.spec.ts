import { describe, expect, test } from 'vitest';
import { EditorState } from '@codemirror/state';
import { syntaxTree } from '@codemirror/language';
import { createExtensions } from './setup.js';

describe('createExtensions', () => {
	test('wires up the markdown language so headings parse', () => {
		// Arrange
		const state = EditorState.create({ doc: '# Hi', extensions: createExtensions() });

		// Act
		const node = syntaxTree(state).resolveInner(1, 1);

		// Assert
		expect(node.name).toBe('ATXHeading1');
	});

	test('parses GFM strikethrough', () => {
		const state = EditorState.create({ doc: '~~gone~~', extensions: createExtensions() });

		const names: string[] = [];
		syntaxTree(state).iterate({ enter: (n) => void names.push(n.name) });

		expect(names).toContain('Strikethrough');
	});
});
