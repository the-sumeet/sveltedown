import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { EditorView } from '@codemirror/view';
import MarkdownEditor from './MarkdownEditor.svelte';
import type { FormatState } from './index.js';

const viewOf = (container: HTMLElement) =>
	EditorView.findFromDOM(container.querySelector('.cm-editor') as HTMLElement)!;

describe('the command API', () => {
	test('format applies a command to the selection and keeps the editor focused', async () => {
		const onchange = vi.fn();
		const { container, component } = await render(MarkdownEditor, { value: 'word', onchange });
		const view = viewOf(container);
		view.focus();
		view.dispatch({ selection: { anchor: 0, head: 4 } });

		component.format('bold');
		component.format('heading2');

		expect(onchange).toHaveBeenLastCalledWith('## **word**');
		expect(view.hasFocus).toBe(true);
	});

	test.each([
		['bulletList', '- word'],
		['taskList', '- [ ] word'],
		['quote', '> word'],
		['codeBlock', '```\nword\n```'],
		['rule', 'word\n\n---\n']
	] as const)('format("%s")', async (command, expected) => {
		const onchange = vi.fn();
		const { component } = await render(MarkdownEditor, { value: 'word', onchange });

		component.format(command);

		expect(onchange).toHaveBeenLastCalledWith(expected);
	});

	test('insertTable inserts a table of the size, header row included', async () => {
		const onchange = vi.fn();
		const { component } = await render(MarkdownEditor, { value: '', onchange });

		component.insertTable(3, 2);

		expect(onchange).toHaveBeenLastCalledWith(
			'| Column 1 | Column 2 |\n| --- | --- |\n| | |\n| | |\n'
		);
	});

	test('insertCallout inserts a callout of the kind', async () => {
		const onchange = vi.fn();
		const { component } = await render(MarkdownEditor, { value: '', onchange });

		component.insertCallout('warning');

		expect(onchange).toHaveBeenLastCalledWith('> [!warning]\n> \n');
	});

	test('the insert methods do nothing when read-only', async () => {
		const onchange = vi.fn();
		const { component } = await render(MarkdownEditor, { value: 'x', onchange, readonly: true });

		component.insertTable(2, 2);
		component.insertCallout('tip');

		expect(onchange).not.toHaveBeenCalled();
	});

	test('insertImage uploads the file and inserts it at the cursor', async () => {
		const uploadImage = vi.fn(async (file: File) => `attachments/${file.name}`);
		const onchange = vi.fn();
		const { container, component } = await render(MarkdownEditor, {
			value: 'see ',
			onchange,
			uploadImage
		});
		viewOf(container).dispatch({ selection: { anchor: 4 } });

		component.insertImage(new File(['x'], 'cat.png', { type: 'image/png' }));

		// The alt text is the file's name without its extension, as for a pasted image.
		await expect
			.poll(() => onchange.mock.calls.at(-1)?.[0])
			.toBe('see ![cat](attachments/cat.png)');
		expect(uploadImage).toHaveBeenCalledOnce();
	});

	test('onformatchange reports the styles at the cursor as it moves', async () => {
		const states: FormatState[] = [];
		const { container } = await render(MarkdownEditor, {
			value: '## Title\n\nsome **bold** text',
			onformatchange: (state: FormatState) => states.push(state)
		});
		const view = viewOf(container);
		const last = () => states.at(-1)!;

		view.dispatch({ selection: { anchor: 4 } });
		await expect.poll(() => last().block).toBe('h2');
		view.dispatch({ selection: { anchor: 18 } });
		await expect.poll(() => [...last().marks]).toEqual(['bold']);
		expect(last().block).toBe('paragraph');

		const count = states.length;
		view.dispatch({ selection: { anchor: 19 } });
		expect(states.length).toBe(count); // Still in bold: no new report.
	});
});
