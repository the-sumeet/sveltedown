import { describe, expect, test } from 'vitest';
import { codeLanguage } from './languages.js';

describe('codeLanguage', () => {
	test.each([
		['js', 'JavaScript'],
		['TS', 'TypeScript'],
		['py {.class}', 'Python'],
		['sh', 'Shell']
	])('finds %s by name or alias', (info, name) => {
		expect(codeLanguage(info)?.name).toBe(name);
	});

	test.each(['text', 'plaintext', 'context', 'txt', 'jsonx', ''])(
		'leaves %s plain instead of guessing from part of its name',
		(info) => {
			expect(codeLanguage(info)).toBeNull();
		}
	);

	test.each(['md', 'markdown'])(
		'leaves %s plain, so code is never parsed as real lists and links',
		(info) => {
			expect(codeLanguage(info)).toBeNull();
		}
	);
});
