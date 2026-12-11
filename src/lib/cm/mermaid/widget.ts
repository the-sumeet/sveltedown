import { WidgetType, type EditorView } from '@codemirror/view';
import type { Diagram, MermaidRenderer } from './renderer.js';

export const DIAGRAM_CLASS = 'cm-sd-mermaid';
export const LOADING_CLASS = 'cm-sd-mermaid-loading';
export const ERROR_CLASS = 'cm-sd-mermaid-error';

/** How long typing must pause before an edited diagram re-renders. */
const RENDER_DELAY_MS = 300;
/** Rough height of a diagram, so CodeMirror can estimate scroll height before measuring. */
const HEIGHT_ESTIMATE_PX = 200;

/** `replace` stands in for the whole fence; `preview` sits below its source while editing. */
export type DiagramMode = 'replace' | 'preview';

const timers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

/** A Mermaid diagram. Clicking a rendered one puts the cursor in its source. */
export class DiagramWidget extends WidgetType {
	constructor(
		readonly source: string,
		readonly mode: DiagramMode,
		private readonly renderer: MermaidRenderer
	) {
		super();
	}

	eq(other: DiagramWidget): boolean {
		return (
			other.source === this.source && other.mode === this.mode && other.renderer === this.renderer
		);
	}

	get estimatedHeight(): number {
		return HEIGHT_ESTIMATE_PX;
	}

	toDOM(view: EditorView): HTMLElement {
		const wrapper = document.createElement('div');
		wrapper.className = DIAGRAM_CLASS;
		wrapper.dataset.mode = this.mode;
		const figure = document.createElement('div');
		const error = document.createElement('div');
		error.className = ERROR_CLASS;
		error.hidden = true;
		wrapper.append(figure, error);
		if (this.mode === 'replace') {
			wrapper.addEventListener('mousedown', (event) => editSource(view, wrapper, event));
		}
		this.show(wrapper, view, 0);
		return wrapper;
	}

	/** While typing, the same element stays: the last diagram remains until the new one is ready. */
	updateDOM(dom: HTMLElement, view: EditorView): boolean {
		if (dom.dataset.mode !== this.mode) return false;
		this.show(dom, view, RENDER_DELAY_MS);
		return true;
	}

	destroy(dom: HTMLElement): void {
		clearTimeout(timers.get(dom));
	}

	private show(wrapper: HTMLElement, view: EditorView, delay: number) {
		wrapper.dataset.source = this.source;
		clearTimeout(timers.get(wrapper));
		const settled = this.renderer.settled(this.source);
		if (settled) {
			this.apply(wrapper, settled);
			return;
		}
		if (!wrapper.querySelector('svg')) wrapper.classList.add(LOADING_CLASS);
		const render = () =>
			void this.renderer.render(this.source).then((diagram) => {
				// A newer source may have replaced this one while it rendered.
				if (wrapper.dataset.source !== this.source) return;
				this.apply(wrapper, diagram);
				view.requestMeasure();
			});
		timers.set(wrapper, setTimeout(render, delay));
	}

	private apply(wrapper: HTMLElement, diagram: Diagram) {
		wrapper.classList.remove(LOADING_CLASS);
		const [figure, error] = wrapper.children as unknown as [HTMLElement, HTMLElement];
		if ('svg' in diagram) {
			// Trust boundary: Mermaid runs with securityLevel 'strict', which sanitises the SVG
			// with DOMPurify before returning it.
			figure.innerHTML = diagram.svg;
			error.hidden = true;
			return;
		}
		// While editing, a syntax error keeps the last good diagram above the message.
		if (this.mode === 'replace') figure.replaceChildren();
		error.textContent = diagram.error;
		error.hidden = false;
	}
}

/** Puts the cursor at the start of the diagram's source, which shows it for editing. */
function editSource(view: EditorView, wrapper: HTMLElement, event: MouseEvent) {
	event.preventDefault();
	const fence = view.state.doc.lineAt(view.posAtDOM(wrapper));
	const anchor = Math.min(fence.to + 1, view.state.doc.length);
	view.dispatch({ selection: { anchor }, scrollIntoView: true });
	view.focus();
}
