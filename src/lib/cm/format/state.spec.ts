import { describe, expect, test } from 'vitest';
import { markdownState } from '../../../tests/markdownState.js';
import { formatState } from './state.js';

const stateAt = (marked: string) => {
	const pos = marked.indexOf('|');
	return formatState(markdownState(marked.replace('|', ''), pos));
};

describe('formatState', () => {
	test.each([
		['plain text', 'a| b', [], 'paragraph'],
		['bold', 'a **b|** c', ['bold'], 'paragraph'],
		['bold italic', 'a ***b|*** c', ['bold', 'italic'], 'paragraph'],
		[
			'struck, highlighted, code',
			'~~a ==b `c|` b== a~~',
			['code', 'highlight', 'strikethrough'],
			'paragraph'
		],
		['a link', 'see [do|cs](x)', ['link'], 'paragraph'],
		['a heading', '## Ti|tle', [], 'h2'],
		['a bullet list', '- on|e', [], 'bulletList'],
		['a numbered list', '1. on|e', [], 'orderedList'],
		['a task', '- [ ] on|e', [], 'taskList'],
		['a quote', '> on|e', [], 'quote'],
		['a code block', '```\na|\n```', [], 'codeBlock']
	])('reads %s', (_label, doc, marks, block) => {
		const state = stateAt(doc);

		expect([[...state.marks].sort(), state.block]).toEqual([[...marks].sort(), block]);
	});
});
