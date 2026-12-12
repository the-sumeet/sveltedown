import { describe, expect, test } from 'vitest';
import { Text } from '@codemirror/state';
import { frontMatterEnd, frontMatterRange, SCAN_LIMIT } from './range.js';

describe('frontMatterRange', () => {
	test('finds a YAML block at the very top, and where its content is', () => {
		const text = '---\ntitle: Hi\ntags: [a]\n---\n# Body';

		expect(frontMatterRange(text)).toEqual({ from: 0, to: 27, content: { from: 4, to: 23 } });
		expect(text.slice(4, 23)).toBe('title: Hi\ntags: [a]');
	});

	test.each([
		['closed with ...', '---\na: 1\n...\nbody', 12],
		['with trailing spaces on its fences', '---  \na: 1\n---  \n', 16],
		['empty', '---\n---\nbody', 7],
		['with Windows line endings', '---\r\na: 1\r\n---\r\nbody', 14]
	])('accepts a block %s', (_label, text, to) => {
		expect(frontMatterRange(text)?.to).toBe(to);
	});

	test.each([
		['not at the top', '\n---\na: 1\n---'],
		['never closed', '---\na: 1\nbody'],
		['with text after the opening fence', '--- a\nb: 1\n---'],
		['a longer opening rule', '----\na: 1\n---'],
		['no front matter', '# Title']
	])('is null for a block %s', (_label, text) => {
		expect(frontMatterRange(text)).toBeNull();
	});
});

describe('frontMatterEnd', () => {
	const doc = (text: string) => Text.of(text.split('\n'));

	test('agrees with frontMatterRange', () => {
		const text = '---\na: 1\n---\nbody';

		expect(frontMatterEnd(doc(text))).toBe(frontMatterRange(text)?.to);
	});

	test('stops looking past the scan limit, as the parser does', () => {
		const filler = 'x'.repeat(80);
		const lines = Math.ceil(SCAN_LIMIT / filler.length) + 10;
		const text = `---\n${Array(lines).fill(filler).join('\n')}\n---`;

		expect(frontMatterEnd(doc(text))).toBe(-1);
	});
});
