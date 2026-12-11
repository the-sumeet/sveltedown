import { describe, expect, test } from 'vitest';
import { ensureSyntaxTree, syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';
import { markdownState } from '../../../tests/markdownState.js';
import { setFocus } from '../focus.js';
import { frontMatterDecorations, toggleFrontMatterFold } from './decorations.js';
import { PropertiesWidget } from './widget.js';

const DOC = '---\ntitle: Hi #tag\ntags: [a]\n---\nSub\n\n#real';

/** Decorations as `widget(folded):text` or `class@line`. */
function decorationsOf(state: EditorState): string[] {
	const found: string[] = [];
	state.field(frontMatterDecorations).between(0, state.doc.length, (from, to, deco) => {
		const { widget, class: className } = deco.spec;
		if (widget instanceof PropertiesWidget) found.push(`widget(${widget.isFolded}):${from}-${to}`);
		else if (className)
			found.push(`${className}@${state.doc.lineAt(from).number}:${state.sliceDoc(from, to)}`);
	});
	return found;
}

const focused = (doc: string, cursor: number) =>
	markdownState(doc, cursor).update({ effects: setFocus.of(true) }).state;

describe('front matter', () => {
	test('is one block in the syntax tree, with nothing parsed inside it', () => {
		const names: string[] = [];
		syntaxTree(markdownState(DOC)).iterate({ enter: ({ name }) => void names.push(name) });

		expect(names.slice(0, 5)).toEqual([
			'Document',
			'FrontMatter',
			'FrontMatterMark',
			'FrontMatterContent',
			'FrontMatterMark'
		]);
		expect(names.filter((name) => name === 'Hashtag')).toHaveLength(1); // only #real
		expect(names).not.toContain('SetextHeading2');
	});

	test('a `---` block lower down is not front matter', () => {
		const names: string[] = [];
		syntaxTree(markdownState('text\n\n---\na: 1\n---')).iterate({
			enter: ({ name }) => void names.push(name)
		});

		expect(names).not.toContain('FrontMatter');
	});

	test('shows as a properties panel while the cursor is elsewhere', () => {
		expect(decorationsOf(focused(DOC, DOC.length))).toEqual(['widget(false):0-32']);
	});

	test('shows as raw YAML while the cursor is in it, with its keys and fences marked', () => {
		expect(decorationsOf(focused(DOC, 6))).toEqual([
			'cm-sd-frontmatter-line cm-sd-frontmatter-first@1:',
			'cm-sd-frontmatter-fence@1:---',
			'cm-sd-frontmatter-line@2:',
			'cm-sd-frontmatter-key@2:title:',
			'cm-sd-frontmatter-line@3:',
			'cm-sd-frontmatter-key@3:tags:',
			'cm-sd-frontmatter-line cm-sd-frontmatter-last@4:',
			'cm-sd-frontmatter-fence@4:---'
		]);
	});

	test('does not mark an unindented list item as a key', () => {
		const doc = '---\ntags:\n- a: b\n---\nx';

		expect(decorationsOf(focused(doc, 6)).filter((d) => d.includes('key'))).toEqual([
			'cm-sd-frontmatter-key@2:tags:'
		]);
	});

	test('appears once its closing fence is typed, however far below', () => {
		const body = 'text '.repeat(80);
		const doc = `---\ntitle: x\n\n${body}\n\nend\n`;
		let state = focused(doc, doc.length);
		ensureSyntaxTree(state, state.doc.length, Infinity);

		state = state.update({ changes: { from: state.doc.length, insert: '---\n' } }).state;
		ensureSyntaxTree(state, state.doc.length, Infinity);

		expect(syntaxTree(state).topNode.firstChild?.name).toBe('FrontMatter');
	});

	test('folds and unfolds without changing the note', () => {
		const state = focused(DOC, DOC.length);

		const folded = state.update({ effects: toggleFrontMatterFold.of(null) }).state;

		expect(decorationsOf(folded)).toEqual(['widget(true):0-32']);
		expect(folded.doc.toString()).toBe(DOC);
	});
});
