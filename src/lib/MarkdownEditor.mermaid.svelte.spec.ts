import { describe, expect, test, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { userEvent } from 'vitest/browser';
import MarkdownEditor from './MarkdownEditor.svelte';

const loadMermaid = () => import('mermaid');

const DOC = 'Intro\n\n```mermaid\ngraph TD\n  Alpha-->Beta\n```\n\nEnd';

const content = (container: HTMLElement) => container.querySelector('.cm-content') as HTMLElement;
const diagram = (container: HTMLElement) => container.querySelector<HTMLElement>('.cm-sd-mermaid');
const svgText = (container: HTMLElement) => diagram(container)?.querySelector('svg')?.textContent;
const errorText = (container: HTMLElement) => {
	const error = diagram(container)?.querySelector<HTMLElement>('.cm-sd-mermaid-error');
	return error && !error.hidden ? error.textContent : null;
};
const lineWithText = (container: HTMLElement, text: string) =>
	[...container.querySelectorAll<HTMLElement>('.cm-line')].find(
		(line) => line.textContent === text
	);

/** Clicks a rendered diagram, which puts the cursor at the start of its source. */
async function editDiagram(container: HTMLElement) {
	await expect.poll(() => svgText(container)).toContain('Beta');
	diagram(container)!.dispatchEvent(
		new MouseEvent('mousedown', { bubbles: true, cancelable: true })
	);
	await expect.poll(() => diagram(container)?.dataset.mode).toBe('preview');
}

describe('mermaid diagrams', () => {
	test('render as SVG in place of their source', async () => {
		const { container } = await render(MarkdownEditor, { value: DOC, loadMermaid });

		await expect.poll(() => svgText(container)).toContain('Beta');
		expect(content(container).textContent).not.toContain('```');
		expect(content(container).textContent).not.toContain('-->');
		expect(container.querySelector('.cm-sd-code-header, .cm-sd-code-line')).toBeNull();
	});

	test('stay code without a loader', async () => {
		const { container } = await render(MarkdownEditor, { value: DOC });

		expect(content(container).textContent).toContain('Alpha-->Beta');
		expect(diagram(container)).toBeNull();
	});

	test('show their source with the diagram below when clicked', async () => {
		const { container } = await render(MarkdownEditor, { value: DOC, loadMermaid });

		await editDiagram(container);

		expect(lineWithText(container, '```mermaid')).toBeDefined();
		expect(svgText(container)).toContain('Beta');
		const source = lineWithText(container, '```')!.getBoundingClientRect();
		expect(diagram(container)!.getBoundingClientRect().top).toBeGreaterThanOrEqual(source.bottom);
	});

	test('re-render after typing pauses', async () => {
		const { container } = await render(MarkdownEditor, { value: DOC, loadMermaid });
		await editDiagram(container);

		await userEvent.keyboard('{ArrowDown}{End}\n  Beta-->Gamma');

		await expect.poll(() => svgText(container)).toContain('Gamma');
	});

	test('keep the last good diagram above the error while the source is invalid', async () => {
		const { container } = await render(MarkdownEditor, { value: DOC, loadMermaid });
		await editDiagram(container);

		await userEvent.keyboard('{ArrowDown}{End}\n  -->-->');

		await expect.poll(() => errorText(container)).toBeTruthy();
		expect(svgText(container)).toContain('Beta');
	});

	test('show only the error once an invalid diagram is left', async () => {
		const { container } = await render(MarkdownEditor, {
			value: '```mermaid\nnot a diagram at all\n```\n\nEnd',
			loadMermaid
		});

		await expect.poll(() => errorText(container)).toBeTruthy();
		expect(diagram(container)?.querySelector('svg')).toBeNull();
	});

	test('are entered with the arrow keys instead of skipped', async () => {
		const { container } = await render(MarkdownEditor, { value: DOC, loadMermaid });
		await expect.poll(() => svgText(container)).toContain('Beta');

		await userEvent.click(lineWithText(container, 'Intro')!);
		await userEvent.keyboard('{End}{ArrowDown}{ArrowDown}');

		await expect.poll(() => diagram(container)?.dataset.mode).toBe('preview');
	});

	test('cannot run scripts from labels or click directives (strict security)', async () => {
		const ran = vi.fn();
		Object.assign(window, { sdPwned: ran });
		const value = [
			'```mermaid',
			'graph TD',
			'  A["<img src=data:image/png,x onerror=sdPwned()>"]-->B',
			'  click A call sdPwned()',
			'  click B href "javascript:sdPwned()"',
			'```'
		].join('\n');

		const { container } = await render(MarkdownEditor, { value, loadMermaid });
		await expect.poll(() => diagram(container)?.querySelector('svg')).toBeTruthy();
		diagram(container)!
			.querySelectorAll('.node')
			.forEach((node) => node.dispatchEvent(new MouseEvent('click', { bubbles: true })));
		await new Promise((resolve) => setTimeout(resolve, 100));

		expect(ran).not.toHaveBeenCalled();
		const svg = diagram(container)!.querySelector('svg')!;
		expect(svg.querySelector('img[onerror], [onclick]')).toBeNull();
		const hrefs = [...svg.querySelectorAll('a')].map(
			(a) => a.getAttribute('href') ?? a.getAttribute('xlink:href')
		);
		expect(hrefs.filter((href) => /^\s*javascript:/i.test(href ?? ''))).toEqual([]);
	});
});
