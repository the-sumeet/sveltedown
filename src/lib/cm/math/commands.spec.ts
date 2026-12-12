import { describe, expect, test } from 'vitest';
import { markdownState } from '../../../tests/markdownState.js';
import { closeMathBlock } from './commands.js';

function run(doc: string, cursor: number) {
	let state = markdownState(doc, cursor);
	const handled = closeMathBlock({ state, dispatch: (tr) => (state = tr.state) });
	return { handled, doc: state.doc.toString(), cursor: state.selection.main.head };
}

describe('closeMathBlock', () => {
	test('closes a new $$ block, with the cursor inside', () => {
		expect(run('a\n\n$$', 5)).toEqual({ handled: true, doc: 'a\n\n$$\n\n$$', cursor: 6 });
	});

	test('closes a new $$ typed above an existing block, leaving that block whole', () => {
		const doc = 'intro\n$$\n\n$$\na\n$$\n\n# Heading';

		expect(run(doc, 8)).toEqual({
			handled: true,
			doc: 'intro\n$$\n\n$$\n\n$$\na\n$$\n\n# Heading',
			cursor: 9
		});
	});

	test.each([
		['a closed block', '$$\nx\n$$', 2],
		['a line that is not $$', 'a $$', 4],
		['the closing $$', '$$\nx\n$$', 7]
	])('leaves %s to Enter', (_label, doc, cursor) => {
		expect(run(doc, cursor).handled).toBe(false);
	});
});
