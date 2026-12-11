import { describe, expect, test } from 'vitest';
import { markdownState } from '../../../tests/markdownState.js';
import { mermaidBlocks } from './model.js';

const blocksIn = (doc: string) =>
	mermaidBlocks(markdownState(doc)).map(({ from, to, source }) => ({
		text: doc.slice(from, to),
		source
	}));

describe('mermaidBlocks', () => {
	test('finds a mermaid fence, with its source between the fences', () => {
		const doc = 'text\n\n```mermaid\ngraph TD\n  A-->B\n```\n\nafter';

		expect(blocksIn(doc)).toEqual([
			{ text: '```mermaid\ngraph TD\n  A-->B\n```', source: 'graph TD\n  A-->B' }
		]);
	});

	test.each([
		['tildes and a capital', '~~~ Mermaid\nflowchart LR\n~~~'],
		['options after the language', '```mermaid {theme: dark}\nflowchart LR\n```']
	])('accepts %s', (_, doc) => {
		expect(blocksIn(doc).map((block) => block.source)).toEqual(['flowchart LR']);
	});

	test.each([
		['another language', '```js\nx\n```'],
		['a language that only starts with mermaid', '```mermaidx\nx\n```'],
		['indented code', '    mermaid'],
		['a fence in a quote', '> ```mermaid\n> graph TD\n> ```'],
		['a fence in a list', '- ```mermaid\n  graph TD\n  ```'],
		// It would swallow the rest of the note into one diagram while it's being typed.
		['an unclosed fence', '```mermaid\nflowchart LR\n\nMore text']
	])('ignores %s', (_, doc) => {
		expect(blocksIn(doc)).toEqual([]);
	});

	test('reads an empty diagram as empty source', () => {
		expect(blocksIn('```mermaid\n```').map((block) => block.source)).toEqual(['']);
	});
});
