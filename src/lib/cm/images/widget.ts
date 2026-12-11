import { WidgetType, type EditorView } from '@codemirror/view';
import { isOpenClick, linkOpener } from '../links/open.js';
import { linkAt } from '../links/target.js';
import type { DrawingOpener } from '../drawings/state.js';
import type { ImageSources } from './sources.js';
import type { ImageSpec } from './syntax.js';

export const IMAGE_CLASS = 'cm-sd-image';
export const LOADING_CLASS = 'cm-sd-image-loading';
export const BROKEN_CLASS = 'cm-sd-image-broken';
export const DRAWING_CLASS = 'cm-sd-drawing';
export const EDIT_DRAWING_CLASS = 'cm-sd-drawing-edit';

/** What a drawing image needs beyond an image: how to open it, and its URL once re-saved. */
export interface DrawingInfo {
	/** Opens the drawing for editing, or null when it can't be edited here. */
	open: DrawingOpener | null;
	/** Where the drawing was last saved to, shown instead of resolving its src again. */
	override: string | null;
}

type ImageAttributes = Omit<ImageSpec, 'from' | 'to'>;

/** A Markdown image, resolved through the app's resolver. Clicking it reveals its source. */
export class ImageWidget extends WidgetType {
	private readonly image: ImageAttributes;

	constructor(
		{ from: _from, to: _to, ...image }: ImageSpec,
		private readonly sources: ImageSources,
		/** Set for drawings (`.excalidraw.svg`), which can be opened for editing. */
		readonly drawing: DrawingInfo | null = null
	) {
		super();
		this.image = image;
	}

	/** Equal images keep their DOM, so typing elsewhere or revealing the source never reloads them. */
	eq(other: ImageWidget): boolean {
		const keys = Object.keys(this.image) as (keyof ImageAttributes)[];
		return (
			other.sources === this.sources &&
			keys.every((key) => other.image[key] === this.image[key]) &&
			other.drawing?.open === this.drawing?.open &&
			other.drawing?.override === this.drawing?.override
		);
	}

	toDOM(view: EditorView): HTMLElement {
		const wrapper = document.createElement('span');
		wrapper.className = IMAGE_CLASS;
		wrapper.addEventListener('mousedown', (event) => revealSource(view, wrapper, event));

		const show = (url: string | null) => {
			wrapper.classList.remove(LOADING_CLASS);
			if (url) wrapper.replaceChildren(this.renderImage(view, wrapper, url));
			else this.showBroken(wrapper);
			this.addEditButton(wrapper);
		};
		// Not double-click: the first click reveals the source, which moves the image away.
		if (this.drawing?.open) wrapper.classList.add(DRAWING_CLASS);
		const settled = this.drawing?.override ?? this.sources.settled(this.image.src);
		if (settled !== undefined) {
			show(settled);
		} else {
			wrapper.classList.add(LOADING_CLASS);
			void this.sources.resolve(this.image.src).then((url) => {
				show(url);
				view.requestMeasure();
			});
		}
		return wrapper;
	}

	private renderImage(view: EditorView, wrapper: HTMLElement, url: string): HTMLImageElement {
		const { alt, title, width, height } = this.image;
		const img = document.createElement('img');
		img.alt = alt;
		img.decoding = 'async';
		if (title) img.title = title;
		if (width) img.width = width;
		if (height) {
			img.style.height = `${height}px`;
			img.style.objectFit = 'contain';
		}
		// CodeMirror doesn't see a widget change size, so tell it once the image has a size.
		img.addEventListener('load', () => view.requestMeasure());
		img.addEventListener('error', () => {
			this.showBroken(wrapper);
			this.addEditButton(wrapper);
			view.requestMeasure();
		});
		img.src = url;
		return img;
	}

	/** An editable drawing gets an Edit button, shown on hover. */
	private addEditButton(wrapper: HTMLElement) {
		const open = this.drawing?.open;
		if (!open) return;
		const button = document.createElement('button');
		button.type = 'button';
		button.className = EDIT_DRAWING_CLASS;
		button.textContent = 'Edit';
		button.setAttribute('aria-label', 'Edit drawing');
		button.addEventListener('mousedown', (event) => {
			// Not a click on the image, which would reveal its source.
			event.preventDefault();
			event.stopPropagation();
		});
		button.addEventListener('click', () => open(this.image.src));
		wrapper.append(button);
	}

	/** A missing, blocked or failed image shows its alt text (or src) instead. */
	private showBroken(wrapper: HTMLElement) {
		wrapper.classList.add(BROKEN_CLASS);
		wrapper.replaceChildren(this.image.alt || this.image.src);
	}
}

/**
 * Puts the cursor at the end of the image's source, which reveals it. An open-click on a
 * linked image (`[![badge](b.svg)](url)`) opens the link instead.
 */
function revealSource(view: EditorView, wrapper: HTMLElement, event: MouseEvent) {
	event.preventDefault();
	const pos = view.posAtDOM(wrapper);
	const link = isOpenClick(event) ? linkAt(view.state, pos) : null;
	// The widget sits right after the image, so only a link around the image contains it.
	if (link && link.from < pos && pos < link.to) {
		view.state.facet(linkOpener)(link.target, link.kind);
		return;
	}
	view.dispatch({ selection: { anchor: pos } });
	view.focus();
}
