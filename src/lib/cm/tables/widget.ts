import type { EditorState } from '@codemirror/state';
import { WidgetType, type EditorView } from '@codemirror/view';
import { isOpenClick, linkOpener } from '../links/open.js';
import { mathRenderer } from '../math/decorations.js';
import { renderInlineMath } from '../math/widget.js';
import { tagOpener } from '../tags/index.js';
import { cellContent, renderInline, type InlineNode } from './inline.js';
import type { Alignment, TableModel } from './model.js';

/** Rough rendered row height, so CodeMirror can estimate scroll height before measuring. */
const ROW_HEIGHT_ESTIMATE_PX = 36;

interface RenderedCell {
	/** Where clicking the cell puts the cursor (end of its content), relative to the table start. */
	offset: number;
	content: InlineNode[];
}

/** A GFM table rendered as an HTML table. Clicking a cell puts the cursor in its source. */
export class TableWidget extends WidgetType {
	/** Everything the table renders, so `eq` notices any visible change (even a link definition elsewhere). */
	private readonly key: string;
	private readonly alignments: Alignment[];
	private readonly rows: RenderedCell[][];

	constructor(state: EditorState, table: TableModel) {
		super();
		this.alignments = table.alignments;
		this.rows = table.rows.map((row) =>
			row.map((cell) => ({ offset: cell.to - table.from, content: cellContent(state, cell) }))
		);
		// Math renders only with a renderer, so having one changes what the table shows.
		this.key = JSON.stringify([this.alignments, this.rows, !!state.facet(mathRenderer)]);
	}

	eq(other: TableWidget): boolean {
		return other.key === this.key;
	}

	get estimatedHeight(): number {
		return this.rows.length * ROW_HEIGHT_ESTIMATE_PX;
	}

	toDOM(view: EditorView): HTMLElement {
		const wrapper = document.createElement('div');
		wrapper.className = 'cm-sd-table';
		const table = document.createElement('table');
		const [header, ...body] = this.rows;

		const headerRow = table.createTHead().insertRow();
		const renderer = view.state.facet(mathRenderer);
		const renderMath = (element: HTMLElement, tex: string) =>
			renderInlineMath(element, tex, renderer);
		header.forEach((cell, col) => headerRow.append(this.renderCell('th', cell, col, renderMath)));
		const tbody = table.createTBody();
		for (const row of body) {
			const bodyRow = tbody.insertRow();
			row.forEach((cell, col) => bodyRow.append(this.renderCell('td', cell, col, renderMath)));
		}

		wrapper.append(table);
		wrapper.addEventListener('mousedown', (event) => editCell(view, wrapper, event));
		// Links aren't followed from the rendered table; a click edits the cell instead.
		wrapper.addEventListener('click', (event) => event.preventDefault());
		return wrapper;
	}

	private renderCell(
		tag: 'th' | 'td',
		cell: RenderedCell,
		col: number,
		renderMath: (element: HTMLElement, tex: string) => void
	): HTMLElement {
		const element = document.createElement(tag);
		element.dataset.offset = String(cell.offset);
		element.style.textAlign = this.alignments[col] ?? '';
		renderInline(cell.content, element, renderMath);
		return element;
	}
}

/** Opens the link or tag an open-click landed on, if any. */
function openLinkIn(view: EditorView, event: MouseEvent): boolean {
	const tag = (event.target as Element).closest<HTMLElement>('[data-tag]');
	const openTag = view.state.facet(tagOpener);
	if (tag && openTag) {
		event.preventDefault();
		openTag(tag.dataset.tag ?? '');
		return true;
	}
	const link = (event.target as Element).closest<HTMLElement>('a[data-target]');
	if (!link) return false;
	const { target = '', kind } = link.dataset;
	event.preventDefault();
	view.state.facet(linkOpener)(target, kind === 'wiki' ? 'wiki' : 'url');
	return true;
}

/** Moves the cursor into the clicked cell's source, which reveals the table as raw Markdown. */
function editCell(view: EditorView, wrapper: HTMLElement, event: MouseEvent) {
	if (isOpenClick(event) && openLinkIn(view, event)) return;
	const cell = (event.target as Element).closest<HTMLElement>('[data-offset]');
	if (!cell) return;
	event.preventDefault();
	// The widget may have been reused at a new position, so read where it starts now.
	const anchor = view.posAtDOM(wrapper) + Number(cell.dataset.offset);
	view.dispatch({ selection: { anchor } });
	view.focus();
}
