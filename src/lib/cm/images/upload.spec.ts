import { describe, expect, test } from 'vitest';
import type { EditorState } from '@codemirror/state';
import { undo } from '@codemirror/commands';
import { markdownState } from '../../../tests/markdownState.js';
import {
	finishUpload,
	imageMarkdown,
	insertPlaceholders,
	pendingUploads,
	placeholderText,
	usableSrc
} from './upload.js';

const withUploads = (doc: string, cursor: number) => markdownState(doc, cursor, [pendingUploads]);

/** Inserts placeholders for `names` at `pos` (default: the cursor). */
function start(state: EditorState, names: string[], pos = state.selection.main.head) {
	const { spec, ids } = insertPlaceholders(state, names, pos);
	return { state: state.update(spec).state, ids };
}

function finish(state: EditorState, id: number, src: string | null): EditorState {
	return finishUpload(state, id, src).reduce((next, spec) => next.update(spec).state, state);
}

function undoOnce(state: EditorState): EditorState {
	let next = state;
	undo({ state, dispatch: (tr) => (next = tr.state) });
	return next;
}

describe('imageMarkdown', () => {
	test('uses the file name without its extension as the alt text', () => {
		expect(imageMarkdown('cat photo.png', 'img/cat.png')).toBe('![cat photo](img/cat.png)');
	});

	test('wraps a src containing spaces or parentheses in angle brackets', () => {
		expect(imageMarkdown('a.png', 'img/my cat (1).png')).toBe('![a](<img/my cat (1).png>)');
	});

	test('escapes pipes, which would split a table cell or read as a size', () => {
		expect(imageMarkdown('shot|2.png', 'a.png')).toBe('![shot\\|2](a.png)');
		expect(placeholderText('a|[b].png')).toBe('![Uploading a\\|\\[b\\].png…]()');
	});

	test('escapes brackets in the alt text', () => {
		expect(imageMarkdown('[draft].png', 'a.png')).toBe('![\\[draft\\]](a.png)');
	});
});

describe('insertPlaceholders', () => {
	test('inserts a placeholder at the position and tracks it', () => {
		const { state, ids } = start(withUploads('before  after', 7), ['a.png']);

		expect(state.doc.toString()).toBe(`before ${placeholderText('a.png')} after`);
		expect(state.field(pendingUploads)).toEqual([
			{ id: ids[0], name: 'a.png', from: 7, to: 7 + placeholderText('a.png').length }
		]);
	});

	test('puts several images one per line', () => {
		const { state } = start(withUploads('', 0), ['a.png', 'b.png']);

		expect(state.doc.toString()).toBe(`${placeholderText('a.png')}\n${placeholderText('b.png')}`);
	});

	test('keeps several images on one line inside a table cell', () => {
		const doc = '| a |\n| - |\n| x |';

		const { state } = start(withUploads(doc, doc.indexOf('x') + 1), ['a.png', 'b.png']);

		expect(state.doc.line(3).text).toBe(
			`| x${placeholderText('a.png')} ${placeholderText('b.png')} |`
		);
	});

	test('moves images pasted on the delimiter row to below the table', () => {
		const doc = '| a |\n| --- |\n| b |';

		const { state } = start(withUploads(doc, doc.indexOf('-') + 1), ['a.png']);

		expect(state.doc.toString()).toBe(`${doc}\n\n${placeholderText('a.png')}`);
	});

	test.each([
		['start', 0],
		['end', 11]
	])('moves images dropped at the %s of a table to below it', (_, pos) => {
		const doc = '| a |\n| - |\n\nnext';

		const { state } = start(withUploads(doc, 0), ['a.png'], pos);

		expect(state.doc.toString()).toBe(`| a |\n| - |\n\n${placeholderText('a.png')}\n\nnext`);
	});

	test.each([
		['opening fence', 0],
		['closing fence', 23]
	])(
		'moves images dropped on the %s of a code block (a rendered diagram) to below it',
		(_, pos) => {
			const doc = '```mermaid\ngraph TD\n```\n\nnext';

			const { state } = start(withUploads(doc, 0), ['a.png'], pos);

			expect(state.doc.toString()).toBe(
				`\`\`\`mermaid\ngraph TD\n\`\`\`\n\n${placeholderText('a.png')}\n\nnext`
			);
		}
	);
});

describe('usableSrc', () => {
	test.each([
		['a string', 'img/a.png', 'img/a.png'],
		['nothing', undefined, null],
		['an empty string', '  ', null],
		['a line break', 'a\nb.png', null],
		['angle brackets', 'a<b>.png', null],
		['a number', 42, null]
	])('accepts %s only if it can be written as a destination', (_, value, expected) => {
		expect(usableSrc(value)).toBe(expected);
	});
});

describe('finishUpload', () => {
	test('replaces the placeholder with the image Markdown', () => {
		const started = start(withUploads('x ', 2), ['a.png']);

		const state = finish(started.state, started.ids[0], 'img/a.png');

		expect(state.doc.toString()).toBe('x ![a](img/a.png)');
		expect(state.field(pendingUploads)).toEqual([]);
	});

	test('finds the placeholder after edits made while uploading', () => {
		const started = start(withUploads('x ', 2), ['a.png']);
		const edited = started.state.update({ changes: { from: 0, insert: 'typed ' } }).state;

		const state = finish(edited, started.ids[0], 'img/a.png');

		expect(state.doc.toString()).toBe('typed x ![a](img/a.png)');
	});

	test('removes the placeholder when the upload failed', () => {
		const started = start(withUploads('x ', 2), ['a.png']);

		expect(finish(started.state, started.ids[0], null).doc.toString()).toBe('x ');
	});

	test('one undo removes the finished image; the placeholder never comes back', () => {
		const started = start(withUploads('x ', 2), ['a.png']);
		const finished = finish(started.state, started.ids[0], 'img/a.png');

		const state = undoOnce(finished);

		expect(state.doc.toString()).toBe('x ');
	});

	test('leaves the cursor after the image when it was after the placeholder', () => {
		const started = start(withUploads('x ', 2), ['a.png']);

		const state = finish(started.state, started.ids[0], 'img/a.png');

		expect(state.selection.main.head).toBe(state.doc.length);
	});

	test('leaves the text alone if the user edited the placeholder', () => {
		const started = start(withUploads('', 0), ['a.png']);
		const edited = started.state.update({ changes: { from: 3, insert: '!' } }).state;

		const state = finish(edited, started.ids[0], 'img/a.png');

		expect(state.doc.toString()).toBe(edited.doc.toString());
		expect(state.field(pendingUploads)).toEqual([]);
	});

	test('does nothing for an upload that is no longer tracked', () => {
		expect(finishUpload(withUploads('x', 0), 999, 'a.png')).toEqual([]);
	});
});
