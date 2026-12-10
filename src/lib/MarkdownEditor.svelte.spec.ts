import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import { flushSync } from 'svelte';
import MarkdownEditor from './MarkdownEditor.svelte';

const content = (container: HTMLElement) =>
	container.querySelector<HTMLElement>('.cm-content') as HTMLElement;

describe('MarkdownEditor', () => {
	test('renders the initial value', async () => {
		const { container } = await render(MarkdownEditor, { value: '# Hello' });

		expect(content(container).textContent).toBe('# Hello');
	});

	test('typing fires onchange with the new document', async () => {
		// Arrange
		const onchange = vi.fn();
		const { container } = await render(MarkdownEditor, { value: '', onchange });

		// Act
		content(container).focus();
		await userEvent.keyboard('abc');

		// Assert
		expect(onchange).toHaveBeenLastCalledWith('abc');
	});

	test('an external value change replaces the document', async () => {
		// Arrange
		const { container, rerender } = await render(MarkdownEditor, { value: 'one' });

		// Act
		await rerender({ value: 'two' });
		flushSync();

		// Assert
		expect(content(container).textContent).toBe('two');
	});

	test('readonly makes the content non-editable', async () => {
		const { container, rerender } = await render(MarkdownEditor, { value: 'x', readonly: true });
		expect(content(container).getAttribute('contenteditable')).toBe('false');

		await rerender({ readonly: false });
		flushSync();

		expect(content(container).getAttribute('contenteditable')).toBe('true');
	});

	test('unmounting destroys the editor', async () => {
		const { container, unmount } = await render(MarkdownEditor, { value: 'x' });
		expect(container.querySelector('.cm-editor')).not.toBeNull();

		await unmount();

		expect(container.querySelector('.cm-editor')).toBeNull();
	});
});
