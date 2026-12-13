import { WidgetType, type EditorView } from '@codemirror/view';
import type { MathRenderer, MathResult } from './renderer.js';

export const MATH_CLASS = 'cm-sd-math';
export const DISPLAY_CLASS = 'cm-sd-math-display';
export const PENDING_CLASS = 'cm-sd-math-pending';
export const INVALID_CLASS = 'cm-sd-math-invalid';
export const ERROR_CLASS = 'cm-sd-math-error';
export const EMPTY_CLASS = 'cm-sd-math-empty';

/** What an empty display block shows instead of a formula, which would take no space. */
export const EMPTY_BLOCK_TEXT = 'Empty math block';

/** `inline` stands in for `$…$`; `block` for a whole display block; `preview` sits below one being edited. */
export type MathMode = 'inline' | 'block' | 'preview';

/** Rough height of a display formula, so CodeMirror can estimate scroll height before measuring. */
const DISPLAY_HEIGHT_PX = 60;

/** A formula rendered with KaTeX. Clicking a rendered one puts the cursor in its source. */
export class MathWidget extends WidgetType {
	constructor(
		readonly tex: string,
		readonly mode: MathMode,
		private readonly renderer: MathRenderer
	) {
		super();
	}

	eq(other: MathWidget): boolean {
		return other.tex === this.tex && other.mode === this.mode && other.renderer === this.renderer;
	}

	get estimatedHeight(): number {
		return this.mode === 'inline' ? -1 : DISPLAY_HEIGHT_PX;
	}

	toDOM(view: EditorView): HTMLElement {
		const isInline = this.mode === 'inline';
		const element: HTMLElement = document.createElement(isInline ? 'span' : 'div');
		element.className = isInline ? MATH_CLASS : `${MATH_CLASS} ${DISPLAY_CLASS}`;
		element.dataset.mode = this.mode;
		if (!isInline) {
			const formula = document.createElement('div');
			const error = document.createElement('div');
			error.className = ERROR_CLASS;
			error.hidden = true;
			element.append(formula, error);
		}
		if (this.mode !== 'preview') {
			element.addEventListener('mousedown', (event: MouseEvent) =>
				this.editSource(view, element, event)
			);
		}
		this.show(element, view);
		return element;
	}

	/** A preview keeps its element while typing: the last good formula stays above an error. */
	updateDOM(dom: HTMLElement, view: EditorView): boolean {
		if (dom.dataset.mode !== this.mode || this.mode !== 'preview') return false;
		this.show(dom, view);
		return true;
	}

	ignoreEvent(): boolean {
		return this.mode === 'preview';
	}

	private show(element: HTMLElement, view: EditorView) {
		element.dataset.tex = this.tex;
		if (this.mode === 'block' && this.tex === '') {
			element.classList.add(EMPTY_CLASS);
			(element.firstElementChild as HTMLElement).textContent = EMPTY_BLOCK_TEXT;
			return;
		}
		const result = this.renderer.render(this.tex, this.mode !== 'inline');
		if (result) return this.apply(element, result);
		element.classList.add(PENDING_CLASS);
		this.setSource(element);
		void this.renderer.load().then((isLoaded) => {
			if (!isLoaded || element.dataset.tex !== this.tex) return;
			const loaded = this.renderer.render(this.tex, this.mode !== 'inline');
			if (loaded) this.apply(element, loaded);
			view.requestMeasure();
		});
	}

	/** Before KaTeX loads, or for invalid inline TeX: the source as written. */
	private setSource(element: HTMLElement) {
		const target = this.mode === 'inline' ? element : (element.firstElementChild as HTMLElement);
		target.textContent = this.mode === 'inline' ? `$${this.tex}$` : this.tex;
	}

	private apply(element: HTMLElement, result: MathResult) {
		element.classList.remove(PENDING_CLASS);
		if (this.mode === 'inline') {
			element.classList.toggle(INVALID_CLASS, 'error' in result);
			if ('html' in result) {
				// Trust boundary: KaTeX with `trust: false` returns plain markup (see renderer.ts).
				element.innerHTML = result.html;
				element.removeAttribute('title');
			} else {
				this.setSource(element);
				element.title = result.error;
			}
			return;
		}
		const [formula, error] = element.children as unknown as [HTMLElement, HTMLElement];
		if ('html' in result) {
			formula.innerHTML = result.html;
			error.hidden = true;
			return;
		}
		// While editing, an error keeps the last good formula above the message.
		if (this.mode === 'block') this.setSource(element);
		error.textContent = result.error;
		error.hidden = false;
	}

	/** Inline: the cursor goes before the closing `$`; a block: onto the line after its opening. */
	private editSource(view: EditorView, element: HTMLElement, event: MouseEvent) {
		event.preventDefault();
		const from = view.posAtDOM(element);
		const line = view.state.doc.lineAt(from);
		// A one-line `$$ … $$` block: just inside its opening `$$`, or the cursor would land after it.
		const isOneLine =
			this.mode === 'block' && /\$\$\s*$/.test(line.text) && line.text.trim() !== '$$';
		const anchor =
			this.mode === 'inline'
				? view.state.doc.sliceString(from, from + 2) === '$$'
					? from + 2
					: from + 1
				: isOneLine
					? from + 2
					: Math.min(line.to + 1, view.state.doc.length);
		view.dispatch({ selection: { anchor }, scrollIntoView: true });
		view.focus();
	}
}

/**
 * Fills `element` with inline math, for places that aren't widgets (table cells): the formula,
 * or its source until KaTeX loads (then the formula), or its source marked invalid.
 */
export function renderInlineMath(
	element: HTMLElement,
	tex: string,
	renderer: MathRenderer | null
): void {
	element.className = MATH_CLASS;
	const apply = (result: MathResult | null) => {
		element.classList.toggle(PENDING_CLASS, !result);
		element.classList.toggle(INVALID_CLASS, !!result && 'error' in result);
		if (result && 'html' in result) element.innerHTML = result.html;
		else element.textContent = `$${tex}$`;
		if (result && 'error' in result) element.title = result.error;
	};
	if (!renderer) {
		element.textContent = `$${tex}$`;
		return;
	}
	const result = renderer.render(tex, false);
	apply(result);
	if (!result) {
		void renderer.load().then((isLoaded) => isLoaded && apply(renderer.render(tex, false)));
	}
}
