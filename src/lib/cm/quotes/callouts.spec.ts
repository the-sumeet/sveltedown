import { describe, expect, test } from 'vitest';
import { calloutKind, calloutLabel } from './callouts.js';

describe('calloutKind', () => {
	test.each([
		['note', 'note'],
		['tip', 'tip'],
		['hint', 'tip'],
		['important', 'important'],
		['warning', 'warning'],
		['attention', 'warning'],
		['caution', 'caution'],
		['abstract', 'abstract'],
		['summary', 'abstract'],
		['tldr', 'abstract'],
		['info', 'info'],
		['todo', 'todo'],
		['success', 'success'],
		['check', 'success'],
		['done', 'success'],
		['question', 'question'],
		['help', 'question'],
		['faq', 'question'],
		['failure', 'failure'],
		['fail', 'failure'],
		['missing', 'failure'],
		['danger', 'danger'],
		['error', 'danger'],
		['bug', 'bug'],
		['example', 'example'],
		['quote', 'quote'],
		['cite', 'quote']
	])('maps %s to %s', (type, kind) => {
		expect(calloutKind(type)).toBe(kind);
	});

	test('ignores case, as GitHub writes [!NOTE] and Obsidian [!note]', () => {
		expect(calloutKind('WARNING')).toBe('warning');
	});

	test('falls back to note for types it does not know', () => {
		expect(calloutKind('recipe')).toBe('note');
	});
});

describe('calloutLabel', () => {
	test.each([
		['NOTE', 'Note'],
		['faq', 'Faq'],
		['to-do', 'To-do']
	])('title-cases %s as written', (type, label) => {
		expect(calloutLabel(type)).toBe(label);
	});
});
