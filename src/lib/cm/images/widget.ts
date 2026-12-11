import { WidgetType, type EditorView } from '@codemirror/view';
import { isOpenClick, linkOpener } from '../links/open.js';
import { linkAt } from '../links/target.js';
import type { ImageSources } from './sources.js';
import type { ImageSpec } from './syntax.js';

export const IMAGE_CLASS = 'cm-sd-image';
export const LOADING_CLASS = 'cm-sd-image-loading';
export const BROKEN_CLASS = 'cm-sd-image-broken';

type ImageAttributes = Omit<ImageSpec, 'from' | 'to'>;

/** A Markdown image, resolved through the app's resolver. Clicking it reveals its source. */
export class ImageWidget extends WidgetType {
	private readonly image: ImageAttributes;

	constructor(
		{ from: _from, to: _to, ...image }: ImageSpec,
		private readonly sources: ImageSources
	) {
		super();
		this.image = image;
	}

	/** Equal images keep their DOM, so typing elsewhere or revealing the source never reloads them. */
	eq(other: ImageWidget): boolean {
		const keys = Object.keys(this.image) as (keyof ImageAttributes)[];
		return (
			other.sources === this.sources && keys.every((key) => other.image[key] === this.image[key])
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
		};
		const settled = this.sources.settled(this.image.src);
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
			view.requestMeasure();
		});
		img.src = url;
		return img;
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
