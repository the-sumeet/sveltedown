import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import { flushSync } from 'svelte';
import { EditorView } from '@codemirror/view';
import MarkdownEditor from './MarkdownEditor.svelte';

const content = (container: HTMLElement) => container.querySelector('.cm-content') as HTMLElement;

const UNDO = navigator.platform.startsWith('Mac') ? '{Meta>}z{/Meta}' : '{Control>}z{/Control}';

describe('MarkdownEditor', () => {
	test('renders the initial value', async () => {
		const { container } = await render(MarkdownEditor, { value: 'Hello world' });

		expect(content(container).textContent).toBe('Hello world');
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

	test('the cursor at the start of a line is not clipped by the scroller', async () => {
		// Arrange
		const { container } = await render(MarkdownEditor, { value: 'abc' });
		content(container).focus();

		// Act
		await userEvent.keyboard('{Home}');
		await new Promise((resolve) => requestAnimationFrame(resolve));

		// Assert
		const cursor = container.querySelector('.cm-cursor') as HTMLElement;
		const scroller = container.querySelector('.cm-scroller') as HTMLElement;
		expect(cursor.getBoundingClientRect().left).toBeGreaterThanOrEqual(
			scroller.getBoundingClientRect().left
		);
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

	test('an external value change does not fire onchange', async () => {
		const onchange = vi.fn();
		const { rerender } = await render(MarkdownEditor, { value: 'one', onchange });

		await rerender({ value: 'two' });
		flushSync();

		expect(onchange).not.toHaveBeenCalled();
	});

	test('undo after an external value change does not bring back the previous document', async () => {
		// Arrange: edit note A, then load note B from outside
		const onchange = vi.fn();
		const { container, rerender } = await render(MarkdownEditor, { value: 'note A', onchange });
		content(container).focus();
		await userEvent.keyboard('{End}!');
		await rerender({ value: 'note B' });
		flushSync();
		onchange.mockClear();

		// Act
		content(container).focus();
		await userEvent.keyboard(UNDO);

		// Assert
		expect(content(container).textContent).toBe('note B');
		expect(onchange).not.toHaveBeenCalled();
	});

	test('a document loaded while focused still counts as focused', async () => {
		const { container, rerender } = await render(MarkdownEditor, { value: 'x' });
		content(container).focus();
		await expect.poll(() => document.activeElement === content(container)).toBe(true);

		await rerender({ value: '| a |\n| - |\n| 1 |' });
		flushSync();

		// The cursor is at the start of the table, so a focused editor shows it raw.
		expect(container.querySelector('.cm-sd-table')).toBeNull();
	});

	test('readonly makes the content non-editable', async () => {
		const { container, rerender } = await render(MarkdownEditor, { value: 'x', readonly: true });
		expect(content(container).getAttribute('contenteditable')).toBe('false');

		await rerender({ readonly: false });
		flushSync();

		expect(content(container).getAttribute('contenteditable')).toBe('true');
	});

	test('live preview hides syntax marks until the cursor touches an element', async () => {
		// Arrange
		const { container } = await render(MarkdownEditor, { value: '# Title\n\n**bold**' });
		const lines = [...container.querySelectorAll<HTMLElement>('.cm-line')];
		const visible = () => lines.map((line) => line.innerText.trim()).join('|');
		expect(visible()).toBe('Title||bold');

		// Act
		await userEvent.click(lines[2]);
		await new Promise((resolve) => requestAnimationFrame(resolve));

		// Assert
		expect(visible()).toBe('Title||**bold**');

		// Act: move focus out of the editor
		(document.activeElement as HTMLElement).blur();

		// Assert: everything renders again
		await expect.poll(visible).toBe('Title||bold');
	});

	test('hidden marks leave no images in layout, so text after them wraps normally', async () => {
		// Images (CodeMirror's widget buffers) are line-break opportunities, even before a comma.
		const { container } = await render(MarkdownEditor, { value: '# Title\n\n**bold**, next' });

		const laidOut = [...container.querySelectorAll('.cm-line img')].filter(
			(img) => img.getClientRects().length > 0
		);

		expect(laidOut).toEqual([]);
	});

	test('headings render larger than body text', async () => {
		const { container } = await render(MarkdownEditor, { value: '# Title\n\nbody' });
		const [heading, , body] = container.querySelectorAll<HTMLElement>('.cm-line');

		const title = [...heading.querySelectorAll('span')].find((s) => s.textContent === 'Title');
		const fontSize = (el: Element) => parseFloat(getComputedStyle(el).fontSize);

		expect(fontSize(title as Element)).toBeGreaterThan(fontSize(body));
	});

	test('clicking revealed heading marks puts the cursor in the marks', async () => {
		// Arrange: reveal the heading's marks
		const onchange = vi.fn();
		const { container } = await render(MarkdownEditor, { value: '### Title\n\nbody', onchange });
		await userEvent.click(container.querySelectorAll('.cm-line')[2]);
		await userEvent.keyboard('{ArrowUp}{ArrowUp}');
		await expect.poll(() => container.querySelector('.cm-sd-revealed')).not.toBeNull();

		// Act: click the left edge of the marks, then add a level
		const marks = container.querySelector('.cm-sd-revealed') as HTMLElement;
		await userEvent.click(marks, { position: { x: 1, y: marks.offsetHeight / 2 } });
		await userEvent.keyboard('#');

		// Assert
		expect(onchange).toHaveBeenLastCalledWith('#### Title\n\nbody');
	});

	test('typing inside a revealed element keeps its mark elements, so the fade-in does not replay', async () => {
		// Arrange
		const { container } = await render(MarkdownEditor, { value: '**bold** end' });
		await userEvent.click(
			[...container.querySelectorAll('span')].find((s) => s.textContent === 'bold') as Element
		);
		const before = [...container.querySelectorAll('.cm-sd-revealed')];
		expect(before).toHaveLength(2);

		// Act
		await userEvent.keyboard('x');

		// Assert
		expect([...container.querySelectorAll('.cm-sd-revealed')]).toEqual(before);
		expect(before.every((el) => el.isConnected)).toBe(true);
	});

	test('the caret glides between positions', async () => {
		const { container } = await render(MarkdownEditor, { value: 'abc' });
		content(container).focus();
		await userEvent.keyboard('{End}');

		await expect.poll(() => container.querySelector('.cm-cursor')).not.toBeNull();

		const cursor = container.querySelector('.cm-cursor') as Element;
		expect(getComputedStyle(cursor).transitionProperty).toContain('left');
	});

	describe('tables', () => {
		const cellTexts = (container: HTMLElement, selector: string) =>
			[...container.querySelectorAll(selector)].map((cell) => cell.textContent);

		test('render as an HTML table with column alignment', async () => {
			const { container } = await render(MarkdownEditor, {
				value: '| a | b | c |\n| :-: | --: | - |\n| 1 | 2 | 3 |'
			});

			expect(cellTexts(container, 'th')).toEqual(['a', 'b', 'c']);
			expect(cellTexts(container, 'td')).toEqual(['1', '2', '3']);
			expect(
				[...container.querySelectorAll<HTMLElement>('td')].map((cell) => cell.style.textAlign)
			).toEqual(['center', 'right', '']);
		});

		test('scroll sideways when wider than the editor, and fade in', async () => {
			const { container } = await render(MarkdownEditor, {
				value: '| a | b |\n| - | - |\n| 1 | 2 |'
			});

			const style = getComputedStyle(container.querySelector('.cm-sd-table') as HTMLElement);

			expect([style.overflowX, style.paddingTop, style.animationName]).toEqual([
				'auto',
				'4px',
				'cm-sd-fade-in'
			]);
		});

		test('render inline formatting in cells, and never link unsafe URLs', async () => {
			const { container } = await render(MarkdownEditor, {
				value: '| h |\n| - |\n| **b** [x](javascript:alert(1)) [y](https://y.dev) |'
			});
			const cell = container.querySelector('td') as HTMLElement;

			expect(cell.querySelector('strong')?.textContent).toBe('b');
			expect([...cell.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual([
				null,
				'https://y.dev'
			]);
		});

		test('clicking a cell puts the cursor in its source', async () => {
			// Arrange
			const onchange = vi.fn();
			const { container } = await render(MarkdownEditor, {
				value: '| a | b |\n| - | - |\n| 1 | 2 |',
				onchange
			});

			// Act
			await userEvent.click(container.querySelectorAll('td')[1]);
			await userEvent.keyboard('x');

			// Assert
			expect(onchange).toHaveBeenLastCalledWith('| a | b |\n| - | - |\n| 1 | 2x |');
			expect(container.querySelector('table')).toBeNull();
		});

		test.each([
			['down from above', 'above', '{ArrowDown}{ArrowDown}', '| a |'],
			['up from below', 'below', '{ArrowUp}{ArrowUp}', '| 1 |']
		])(
			'arrowing %s enters the table instead of jumping over it',
			async (_how, start, keys, line) => {
				// Arrange
				const { container } = await render(MarkdownEditor, {
					value: 'above\n\n| a |\n| - |\n| 1 |\n\nbelow'
				});
				const startLine = [...container.querySelectorAll('.cm-line')].find(
					(el) => el.textContent === start
				) as HTMLElement;
				await userEvent.click(startLine);

				// Act
				await userEvent.keyboard(keys);

				// Assert: the table is raw and the cursor is on its edge row
				await expect.poll(() => container.querySelector('.cm-sd-table')).toBeNull();
				const cursorLine = () => {
					const node = getSelection()?.anchorNode;
					const element = node instanceof Element ? node : node?.parentElement;
					return element?.closest<HTMLElement>('.cm-line')?.innerText;
				};
				expect(cursorLine()).toBe(line);
			}
		);

		test.each([
			[
				'at the end of the note, down from above',
				'above\n\n| a |\n| - |\n| 1 |',
				'above',
				'{ArrowDown}{ArrowDown}',
				'| a |'
			],
			[
				'at the start of the note, up from below',
				'| a |\n| - |\n| 1 |\n\nbelow',
				'below',
				'{ArrowUp}{ArrowUp}',
				'| 1 |'
			]
		])('a table %s is entered at its edge row', async (_how, value, start, keys, line) => {
			const { container } = await render(MarkdownEditor, { value });
			const startLine = [...container.querySelectorAll('.cm-line')].find(
				(el) => el.textContent === start
			) as HTMLElement;
			await userEvent.click(startLine);

			await userEvent.keyboard(keys);

			await expect.poll(() => container.querySelector('.cm-sd-table')).toBeNull();
			const node = getSelection()?.anchorNode;
			const element = node instanceof Element ? node : node?.parentElement;
			expect(element?.closest<HTMLElement>('.cm-line')?.innerText).toBe(line);
		});

		test('show their inline marks while raw', async () => {
			const { container } = await render(MarkdownEditor, { value: '| **a** |\n| - |\n| 1 |' });

			// Vitest maps a <th> to a `cell` role locator, which doesn't match; click its content.
			await userEvent.click(container.querySelector('th strong') as HTMLElement);

			// The table turns raw once CodeMirror reports the focus change, a few ms after the click.
			const firstLine = () => container.querySelector<HTMLElement>('.cm-line')?.innerText;
			await expect.poll(firstLine).toBe('| **a** |');
		});
	});

	test('unmounting destroys the editor', async () => {
		const { container, unmount } = await render(MarkdownEditor, { value: 'x' });
		expect(container.querySelector('.cm-editor')).not.toBeNull();

		await unmount();

		expect(container.querySelector('.cm-editor')).toBeNull();
	});
});

describe('mergeExternalChanges', () => {
	test('applies an outside change as an edit, keeping the cursor and undo history', async () => {
		const onchange = vi.fn();
		const { container, rerender } = await render(MarkdownEditor, {
			value: 'alpha beta',
			onchange,
			mergeExternalChanges: true
		});
		const view = EditorView.findFromDOM(container.querySelector('.cm-editor') as HTMLElement)!;
		content(container).focus();
		await userEvent.keyboard('{End}!');
		view.dispatch({ selection: { anchor: 2 } });

		// Another card editing the same note adds text at the start.
		await rerender({ value: 'X alpha beta!' });
		flushSync();

		expect(view.state.doc.toString()).toBe('X alpha beta!');
		expect(view.state.selection.main.head).toBe(4); // still after "al"
		expect(onchange).toHaveBeenCalledTimes(1); // only our own edit
		await userEvent.keyboard('{ControlOrMeta>}z{/ControlOrMeta}');
		expect(view.state.doc.toString()).toBe('X alpha beta'); // our edit undone, theirs kept
	});
});

describe('ondrawingchange', () => {
	test('reports when a drawing opens and closes', async () => {
		const ondrawingchange = vi.fn();
		const module = {
			mountDrawingEditor: () => ({
				isEmpty: () => true,
				isDirty: () => false,
				exportSvg: async () => '<svg/>',
				destroy: () => {}
			})
		};
		const { component } = await render(MarkdownEditor, {
			value: 'x',
			loadDrawingEditor: async () => module,
			saveDrawing: vi.fn(async () => {}),
			ondrawingchange
		});

		await component.insertDrawing();
		await expect.poll(() => ondrawingchange.mock.calls.at(-1)).toEqual([true]);
		const discard = [...document.querySelectorAll('.sd-drawing-overlay button')].find(
			(button) => button.textContent === 'Discard'
		) as HTMLButtonElement;
		await userEvent.click(discard);

		await expect.poll(() => ondrawingchange.mock.calls.at(-1)).toEqual([false]);
	});
});
